/**
 * Authentication endpoints: first-run setup, login, logout, session info and
 * password rotation.
 */

import {
  checkLoginRate,
  clearLoginFailures,
  countAdmins,
  createAdmin,
  getAdmin,
  getAdminByUsername,
  registerLoginFailure,
  saveSettings,
  setSetting,
  touchAdminLogin,
  updateAdminPassword,
} from '../lib/store.js';
import { verifyPassword } from '../lib/crypto.js';
import { createSession, clearSessionCookie } from '../lib/auth.js';
import { fail, getClientIp, ok } from '../lib/utils.js';

const MIN_PASSWORD = 8;

export async function apiAuthStatus({ env, principal }) {
  const admins = await countAdmins(env);
  return ok({
    needs_setup: admins === 0,
    authenticated: Boolean(principal?.admin),
    admin: principal?.admin || null,
  });
}

/** Creates the very first administrator. Disabled once an account exists. */
export async function apiSetup({ env, body = {} }) {
  const admins = await countAdmins(env);
  if (admins > 0) return fail('setup already completed', 409);

  const username = String(body.username || 'admin').trim().toLowerCase();
  const password = String(body.password || '');
  if (!/^[a-z0-9._-]{3,32}$/.test(username)) {
    return fail('نام کاربری باید ۳ تا ۳۲ کاراکتر و شامل حروف کوچک/عدد باشد', 422);
  }
  if (password.length < MIN_PASSWORD) {
    return fail(`رمز عبور باید حداقل ${MIN_PASSWORD} کاراکتر باشد`, 422);
  }

  const id = await createAdmin(env, { username, password, role: 'owner' });
  if (body.panel_title) await setSetting(env, 'panel_title', String(body.panel_title).slice(0, 64));
  await saveSettings(env, { setup_completed: 1 });
  const admin = await getAdmin(env, id);
  const session = await createSession(env, admin, {});
  return ok(
    { admin: { id, username, role: 'owner' } },
    { headers: { 'set-cookie': session.cookie } },
  );
}

export async function apiLogin({ request, env, body = {} }) {
  const ip = getClientIp(request);
  const username = String(body.username || '').trim().toLowerCase();
  const password = String(body.password || '');
  if (!username || !password) return fail('نام کاربری و رمز عبور الزامی است', 422);

  const limiter = await checkLoginRate(env, ip).catch(() => ({ blocked: false }));
  if (limiter.blocked) {
    return fail('تلاش‌های ناموفق زیاد است. چند دقیقه دیگر دوباره تلاش کنید.', 429, {
      retry_after: limiter.retryAfter,
    });
  }

  const admin = await getAdminByUsername(env, username);
  const valid = admin ? await verifyPassword(password, admin.password_hash) : false;
  if (!valid) {
    await registerLoginFailure(env, ip).catch(() => {});
    return fail('نام کاربری یا رمز عبور اشتباه است', 401);
  }

  await clearLoginFailures(env, ip).catch(() => {});
  await touchAdminLogin(env, admin.id, ip).catch(() => {});
  const session = await createSession(env, admin, {});
  return ok(
    { admin: { id: admin.id, username: admin.username, role: admin.role } },
    { headers: { 'set-cookie': session.cookie } },
  );
}

export async function apiLogout() {
  return ok({}, { headers: { 'set-cookie': clearSessionCookie() } });
}

export async function apiMe({ request, env, principal }) {
  const admin = principal?.admin;
  if (!admin) return fail('unauthorized', 401);
  let record = null;
  if (admin.id) record = await getAdmin(env, admin.id);
  return ok({
    admin: {
      id: admin.id,
      username: admin.username,
      role: admin.role,
      last_login_at: record?.last_login_at || null,
      last_login_ip: record?.last_login_ip || null,
      created_at: record?.created_at || null,
    },
    via: principal?.via || 'session',
  });
}

export async function apiChangePassword({ env, principal, body = {} }) {
  if (!principal?.admin?.id) return fail('token authentication cannot change passwords', 403);
  const current = String(body.current || '');
  const next = String(body.password || body.next || '');
  if (next.length < MIN_PASSWORD) return fail(`رمز عبور باید حداقل ${MIN_PASSWORD} کاراکتر باشد`, 422);

  const admin = await getAdmin(env, principal.admin.id);
  if (!admin) return fail('admin not found', 404);
  if (!(await verifyPassword(current, admin.password_hash))) return fail('رمز عبور فعلی اشتباه است', 401);

  await updateAdminPassword(env, admin.id, next);
  return ok({ changed: true });
}
