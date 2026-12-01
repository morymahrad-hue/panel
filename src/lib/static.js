/**
 * Static asset fallback for the "single file" build.
 *
 * Normally the panel UI is served by the Workers asset layer (the `ASSETS`
 * binding declared in wrangler.toml). That binding does not exist when the
 * Worker is deployed as one pasted file from the Cloudflare dashboard, so
 * `scripts/build-standalone.mjs` inlines every file from ./public into
 * ./embedded.js and this module serves them from memory.
 *
 * In the normal (git / wrangler) build `EMBEDDED_ASSETS` is `null`, every
 * lookup returns `null`, and nothing here is ever used.
 */

import { EMBEDDED_ASSETS } from './embedded.js';

/** Extension -> MIME type. Only the types that actually ship in ./public. */
const MIME = {
  html: 'text/html; charset=utf-8',
  js: 'text/javascript; charset=utf-8',
  mjs: 'text/javascript; charset=utf-8',
  css: 'text/css; charset=utf-8',
  json: 'application/json; charset=utf-8',
  txt: 'text/plain; charset=utf-8',
  svg: 'image/svg+xml',
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  gif: 'image/gif',
  webp: 'image/webp',
  ico: 'image/x-icon',
  woff2: 'font/woff2',
  map: 'application/json; charset=utf-8',
};

function mimeFor(path) {
  const dot = path.lastIndexOf('.');
  if (dot === -1) return 'application/octet-stream';
  return MIME[path.slice(dot + 1).toLowerCase()] || 'application/octet-stream';
}

function normalize(path) {
  let p = String(path || '/');
  const q = p.indexOf('?');
  if (q !== -1) p = p.slice(0, q);
  const h = p.indexOf('#');
  if (h !== -1) p = p.slice(0, h);
  if (!p.startsWith('/')) p = `/${p}`;
  if (p === '/' || p === '') return '/index.html';
  return p;
}

/**
 * Serve a file from the inlined asset map.
 * @returns {Response|null} `null` when the map is empty or the file is missing.
 */
export function serveEmbedded(pathname, { fallback = 'index.html' } = {}) {
  if (!EMBEDDED_ASSETS) return null;

  let key = normalize(pathname);
  let body = EMBEDDED_ASSETS[key];

  if (body === undefined) {
    const fb = `/${String(fallback || 'index.html').replace(/^\/+/, '')}`;
    key = fb;
    body = EMBEDDED_ASSETS[fb];
  }
  if (body === undefined) return null;

  const headers = {
    'content-type': mimeFor(key),
    'cache-control': key.endsWith('.html') ? 'no-cache' : 'public, max-age=600',
    'x-content-type-options': 'nosniff',
  };
  return new Response(body, { headers });
}

/** True when the Worker carries its own copy of the UI. */
export function hasEmbeddedAssets() {
  return Boolean(EMBEDDED_ASSETS);
}
