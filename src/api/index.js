/**
 * JSON API router.
 *
 * Every route declares whether it needs an authenticated administrator. Auth
 * accepts either the session cookie / bearer JWT or an `X-API-Token`.
 */

import { authenticate } from '../lib/auth.js';
import { fail, isSameOrigin, readJson } from '../lib/utils.js';
import {
  apiChangePassword,
  apiAuthStatus,
  apiLogin,
  apiLogout,
  apiMe,
  apiSetup,
} from './auth.js';
import {
  apiBulkUsers,
  apiCreateUser,
  apiDeleteUser,
  apiGetUser,
  apiListUsers,
  apiQr,
  apiResetUser,
  apiRotateToken,
  apiUpdateUser,
  apiUserLinks,
  apiUserLogs,
} from './users.js';
import {
  apiBackup,
  apiClearLogs,
  apiCreateAdmin,
  apiCreateToken,
  apiDeleteAdmin,
  apiDeleteToken,
  apiGetSettings,
  apiListAdmins,
  apiListTokens,
  apiLogs,
  apiMaintenance,
  apiOverview,
  apiResetAdminPassword,
  apiRestore,
  apiSettingsSchema,
  apiSystem,
  apiUpdateSettings,
} from './system.js';
import { apiPublicInfo, apiPublicStats, apiPublicUser } from './public.js';

const ROUTES = [
  /* ---------------------------- public --------------------------- */
  { method: 'GET', pattern: /^\/api\/auth\/status$/, handler: apiAuthStatus, public: true },
  { method: 'POST', pattern: /^\/api\/auth\/setup$/, handler: apiSetup, public: true },
  { method: 'POST', pattern: /^\/api\/auth\/login$/, handler: apiLogin, public: true },
  { method: 'POST', pattern: /^\/api\/auth\/logout$/, handler: apiLogout, public: true },
  { method: 'GET', pattern: /^\/api\/public\/info$/, handler: apiPublicInfo, public: true },
  { method: 'GET', pattern: /^\/api\/public\/stats$/, handler: apiPublicStats, public: true },
  { method: 'GET', pattern: /^\/api\/public\/user\/(?<token>[\w-]{6,64})$/, handler: apiPublicUser, public: true },
  { method: 'GET', pattern: /^\/api\/public\/version$/, handler: () => Response.json({ ok: true, version: '1.0.0' }), public: true },

  /* ----------------------------- auth ---------------------------- */
  { method: 'GET', pattern: /^\/api\/auth\/me$/, handler: apiMe },
  { method: 'POST', pattern: /^\/api\/auth\/password$/, handler: apiChangePassword },

  /* ----------------------------- users --------------------------- */
  { method: 'GET', pattern: /^\/api\/users$/, handler: apiListUsers },
  { method: 'POST', pattern: /^\/api\/users$/, handler: apiCreateUser },
  { method: 'POST', pattern: /^\/api\/users\/bulk$/, handler: apiBulkUsers },
  { method: 'GET', pattern: /^\/api\/users\/(?<id>\d+)$/, handler: apiGetUser },
  { method: 'PATCH', pattern: /^\/api\/users\/(?<id>\d+)$/, handler: apiUpdateUser },
  { method: 'PUT', pattern: /^\/api\/users\/(?<id>\d+)$/, handler: apiUpdateUser },
  { method: 'DELETE', pattern: /^\/api\/users\/(?<id>\d+)$/, handler: apiDeleteUser },
  { method: 'POST', pattern: /^\/api\/users\/(?<id>\d+)\/reset$/, handler: apiResetUser },
  { method: 'GET', pattern: /^\/api\/users\/(?<id>\d+)\/links$/, handler: apiUserLinks },
  { method: 'POST', pattern: /^\/api\/users\/(?<id>\d+)\/token$/, handler: apiRotateToken },
  { method: 'GET', pattern: /^\/api\/users\/(?<id>\d+)\/logs$/, handler: apiUserLogs },

  /* ---------------------------- system --------------------------- */
  { method: 'GET', pattern: /^\/api\/system$/, handler: apiSystem },
  { method: 'GET', pattern: /^\/api\/stats\/overview$/, handler: apiOverview },
  { method: 'GET', pattern: /^\/api\/logs$/, handler: apiLogs },
  { method: 'DELETE', pattern: /^\/api\/logs$/, handler: apiClearLogs },
  { method: 'POST', pattern: /^\/api\/maintenance$/, handler: apiMaintenance },

  /* --------------------------- settings -------------------------- */
  { method: 'GET', pattern: /^\/api\/settings$/, handler: apiGetSettings },
  { method: 'PUT', pattern: /^\/api\/settings$/, handler: apiUpdateSettings },
  { method: 'POST', pattern: /^\/api\/settings$/, handler: apiUpdateSettings },
  { method: 'GET', pattern: /^\/api\/settings\/schema$/, handler: apiSettingsSchema },
  { method: 'GET', pattern: /^\/api\/backup$/, handler: apiBackup },
  { method: 'POST', pattern: /^\/api\/backup\/restore$/, handler: apiRestore },

  /* --------------------------- admins ---------------------------- */
  { method: 'GET', pattern: /^\/api\/admins$/, handler: apiListAdmins },
  { method: 'POST', pattern: /^\/api\/admins$/, handler: apiCreateAdmin },
  { method: 'DELETE', pattern: /^\/api\/admins\/(?<id>\d+)$/, handler: apiDeleteAdmin },
  { method: 'POST', pattern: /^\/api\/admins\/(?<id>\d+)\/password$/, handler: apiResetAdminPassword },

  /* ---------------------------- tokens ---------------------------- */
  { method: 'GET', pattern: /^\/api\/tokens$/, handler: apiListTokens },
  { method: 'POST', pattern: /^\/api\/tokens$/, handler: apiCreateToken },
  { method: 'DELETE', pattern: /^\/api\/tokens\/(?<id>\d+)$/, handler: apiDeleteToken },
];

const MUTATING = new Set(['POST', 'PATCH', 'PUT', 'DELETE']);

export async function handleApi(request, env, ctx, settings) {
  const url = new URL(request.url);
  const path = url.pathname.replace(/\/+$/, '') || '/api';
  const method = request.method.toUpperCase();

  let matched = null;
  let params = {};
  let pathExists = false;
  for (const route of ROUTES) {
    const m = route.pattern.exec(path);
    if (!m) continue;
    pathExists = true;
    if (route.method !== method) continue;
    matched = route;
    params = m.groups ? { ...m.groups } : {};
    break;
  }

  if (!matched) {
    return pathExists ? fail('method not allowed', 405) : fail('not found', 404);
  }

  // CSRF: cookie based sessions must come from the same origin.
  if (MUTATING.has(method) && !request.headers.get('x-api-token')) {
    const bearer = request.headers.get('authorization') || '';
    const tokenAuth = bearer.toLowerCase().startsWith('bearer vp_');
    if (!tokenAuth && !isSameOrigin(request, url)) {
      return fail('cross-origin request blocked', 403);
    }
  }

  let principal = null;
  if (!matched.public) {
    principal = await authenticate(request, env);
    if (!principal) return fail('unauthorized', 401);
  } else if (request.headers.get('cookie') || request.headers.get('authorization')) {
    // Public routes still resolve the session (e.g. /api/auth/status reports
    // whether the caller is already logged in) but never require it.
    principal = await authenticate(request, env).catch(() => null);
  }

  let body = {};
  if (MUTATING.has(method)) {
    try {
      body = await readJson(request);
    } catch (err) {
      return fail(err.message || 'invalid body', 400);
    }
  }

  try {
    const response = await matched.handler({
      request,
      env,
      ctx,
      url,
      params,
      body,
      settings,
      principal,
    });
    return response || fail('empty response', 500);
  } catch (err) {
    console.error(`API ${method} ${path} failed:`, err?.stack || err?.message || err);
    if (err?.code === 'NO_DB') return fail('database not configured', 503);
    return fail('internal server error', 500);
  }
}

export { apiQr };
