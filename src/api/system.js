/**
 * Settings, statistics, logs, backups, administrators and API tokens.
 */

import {
  cleanup,
  clearLogs,
  countAdmins,
  createAdmin,
  createApiToken,
  deleteAdmin,
  deleteApiToken,
  exportBackup,
  getSettings,
  importBackup,
  listAdmins,
  listApiTokens,
  listLogs,
  monthlyReset,
  overview,
  saveSettings,
  updateAdminPassword,
} from '../lib/store.js';
import { SETTINGS_SCHEMA, DEFAULT_SETTINGS } from '../lib/settings.js';
import { fail, nowSec, ok } from '../lib/utils.js';
import { serializeEndpoint } from './helpers.js';

/* ----------------------------- settings ---------------------------- */

export async function apiGetSettings({ request, env }) {
  const settings = await getSettings(env, { fresh: true });
  const publicSettings = {};
  for (const key of Object.keys(SETTINGS_SCHEMA)) publicSettings[key] = settings[key] ?? DEFAULT_SETTINGS[key];
  return ok({ settings: publicSettings, endpoint: serializeEndpoint(settings, request) });
}

export async function apiUpdateSettings({ env, body }) {
  if (!body || typeof body !== 'object') return fail('بدنه درخواست نامعتبر است', 422);
  const settings = await saveSettings(env, body);
  const publicSettings = {};
  for (const key of Object.keys(SETTINGS_SCHEMA)) publicSettings[key] = settings[key] ?? DEFAULT_SETTINGS[key];
  return ok({ settings: publicSettings, saved: true });
}

export function apiSettingsSchema() {
  return ok({ schema: SETTINGS_SCHEMA, defaults: DEFAULT_SETTINGS });
}

/* ------------------------------ stats ------------------------------ */

export async function apiOverview({ request, env }) {
  const settings = await getSettings(env);
  const data = await overview(env);
  return ok({ overview: data, endpoint: serializeEndpoint(settings, request) });
}

/* ------------------------------- logs ------------------------------ */

export async function apiLogs({ request, env }) {
  const query = new URL(request.url).searchParams;
  const result = await listLogs(env, {
    page: Math.max(1, parseInt(query.get('page') || '1', 10) || 1),
    perPage: Math.min(100, Math.max(5, parseInt(query.get('perPage') || '25', 10) || 25)),
    userId: query.get('user_id') ? Number(query.get('user_id')) : null,
    proto: query.get('proto') || null,
    search: String(query.get('search') || '').slice(0, 80),
  });
  return ok(result);
}

export async function apiClearLogs({ env }) {
  await clearLogs(env);
  return ok({ cleared: true });
}

/* ----------------------------- system ------------------------------ */

export async function apiSystem({ request, env, ctx }) {
  const settings = await getSettings(env);
  const admins = await countAdmins(env);
  return ok({
    version: '1.0.0',
    runtime: {
      cf_ray: request.headers.get('cf-ray') || null,
      colo: request.cf?.colo || null,
      country: request.cf?.country || null,
      tz: request.cf?.timezone || null,
    },
    capabilities: {
      protocols: ['vless', 'trojan', 'ss'],
      transports: ['ws', 'wss'],
      udp: false,
      wireguard: false,
      openvpn: false,
      tcp_direct: false,
    },
    limits: {
      worker_subrequests: 6,
      free_plan_requests_per_day: 100000,
    },
    admins,
    settings_preview: {
      protocols: settings.protocols,
      ws_path: settings.ws_path,
      server_host: settings.server_host,
    },
    endpoint: serializeEndpoint(settings, request),
    now: nowSec(),
    has_ctx: Boolean(ctx),
  });
}

export async function apiMaintenance({ env, body }) {
  const action = String(body.action || '');
  if (action === 'cleanup') {
    await cleanup(env);
    return ok({ done: 'cleanup' });
  }
  if (action === 'reset-traffic') {
    const result = await monthlyReset(env, { force: true });
    return ok(result);
  }
  return fail('عملیات ناشناخته است', 422);
}

/* ----------------------------- backups ----------------------------- */

export async function apiBackup({ env }) {
  const backup = await exportBackup(env);
  return new Response(JSON.stringify(backup, null, 2), {
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'content-disposition': `attachment; filename="cf-vpn-backup-${new Date().toISOString().slice(0, 10)}.json"`,
      'cache-control': 'no-store',
    },
  });
}

export async function apiRestore({ env, body }) {
  const payload = body?.backup || body;
  if (!payload?.users) return fail('فایل پشتیبان نامعتبر است', 422);
  const result = await importBackup(env, payload, { wipe: Boolean(body.wipe) });
  return ok(result);
}

/* ---------------------------- admins ------------------------------- */

export async function apiListAdmins({ env }) {
  return ok({ admins: await listAdmins(env) });
}

export async function apiCreateAdmin({ env, body }) {
  const username = String(body.username || '').trim().toLowerCase();
  const password = String(body.password || '');
  if (!/^[a-z0-9._-]{3,32}$/.test(username)) return fail('نام کاربری نامعتبر است', 422);
  if (password.length < 8) return fail('رمز عبور حداقل ۸ کاراکتر باشد', 422);
  try {
    const id = await createAdmin(env, { username, password, role: body.role === 'owner' ? 'owner' : 'admin' });
    return ok({ id });
  } catch (err) {
    if (/UNIQUE/i.test(String(err?.message))) return fail('این نام کاربری وجود دارد', 409);
    throw err;
  }
}

export async function apiDeleteAdmin({ env, params, principal }) {
  const id = Number(params.id);
  if (principal?.admin?.id === id) return fail('حساب خودتان را نمی‌توانید حذف کنید', 400);
  if ((await countAdmins(env)) <= 1) return fail('حداقل یک مدیر باید باقی بماند', 400);
  await deleteAdmin(env, id);
  return ok({ deleted: id });
}

export async function apiResetAdminPassword({ env, params, body }) {
  const password = String(body.password || '');
  if (password.length < 8) return fail('رمز عبور حداقل ۸ کاراکتر باشد', 422);
  await updateAdminPassword(env, Number(params.id), password);
  return ok({ updated: Number(params.id) });
}

/* ----------------------------- tokens ------------------------------ */

export async function apiListTokens({ env }) {
  return ok({ tokens: await listApiTokens(env) });
}

export async function apiCreateToken({ env, body }) {
  const name = String(body.name || 'automation').slice(0, 60);
  const token = await createApiToken(env, name);
  return ok({ token, note: 'این توکن فقط یک بار نمایش داده می‌شود' });
}

export async function apiDeleteToken({ env, params }) {
  await deleteApiToken(env, Number(params.id));
  return ok({ deleted: Number(params.id) });
}
