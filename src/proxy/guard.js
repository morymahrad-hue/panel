/**
 * Connection guard: authentication, quota and destination rules.
 *
 * Everything here is intentionally explicit — a proxy that lets anybody tunnel
 * to arbitrary internal addresses is both a security hole and a fast way to get
 * a Cloudflare account banned, so the defaults are strict.
 */

import { rejectReason } from '../lib/store.js';
import { activeSessionCount } from './relay.js';
import { isBlockedDestination, nowSec } from '../lib/utils.js';
import { parseList, parsePortList } from '../lib/settings.js';

/** Verifies that the authenticated user is allowed to open a connection. */
export function authorizeUser(user, settings, now = nowSec()) {
  const reason = rejectReason(user, now);
  if (reason) return { ok: false, reason };
  const maxConns = Number(user.max_conns) || 0;
  if (maxConns > 0 && activeSessionCount(user.id) >= maxConns) {
    return { ok: false, reason: 'connection-limit' };
  }
  return { ok: true, reason: null };
}

/**
 * Destination policy:
 *   - optional host allow-list (`allowed_hosts`)
 *   - blocked ports (`blocked_ports`)
 *   - private / loopback / link-local targets when `block_private_ips` is on
 */
export function checkTarget(host, port, settings) {
  const cleanHost = String(host || '').trim().toLowerCase().replace(/^\[|\]$/g, '');
  const cleanPort = Number(port);
  if (!cleanHost) return { ok: false, reason: 'empty-host' };
  if (!Number.isFinite(cleanPort) || cleanPort <= 0 || cleanPort > 65535) {
    return { ok: false, reason: 'bad-port' };
  }

  const blockedPorts = parsePortList(settings.blocked_ports);
  if (blockedPorts.includes(cleanPort)) return { ok: false, reason: 'blocked-port' };

  if (Number(settings.block_private_ips) && isBlockedDestination(cleanHost)) {
    return { ok: false, reason: 'private-address' };
  }

  const allowList = parseList(settings.allowed_hosts);
  if (allowList.length) {
    const match = allowList.some((entry) => {
      const rule = entry.toLowerCase();
      if (rule.startsWith('*.')) return cleanHost.endsWith(rule.slice(1));
      if (rule.startsWith('.')) return cleanHost === rule.slice(1) || cleanHost.endsWith(rule);
      return cleanHost === rule;
    });
    if (!match) return { ok: false, reason: 'host-not-allowed' };
  }

  return { ok: true, reason: null };
}

/** Short reason codes are surfaced to clients/logs — keep them readable. */
export const REASON_TEXT = {
  'not-found': 'unknown account',
  disabled: 'account disabled',
  expired: 'subscription expired',
  quota: 'traffic limit reached',
  'connection-limit': 'too many concurrent connections',
  'private-address': 'destination blocked (private address)',
  'blocked-port': 'destination blocked (port)',
  'host-not-allowed': 'destination not in allow list',
  'bad-port': 'invalid destination port',
  'empty-host': 'empty destination host',
  'udp-unsupported': 'UDP is not supported by this server',
};

export function rejectText(reason) {
  return `403 ${REASON_TEXT[reason] || reason || 'forbidden'}`;
}
