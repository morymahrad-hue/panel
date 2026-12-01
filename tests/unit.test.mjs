/**
 * Unit tests for the pure building blocks (no network, no D1).
 *   npm test
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';

import { hasEmbeddedAssets, serveEmbedded } from '../src/lib/static.js';
import { crashPage } from '../src/ui/crash.js';
import { formatJalali, toJalali } from '../src/lib/jalali.js';
import {
  sha224Hex,
  md5,
  toHex,
  evpBytesToKey,
  uuidv4,
  uuidStringToBytes,
  uuidBytesToString,
  randomToken,
  hashPassword,
  verifyPassword,
  signJwt,
  verifyJwt,
  utf8ToBase64,
  base64ToBytes,
  bytesToBase64Url,
  base64UrlToBytes,
} from '../src/lib/crypto.js';

import {
  parseSize,
  humanBytes,
  isBlockedDestination,
  parseDateToSec,
  normalizeIp,
  getCookie,
  setCookie,
  isSameOrigin,
  isIPv4,
  isIPv6,
  dayKey,
} from '../src/lib/utils.js';

import {
  buildEndpoint,
  buildUserConfig,
  vlessUri,
  trojanUri,
  clashConfig,
  singboxConfig,
  subscriptionPayload,
  subscriptionHeaders,
  detectFormat,
  normalizePath,
} from '../src/lib/links.js';

import { coerceSetting, normalizeSettingsPatch, enabledProtocols, parsePortList } from '../src/lib/settings.js';
import { parseProxyPath } from '../src/proxy/index.js';
import { ByteReader } from '../src/proxy/relay.js';
import { readAddress } from '../src/proxy/relay.js';
import { checkTarget, authorizeUser } from '../src/proxy/guard.js';
import { qrSvg } from '../src/lib/qr.js';
import { userStatus, rejectReason } from '../src/lib/store.js';

/* --------------------------------- crypto -------------------------------- */

test('sha224 matches node crypto', () => {
  for (const sample of ['', 'abc', 'password', 'سلام', 'x'.repeat(500)]) {
    assert.equal(sha224Hex(sample), createHash('sha224').update(sample).digest('hex'));
  }
});

test('md5 matches node crypto', () => {
  for (const sample of ['', 'abc', 'شبکه', 'y'.repeat(300)]) {
    assert.equal(toHex(md5(new TextEncoder().encode(sample))), createHash('md5').update(sample).digest('hex'));
  }
});

test('EVP_BytesToKey produces the documented ss key', () => {
  const key = evpBytesToKey('test-password', 32);
  assert.equal(key.length, 32);
  assert.equal(toHex(key), 'dfb450efddbb5387197c84460623675b69f2cebcd8ef520a3dfddef7c3d540b2');
});

test('uuid helpers round-trip', () => {
  const uuid = uuidv4();
  assert.match(uuid, /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
  assert.equal(uuidBytesToString(uuidStringToBytes(uuid)), uuid);
  assert.equal(uuidStringToBytes('nope'), null);
});

test('random tokens are unique and url safe', () => {
  const tokens = new Set(Array.from({ length: 200 }, () => randomToken(20)));
  assert.equal(tokens.size, 200);
  for (const t of tokens) assert.match(t, /^[A-Za-z0-9]{20}$/);
});

test('password hashing verifies only the right password', async () => {
  const hash = await hashPassword('super-secret');
  assert.match(hash, /^pbkdf2\$sha256\$100000\$/);
  assert.equal(await verifyPassword('super-secret', hash), true);
  assert.equal(await verifyPassword('super-secret2', hash), false);
  assert.equal(await verifyPassword('x', 'garbage'), false);
});

test('jwt sign/verify + expiry', async () => {
  const token = await signJwt({ sub: 7 }, 'secret', 60);
  const payload = await verifyJwt(token, 'secret');
  assert.equal(payload.sub, 7);
  assert.equal(await verifyJwt(token, 'other'), null);
  const expired = await signJwt({ sub: 7 }, 'secret', -10);
  assert.equal(await verifyJwt(expired, 'secret'), null);
});

test('base64 helpers', () => {
  const encoded = utf8ToBase64('hello سلام');
  assert.equal(Buffer.from(encoded, 'base64').toString('utf8'), 'hello سلام');
  const url = bytesToBase64Url(new Uint8Array([1, 2, 3, 250]));
  assert.deepEqual(Array.from(base64UrlToBytes(url)), [1, 2, 3, 250]);
  assert.equal(base64ToBytes(encoded).length > 0, true);
});

/* ---------------------------------- utils -------------------------------- */

test('humanBytes formats sensibly', () => {
  assert.equal(humanBytes(0), '0 B');
  assert.equal(humanBytes(1024), '1.00 KB');
  assert.equal(humanBytes(1024 ** 3 * 1.5), '1.50 GB');
});

test('parseSize understands units', () => {
  assert.equal(parseSize('1GB'), 1024 ** 3);
  assert.equal(parseSize('1.5 gb'), Math.round(1.5 * 1024 ** 3));
  assert.equal(parseSize('500mb'), 500 * 1024 ** 2);
  assert.equal(parseSize('0'), 0);
  assert.equal(parseSize('abc'), 0);
});

test('private / reserved destinations are blocked', () => {
  for (const host of ['127.0.0.1', '10.1.2.3', '192.168.1.1', '172.16.0.1', '169.254.1.1', '::1', 'fd00::1', 'localhost', 'a.local']) {
    assert.equal(isBlockedDestination(host), true, host);
  }
  for (const host of ['1.1.1.1', '8.8.8.8', 'example.com', '2606:4700::1111']) {
    assert.equal(isBlockedDestination(host), false, host);
  }
});

test('ip helpers', () => {
  assert.equal(isIPv4('1.2.3.4'), true);
  assert.equal(isIPv4('1.2.3.256'), false);
  assert.equal(isIPv6('2001:db8::1'), true);
  assert.equal(normalizeIp('::ffff:1.2.3.4'), '1.2.3.4');
});

test('date parsing', () => {
  assert.equal(parseDateToSec('2025-01-01'), Math.floor(Date.parse('2025-01-01T23:59:59Z') / 1000));
  assert.equal(parseDateToSec(1700000000), 1700000000);
  assert.equal(parseDateToSec(''), null);
  assert.match(dayKey(), /^\d{4}-\d{2}-\d{2}$/);
});

test('cookie helpers', () => {
  const header = setCookie('a', 'b c', { maxAge: 60 });
  assert.match(header, /^a=b%20c; Path=\/; Max-Age=60; HttpOnly; SameSite=Lax; Secure$/);
  const request = new Request('https://x.dev/', { headers: { cookie: 'foo=1; a=b%20c' } });
  assert.equal(getCookie(request, 'a'), 'b c');
  assert.equal(getCookie(request, 'foo'), '1');
  assert.equal(getCookie(request, 'missing'), null);
});

test('origin check blocks cross-site mutations', () => {
  const url = new URL('https://panel.dev/api/users');
  const same = new Request(url, { headers: { origin: 'https://panel.dev' } });
  const cross = new Request(url, { headers: { origin: 'https://evil.dev' } });
  assert.equal(isSameOrigin(same, url), true);
  assert.equal(isSameOrigin(cross, url), false);
});

/* --------------------------------- settings ------------------------------ */

test('settings coercion clamps values', () => {
  assert.equal(coerceSetting('server_port', '99999'), 65535);
  assert.equal(coerceSetting('server_port', 'abc'), undefined);
  assert.equal(coerceSetting('block_private_ips', 'true'), 1);
  assert.equal(coerceSetting('theme', 'purple'), undefined);
  assert.equal(coerceSetting('theme', 'light'), 'light');
  assert.equal(coerceSetting('unknown_key', 1), undefined);
});

test('normalizeSettingsPatch keeps only valid keys', () => {
  const patch = normalizeSettingsPatch({ server_port: 8443, bogus: 1, block_private_ips: true, theme: 'nope' });
  assert.deepEqual(patch, { server_port: 8443, block_private_ips: 1 });
});

test('protocol + port parsing', () => {
  assert.deepEqual(enabledProtocols({ protocols: 'vless, trojan , ss' }), ['vless', 'trojan', 'ss']);
  assert.deepEqual(enabledProtocols({ protocols: 'vless,weird' }), ['vless']);
  assert.deepEqual(parsePortList('25, 445 ,70000'), [25, 445]);
});

/* ---------------------------------- links -------------------------------- */

const SETTINGS = {
  server_host: 'vpn.example.com',
  server_port: 443,
  sni: '',
  ws_path: '/ws',
  protocols: 'vless,trojan,ss',
  ss_method: 'aes-256-gcm',
  alpn: 'h2,http/1.1',
  fingerprint: 'chrome',
  early_data: 0,
  remark_template: '{name}-{proto}',
  preferred_ips: '',
  use_preferred_ip: 0,
};

const USER = {
  id: 1,
  name: 'ali',
  uuid: '0f1e2d3c-4b5a-6978-8a9b-0c1d2e3f4a5b',
  trojan_password: 'pass123',
  ss_password: 'sspass',
  sub_token: 'tok123456789',
  protocols: 'vless,trojan,ss',
  quota_bytes: 10 * 1024 ** 3,
  used_bytes: 1024 ** 3,
  up_bytes: 512 * 1024 ** 2,
  down_bytes: 512 * 1024 ** 2,
};

test('normalizePath', () => {
  assert.equal(normalizePath('ws'), '/ws');
  assert.equal(normalizePath('/ws/'), '/ws');
  assert.equal(normalizePath(''), '/ws');
});

test('endpoint resolution uses settings then request host', () => {
  const fromSettings = buildEndpoint(SETTINGS, new URL('https://worker.dev/ws'));
  assert.equal(fromSettings.host, 'vpn.example.com');
  const auto = buildEndpoint({ ...SETTINGS, server_host: '' }, new URL('https://worker.dev/ws'));
  assert.equal(auto.host, 'worker.dev');
  assert.equal(auto.port, 443);
});

test('preferred IP replaces the dial address but keeps SNI', () => {
  const endpoint = buildEndpoint(
    { ...SETTINGS, use_preferred_ip: 1, preferred_ips: '104.16.0.1\n104.16.0.2' },
    new URL('https://worker.dev/ws'),
  );
  assert.equal(endpoint.address, '104.16.0.1');
  assert.equal(endpoint.sni, 'vpn.example.com');
  assert.equal(endpoint.preferredIps.length, 2);
});

test('vless uri carries every parameter a client needs', () => {
  const endpoint = buildEndpoint(SETTINGS, new URL('https://worker.dev/ws'));
  const uri = vlessUri(USER, endpoint, 'ali-VLESS');
  const parsed = new URL(uri);
  assert.equal(parsed.protocol, 'vless:');
  assert.equal(parsed.username, USER.uuid);
  assert.equal(parsed.hostname, 'vpn.example.com');
  assert.equal(parsed.port, '443');
  assert.equal(parsed.searchParams.get('type'), 'ws');
  assert.equal(parsed.searchParams.get('security'), 'tls');
  assert.equal(parsed.searchParams.get('path'), '/ws');
  assert.equal(parsed.searchParams.get('sni'), 'vpn.example.com');
  assert.equal(parsed.searchParams.get('encryption'), 'none');
  assert.equal(decodeURIComponent(parsed.hash.slice(1)), 'ali-VLESS');
});

test('trojan uri is well formed', () => {
  const endpoint = buildEndpoint(SETTINGS, new URL('https://worker.dev/ws'));
  const uri = trojanUri(USER, endpoint, 'ali-Trojan');
  const parsed = new URL(uri);
  assert.equal(parsed.protocol, 'trojan:');
  assert.equal(decodeURIComponent(parsed.username), 'pass123');
  assert.equal(parsed.searchParams.get('type'), 'ws');
});

test('shadowsocks config uses the token path and manual settings', () => {
  const cfg = buildUserConfig(SETTINGS, USER, new URL('https://worker.dev/ws'));
  assert.equal(cfg.links.ss.path, '/ws/tok123456789');
  assert.equal(cfg.links.ss.method, 'aes-256-gcm');
  assert.equal(cfg.links.ss.password, 'sspass');
  assert.ok(cfg.links.ss.uri.startsWith('ss://'));
});

test('protocol toggles are respected', () => {
  const cfg = buildUserConfig({ ...SETTINGS, protocols: 'vless' }, USER, new URL('https://worker.dev/ws'));
  assert.deepEqual(Object.keys(cfg.links), ['vless']);
  const perUser = buildUserConfig(SETTINGS, { ...USER, protocols: 'trojan' }, new URL('https://worker.dev/ws'));
  assert.deepEqual(Object.keys(perUser.links), ['trojan']);
});

test('clash profile is valid yaml-ish and contains all proxies', () => {
  const yaml = clashConfig(SETTINGS, USER, new URL('https://worker.dev/ws'));
  assert.match(yaml, /^proxies:/m);
  assert.equal((yaml.match(/type: vless/g) || []).length, 1);
  assert.equal((yaml.match(/type: trojan/g) || []).length, 1);
  assert.equal((yaml.match(/type: ss/g) || []).length, 1);
  assert.match(yaml, /path: "\/ws\/tok123456789"/);
  assert.match(yaml, /MATCH,PROXY/);
});

test('sing-box profile is valid json with tls + ws transport', () => {
  const config = JSON.parse(singboxConfig(SETTINGS, USER, new URL('https://worker.dev/ws')));
  const vless = config.outbounds.find((o) => o.type === 'vless');
  assert.equal(vless.transport.type, 'ws');
  assert.equal(vless.tls.server_name, 'vpn.example.com');
  assert.equal(vless.tls.utls.fingerprint, 'chrome');
  assert.ok(config.outbounds.some((o) => o.type === 'shadowsocks'));
  assert.equal(config.route.final, 'PROXY');
});

test('base64 subscription decodes to the uri list', () => {
  const payload = subscriptionPayload(SETTINGS, USER, new URL('https://worker.dev/ws'), 'base64');
  const decoded = Buffer.from(payload.body, 'base64').toString('utf8');
  assert.match(decoded, /^vless:\/\//m);
  assert.match(decoded, /^trojan:\/\//m);
  assert.equal(payload.contentType, 'text/plain; charset=utf-8');
});

test('subscription headers expose quota to clients', () => {
  const headers = subscriptionHeaders(USER, SETTINGS);
  assert.match(headers['subscription-userinfo'], /upload=\d+; download=\d+; total=\d+; expire=\d+/);
  assert.match(headers['profile-title'], /^base64:/);
});

test('format detection by user agent', () => {
  assert.equal(detectFormat(null, 'clash-verge/1.0'), 'clash');
  assert.equal(detectFormat(null, 'sing-box 1.8'), 'singbox');
  assert.equal(detectFormat(null, 'v2rayNG/1.8'), 'base64');
  assert.equal(detectFormat('clash', 'anything'), 'clash');
  assert.equal(detectFormat(null, 'curl/8'), null);
});

/* --------------------------------- proxy --------------------------------- */

test('proxy path parsing', () => {
  assert.deepEqual(parseProxyPath('/ws', '/ws'), { proto: null, token: null });
  assert.deepEqual(parseProxyPath('/ws/', '/ws'), { proto: null, token: null });
  assert.deepEqual(parseProxyPath('/ws/vless', '/ws'), { proto: 'vless', token: null });
  assert.deepEqual(parseProxyPath('/ws/abc123', '/ws'), { proto: null, token: 'abc123' });
  assert.deepEqual(parseProxyPath('/ws/ss/abc123', '/ws'), { proto: 'ss', token: 'abc123' });
  assert.deepEqual(parseProxyPath('/vless', '/ws'), { proto: 'vless', token: null });
  assert.equal(parseProxyPath('/panel', '/ws'), null);
  assert.equal(parseProxyPath('/assets/app.js', '/ws'), null);
});

test('ByteReader streams bytes correctly', async () => {
  const reader = new ByteReader();
  reader.push(new Uint8Array([1, 2]));
  reader.push(new Uint8Array([3, 4, 5]));
  assert.deepEqual(Array.from(reader.peek(3)), [1, 2, 3]);
  assert.deepEqual(Array.from(await reader.read(3)), [1, 2, 3]);
  const pending = reader.read(2);
  assert.deepEqual(Array.from(await pending), [4, 5]);
  assert.equal(await reader.waitFor(1, 10), false);
  reader.push(new Uint8Array([9]));
  assert.deepEqual(Array.from(reader.takeAvailable()), [9]);
  reader.unshift(new Uint8Array([7]));
  assert.deepEqual(Array.from(await reader.read(1)), [7]);
});

test('ByteReader rejects when the stream ends early', async () => {
  const reader = new ByteReader();
  const pending = reader.read(4);
  reader.end('closed');
  await assert.rejects(pending, /closed/);
});

test('address parser handles ipv4, domain and ipv6', async () => {
  const ipv4 = new ByteReader();
  ipv4.push(new Uint8Array([1, 93, 184, 216, 34]));
  assert.equal(await readAddress(ipv4), '93.184.216.34');

  const domain = new ByteReader();
  domain.push(new Uint8Array([2, 11, ...new TextEncoder().encode('example.com')]));
  assert.equal(await readAddress(domain), 'example.com');

  const ipv6 = new ByteReader();
  ipv6.push(new Uint8Array([3, ...[...Array(15)].map(() => 0), 1]));
  assert.equal(await readAddress(ipv6), '::1');
});

test('destination guard blocks private targets and ports', () => {
  const settings = { block_private_ips: 1, blocked_ports: '25,445', allowed_hosts: '' };
  assert.equal(checkTarget('1.1.1.1', 443, settings).ok, true);
  assert.equal(checkTarget('127.0.0.1', 443, settings).reason, 'private-address');
  assert.equal(checkTarget('1.1.1.1', 445, settings).reason, 'blocked-port');
  assert.equal(checkTarget('', 443, settings).ok, false);
  assert.equal(checkTarget('example.com', 0, settings).reason, 'bad-port');
});

test('allow list restricts destinations', () => {
  const settings = { block_private_ips: 0, blocked_ports: '', allowed_hosts: '*.example.com\ngithub.com' };
  assert.equal(checkTarget('api.example.com', 443, settings).ok, true);
  assert.equal(checkTarget('github.com', 443, settings).ok, true);
  assert.equal(checkTarget('evil.dev', 443, settings).reason, 'host-not-allowed');
});

test('user lifecycle helpers', () => {
  const now = Math.floor(Date.now() / 1000);
  const base = { enabled: 1, expires_at: null, quota_bytes: 0, used_bytes: 0 };
  assert.equal(userStatus(base, now), 'active');
  assert.equal(userStatus({ ...base, enabled: 0 }, now), 'disabled');
  assert.equal(userStatus({ ...base, expires_at: now - 1 }, now), 'expired');
  assert.equal(userStatus({ ...base, quota_bytes: 10, used_bytes: 10 }, now), 'depleted');
  assert.equal(rejectReason({ ...base, enabled: 0 }, now), 'disabled');
  assert.equal(rejectReason(base, now), null);
});

test('authorizeUser enforces max connections', () => {
  const user = { id: 999, enabled: 1, expires_at: null, quota_bytes: 0, used_bytes: 0, max_conns: 0 };
  assert.equal(authorizeUser(user, {}).ok, true);
  assert.equal(authorizeUser({ ...user, max_conns: 1 }, {}).ok, true); // no live session yet
});

/* ----------------------------------- qr ---------------------------------- */

test('qr svg renders a square matrix', () => {
  const svg = qrSvg('vless://test@example.com:443?type=ws#x');
  assert.match(svg, /^<svg[^>]+width="\d+" height="\d+"/);
  const width = Number(/width="(\d+)"/.exec(svg)[1]);
  const height = Number(/height="(\d+)"/.exec(svg)[1]);
  assert.equal(width, height);
  assert.match(svg, /<path d="M/);
});

/* --------------------------- embedded static ----------------------------- */

test('embedded asset fallback is inert in the normal build', () => {
  // In the git/wrangler build EMBEDDED_ASSETS is null, so the Worker keeps
  // using the ASSETS binding and this helper must answer null for every path.
  assert.equal(hasEmbeddedAssets(), false);
  assert.equal(serveEmbedded('/panel.html'), null);
  assert.equal(serveEmbedded('/assets/app.js'), null);
  assert.equal(serveEmbedded('/'), null);
});

/* --------------------------------- crash --------------------------------- */

test('crash page names the error and escapes html', () => {
  const html = crashPage({
    error: new Error('binding <DB> missing & gone'),
    path: '/',
    database: false,
    assets: true,
    verbose: true,
  });
  assert.match(html, /^<!doctype html>/i);
  assert.match(html, /\/dir="rtl"|dir="rtl"/);
  assert.match(html, /binding &lt;DB&gt; missing &amp; gone/); // escaped, not raw
  assert.match(html, /DB/);
  assert.match(html, /❌/, 'missing database is flagged');
});

test('crash page hides the stack once an admin exists', () => {
  const withStack = crashPage({ error: new Error('x'), path: '/', database: true, assets: true, verbose: true });
  const without = crashPage({ error: new Error('x'), path: '/', database: true, assets: true, verbose: false });
  assert.ok(without.length < withStack.length);
  assert.doesNotMatch(without, /مسیر خطا/);
});

/* -------------------------------- jalali --------------------------------- */

test('jalali conversion matches known Nowruz dates', () => {
  const iso = (y, m, d) => {
    const r = toJalali(y, m, d);
    return `${r.jy}-${String(r.jm).padStart(2, '0')}-${String(r.jd).padStart(2, '0')}`;
  };
  assert.equal(iso(2024, 3, 20), '1403-01-01'); // Nowruz 1403
  assert.equal(iso(2025, 3, 20), '1403-12-30'); // 1403 is a leap year
  assert.equal(iso(2025, 3, 21), '1404-01-01'); // Nowruz 1404
  assert.equal(iso(2026, 3, 21), '1405-01-01'); // Nowruz 1405
});

test('jalali formatting is human readable and never throws', () => {
  assert.equal(formatJalali(Date.UTC(2026, 11, 1) / 1000), '10 آذر 1405');
  assert.equal(formatJalali(0), 'نامحدود');
  assert.equal(formatJalali(undefined, '—'), '—');
  assert.equal(formatJalali(Number.NaN, '—'), '—');
});
