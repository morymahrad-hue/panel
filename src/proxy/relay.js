/**
 * The tunnel engine.
 *
 * Every protocol handler (VLESS / Trojan / Shadowsocks) ends up here: it has
 * already authenticated the user and parsed the destination, and hands the
 * WebSocket + target to `openTunnel()` which
 *
 *   - opens an outbound TCP connection with Cloudflare's `connect()` API,
 *   - pumps bytes in both directions,
 *   - counts traffic and periodically persists it to D1,
 *   - kills the session when the user quota is exhausted,
 *   - writes a connection log entry.
 */

import { addUsage, fetchQuotaState, logConnectionEnd, logConnectionStart } from '../lib/store.js';
import { nowSec } from '../lib/utils.js';

/** Best-effort per-isolate connection counter (CDN edge is stateless). */
const activeSessions = new Map();

export function activeSessionCount(userId) {
  return activeSessions.get(userId) || 0;
}

function incSessions(userId) {
  activeSessions.set(userId, (activeSessions.get(userId) || 0) + 1);
}

function decSessions(userId) {
  const next = (activeSessions.get(userId) || 1) - 1;
  if (next <= 0) activeSessions.delete(userId);
  else activeSessions.set(userId, next);
}

function toBytes(data) {
  if (data instanceof ArrayBuffer) return new Uint8Array(data);
  if (data instanceof Uint8Array) return data;
  if (typeof data === 'string') return new TextEncoder().encode(data);
  if (ArrayBuffer.isView(data)) return new Uint8Array(data.buffer, data.byteOffset, data.byteLength);
  return new Uint8Array(0);
}

export function sendBinary(ws, bytes) {
  try {
    if (ws.readyState === 1) {
      ws.send(bytes);
      return true;
    }
  } catch {
    /* socket already gone */
  }
  return false;
}

export function safeClose(ws, code = 1000, reason = '') {
  try {
    if (ws.readyState === 0 || ws.readyState === 1) ws.close(code, reason);
  } catch {
    /* ignore */
  }
}

/* ------------------------------------------------------------------ */
/*                          generic byte queue                        */
/* ------------------------------------------------------------------ */

/**
 * Promise based byte stream fed from WebSocket messages. Protocol parsers use
 * it to consume the stream at their own pace.
 */
export class ByteReader {
  constructor() {
    this.chunks = [];
    this.length = 0;
    this.waiters = [];
    this.sizeWaiters = [];
    this.ended = false;
    this.error = null;
    /** Called after new bytes are appended (used by openTunnel). */
    this.onAvailable = null;
  }

  push(data) {
    const bytes = toBytes(data);
    if (!bytes.length) return;
    this.chunks.push(bytes);
    this.length += bytes.length;
    this._drain();
    this._checkSizeWaiters();
    if (this.onAvailable) {
      try {
        this.onAvailable();
      } catch {
        /* listener errors must not break the stream */
      }
    }
  }

  end(reason) {
    this.ended = true;
    this.error = reason || this.error;
    this._drain();
    this._checkSizeWaiters();
    if (this.onAvailable) {
      try {
        this.onAvailable();
      } catch {
        /* ignore */
      }
    }
  }

  _checkSizeWaiters() {
    if (!this.sizeWaiters.length) return;
    const remaining = [];
    for (const waiter of this.sizeWaiters) {
      if (this.length >= waiter.n || this.ended) waiter.resolve(this.length >= waiter.n);
      else remaining.push(waiter);
    }
    this.sizeWaiters = remaining;
  }

  /** Waits until at least `n` bytes are buffered (without consuming them). */
  waitFor(n, timeoutMs = 1000) {
    if (this.length >= n) return Promise.resolve(true);
    if (this.ended) return Promise.resolve(false);
    return new Promise((resolve) => {
      const waiter = {
        n,
        resolve: (value) => {
          clearTimeout(timer);
          resolve(value);
        },
      };
      const timer = setTimeout(() => {
        const idx = this.sizeWaiters.indexOf(waiter);
        if (idx >= 0) this.sizeWaiters.splice(idx, 1);
        resolve(this.length >= n);
      }, timeoutMs);
      this.sizeWaiters.push(waiter);
    });
  }

  /** Copies (without consuming) the first `n` buffered bytes. */
  peek(n) {
    const out = new Uint8Array(Math.min(n, this.length));
    let off = 0;
    for (const chunk of this.chunks) {
      if (off >= out.length) break;
      const take = Math.min(chunk.length, out.length - off);
      out.set(chunk.subarray(0, take), off);
      off += take;
    }
    return out;
  }

  /** Puts bytes back at the head of the stream (used when peeking). */
  unshift(bytes) {
    if (!bytes || !bytes.length) return;
    const copy = toBytes(bytes);
    this.chunks.unshift(copy);
    this.length += copy.length;
  }

  _drain() {
    while (this.waiters.length) {
      const waiter = this.waiters[0];
      if (this.length >= waiter.n) {
        this.waiters.shift();
        waiter.resolve(this._take(waiter.n));
      } else if (this.ended) {
        this.waiters.shift();
        waiter.reject(new Error(this.error || 'stream ended'));
      } else {
        break;
      }
    }
  }

  _take(n) {
    const out = new Uint8Array(n);
    let off = 0;
    while (off < n) {
      const head = this.chunks[0];
      const need = n - off;
      if (head.length <= need) {
        out.set(head, off);
        off += head.length;
        this.chunks.shift();
      } else {
        out.set(head.subarray(0, need), off);
        this.chunks[0] = head.subarray(need);
        off += need;
      }
    }
    this.length -= n;
    return out;
  }

  /** Resolves with exactly n bytes (or rejects when the stream ends). */
  read(n) {
    if (n === 0) return Promise.resolve(new Uint8Array(0));
    if (this.length >= n) return Promise.resolve(this._take(n));
    if (this.ended) return Promise.reject(new Error(this.error || 'stream ended'));
    return new Promise((resolve, reject) => {
      this.waiters.push({ n, resolve, reject });
    });
  }

  /** Returns whatever is buffered right now (possibly empty). */
  takeAvailable() {
    if (!this.length) return new Uint8Array(0);
    return this._take(this.length);
  }
}

/* ------------------------------------------------------------------ */
/*                              tunnel                                */
/* ------------------------------------------------------------------ */

/**
 * @param {object} opts
 * @param {WebSocket} opts.ws           server side WebSocket (already accepted)
 * @param {{host:string,port:number}} opts.target
 * @param {(info:object, opts?:object)=>any} opts.connectFn  `connect` from cloudflare:sockets
 * @param {object} opts.meta            { env, ctx, settings, user, proto, ip, country, ua, request }
 * @param {Uint8Array} [opts.initialPayload]  bytes received together with the handshake
 * @param {(bytes:Uint8Array)=>void} [opts.onUpstream] hook for protocol level framing
 */
export async function openTunnel({ ws, target, connectFn, meta, inbound, initialPayload, encode }) {
  const { env, settings, user, proto, ip, country, ua, request } = meta;
  const startedAt = nowSec();
  let up = 0;
  let down = 0;
  let flushedUp = 0;
  let flushedDown = 0;
  let closed = false;
  let socket = null;
  let logId = null;
  let flushTimer = null;
  let quotaExceeded = false;
  let countedConnection = false;

  incSessions(user.id);

  if (settings.track_connections) {
    try {
      logId = await logConnectionStart(env, {
        user_id: user.id,
        username: user.name,
        proto,
        ip,
        country,
        host: target.host,
        port: target.port,
        started_at: startedAt,
        ua,
        status: 'open',
      });
    } catch (err) {
      console.warn('log start failed', err?.message);
    }
  }

  const flush = async ({ final = false } = {}) => {
    const dUp = up - flushedUp;
    const dDown = down - flushedDown;
    if (dUp <= 0 && dDown <= 0 && !final) return;
    flushedUp = up;
    flushedDown = down;
    const conns = countedConnection ? 0 : 1;
    countedConnection = true;
    try {
      await addUsage(env, user.id, { up: dUp, down: dDown, ip, country, conns });
    } catch (err) {
      console.warn('usage flush failed', err?.message);
    }
    if (!final) {
      try {
        const state = await fetchQuotaState(env, user.id);
        if (state) {
          const quota = Number(state.quota_bytes) || 0;
          const used = Number(state.used_bytes) || 0;
          if (quota > 0 && used >= quota) {
            quotaExceeded = true;
            close('quota-exceeded');
          }
          if (!Number(state.enabled)) close('disabled');
          if (state.expires_at && Number(state.expires_at) <= nowSec()) close('expired');
        }
      } catch {
        /* quota check is best effort */
      }
    }
  };

  const close = (reason = 'closed') => {
    if (closed) return;
    closed = true;
    if (flushTimer) clearTimeout(flushTimer);
    flushTimer = null;
    decSessions(user.id);
    try {
      if (socket) socket.close();
    } catch {
      /* ignore */
    }
    safeClose(ws, 1000, '');
    // Final accounting runs even after the WS is gone.
    (async () => {
      await flush({ final: true });
      try {
        if (logId) {
          await logConnectionEnd(env, logId, {
            up,
            down,
            duration: nowSec() - startedAt,
            status: quotaExceeded ? 'quota' : reason,
          });
        }
      } catch (err) {
        console.warn('log end failed', err?.message);
      }
    })();
  };

  const scheduleFlush = () => {
    const delay = Math.max(10, Number(settings.usage_flush_seconds) || 45) * 1000;
    flushTimer = setTimeout(async () => {
      if (closed) return;
      await flush();
      if (!closed) scheduleFlush();
    }, delay);
  };

  /* --------------------------- connect --------------------------- */

  try {
    socket = connectFn({ hostname: target.host, port: target.port });
  } catch (err) {
    console.warn('connect failed', err?.message);
    close('connect-failed');
    return;
  }

  const writer = socket.writable.getWriter();
  let writeChain = Promise.resolve();
  let readChain = Promise.resolve();

  // Client -> destination: the inbound reader already holds plaintext
  // (Shadowsocks decrypts inside its own decoder), so nothing is re-encoded here.
  const writeToSocket = (bytes) => {
    writeChain = writeChain
      .then(async () => {
        if (bytes && bytes.length) await writer.write(bytes);
      })
      .catch((err) => {
        console.warn('socket write failed', err?.message);
        close('write-error');
      });
  };

  /* ------------------------- ws -> socket ------------------------ */

  // `inbound` is a ByteReader holding the already de-framed client bytes (it is
  // fed by the proxy dispatcher or by the protocol decoder).
  const pumpInbound = () => {
    if (closed) return;
    const chunk = inbound ? inbound.takeAvailable() : new Uint8Array(0);
    if (chunk.length) {
      up += chunk.length;
      writeToSocket(chunk);
    }
    if (inbound && inbound.ended) close('client-eof');
  };
  if (inbound) {
    inbound.onAvailable = pumpInbound;
    pumpInbound();
  }

  ws.addEventListener('close', () => close('ws-closed'));
  ws.addEventListener('error', () => close('ws-error'));

  /* ------------------------- socket -> ws ------------------------ */

  (async () => {
    let reader;
    try {
      reader = socket.readable.getReader();
    } catch (err) {
      close('read-init-failed');
      return;
    }
    try {
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        if (!value || !value.byteLength) continue;
        down += value.byteLength;
        const out = encode ? await encode(value) : value;
        if (!out || !out.length) continue;
        if (!sendBinary(ws, out)) break;
      }
    } catch (err) {
      // Normal termination when the peer resets the connection.
    } finally {
      try {
        reader.releaseLock();
      } catch {
        /* ignore */
      }
      close('eof');
    }
  })();

  scheduleFlush();

  // Store handles for protocols that need to write something first (SS salt).
  return { writeToSocket, close, startedAt, socket };
}

/** Parses `[1,'domain']`, `[2, ipv4Bytes]`, `[3, ipv6Bytes]` address formats. */
export function parseAddress(bytes, offset) {
  const atyp = bytes[offset];
  const off = offset + 1;
  if (atyp === 1) {
    if (bytes.length < off + 4) return null;
    const ip = `${bytes[off]}.${bytes[off + 1]}.${bytes[off + 2]}.${bytes[off + 3]}`;
    return { host: ip, next: off + 4 };
  }
  if (atyp === 2) {
    if (bytes.length < off + 1) return null;
    const len = bytes[off];
    if (bytes.length < off + 1 + len) return null;
    const host = new TextDecoder().decode(bytes.subarray(off + 1, off + 1 + len));
    return { host, next: off + 1 + len };
  }
  if (atyp === 3) {
    if (bytes.length < off + 16) return null;
    const parts = [];
    for (let i = 0; i < 16; i += 2) parts.push(((bytes[off + i] << 8) | bytes[off + i + 1]).toString(16));
    return { host: parts.join(':'), next: off + 16 };
  }
  return null;
}

export { toBytes };

/**
 * Streams a SOCKS-style address (atyp + address) out of a ByteReader.
 * Used by VLESS and Shadowsocks which share the same address encoding.
 */
export async function readAddress(reader) {
  const atyp = (await reader.read(1))[0];
  if (atyp === 1) {
    const b = await reader.read(4);
    return `${b[0]}.${b[1]}.${b[2]}.${b[3]}`;
  }
  if (atyp === 2) {
    const len = (await reader.read(1))[0];
    const b = await reader.read(len);
    return new TextDecoder().decode(b);
  }
  if (atyp === 3) {
    const b = await reader.read(16);
    const groups = [];
    for (let i = 0; i < 16; i += 2) groups.push(((b[i] << 8) | b[i + 1]).toString(16));
    // Compress the longest run of zero groups into "::"
    let best = { start: -1, len: 0 };
    let run = { start: -1, len: 0 };
    for (let i = 0; i < 8; i++) {
      if (groups[i] === '0') {
        if (run.start === -1) run = { start: i, len: 0 };
        run.len++;
        if (run.len > best.len) best = { ...run };
      } else {
        run = { start: -1, len: 0 };
      }
    }
    if (best.len > 1) {
      const head = groups.slice(0, best.start).join(':');
      const tail = groups.slice(best.start + best.len).join(':');
      return `${head}::${tail}`;
    }
    return groups.join(':');
  }
  throw new Error(`unsupported address type ${atyp}`);
}

/** Reads a big-endian uint16 port. */
export async function readPort(reader) {
  const b = await reader.read(2);
  return (b[0] << 8) | b[1];
}
