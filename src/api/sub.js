/**
 * Subscription endpoint: `GET /sub/<token>`
 *
 * The response format is chosen by (in order):
 *   1. `?target=base64|plain|clash|singbox|v2ray`
 *   2. the client's User-Agent (Clash, sing-box, v2rayNG, Hiddify…)
 *   3. the panel default (`sub_format_default`)
 *
 * Standard `Subscription-Userinfo` headers are always attached so clients can
 * display remaining traffic and expiry date.
 */

import { getSettings, getUserBySubToken, userStatus } from '../lib/store.js';
import { detectFormat, subscriptionHeaders, subscriptionPayload } from '../lib/links.js';
import { quotaSummary } from '../lib/links.js';
import { json, nowSec } from '../lib/utils.js';

const STATUS_TEXT = {
  disabled: 'this subscription has been disabled',
  expired: 'this subscription has expired',
  depleted: 'traffic limit reached',
};

export async function handleSubscription(request, env, { token, url }) {
  const settings = await getSettings(env);
  if (Number(settings.maintenance)) {
    return new Response('server is under maintenance', { status: 503, headers: { 'content-type': 'text/plain' } });
  }

  const user = await getUserBySubToken(env, token);
  if (!user) return new Response('not found', { status: 404, headers: { 'content-type': 'text/plain' } });

  // JSON view for the user's own info page
  if (url.pathname.endsWith('/info')) {
    const quota = quotaSummary(user);
    return json({
      ok: true,
      name: user.name,
      status: userStatus(user),
      used_bytes: Number(user.used_bytes) || 0,
      quota_bytes: Number(user.quota_bytes) || 0,
      percent: quota.percent,
      expires_at: Number(user.expires_at) || null,
      protocols: String(user.protocols || '').split(',').filter(Boolean),
      now: nowSec(),
    });
  }

  const status = userStatus(user);
  if (status !== 'active') {
    return new Response(STATUS_TEXT[status] || 'subscription unavailable', {
      status: 403,
      headers: {
        'content-type': 'text/plain; charset=utf-8',
        'cache-control': 'no-store',
        ...subscriptionHeaders(user, settings),
      },
    });
  }

  const requested = url.searchParams.get('target') || url.searchParams.get('format');
  const detected = detectFormat(requested, request.headers.get('user-agent') || '');
  const format = detected || detectFormat(settings.sub_format_default, '') || 'base64';
  const payload = subscriptionPayload(settings, user, url, format);

  const headers = new Headers(subscriptionHeaders(user, settings));
  headers.set('content-type', payload.contentType);
  headers.set('profile-update-interval', '12');
  if (url.searchParams.get('download') === '1') {
    headers.set('content-disposition', `attachment; filename="${payload.filename}"`);
  }
  return new Response(payload.body, { status: 200, headers });
}
