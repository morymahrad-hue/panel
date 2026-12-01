/**
 * CF VPN Panel — Cloudflare Worker entry point.
 *
 * One Worker does everything:
 *   • serves the admin panel + landing page (static assets in ./public)
 *   • exposes the JSON API under /api
 *   • serves subscriptions under /sub/<token>
 *   • IS the VPN gateway: /ws accepts VLESS / Trojan / Shadowsocks over
 *     WebSocket and relays the traffic with `connect()` from cloudflare:sockets
 */

import { connect } from 'cloudflare:sockets';
import { countAdmins, ensureSchema, getSettings, getUserBySubToken, hasDatabase, cleanup, monthlyReset } from './lib/store.js';
import { handleApi } from './api/index.js';
import { handleSubscription } from './api/sub.js';
import { handleProxyRequest, parseProxyPath } from './proxy/index.js';
import { apiQr } from './api/users.js';
import { json } from './lib/utils.js';
import { setupPage } from './ui/setup.js';
import { serveEmbedded } from './lib/static.js';
import { runDiagnostics } from './lib/diag.js';
import { CRASH_HEADERS, crashPage } from './ui/crash.js';
import { renderAccountPage } from './ui/account.js';

const VERSION = '1.0.0';
/** Replaced with the real build id by scripts/build-standalone.mjs. */
const BUILD_ID = 'dev';

/** Security headers applied to every HTML response. */
const HTML_HEADERS = {
  'content-type': 'text/html; charset=utf-8',
  'x-content-type-options': 'nosniff',
  'x-frame-options': 'SAMEORIGIN',
  'referrer-policy': 'same-origin',
  'permissions-policy': 'geolocation=(), microphone=(), camera=()',
  'strict-transport-security': 'max-age=31536000; includeSubDomains',
  'content-security-policy':
    "default-src 'self'; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; script-src 'self' 'unsafe-inline'; connect-src 'self'; frame-ancestors 'self'; base-uri 'self'; form-action 'self'",
};

async function serveAsset(env, request, { fallback = 'index.html' } = {}) {
  const hasBinding = Boolean(env.ASSETS) && typeof env.ASSETS.fetch === 'function';
  try {
    return await serveAssetFrom(env, request, { fallback, hasBinding });
  } catch (err) {
    // A broken assets layer must never take the whole panel down.
    console.error('asset layer failed', err?.message || err);
    const embedded = serveEmbedded(new URL(request.url).pathname, { fallback });
    if (embedded) return embedded;
    return new Response(setupPage({ reason: 'assets' }), { headers: HTML_HEADERS });
  }
}

async function serveAssetFrom(env, request, { fallback, hasBinding }) {
  if (!hasBinding) {
    // Single-file build (pasted from the dashboard): the UI is inside the Worker.
    const embedded = serveEmbedded(new URL(request.url).pathname, { fallback });
    if (embedded) return embedded;
    return new Response(setupPage({ reason: 'assets' }), { headers: HTML_HEADERS });
  }
  const response = await env.ASSETS.fetch(request);
  if (response.status === 404) {
    const url = new URL(request.url);
    url.pathname = fallback.startsWith('/') ? fallback : `/${fallback}`;
    return env.ASSETS.fetch(new Request(url.toString(), request));
  }
  return response;
}

export default {
  /**
   * Nothing may escape this handler: an escaping exception is what Cloudflare
   * turns into the opaque `Error 1101 — Worker threw exception`. Instead we log
   * it and render a page that names the real failure.
   */
  async fetch(request, env, ctx) {
    let path = '/';
    try {
      path = new URL(request.url).pathname;
      return await handleRequest(request, env, ctx);
    } catch (err) {
      console.error(`unhandled error on ${path}`, err?.stack || err?.message || err);
      const verbose = await countAdmins(env)
        .then((n) => n === 0)
        .catch(() => true);
      return new Response(
        crashPage({
          error: err,
          path,
          database: hasDatabase(env),
          assets: Boolean(env?.ASSETS),
          verbose,
        }),
        { status: 500, headers: CRASH_HEADERS },
      );
    }
  },

  /** Cron trigger: keeps the database tidy and resets monthly quotas. */
  async scheduled(event, env, ctx) {
    ctx.waitUntil(
      (async () => {
        try {
          await ensureSchema(env);
          await cleanup(env);
          const reset = await monthlyReset(env);
          if (reset.reset) console.log('monthly traffic reset done');
        } catch (err) {
          console.error('scheduled task failed', err?.message);
        }
      })(),
    );
  },
};

async function handleRequest(request, env, ctx) {
    const url = new URL(request.url);
    const path = url.pathname;

    /* --------------------------- health -------------------------- */
    if (path === '/health' || path === '/api/health') {
      return json({
        ok: true,
        version: VERSION,
        build: BUILD_ID,
        database: hasDatabase(env),
        now: Math.floor(Date.now() / 1000),
      });
    }

    /* ------------------------ diagnostics ------------------------ */
    if (path === '/__diag') {
      return handleDiag(env, url);
    }
    if (path === '/__boom') {
      // Used to prove the crash page works: it throws on purpose.
      if (!(await diagAllowed(env, url))) return diagDenied();
      throw new Error('این یک خطای آزمایشی است (/__boom) — پس صفحه‌ی خطا درست کار می‌کند.');
    }

    /* ----------------------- database check ---------------------- */
    if (!hasDatabase(env)) {
      if (path.startsWith('/api/')) return json({ ok: false, error: 'database_not_configured' }, { status: 503 });
      return new Response(setupPage({ reason: 'database' }), { status: 503, headers: HTML_HEADERS });
    }

    try {
      await ensureSchema(env);
    } catch (err) {
      console.error('schema bootstrap failed', err?.stack || err?.message);
      if (path.startsWith('/api/')) return json({ ok: false, error: 'database_unavailable' }, { status: 503 });
      return new Response(setupPage({ reason: 'error', message: String(err?.message || err) }), {
        status: 500,
        headers: HTML_HEADERS,
      });
    }

    let settings;
    try {
      settings = await getSettings(env);
    } catch (err) {
      console.error('settings load failed', err?.message);
      settings = { ws_path: '/ws', protocols: 'vless,trojan,ss' };
    }

    /* ------------------------ proxy endpoint --------------------- */
    if (parseProxyPath(path, settings.ws_path)) {
      return handleProxyRequest({ request, env, ctx, settings, connectFn: connect, url });
    }

    /* ----------------------------- API --------------------------- */
    if (path.startsWith('/api/')) {
      return handleApi(request, env, ctx, settings);
    }

    /* ------------------------ subscriptions ---------------------- */
    if (path.startsWith('/sub/')) {
      const token = path.slice(5).split('/')[0];
      if (!token) return new Response('not found', { status: 404 });
      return handleSubscription(request, env, { token, url });
    }

    /* --------------------- subscriber self-service --------------- */
    if (path.startsWith('/s/')) {
      const token = path.slice(3).split('/')[0];
      const user = token ? await getUserBySubToken(env, token) : null;
      if (!user) {
        return new Response(notFoundPage(), { status: 404, headers: HTML_HEADERS });
      }
      const headers = new Headers(HTML_HEADERS);
      headers.set('cache-control', 'no-store');
      headers.set('x-robots-tag', 'noindex');
      return new Response(renderAccountPage({ user, settings, url }), { headers });
    }

    /* --------------------------- QR codes ------------------------ */
    if (path.startsWith('/qr/')) {
      const res = await apiQr({ request, env, settings, params: {} });
      if (res instanceof Response) {
        const headers = new Headers(res.headers);
        headers.set('cache-control', 'no-store');
        headers.set('x-robots-tag', 'noindex');
        return new Response(res.body, { status: res.status, headers });
      }
      return res;
    }

    /* ------------------------ static / UI ------------------------ */
    if (path === '/' || path === '') {
      // Landing page is enabled, but a brand new installation has no admin yet:
      // send the first visitor straight to the setup wizard.
      const fresh = await isFreshInstall(env);
      if (fresh) return Response.redirect(`${url.origin}/panel`, 302);
      if (!Number(settings.landing_enabled)) {
        return Response.redirect(`${url.origin}/panel`, 302);
      }
      return serveAsset(env, request, { fallback: 'index.html' });
    }

    if (path === '/panel' || path === '/panel/' || path === '/dashboard') {
      const req = new Request(`${url.origin}/panel.html`, request);
      const res = await serveAsset(env, req, { fallback: 'panel.html' });
      const headers = new Headers(res.headers);
      headers.set('cache-control', 'no-store');
      for (const [key, value] of Object.entries(HTML_HEADERS)) {
        if (!headers.has(key)) headers.set(key, value);
      }
      return new Response(res.body, { status: res.status, headers });
    }

    const asset = await serveAsset(env, request, { fallback: 'index.html' });
    if (asset.status === 404) {
      return new Response(notFoundPage(), { status: 404, headers: HTML_HEADERS });
    }
    return asset;
}

/**
 * Diagnostic routes are open while the panel has no administrator (exactly the
 * moment a new installer needs them) and afterwards only with `?token=<DIAG_TOKEN>`.
 */
async function diagAllowed(env, url) {
  const expected = env?.DIAG_TOKEN;
  if (expected) return url.searchParams.get('token') === expected;
  return (await countAdmins(env).catch(() => 0)) === 0;
}

function diagDenied() {
  return json(
    {
      ok: false,
      error: 'diag_disabled',
      hint: 'این صفحه فقط قبل از ساخت ادمین باز است. برای دسترسی بعد از آن، متغیر DIAG_TOKEN را ست کنید و ?token=... را اضافه کنید.',
    },
    { status: 403 },
  );
}

/** `/__diag` — must work even when the database binding is missing. */
async function handleDiag(env, url) {
  if (!(await diagAllowed(env, url))) return diagDenied();
  const report = await runDiagnostics({ env, assetsBinding: Boolean(env?.ASSETS), connectFn: connect });
  return json(report, { status: report.ok ? 200 : 500 });
}

let freshInstallCache = { value: false, at: 0 };

/** True while the panel has no administrator at all (very first visit). */
async function isFreshInstall(env) {
  if (Date.now() - freshInstallCache.at < 30_000) return freshInstallCache.value;
  const value = (await countAdmins(env).catch(() => 1)) === 0;
  freshInstallCache = { value, at: Date.now() };
  return value;
}

function notFoundPage() {
  return `<!doctype html><html lang="fa" dir="rtl"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>۴۰۴</title>
<style>body{font-family:system-ui;background:#0b1020;color:#e6e9f5;display:grid;place-items:center;height:100vh;margin:0}
a{color:#7aa2ff}</style></head>
<body><div style="text-align:center"><h1>۴۰۴</h1><p>صفحه‌ای که دنبالش بودید پیدا نشد.</p>
<a href="/panel">ورود به پنل</a></div></body></html>`;
}

