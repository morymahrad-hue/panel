/**
 * WebSocket proxy dispatcher.
 *
 * A single endpoint serves all three protocols:
 *   /ws            → protocol auto-detection
 *   /ws/vless      → forced VLESS
 *   /ws/trojan     → forced Trojan
 *   /ws/ss         (or /ws/<token>) → Shadowsocks (token also authenticates)
 *
 * The 101 response is returned immediately; the session itself runs in the
 * background because Workers keep WebSocket sessions alive after the response.
 */

import { ByteReader } from './relay.js';
import { handleVless } from './vless.js';
import { handleTrojan } from './trojan.js';
import { handleShadowsocks } from './shadowsocks.js';
import { normalizePath } from '../lib/links.js';
import { getUserByUuid } from '../lib/store.js';
import { uuidBytesToString, base64UrlToBytes } from '../lib/crypto.js';
import { getClientIp } from '../lib/utils.js';

const PROTOCOLS = ['vless', 'trojan', 'ss'];

/** Splits `/ws/<proto or token>` into `{ proto, token }`. */
export function parseProxyPath(pathname, wsPath) {
  const base = normalizePath(wsPath);
  const clean = pathname.replace(/\/+$/, '') || '/';
  let rest = null;
  if (clean === base) return { proto: null, token: null };
  if (clean.startsWith(`${base}/`)) {
    rest = clean.slice(base.length + 1);
  } else if (clean === '/vless' || clean === '/trojan' || clean === '/ss' || clean === '/connect') {
    rest = clean.slice(1);
  } else if (/^\/(vless|trojan|ss)\//.test(clean)) {
    rest = clean.slice(1);
  } else {
    return null; // not a proxy path
  }
  const parts = rest.split('/').filter(Boolean);
  const first = parts[0] || null;
  if (first && PROTOCOLS.includes(first)) {
    return { proto: first, token: parts[1] || null };
  }
  if (first === 'connect') return { proto: null, token: parts[1] || null };
  return { proto: null, token: first };
}

function isWebSocketRequest(request) {
  return (request.headers.get('upgrade') || '').toLowerCase() === 'websocket';
}

/**
 * Decodes the early-data payload that some clients smuggle in the
 * `Sec-WebSocket-Protocol` header (the `ed=2048` feature). Anything that does
 * not look like a non-trivial base64url blob is ignored so a real subprotocol
 * name can never corrupt the stream.
 */
function decodeEarlyData(header) {
  if (!header) return new Uint8Array(0);
  const clean = header.split(',')[0].trim();
  if (!/^[A-Za-z0-9_-]{16,}$/.test(clean)) return new Uint8Array(0);
  try {
    const bytes = base64UrlToBytes(clean);
    return bytes.length >= 12 ? bytes : new Uint8Array(0);
  } catch {
    return new Uint8Array(0);
  }
}

async function detectProtocol(reader, env) {
  // Wait for the first bytes; clients write immediately after the handshake.
  await reader.waitFor(18, 1500);
  const head = reader.peek(Math.min(reader.length, 18));
  if (!head.length) return 'ss';

  if (head[0] === 0 && head.length >= 18) {
    const uuid = uuidBytesToString(head.subarray(1, 17));
    if (await getUserByUuid(env, uuid)) return 'vless';

    // Unknown account but a structurally valid VLESS request: treat it as VLESS
    // so the client receives a clean protocol error instead of hanging.
    await reader.waitFor(24, 150);
    const buf = reader.peek(reader.length);
    const optLen = buf.length > 17 ? buf[17] : 0;
    const cmdIndex = 18 + optLen;
    if (buf.length >= cmdIndex + 4) {
      const cmd = buf[cmdIndex];
      const atyp = buf[cmdIndex + 3];
      if ((cmd === 1 || cmd === 2) && (atyp === 1 || atyp === 2 || atyp === 3)) return 'vless';
    }
  }

  await reader.waitFor(58, 400);
  const full = reader.peek(Math.min(reader.length, 58));
  if (full.length >= 58) {
    const hex = new TextDecoder().decode(full.subarray(0, 56));
    if (/^[0-9a-fA-F]{56}$/.test(hex) && full[56] === 0x0d && full[57] === 0x0a) return 'trojan';
  }

  return 'ss';
}

/**
 * Handles a proxy request. Returns the 101 response (or an HTTP error).
 *
 * @param {object} args
 * @param {Request} args.request
 * @param {object} args.env
 * @param {object} args.ctx
 * @param {object} args.settings
 * @param {Function} args.connectFn  `connect` imported from cloudflare:sockets
 */
export async function handleProxyRequest({ request, env, ctx, settings, connectFn, url }) {
  if (!isWebSocketRequest(request)) {
    return new Response('Expected a WebSocket upgrade request', { status: 426, headers: { upgrade: 'websocket' } });
  }

  if (Number(settings.maintenance)) {
    return new Response('503 service under maintenance', { status: 503 });
  }

  const parsed = parseProxyPath(url.pathname, settings.ws_path);
  if (!parsed) return new Response('Not found', { status: 404 });

  const { proto: forcedProto, token } = parsed === true ? { proto: null, token: null } : parsed;

  const pair = new WebSocketPair();
  const [client, server] = Object.values(pair);
  server.accept();

  const ip = getClientIp(request);
  const country = request.cf?.country || null;
  const ua = request.headers.get('user-agent') || '';
  const earlyData = decodeEarlyData(request.headers.get('sec-websocket-protocol'));

  const run = async () => {
    const reader = new ByteReader();
    server.addEventListener('message', (event) => {
      if (typeof event.data === 'string') {
        reader.push(new TextEncoder().encode(event.data));
      } else {
        reader.push(event.data);
      }
    });
    server.addEventListener('close', () => reader.end('ws-closed'));
    server.addEventListener('error', () => reader.end('ws-error'));

    if (earlyData.length) reader.push(earlyData);

    const meta = { env, ctx, settings, ip, country, ua, request, url };
    const common = { ws: server, reader, env, settings, connectFn, meta, pathToken: token, ctx };

    try {
      let proto = forcedProto;
      if (!proto && token) proto = 'ss';
      if (!proto) proto = await detectProtocol(reader, env);
      if (proto === 'vless') await handleVless(common);
      else if (proto === 'trojan') await handleTrojan(common);
      else await handleShadowsocks(common);
    } catch (err) {
      console.error('proxy session error', err?.stack || err?.message || err);
      try {
        if (server.readyState === 1) server.close(1011, 'internal error');
      } catch {
        /* ignore */
      }
    }
  };

  // Workers keep the WebSocket alive without blocking the response.
  if (ctx?.waitUntil) ctx.waitUntil(run().catch(() => {}));
  else run().catch(() => {});

  return new Response(null, { status: 101, webSocket: client });
}
