/**
 * End-to-end test: talks to a running `wrangler dev` instance over HTTP and
 * really performs VLESS / Trojan / Shadowsocks handshakes through the Worker.
 *
 *   npm run dev            # terminal 1
 *   node tests/e2e.mjs     # terminal 2
 */
import { createServer } from 'node:net';
import { createHash, createHmac, createCipheriv, createDecipheriv, randomBytes, hkdfSync, createECDH } from 'node:crypto';

const BASE = process.env.BASE_URL || 'http://127.0.0.1:8787';
const WS_BASE = BASE.replace('https://', 'wss://').replace('http://', 'ws://');
const ECHO_PORT = 9911;

let cookies = '';
let passed = 0;
let failed = 0;

function check(name, condition, extra = '') {
  if (condition) {
    passed++;
    console.log(`  ✓ ${name}`);
  } else {
    failed++;
    console.log(`  ✗ ${name} ${extra}`);
  }
}

async function call(path, { method = 'GET', body, token, headers = {} } = {}) {
  const res = await fetch(`${BASE}${path}`, {
    method,
    headers: {
      'content-type': 'application/json',
      ...(cookies ? { cookie: cookies } : {}),
      ...(token ? { 'x-api-token': token } : {}),
      ...headers,
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const setCookie = res.headers.get('set-cookie');
  if (setCookie) cookies = setCookie.split(';')[0];
  const text = await res.text();
  let json = null;
  try {
    json = JSON.parse(text);
  } catch {
    json = null;
  }
  return { status: res.status, json, text, headers: res.headers };
}

/* ----------------------------- echo server ---------------------------- */

function startEchoServer() {
  return new Promise((resolve) => {
    const server = createServer((socket) => {
      socket.on('data', (chunk) => socket.write(chunk));
      socket.on('error', () => {});
    });
    server.listen(ECHO_PORT, '127.0.0.1', () => resolve(server));
  });
}

/* ------------------------------- helpers ------------------------------ */

function uuidToBytes(uuid) {
  return Buffer.from(uuid.replace(/-/g, ''), 'hex');
}

function wsSend(ws, bytes) {
  ws.send(bytes);
}

function openWs(path) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(`${WS_BASE}${path}`);
    ws.binaryType = 'arraybuffer';
    const inbox = [];
    const waiters = [];
    const push = (data) => {
      inbox.push(Buffer.from(data));
      while (waiters.length && inbox.length) waiters.shift()(inbox.shift());
    };
    ws.addEventListener('message', (e) => push(e.data));
    ws.addEventListener('error', (e) => reject(new Error('ws error')));
    ws.addEventListener('open', () =>
      resolve({
        ws,
        send: (b) => ws.send(b),
        read: (timeoutMs = 4000) =>
          inbox.length
            ? Promise.resolve(inbox.shift())
            : new Promise((res, rej) => {
                const timer = setTimeout(() => rej(new Error('read timeout')), timeoutMs);
                waiters.push((v) => {
                  clearTimeout(timer);
                  res(v);
                });
              }),
        close: () => ws.close(),
        closed: new Promise((res) => {
          const timer = setTimeout(() => res(false), 6000);
          ws.addEventListener('close', () => {
            clearTimeout(timer);
            res(true);
          });
        }),
      }),
    );
  });
}

function vlessHeader(uuid, host, port) {
  const parts = [Buffer.from([0x00]), uuidToBytes(uuid), Buffer.from([0x00, 0x01, (port >> 8) & 0xff, port & 0xff, 0x01])];
  parts.push(Buffer.from(host.split('.').map(Number)));
  return Buffer.concat(parts);
}

function trojanHeader(password, host, port) {
  const hash = createHash('sha224').update(password).digest('hex');
  return Buffer.concat([
    Buffer.from(hash, 'utf8'),
    Buffer.from('\r\n'),
    Buffer.from([0x01, 0x01]),
    Buffer.from(host.split('.').map(Number)),
    Buffer.from([(port >> 8) & 0xff, port & 0xff]),
    Buffer.from('\r\n'),
  ]);
}

function evpBytesToKey(password, keyLen) {
  let prev = Buffer.alloc(0);
  const chunks = [];
  let total = 0;
  while (total < keyLen) {
    prev = createHash('md5').update(Buffer.concat([prev, Buffer.from(password)])).digest();
    chunks.push(prev);
    total += prev.length;
  }
  return Buffer.concat(chunks).subarray(0, keyLen);
}

function ssSubkey(password, salt, keyLen) {
  const master = evpBytesToKey(password, keyLen);
  return Buffer.from(hkdfSync('sha1', master, salt, Buffer.from('ss-subkey'), keyLen));
}

function nonce(counter) {
  const n = Buffer.alloc(12);
  n.writeUInt32LE(counter >>> 0, 0);
  n.writeUInt32LE(Math.floor(counter / 2 ** 32), 4);
  return n;
}

function ssEncryptStream(password, payload, keyLen) {
  const salt = randomBytes(keyLen);
  const key = ssSubkey(password, salt, keyLen);
  const chunks = [salt];
  let counter = 0;
  const maxChunk = 0x3fff;
  for (let off = 0; off < payload.length; off += maxChunk) {
    const slice = payload.subarray(off, Math.min(off + maxChunk, payload.length));
    const lenBuf = Buffer.from([(slice.length >> 8) & 0xff, slice.length & 0xff]);
    for (const piece of [lenBuf, slice]) {
      const cipher = createCipheriv(`aes-${keyLen * 8}-gcm`, key, nonce(counter++));
      chunks.push(Buffer.concat([cipher.update(piece), cipher.final(), cipher.getAuthTag()]));
    }
  }
  return Buffer.concat(chunks);
}

function ssDecryptStream(password, buffer, keyLen) {
  // server -> client stream: salt || chunks
  const salt = buffer.subarray(0, keyLen);
  const key = ssSubkey(password, salt, keyLen);
  let counter = 0;
  let offset = keyLen;
  const out = [];
  while (offset + 18 <= buffer.length) {
    const dec = (block) => {
      const d = createDecipheriv(`aes-${keyLen * 8}-gcm`, key, nonce(counter++));
      d.setAuthTag(block.subarray(block.length - 16));
      return Buffer.concat([d.update(block.subarray(0, block.length - 16)), d.final()]);
    };
    const len = dec(buffer.subarray(offset, offset + 18)).readUInt16BE(0);
    offset += 18;
    if (offset + len + 16 > buffer.length) break;
    out.push(dec(buffer.subarray(offset, offset + len + 16)));
    offset += len + 16;
  }
  return Buffer.concat(out);
}

/* -------------------------------- tests ------------------------------- */

async function main() {
  const echo = await startEchoServer();
  console.log(`\n▶ testing against ${BASE}\n`);

  console.log('• auth & setup');
  const status = await call('/api/auth/status');
  check('status endpoint', status.status === 200 && status.json.ok);
  if (status.json.needs_setup) {
    const setup = await call('/api/auth/setup', {
      method: 'POST',
      body: { username: 'admin', password: 'test-password-123', panel_title: 'E2E Panel' },
    });
    check('setup creates admin', setup.json?.ok === true, JSON.stringify(setup.json));
    check('setup returns session cookie', Boolean(cookies));
  } else {
    const login = await call('/api/auth/login', {
      method: 'POST',
      body: { username: 'admin', password: 'test-password-123' },
    });
    check('login works', login.json?.ok === true, JSON.stringify(login.json));
  }
  console.log('');

  console.log('• settings');
  const settingsRes = await call('/api/settings');
  check('settings readable', settingsRes.json?.ok === true);
  const saved = await call('/api/settings', {
    method: 'PUT',
    body: {
      block_private_ips: 0,
      server_host: 'vpn.example.com',
      server_port: 443,
      ws_path: '/ws',
      protocols: 'vless,trojan,ss',
      panel_title: 'E2E Panel',
    },
  });
  check('settings writable', saved.json?.ok === true && saved.json.settings.server_host === 'vpn.example.com');

  console.log('\n• users');
  const created = await call('/api/users', {
    method: 'POST',
    body: { name: 'e2e-user', quota_gb: 10, expire_days: 30, protocols: ['vless', 'trojan', 'ss'] },
  });
  const user = created.json?.user;
  check('user created', created.json?.ok === true && Boolean(user?.uuid), JSON.stringify(created.json));
  if (!user) throw new Error('cannot continue without a user');

  check('user has links', Boolean(user.links?.vless && user.links?.trojan && user.links?.ss));
  check('vless uri shape', user.links.vless.startsWith('vless://') && user.links.vless.includes('security=tls'));
  check('trojan uri shape', user.links.trojan.startsWith('trojan://'));

  const list = await call('/api/users?page=1&perPage=10&search=e2e');
  check('user searchable', (list.json?.users?.length || 0) >= 1);

  const detail = await call(`/api/users/${user.id}`);
  check('user detail', detail.json?.user?.id === user.id);
  check('sub token present', typeof user.sub_token === 'string' && user.sub_token.length > 10);

  console.log('\n• subscriptions');
  const subB64 = await call(`/sub/${user.sub_token}`);
  const decoded = Buffer.from(subB64.text, 'base64').toString('utf8');
  check('base64 sub decodes to uris', decoded.includes('vless://') && decoded.includes('trojan://'));
  check('subscription-userinfo header', Boolean(subB64.headers.get('subscription-userinfo')));

  const subClash = await call(`/sub/${user.sub_token}?target=clash`);
  check('clash profile', subClash.text.includes('proxies:') && subClash.text.includes('type: vless'));

  const subSing = await call(`/sub/${user.sub_token}?target=singbox`);
  let singOk = false;
  try {
    const cfg = JSON.parse(subSing.text);
    singOk = cfg.outbounds.some((o) => o.type === 'vless') && cfg.outbounds.some((o) => o.type === 'shadowsocks');
  } catch {}
  check('sing-box profile parses', singOk);

  const qr = await call(`/qr/${user.sub_token}/vless`);
  check('qr svg served', qr.status === 200 && qr.text.startsWith('<svg'));

  console.log('\n• proxy: VLESS over WebSocket');
  {
    const conn = await openWs('/ws');
    wsSend(conn.ws, Buffer.concat([vlessHeader(user.uuid, '127.0.0.1', ECHO_PORT), Buffer.from('hello-vless')]));
    const first = await conn.read();
    check('vless response header', first.length >= 2 && first[0] === 0 && first[1] === 0, first.toString('hex'));
    const second = Buffer.concat([first.subarray(2), await conn.read().catch(() => Buffer.alloc(0))]);
    check('vless echo payload', second.toString().includes('hello-vless'), second.toString());
    conn.close();
  }

  console.log('\n• proxy: Trojan over WebSocket');
  {
    const conn = await openWs('/ws');
    wsSend(conn.ws, Buffer.concat([trojanHeader(user.trojan_password, '127.0.0.1', ECHO_PORT), Buffer.from('hello-trojan')]));
    const got = await conn.read();
    check('trojan echo payload', got.toString().includes('hello-trojan'), got.toString());
    conn.close();
  }

  console.log('\n• proxy: Shadowsocks over WebSocket');
  {
    const keyLen = 32; // aes-256-gcm
    const target = Buffer.concat([
      Buffer.from([0x01]),
      Buffer.from([127, 0, 0, 1]),
      Buffer.from([(ECHO_PORT >> 8) & 0xff, ECHO_PORT & 0xff]),
    ]);
    const payload = Buffer.concat([target, Buffer.from('hello-ss')]);
    const conn = await openWs(`/ws/${user.sub_token}`);
    wsSend(conn.ws, ssEncryptStream(user.ss_password, payload, keyLen));
    const first = await conn.read();
    const plain = ssDecryptStream(user.ss_password, first, keyLen);
    check('ss echo payload', plain.toString().includes('hello-ss'), plain.toString());
    conn.close();
  }

  console.log('\n• abuse protection');
  {
    const conn = await openWs('/ws');
    wsSend(conn.ws, Buffer.concat([vlessHeader(user.uuid, '127.0.0.1', 445), Buffer.from('x')]));
    check('blocked port closes the socket', await conn.closed);
  }
  {
    const conn = await openWs('/ws');
    const bad = '11111111-2222-3333-4444-555555555555';
    wsSend(conn.ws, Buffer.concat([vlessHeader(bad, '127.0.0.1', ECHO_PORT), Buffer.from('x')]));
    check('unknown uuid is rejected', await conn.closed);
  }

  console.log('\n• stats & logs');
  const ov = await call('/api/stats/overview');
  check('overview responds', ov.json?.ok === true && ov.json.overview.total_users >= 1);
  const logs = await call('/api/logs');
  check('logs recorded', logs.json?.ok === true);

  console.log('\n• api token auth');
  const tok = await call('/api/tokens', { method: 'POST', body: { name: 'e2e' } });
  check('token created', Boolean(tok.json?.token));
  if (tok.json?.token) {
    const tokenCall = await fetch(`${BASE}/api/stats/overview`, { headers: { 'x-api-token': tok.json.token } });
    check('token authenticates', tokenCall.status === 200);
  }

  console.log('\n• cleanup');
  const del = await call(`/api/users/${user.id}`, { method: 'DELETE' });
  check('user deleted', del.json?.ok === true);

  echo.close();
  console.log(`\n${failed === 0 ? '✔ all tests passed' : `✘ ${failed} test(s) failed`} — ${passed} passed, ${failed} failed\n`);
  process.exit(failed === 0 ? 0 : 1);
}

main().catch((err) => {
  console.error('fatal', err);
  process.exit(1);
});
