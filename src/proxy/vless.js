/**
 * VLESS over WebSocket (the protocol used by v2rayN / v2rayNG / Hiddify /
 * Streisand / Shadowrocket when they connect to a Workers endpoint).
 *
 * Request (client → server):
 *   ver(1)=0  uuid(16)  optLen(1)  opt(optLen)  cmd(1)  port(2 BE)  atyp(1)  addr  payload…
 * Response (server → client):
 *   ver(1)=0  optLen(1)=0  [payload…]
 *
 * Only `cmd = 1` (TCP) is supported: Workers have no inbound UDP sockets, so a
 * UDP request is answered with a clean protocol error.
 */

import { openTunnel, safeClose, sendBinary, readAddress } from './relay.js';
import { uuidBytesToString } from '../lib/crypto.js';
import { getUserByUuid } from '../lib/store.js';
import { authorizeUser, checkTarget, rejectText } from './guard.js';

export const PROTO = 'vless';

/** Builds the standard VLESS response header. */
export function vlessResponse(version = 0) {
  return new Uint8Array([version, 0]);
}

export async function handleVless({ ws, reader, env, settings, connectFn, meta }) {
  let head;
  try {
    head = await reader.read(18);
  } catch {
    return safeClose(ws, 1002, 'invalid handshake');
  }

  const version = head[0];
  if (version !== 0) return safeClose(ws, 1002, 'unsupported vless version');

  const uuid = uuidBytesToString(head.subarray(1, 17));
  const optLen = head[17];
  if (optLen) {
    try {
      await reader.read(optLen);
    } catch {
      return safeClose(ws, 1002, 'truncated options');
    }
  }

  let cmd;
  let port;
  let host;
  try {
    const cmdPort = await reader.read(3);
    cmd = cmdPort[0];
    port = (cmdPort[1] << 8) | cmdPort[2];
    host = await readAddress(reader);
  } catch {
    return safeClose(ws, 1002, 'truncated request');
  }

  if (cmd !== 1) {
    // UDP / mux commands cannot be served from the edge.
    sendBinary(ws, vlessResponse());
    return safeClose(ws, 1003, 'udponly-unsupported');
  }

  const user = await getUserByUuid(env, uuid);
  if (!user) {
    console.log('vless: unknown uuid', uuid);
    return safeClose(ws, 1008, 'unknown-account');
  }

  const auth = authorizeUser(user, settings);
  if (!auth.ok) return safeClose(ws, 1008, rejectText(auth.reason));

  const target = checkTarget(host, port, settings);
  if (!target.ok) {
    console.warn(`vless: target rejected (${target.reason}) ${host}:${port} user=${user.name}`);
    sendBinary(ws, vlessResponse());
    return safeClose(ws, 1008, rejectText(target.reason));
  }

  sendBinary(ws, vlessResponse());

  await openTunnel({
    ws,
    target: { host, port },
    connectFn,
    inbound: reader,
    meta: { ...meta, user, proto: PROTO },
  });
}
