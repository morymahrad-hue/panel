/**
 * Public (unauthenticated) endpoints.
 */

import { getPublicInfo, getUserBySubToken, overview } from '../lib/store.js';
import { buildEndpoint, quotaSummary } from '../lib/links.js';
import { fail, humanBytes, ok } from '../lib/utils.js';
import { serializeEndpoint } from './helpers.js';

export async function apiPublicInfo({ request, env, settings }) {
  const info = await getPublicInfo(env);
  return ok({
    ...info,
    endpoint: serializeEndpoint(settings, request),
    version: '1.0.0',
  });
}

export async function apiPublicStats({ env, settings }) {
  if (!Number(settings.public_stats)) return fail('stats are private', 403);
  const data = await overview(env);
  return ok({
    users: data.total_users,
    active_users: data.enabled_users,
    total_traffic: humanBytes(data.total_used),
    today_traffic: humanBytes(data.today_up + data.today_down),
  });
}

/** Lets a subscriber check their own remaining quota with the sub token. */
export async function apiPublicUser({ env, settings, params }) {
  const user = await getUserBySubToken(env, params.token);
  if (!user) return fail('not found', 404);
  const quota = quotaSummary(user);
  const endpoint = buildEndpoint(settings, new URL(`https://${settings.server_host || 'example.com'}`));
  return ok({
    name: user.name,
    enabled: Boolean(Number(user.enabled)),
    used_bytes: Number(user.used_bytes),
    quota_bytes: Number(user.quota_bytes),
    remaining: quota.total_label === '∞' ? '∞' : quota.total_label,
    percent: quota.percent,
    expires_at: Number(user.expires_at) || null,
    protocols: String(user.protocols || '').split(',').filter(Boolean),
    host: endpoint.host,
    path: endpoint.path,
  });
}
