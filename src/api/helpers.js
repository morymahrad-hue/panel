/**
 * Shared helpers for the JSON API layer.
 */

import { humanBytes, nowSec } from '../lib/utils.js';
import { userStatus } from '../lib/store.js';
import { buildUserConfig, buildEndpoint } from '../lib/links.js';

export function baseOrigin(request, settings) {
  if (settings?.sub_custom_domain) {
    const domain = String(settings.sub_custom_domain).trim().replace(/^https?:\/\//, '').replace(/\/+$/, '');
    return `https://${domain}`;
  }
  return new URL(request.url).origin;
}

/** Public JSON shape of a user record. */
export function serializeUser(user, settings, request, { withLinks = false } = {}) {
  if (!user) return null;
  const status = userStatus(user);
  const quota = Number(user.quota_bytes) || 0;
  const used = Number(user.used_bytes) || 0;
  const expiresAt = Number(user.expires_at) || 0;
  const now = nowSec();
  const origin = baseOrigin(request, settings);
  const subUrl = `${origin}/sub/${user.sub_token}`;

  const out = {
    id: user.id,
    name: user.name,
    uuid: user.uuid,
    trojan_password: user.trojan_password,
    ss_password: user.ss_password,
    sub_token: user.sub_token,
    sub_url: subUrl,
    protocols: String(user.protocols || '')
      .split(',')
      .filter(Boolean),
    quota_bytes: quota,
    used_bytes: used,
    up_bytes: Number(user.up_bytes) || 0,
    down_bytes: Number(user.down_bytes) || 0,
    remaining_bytes: quota > 0 ? Math.max(0, quota - used) : -1,
    expires_at: expiresAt,
    days_left: expiresAt ? Math.max(0, Math.ceil((expiresAt - now) / 86400)) : -1,
    enabled: Boolean(Number(user.enabled)),
    max_conns: Number(user.max_conns) || 0,
    note: user.note || '',
    status,
    created_at: Number(user.created_at) || 0,
    updated_at: Number(user.updated_at) || 0,
    last_seen_at: Number(user.last_seen_at) || 0,
    last_ip: user.last_ip || '',
    total_conns: Number(user.total_conns) || 0,
    labels: {
      used: humanBytes(used),
      quota: quota > 0 ? humanBytes(quota) : 'نامحدود',
      remaining: quota > 0 ? humanBytes(Math.max(0, quota - used)) : 'نامحدود',
      percent: quota > 0 ? Math.min(100, Math.round((used / quota) * 100)) : 0,
    },
  };

  if (withLinks) {
    const cfg = buildUserConfig(settings, user, new URL(request.url));
    out.links = cfg.links;
    out.endpoint = cfg.endpoint;
    out.active_protocols = cfg.protocols;
    out.sub_links = {
      base64: `${subUrl}`,
      plain: `${subUrl}?target=plain`,
      clash: `${subUrl}?target=clash`,
      singbox: `${subUrl}?target=singbox`,
      v2ray: `${subUrl}?target=v2ray`,
    };
    out.qr = {
      vless: cfg.links.vless ? `${origin}/qr/${user.sub_token}/vless` : null,
      trojan: cfg.links.trojan ? `${origin}/qr/${user.sub_token}/trojan` : null,
      sub: `${origin}/qr/${user.sub_token}/sub`,
    };
  }

  return out;
}

/** Endpoint information for the dashboard "server" card. */
export function serializeEndpoint(settings, request) {
  const endpoint = buildEndpoint(settings, new URL(request.url));
  return {
    ...endpoint,
    ws_path_full: `wss://${endpoint.host}${endpoint.path}`,
    sub_base: `${baseOrigin(request, settings)}/sub/`,
  };
}

export function pagination(query) {
  const page = Math.max(1, parseInt(query.get('page') || '1', 10) || 1);
  const perPage = Math.min(200, Math.max(5, parseInt(query.get('perPage') || '20', 10) || 20));
  const search = String(query.get('search') || '').slice(0, 80);
  const status = String(query.get('status') || 'all');
  const sort = String(query.get('sort') || 'id');
  return { page, perPage, search, status, sort };
}
