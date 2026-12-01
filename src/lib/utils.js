/**
 * Small shared helpers: formatting, parsing, validation and HTTP utilities.
 */

/* ----------------------------- numbers ----------------------------- */

export const GB = 1024 ** 3;
export const MB = 1024 ** 2;

export function clamp(n, min, max) {
  n = Number(n);
  if (!Number.isFinite(n)) return min;
  return Math.min(max, Math.max(min, n));
}

export function toInt(value, fallback = 0) {
  const n = parseInt(value, 10);
  return Number.isFinite(n) ? n : fallback;
}

export function humanBytes(bytes, digits = 2) {
  const n = Number(bytes) || 0;
  if (n <= 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB', 'TB', 'PB'];
  const i = Math.min(units.length - 1, Math.floor(Math.log(n) / Math.log(1024)));
  const v = n / 1024 ** i;
  return `${i === 0 ? v.toFixed(0) : v.toFixed(digits)} ${units[i]}`;
}

/** Parses `10`, `10GB`, `500mb`, `1.5 gb` -> bytes. 0 stays 0 (unlimited). */
export function parseSize(input) {
  if (input === null || input === undefined || input === '') return 0;
  if (typeof input === 'number') return Math.max(0, Math.round(input));
  const s = String(input).trim().toLowerCase().replace(/\s+/g, '');
  const m = /^([\d.]+)\s*(b|kb|mb|gb|tb|kib|mib|gib|tib)?$/.exec(s);
  if (!m) return 0;
  const value = parseFloat(m[1]);
  if (!Number.isFinite(value) || value <= 0) return 0;
  const mult = { b: 1, kb: 1024, mb: MB, gb: GB, tb: 1024 ** 4, kib: 1024, mib: MB, gib: GB, tib: 1024 ** 4 }[m[2] || 'b'];
  return Math.round(value * mult);
}

/* ------------------------------ dates ------------------------------ */

export function nowSec() {
  return Math.floor(Date.now() / 1000);
}

export function nowMs() {
  return Date.now();
}

export function dayKey(ts = Date.now()) {
  return new Date(ts).toISOString().slice(0, 10);
}

export function secondsToDuration(sec) {
  if (!sec || sec <= 0) return '—';
  const d = Math.floor(sec / 86400);
  const h = Math.floor((sec % 86400) / 3600);
  const m = Math.floor((sec % 3600) / 60);
  if (d > 0) return `${d}d ${h}h`;
  if (h > 0) return `${h}h ${m}m`;
  if (m > 0) return `${m}m`;
  return `${sec}s`;
}

/** Accepts `2025-01-31`, `2025-01-31T10:00`, unix seconds, or ISO. */
export function parseDateToSec(input) {
  if (input === null || input === undefined || input === '' || input === 0) return null;
  if (typeof input === 'number') {
    return input > 1e12 ? Math.floor(input / 1000) : Math.floor(input);
  }
  const s = String(input).trim();
  if (/^\d+$/.test(s)) {
    const n = parseInt(s, 10);
    return n > 1e12 ? Math.floor(n / 1000) : n;
  }
  const ts = Date.parse(s.length <= 10 ? `${s}T23:59:59Z` : s);
  return Number.isFinite(ts) ? Math.floor(ts / 1000) : null;
}

/* ------------------------------ strings ---------------------------- */

export function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function truncate(str, max = 60) {
  const s = String(str ?? '');
  return s.length > max ? `${s.slice(0, max - 1)}…` : s;
}

export function slugifyName(name, fallback = 'user') {
  const s = String(name || '')
    .trim()
    .replace(/[\u200c\u200f\u200e]/g, '')
    .replace(/[^\w\u0600-\u06FF\- ]+/g, '')
    .replace(/\s+/g, '-')
    .slice(0, 40);
  return s || fallback;
}

/* -------------------------------- IP ------------------------------- */

export function normalizeIp(ip) {
  if (!ip) return '';
  let s = String(ip).trim();
  if (s.startsWith('::ffff:') && s.includes('.')) s = s.slice(7);
  return s;
}

export function isIPv4(str) {
  const parts = String(str).split('.');
  if (parts.length !== 4) return false;
  return parts.every((p) => /^\d{1,3}$/.test(p) && Number(p) <= 255);
}

export function isIPv6(str) {
  const s = String(str);
  if (!s.includes(':')) return false;
  if (s.includes('::' ) && s.indexOf('::') !== s.lastIndexOf('::')) return false;
  return /^[0-9a-fA-F:.]+$/.test(s) && s.length <= 45;
}

const PRIVATE_V4 = [
  [/^0\./, 'this-network'],
  [/^10\./, 'private'],
  [/^100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\./, 'cgnat'],
  [/^127\./, 'loopback'],
  [/^169\.254\./, 'link-local'],
  [/^172\.(1[6-9]|2\d|3[01])\./, 'private'],
  [/^192\.0\.0\./, 'ietf'],
  [/^192\.168\./, 'private'],
  [/^198\.1[89]\./, 'benchmark'],
  [/^2(2[4-9]|3\d)\./, 'multicast'],
  [/^255\./, 'broadcast'],
];

const PRIVATE_V6 = [
  [/^::1$/, 'loopback'],
  [/^::$/, 'unspecified'],
  [/^f[cd]/i, 'unique-local'],
  [/^fe[89ab]/i, 'link-local'],
  [/^ff/i, 'multicast'],
  [/^::ffff:/i, 'mapped'],
  [/^100::/i, 'discard'],
];

/**
 * Blocks destinations that would turn the relay into a port-scanner of the
 * Cloudflare network / private space (SSRF protection, required by the CF
 * acceptable use policy).
 */
export function isBlockedDestination(host) {
  const h = normalizeIp(String(host || '').toLowerCase());
  if (!h) return true;
  if (h === 'localhost' || h.endsWith('.localhost') || h.endsWith('.internal') || h.endsWith('.local')) return true;
  if (isIPv4(h)) {
    for (const [re] of PRIVATE_V4) if (re.test(h)) return true;
    return false;
  }
  if (isIPv6(h)) {
    for (const [re] of PRIVATE_V6) if (re.test(h)) return true;
    return false;
  }
  return false;
}

/* ------------------------------- HTTP ------------------------------ */

export function json(data, init = {}) {
  const headers = new Headers(init.headers || {});
  headers.set('content-type', 'application/json; charset=utf-8');
  headers.set('cache-control', 'no-store');
  return new Response(JSON.stringify(data), { ...init, headers });
}

export function ok(data = {}, init = {}) {
  return json({ ok: true, ...data }, init);
}

export function fail(message, status = 400, extra = {}) {
  return json({ ok: false, error: message, ...extra }, { status });
}

export function text(body, status = 200, contentType = 'text/plain; charset=utf-8') {
  return new Response(body, {
    status,
    headers: { 'content-type': contentType, 'cache-control': 'no-store' },
  });
}

export function redirect(location, status = 302) {
  return new Response(null, { status, headers: { location } });
}

export function getClientIp(request) {
  return normalizeIp(
    request.headers.get('cf-connecting-ip') ||
      request.headers.get('x-real-ip') ||
      (request.headers.get('x-forwarded-for') || '').split(',')[0] ||
      '',
  );
}

export function getCookie(request, name) {
  const cookie = request.headers.get('cookie') || '';
  for (const part of cookie.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    if (part.slice(0, idx).trim() === name) return decodeURIComponent(part.slice(idx + 1).trim());
  }
  return null;
}

export function setCookie(name, value, opts = {}) {
  const parts = [`${name}=${encodeURIComponent(value)}`];
  parts.push(`Path=${opts.path || '/'}`);
  if (opts.maxAge !== undefined) parts.push(`Max-Age=${opts.maxAge}`);
  if (opts.httpOnly !== false) parts.push('HttpOnly');
  parts.push(`SameSite=${opts.sameSite || 'Lax'}`);
  if (opts.secure !== false) parts.push('Secure');
  return parts.join('; ');
}

export async function readJson(request, limit = 256 * 1024) {
  const len = Number(request.headers.get('content-length') || 0);
  if (len > limit) throw new Error('payload too large');
  const raw = await request.text();
  if (raw.length > limit) throw new Error('payload too large');
  if (!raw) return {};
  try {
    return JSON.parse(raw);
  } catch {
    throw new Error('invalid JSON body');
  }
}

/** Same-origin check used as CSRF protection for state changing requests. */
export function isSameOrigin(request, url) {
  const origin = request.headers.get('origin');
  if (!origin) {
    const referer = request.headers.get('referer');
    if (!referer) return true; // non browser clients (curl / API token)
    try {
      return new URL(referer).host === url.host;
    } catch {
      return false;
    }
  }
  try {
    const o = new URL(origin);
    return o.host === url.host;
  } catch {
    return false;
  }
}

/* ------------------------------ misc ------------------------------- */

export function chunkArray(arr, size) {
  const out = [];
  for (let i = 0; i < arr.length; i += size) out.push(arr.slice(i, i + size));
  return out;
}

export function safeJsonParse(str, fallback = null) {
  try {
    return JSON.parse(str);
  } catch {
    return fallback;
  }
}

export function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

export function pick(obj, keys) {
  const out = {};
  for (const k of keys) if (obj[k] !== undefined) out[k] = obj[k];
  return out;
}

/** Country flag emoji from an ISO country code (Cloudflare `request.cf.country`). */
export function countryFlag(code) {
  if (!code || code.length !== 2) return '🌐';
  const A = 0x1f1e6;
  return String.fromCodePoint(A + code.toUpperCase().charCodeAt(0) - 65, A + code.toUpperCase().charCodeAt(1) - 65);
}
