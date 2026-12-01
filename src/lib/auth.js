/**
 * Panel authentication.
 *
 * Sessions are stateless signed JWTs kept in an HttpOnly cookie (the D1 API
 * tokens are supported as an alternative for automation). Nothing sensitive is
 * stored client side, and CSRF is blocked by SameSite=Strict plus the origin
 * check performed on every mutating request.
 */

import { signJwt, verifyJwt } from './crypto.js';
import { getAdmin, getJwtSecret, verifyApiToken } from './store.js';
import { getCookie, setCookie } from './utils.js';

export const SESSION_COOKIE = 'cfvp_session';

export function sessionCookieName() {
  return SESSION_COOKIE;
}

export async function createSession(env, admin, settings = {}) {
  const secret = await getJwtSecret(env);
  const hours = Math.min(720, Math.max(1, Number(settings.session_hours) || 12));
  const token = await signJwt(
    { sub: admin.id, usr: admin.username, role: admin.role || 'owner' },
    secret,
    hours * 3600,
  );
  return {
    token,
    maxAge: hours * 3600,
    cookie: setCookie(SESSION_COOKIE, token, { maxAge: hours * 3600, sameSite: 'Strict' }),
  };
}

export function clearSessionCookie() {
  return setCookie(SESSION_COOKIE, '', { maxAge: 0, sameSite: 'Strict' });
}

function bearerToken(request) {
  const header = request.headers.get('authorization') || '';
  if (!header.toLowerCase().startsWith('bearer ')) return null;
  return header.slice(7).trim();
}

/**
 * Resolves the caller.
 * @returns {Promise<{admin:{id:number,username:string,role:string},via:'session'|'token'}|null>}
 */
export async function authenticate(request, env) {
  const apiToken = request.headers.get('x-api-token') || request.headers.get('x-api-key');
  if (apiToken) {
    const row = await verifyApiToken(env, apiToken);
    if (row) return { admin: { id: 0, username: `token:${row.name}`, role: 'api' }, via: 'token' };
  }

  const bearer = bearerToken(request);
  if (bearer && bearer.startsWith('vp_')) {
    const row = await verifyApiToken(env, bearer);
    if (row) return { admin: { id: 0, username: `token:${row.name}`, role: 'api' }, via: 'token' };
  }

  const token = getCookie(request, SESSION_COOKIE) || bearer;
  if (!token) return null;

  let secret;
  try {
    secret = await getJwtSecret(env);
  } catch {
    return null;
  }
  const payload = await verifyJwt(token, secret);
  if (!payload || !payload.sub) return null;
  const admin = await getAdmin(env, payload.sub);
  if (!admin) return null;
  return {
    admin: { id: admin.id, username: admin.username, role: admin.role || 'owner' },
    via: 'session',
  };
}
