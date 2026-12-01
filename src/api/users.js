/**
 * User management endpoints.
 */

import {
  bulkUpdate,
  countUsers,
  createUser,
  dailySeries,
  deleteUser,
  deleteUsers,
  getUser,
  getUserBySubToken,
  listLogs,
  listUsers,
  resetUserTraffic,
  updateUser,
} from '../lib/store.js';
import { buildUserConfig, quotaSummary, uriList } from '../lib/links.js';
import { randomToken } from '../lib/crypto.js';
import { fail, ok, parseSize } from '../lib/utils.js';
import { pagination, serializeUser } from './helpers.js';
import { qrResponse } from '../lib/qr.js';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

function sanitizeUserPatch(body, { creating = false } = {}) {
  const patch = {};
  if (body.name !== undefined) {
    patch.name = String(body.name).trim();
    if (!patch.name && !creating) return { error: 'نام کاربر نمی‌تواند خالی باشد' };
    if (patch.name.length > 60) return { error: 'نام کاربر حداکثر ۶۰ کاراکتر است' };
  }
  if (body.uuid !== undefined && body.uuid !== '') {
    const uuid = String(body.uuid).trim().toLowerCase();
    if (!UUID_RE.test(uuid)) return { error: 'UUID نامعتبر است' };
    patch.uuid = uuid;
  }
  if (body.trojan_password !== undefined && body.trojan_password !== '') {
    patch.trojan_password = String(body.trojan_password).slice(0, 128);
  }
  if (body.ss_password !== undefined && body.ss_password !== '') {
    patch.ss_password = String(body.ss_password).slice(0, 128);
  }
  if (body.protocols !== undefined) {
    const list = Array.isArray(body.protocols) ? body.protocols : String(body.protocols).split(',');
    const clean = list.map((p) => String(p).trim().toLowerCase()).filter((p) => ['vless', 'trojan', 'ss'].includes(p));
    if (!clean.length) return { error: 'حداقل یک پروتکل باید انتخاب شود' };
    patch.protocols = clean;
  }
  if (body.quota_gb !== undefined) {
    const gb = parseFloat(body.quota_gb) || 0;
    patch.quota_bytes = Math.max(0, Math.round(gb * 1024 ** 3));
  } else if (body.quota_bytes !== undefined) {
    patch.quota_bytes = typeof body.quota_bytes === 'string' && /[a-z]/i.test(body.quota_bytes)
      ? parseSize(body.quota_bytes)
      : Math.max(0, parseInt(body.quota_bytes, 10) || 0);
  } else if (body.quota !== undefined) {
    patch.quota_bytes = parseSize(body.quota);
  }
  if (body.expires_at !== undefined) {
    patch.expires_at = body.expires_at === '' || body.expires_at === 0 || body.expires_at === 'never' ? null : body.expires_at;
  }
  if (body.expire_days !== undefined) {
    const days = parseInt(body.expire_days, 10) || 0;
    patch.expires_at = days > 0 ? Math.floor(Date.now() / 1000) + days * 86400 : null;
  }
  if (body.enabled !== undefined) patch.enabled = body.enabled ? 1 : 0;
  if (body.max_conns !== undefined) patch.max_conns = Math.max(0, parseInt(body.max_conns, 10) || 0);
  if (body.note !== undefined) patch.note = String(body.note).slice(0, 500);
  return { patch };
}

export async function apiListUsers({ request, env, settings }) {
  const query = new URL(request.url).searchParams;
  const { page, perPage, search, status, sort } = pagination(query);
  const result = await listUsers(env, { page, perPage, search, status, sort });
  return ok({
    ...result,
    users: result.users.map((u) => serializeUser(u, settings, request)),
  });
}

export async function apiCreateUser({ request, env, settings, body }) {
  const limit = Number(settings.user_limit) || 0;
  if (limit > 0 && (await countUsers(env)) >= limit) {
    return fail(`سقف تعداد کاربران (${limit}) پر شده است`, 409);
  }
  const { patch, error } = sanitizeUserPatch(body, { creating: true });
  if (error) return fail(error, 422);
  try {
    const user = await createUser(env, patch);
    return ok({ user: serializeUser(user, settings, request, { withLinks: true }) });
  } catch (err) {
    if (/UNIQUE/i.test(String(err?.message))) return fail('کاربری با این UUID یا توکن وجود دارد', 409);
    throw err;
  }
}

export async function apiGetUser({ request, env, settings, params }) {
  const user = await getUser(env, Number(params.id));
  if (!user) return fail('کاربر پیدا نشد', 404);
  const series = await dailySeries(env, user.id, 30);
  return ok({
    user: serializeUser(user, settings, request, { withLinks: true }),
    series,
  });
}

export async function apiUpdateUser({ request, env, settings, params, body }) {
  const id = Number(params.id);
  const existing = await getUser(env, id);
  if (!existing) return fail('کاربر پیدا نشد', 404);
  const { patch, error } = sanitizeUserPatch(body);
  if (error) return fail(error, 422);
  try {
    const user = await updateUser(env, id, patch);
    return ok({ user: serializeUser(user, settings, request, { withLinks: true }) });
  } catch (err) {
    if (/UNIQUE/i.test(String(err?.message))) return fail('مقدار تکراری است', 409);
    throw err;
  }
}

export async function apiDeleteUser({ env, params }) {
  const id = Number(params.id);
  const existing = await getUser(env, id);
  if (!existing) return fail('کاربر پیدا نشد', 404);
  await deleteUser(env, id);
  return ok({ deleted: id });
}

export async function apiResetUser({ env, params }) {
  const id = Number(params.id);
  const existing = await getUser(env, id);
  if (!existing) return fail('کاربر پیدا نشد', 404);
  await resetUserTraffic(env, id);
  return ok({ reset: id });
}

export async function apiBulkUsers({ env, body }) {
  const ids = Array.isArray(body.ids) ? body.ids.map(Number).filter(Boolean) : [];
  if (!ids.length) return fail('لیست کاربران خالی است', 422);
  const action = String(body.action || '');
  switch (action) {
    case 'delete':
      await deleteUsers(env, ids);
      return ok({ affected: ids.length, action });
    case 'enable':
      await bulkUpdate(env, ids, { enabled: 1 });
      return ok({ affected: ids.length, action });
    case 'disable':
      await bulkUpdate(env, ids, { enabled: 0 });
      return ok({ affected: ids.length, action });
    case 'reset': {
      for (const id of ids.slice(0, 500)) await resetUserTraffic(env, id);
      return ok({ affected: ids.length, action });
    }
    case 'extend': {
      const days = parseInt(body.days, 10) || 30;
      const users = await Promise.all(ids.map((id) => getUser(env, id)));
      for (const user of users) {
        if (!user) continue;
        const base = Math.max(Number(user.expires_at) || 0, Math.floor(Date.now() / 1000));
        await updateUser(env, user.id, { expires_at: base + days * 86400 });
      }
      return ok({ affected: ids.length, action, days });
    }
    case 'quota': {
      const bytes = parseSize(body.quota);
      await bulkUpdate(env, ids, { quota_bytes: bytes });
      return ok({ affected: ids.length, action, quota_bytes: bytes });
    }
    default:
      return fail('عملیات ناشناخته است', 422);
  }
}

/** Rotates the subscription token (old links stop working immediately). */
export async function apiRotateToken({ request, env, settings, params }) {
  const id = Number(params.id);
  const existing = await getUser(env, id);
  if (!existing) return fail('کاربر پیدا نشد', 404);
  const user = await updateUser(env, id, { sub_token: randomToken(20) });
  return ok({ user: serializeUser(user, settings, request, { withLinks: true }) });
}

export async function apiUserLinks({ request, env, settings, params }) {
  const user = await getUser(env, Number(params.id));
  if (!user) return fail('کاربر پیدا نشد', 404);
  const cfg = buildUserConfig(settings, user, new URL(request.url));
  return ok({
    user: serializeUser(user, settings, request, { withLinks: true }),
    links: cfg.links,
    endpoint: cfg.endpoint,
    active_protocols: cfg.protocols,
    uri_list: uriList(settings, user, new URL(request.url)),
    quota: quotaSummary(user),
  });
}

export async function apiUserLogs({ request, env, params }) {
  const query = new URL(request.url).searchParams;
  const result = await listLogs(env, {
    page: Math.max(1, parseInt(query.get('page') || '1', 10) || 1),
    perPage: 25,
    userId: Number(params.id),
  });
  return ok(result);
}

/** Public QR endpoint used by the panel and the user's own subscription page. */
export function apiQr({ request, env, settings }) {
  const url = new URL(request.url);
  const parts = url.pathname.split('/').filter(Boolean); // ['qr', token, type]
  const token = parts[1];
  const type = (parts[2] || 'sub').toLowerCase();
  return getUserBySubToken(env, token).then((user) => {
    if (!user) return new Response('Not found', { status: 404 });
    const cfg = buildUserConfig(settings, user, url);
    let payload;
    if (type === 'vless') payload = cfg.links.vless;
    else if (type === 'trojan') payload = cfg.links.trojan;
    else payload = `${url.origin}/sub/${token}`;
    if (!payload) return new Response('protocol disabled', { status: 404 });
    return qrResponse(payload, { scale: 8, margin: 2 });
  });
}
