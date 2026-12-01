/**
 * Shadowsocks AEAD (AES-128-GCM / AES-256-GCM) tunnelled inside a WebSocket.
 *
 * Wire format (each direction independent):
 *   salt(keyLen)  [ encrypted length (2 + 16) ][ encrypted payload (len + 16) ] …
 *   subkey = HKDF-SHA1(masterKey, salt, "ss-subkey", keyLen)
 *   masterKey = EVP_BytesToKey(MD5, password, keyLen)
 *   nonce = little-endian 96 bit chunk counter starting at 0
 *
 * Shadowsocks has no user identifier in its header, so authentication works in
 * two ways:
 *   1. the WebSocket path carries the user's subscription token
 *      (…/ws/<token>) — this is what the generated client configs use, it is
 *      fast and unambiguous;
 *   2. without a token the server tries the most recent accounts in turn and
 *      keeps whichever key authenticates the first record (capped at 100 tries).
 */

import { concatBytes, evpBytesToKey, randomBytes, utf8 } from '../lib/crypto.js';
import { ByteReader, openTunnel, readAddress, readPort, safeClose } from './relay.js';
import { getUserBySubToken, listSsCandidates } from '../lib/store.js';
import { authorizeUser, checkTarget, rejectText } from './guard.js';

export const PROTO = 'ss';

const METHODS = {
  'aes-128-gcm': { keyLen: 16, saltLen: 16 },
  'aes-256-gcm': { keyLen: 32, saltLen: 32 },
};

const MAX_CHUNK = 0x3fff;

async function hkdfSha1(ikm, salt, info, length) {
  const key = await crypto.subtle.importKey('raw', ikm, 'HKDF', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits(
    { name: 'HKDF', hash: 'SHA-1', salt, info: utf8(info) },
    key,
    length * 8,
  );
  return new Uint8Array(bits);
}

function nonceFor(counter) {
  const nonce = new Uint8Array(12);
  let value = counter;
  for (let i = 0; i < 6; i++) {
    nonce[i] = value & 0xff;
    value = Math.floor(value / 256);
  }
  return nonce;
}

class AeadGcm {
  constructor(keyBytes) {
    this.counter = 0;
    this.keyPromise = crypto.subtle.importKey('raw', keyBytes, 'AES-GCM', false, ['encrypt', 'decrypt']);
  }

  async seal(plain) {
    const key = await this.keyPromise;
    const iv = nonceFor(this.counter++);
    const out = await crypto.subtle.encrypt({ name: 'AES-GCM', iv, tagLength: 128 }, key, plain);
    return new Uint8Array(out);
  }

  async open(cipher) {
    const key = await this.keyPromise;
    const iv = nonceFor(this.counter++);
    const out = await crypto.subtle.decrypt({ name: 'AES-GCM', iv, tagLength: 128 }, key, cipher);
    return new Uint8Array(out);
  }
}

/** Serialises outbound bytes into SS AEAD chunks, sending the salt only once. */
class SsEncoder {
  constructor(aead, salt) {
    this.aead = aead;
    this.salt = salt;
    this.started = false;
    this.queue = Promise.resolve();
  }

  encode(bytes) {
    const run = async () => {
      const parts = [];
      if (!this.started) {
        this.started = true;
        parts.push(this.salt);
      }
      for (let off = 0; off < bytes.length; off += MAX_CHUNK) {
        const slice = bytes.subarray(off, Math.min(off + MAX_CHUNK, bytes.length));
        const lenBytes = new Uint8Array([(slice.length >> 8) & 0xff, slice.length & 0xff]);
        parts.push(await this.aead.seal(lenBytes));
        parts.push(await this.aead.seal(slice));
      }
      return concatBytes(...parts);
    };
    // Keep strict ordering of chunks (nonces must increase monotonically).
    const next = this.queue.then(run, run);
    this.queue = next.catch(() => {});
    return next;
  }
}

/** Drives decryption in the background and pushes plaintext into `plain`. */
class SsDecoder {
  constructor(reader, aead, plain, firstLength) {
    this.reader = reader;
    this.aead = aead;
    this.plain = plain;
    this.firstLength = firstLength;
  }

  start() {
    (async () => {
      let len = this.firstLength;
      try {
        for (;;) {
          const payloadBlock = await this.reader.read(len + 16);
          const payload = await this.aead.open(payloadBlock);
          this.plain.push(payload);
          const lengthBlock = await this.reader.read(18);
          const lenBytes = await this.aead.open(lengthBlock);
          len = (lenBytes[0] << 8) | lenBytes[1];
          if (!len || len > MAX_CHUNK) throw new Error('invalid chunk length');
        }
      } catch (err) {
        this.plain.end('ss-stream-ended');
      }
    })();
  }
}

export async function handleShadowsocks({ ws, reader, env, settings, connectFn, meta, pathToken }) {
  const method = METHODS[settings.ss_method] ? settings.ss_method : 'aes-256-gcm';
  const spec = METHODS[method];

  let salt;
  let firstBlock;
  try {
    salt = await reader.read(spec.saltLen);
    firstBlock = await reader.read(18); // encrypted length field of chunk #1
  } catch {
    return safeClose(ws, 1002, 'invalid ss handshake');
  }

  let tokenUser = null;
  if (pathToken) {
    tokenUser = await getUserBySubToken(env, pathToken);
  }

  const candidates = tokenUser ? [tokenUser] : await listSsCandidates(env, 100);
  let user = null;
  let aead = null;
  let firstLength = 0;

  for (const candidate of candidates) {
    if (!candidate || !candidate.ss_password) continue;
    let subkey;
    try {
      const master = evpBytesToKey(candidate.ss_password, spec.keyLen);
      subkey = await hkdfSha1(master, salt, 'ss-subkey', spec.keyLen);
    } catch {
      continue;
    }
    const probe = new AeadGcm(subkey);
    try {
      const lenBytes = await probe.open(firstBlock);
      const len = (lenBytes[0] << 8) | lenBytes[1];
      if (!len || len > MAX_CHUNK) continue;
      user = candidate;
      aead = new AeadGcm(subkey); // fresh counter for the real stream
      firstLength = len;
      break;
    } catch {
      /* wrong account, keep trying */
    }
  }

  if (!user) {
    console.log('ss: no account matched the supplied key');
    return safeClose(ws, 1008, 'unknown-account');
  }

  const auth = authorizeUser(user, settings);
  if (!auth.ok) return safeClose(ws, 1008, rejectText(auth.reason));

  // Consume the first length record so the nonce counter is aligned.
  try {
    await aead.open(firstBlock);
  } catch {
    return safeClose(ws, 1002, 'ss decrypt failed');
  }

  const plain = new ByteReader();
  const decoder = new SsDecoder(reader, aead, plain, firstLength);
  decoder.start();

  let host;
  let port;
  try {
    host = await readAddress(plain);
    port = await readPort(plain);
  } catch {
    return safeClose(ws, 1002, 'ss bad target');
  }

  const target = checkTarget(host, port, settings);
  if (!target.ok) {
    console.warn(`ss: target rejected (${target.reason}) ${host}:${port} user=${user.name}`);
    return safeClose(ws, 1008, rejectText(target.reason));
  }

  const outSalt = randomBytes(spec.saltLen);
  const outSubkey = await hkdfSha1(
    evpBytesToKey(user.ss_password, spec.keyLen),
    outSalt,
    'ss-subkey',
    spec.keyLen,
  );
  const encoder = new SsEncoder(new AeadGcm(outSubkey), outSalt);

  await openTunnel({
    ws,
    target: { host, port },
    connectFn,
    inbound: plain,
    encode: (bytes) => encoder.encode(bytes),
    meta: { ...meta, user, proto: PROTO },
  });
}

export const _testing = { AeadGcm, SsEncoder, hkdfSha1, nonceFor, METHODS };
