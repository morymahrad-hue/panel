/**
 * Trojan over WebSocket.
 *
 * Request:
 *   hex(SHA224(password)) + "\r\n"  cmd(1)  atyp(1) addr  port(2 BE)  "\r\n"  payload…
 *
 * The server keeps the connection silent until it has data to send back, the
 * protocol has no explicit success response.
 */

import { openTunnel, safeClose, readAddress, readPort } from './relay.js';
import { getUserByTrojanHash } from '../lib/store.js';
import { authorizeUser, checkTarget, rejectText } from './guard.js';

export const PROTO = 'trojan';

const HEX_RE = /^[0-9a-f]{56}$/;

export async function handleTrojan({ ws, reader, env, settings, connectFn, meta }) {
  let hashBytes;
  try {
    hashBytes = await reader.read(56);
  } catch {
    return safeClose(ws, 1002, 'invalid handshake');
  }

  const hash = new TextDecoder().decode(hashBytes).toLowerCase();
  if (!HEX_RE.test(hash)) return safeClose(ws, 1002, 'invalid trojan auth');

  // "\r\n" after the credential block.
  try {
    const crlf = await reader.read(2);
    if (!(crlf[0] === 0x0d && crlf[1] === 0x0a)) return safeClose(ws, 1002, 'bad delimiter');
  } catch {
    return safeClose(ws, 1002, 'truncated');
  }

  let cmd;
  let host;
  let port;
  try {
    cmd = (await reader.read(1))[0];
    if (cmd === 0x03) {
      // UDP associate — not possible on Workers, trojan has no error reply.
      return safeClose(ws, 1003, 'udp-unsupported');
    }
    if (cmd !== 0x01) return safeClose(ws, 1002, 'unsupported command');
    host = await readAddress(reader);
    port = await readPort(reader);
    const tail = await reader.read(2);
    if (!(tail[0] === 0x0d && tail[1] === 0x0a)) reader.unshift(tail);
  } catch {
    return safeClose(ws, 1002, 'truncated request');
  }

  const user = await getUserByTrojanHash(env, hash);
  if (!user) {
    console.log('trojan: unknown credential');
    return safeClose(ws, 1008, 'unknown-account');
  }

  const auth = authorizeUser(user, settings);
  if (!auth.ok) return safeClose(ws, 1008, rejectText(auth.reason));

  const target = checkTarget(host, port, settings);
  if (!target.ok) {
    console.warn(`trojan: target rejected (${target.reason}) ${host}:${port} user=${user.name}`);
    return safeClose(ws, 1008, rejectText(target.reason));
  }

  await openTunnel({
    ws,
    target: { host, port },
    connectFn,
    inbound: reader,
    meta: { ...meta, user, proto: PROTO },
  });
}
