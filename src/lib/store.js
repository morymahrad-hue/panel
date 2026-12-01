/**
 * Data access layer on top of Cloudflare D1.
 *
 * Everything the Worker persists goes through this module. The schema is
 * created lazily on the first request (`ensureSchema`), so a fresh deployment
 * works without any manual migration step.
 */

import { SCHEMA_STATEMENTS } from './schema.js';
import { DEFAULT_SETTINGS, SETTINGS_SCHEMA, normalizeSettingsPatch } from './settings.js';
import { randomHex, randomPassword, randomToken, hashPassword, sha224Hex, toHex } from './crypto.js';
import { dayKey, nowSec, parseDateToSec } from './utils.js';

export class StorageUnavailableError extends Error {
  constructor(message = 'D1 database is not bound') {
    super(message);
    this.name = 'StorageUnavailableError';
    this.code = 'NO_DB';
  }
}

/* ------------------------------------------------------------------ */
/*                        schema / bootstrap                           */
/* ------------------------------------------------------------------ */

let schemaPromise = null;
let settingsCache = null;
let settingsCacheAt = 0;
const SETTINGS_TTL = 15_000;

export function db(env) {
  const database = env?.DB || env?.D1 || globalThis.__DB__;
  if (!database || typeof database.prepare !== 'function') throw new StorageUnavailableError();
  return database;
}

export function hasDatabase(env) {
  const database = env?.DB || env?.D1;
  return Boolean(database && typeof database.prepare === 'function');
}

export async function ensureSchema(env) {
  if (schemaPromise) return schemaPromise;
  const database = db(env);
  schemaPromise = (async () => {
    const statements = SCHEMA_STATEMENTS.map((s) => database.prepare(s));
    try {
      await database.batch(statements);
    } catch (err) {
      // Batch can fail half way on very first boot with an older D1 build —
      // fall back to sequential execution which is idempotent anyway.
      for (const stmt of statements) {
        try {
          await stmt.run();
        } catch (inner) {
          if (!/already exists/i.test(String(inner?.message))) throw inner;
        }
      }
    }
    await bootstrapSecrets(env);
    await bootstrapAdmin(env);
  })().catch((err) => {
    schemaPromise = null;
    throw err;
  });
  return schemaPromise;
}

async function bootstrapSecrets(env) {
  const secret = await rawSetting(env, 'jwt_secret');
  if (!secret) {
    await setSetting(env, 'jwt_secret', randomHex(32));
  }
  const installId = await rawSetting(env, 'install_id');
  if (!installId) await setSetting(env, 'install_id', randomToken(10));
  await setSetting(env, 'schema_version', '1');
}

async function bootstrapAdmin(env) {
  const existing = await db(env).prepare('SELECT COUNT(*) AS c FROM admins').first();
  if (Number(existing?.c || 0) > 0) return;
  const password = env.ADMIN_PASSWORD || env.PANEL_PASSWORD;
  if (!password) return; // first-run wizard will create the account
  const username = env.ADMIN_USERNAME || 'admin';
  await createAdmin(env, { username, password, role: 'owner' });
}

/* ------------------------------------------------------------------ */
/*                            settings                                */
/* ------------------------------------------------------------------ */

async function rawSetting(env, key) {
  const row = await db(env).prepare('SELECT value FROM settings WHERE key = ?').bind(key).first();
  return row ? row.value : null;
}

export async function getSettings(env, { fresh = false } = {}) {
  const now = Date.now();
  if (!fresh && settingsCache && now - settingsCacheAt < SETTINGS_TTL) return settingsCache;
  let rows = [];
  try {
    const res = await db(env).prepare('SELECT key, value FROM settings').all();
    rows = res.results || [];
  } catch (err) {
    throw err;
  }
  const merged = { ...DEFAULT_SETTINGS };
  const internal = {};
  for (const row of rows) {
    if (SETTINGS_SCHEMA[row.key]) {
      const schema = SETTINGS_SCHEMA[row.key];
      merged[row.key] =
        schema.type === 'int'
          ? parseInt(row.value, 10)
          : schema.type === 'bool'
            ? row.value === '1'
              ? 1
              : 0
            : row.value;
      if (Number.isNaN(merged[row.key])) merged[row.key] = DEFAULT_SETTINGS[row.key];
    } else {
      internal[row.key] = row.value;
    }
  }
  const result = { ...merged, ...internal };
  settingsCache = result;
  settingsCacheAt = now;
  return result;
}

export function invalidateSettingsCache() {
  settingsCache = null;
  settingsCacheAt = 0;
  publicInfoCache = null;
  publicInfoCacheAt = 0;
}

export async function setSetting(env, key, value) {
  await db(env)
    .prepare('INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value')
    .bind(key, String(value))
    .run();
  invalidateSettingsCache();
}

export async function saveSettings(env, patch) {
  const clean = normalizeSettingsPatch(patch);
  const statements = Object.entries(clean).map(([key, value]) =>
    db(env)
      .prepare('INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value')
      .bind(key, String(value)),
  );
  if (statements.length) await db(env).batch(statements);
  invalidateSettingsCache();
  return getSettings(env, { fresh: true });
}

export async function getJwtSecret(env) {
  let secret = await rawSetting(env, 'jwt_secret');
  if (!secret) {
    secret = randomHex(32);
    await setSetting(env, 'jwt_secret', secret);
  }
  return secret;
}

/* ------------------------------------------------------------------ */
/*                              admins                                */
/* ------------------------------------------------------------------ */

export async function countAdmins(env) {
  const row = await db(env).prepare('SELECT COUNT(*) AS c FROM admins').first();
  return Number(row?.c || 0);
}

export async function createAdmin(env, { username, password, role = 'owner' }) {
  const hash = await hashPassword(password);
  const res = await db(env)
    .prepare('INSERT INTO admins (username, password_hash, role, created_at) VALUES (?, ?, ?, ?)')
    .bind(String(username).toLowerCase().slice(0, 40), hash, role, nowSec())
    .run();
  return res?.meta?.last_row_id ?? null;
}

export async function getAdminByUsername(env, username) {
  return db(env).prepare('SELECT * FROM admins WHERE username = ?').bind(String(username).toLowerCase()).first();
}

export async function getAdmin(env, id) {
  return db(env).prepare('SELECT * FROM admins WHERE id = ?').bind(id).first();
}

export async function listAdmins(env) {
  const res = await db(env)
    .prepare('SELECT id, username, role, created_at, last_login_at, last_login_ip FROM admins ORDER BY id')
    .all();
  return res.results || [];
}

export async function updateAdminPassword(env, id, password) {
  const hash = await hashPassword(password);
  await db(env).prepare('UPDATE admins SET password_hash = ? WHERE id = ?').bind(hash, id).run();
}

export async function renameAdmin(env, id, username) {
  await db(env).prepare('UPDATE admins SET username = ? WHERE id = ?').bind(String(username).toLowerCase(), id).run();
}

export async function deleteAdmin(env, id) {
  await db(env).prepare('DELETE FROM admins WHERE id = ?').bind(id).run();
}

export async function touchAdminLogin(env, id, ip) {
  await db(env)
    .prepare('UPDATE admins SET last_login_at = ?, last_login_ip = ? WHERE id = ?')
    .bind(nowSec(), ip || null, id)
    .run();
}

/* ------------------------------------------------------------------ */
/*                          login throttling                          */
/* ------------------------------------------------------------------ */

export async function checkLoginRate(env, ip, maxAttempts = 8, windowSec = 600) {
  const row = await db(env).prepare('SELECT count, ts FROM login_attempts WHERE ip = ?').bind(ip).first();
  const now = nowSec();
  if (!row || now - row.ts > windowSec) return { blocked: false, remaining: maxAttempts };
  if (row.count >= maxAttempts) {
    return { blocked: true, retryAfter: Math.max(1, windowSec - (now - row.ts)), remaining: 0 };
  }
  return { blocked: false, remaining: Math.max(0, maxAttempts - row.count) };
}

export async function registerLoginFailure(env, ip, windowSec = 600) {
  const now = nowSec();
  const row = await db(env).prepare('SELECT count, ts FROM login_attempts WHERE ip = ?').bind(ip).first();
  if (!row || now - row.ts > windowSec) {
    await db(env)
      .prepare('INSERT INTO login_attempts (ip, count, ts) VALUES (?, 1, ?) ON CONFLICT(ip) DO UPDATE SET count = 1, ts = excluded.ts')
      .bind(ip, now)
      .run();
  } else {
    await db(env).prepare('UPDATE login_attempts SET count = count + 1, ts = ? WHERE ip = ?').bind(now, ip).run();
  }
}

export async function clearLoginFailures(env, ip) {
  await db(env).prepare('DELETE FROM login_attempts WHERE ip = ?').bind(ip).run();
}

/* ------------------------------------------------------------------ */
/*                               users                                */
/* ------------------------------------------------------------------ */

export const PUBLIC_USER_FIELDS = `id, name, uuid, trojan_password, ss_password, sub_token, protocols,
  quota_bytes, up_bytes, down_bytes, used_bytes, expires_at, enabled, max_conns, note,
  created_at, updated_at, last_seen_at, last_ip, total_conns`;

export function userStatus(user, now = nowSec()) {
  if (!user) return 'unknown';
  if (!Number(user.enabled)) return 'disabled';
  if (user.expires_at && Number(user.expires_at) <= now) return 'expired';
  if (Number(user.quota_bytes) > 0 && Number(user.used_bytes) >= Number(user.quota_bytes)) return 'depleted';
  return 'active';
}

/** Why a connection must be refused (null when allowed). */
export function rejectReason(user, now = nowSec()) {
  if (!user) return 'not-found';
  if (!Number(user.enabled)) return 'disabled';
  if (user.expires_at && Number(user.expires_at) <= now) return 'expired';
  if (Number(user.quota_bytes) > 0 && Number(user.used_bytes) >= Number(user.quota_bytes)) return 'quota';
  return null;
}

export async function createUser(env, input = {}) {
  const settings = await getSettings(env);
  const now = nowSec();
  const quotaBytes =
    input.quota_bytes !== undefined
      ? Math.max(0, parseInt(input.quota_bytes, 10) || 0)
      : Math.max(0, Math.round((Number(settings.default_quota_gb) || 0) * 1024 ** 3));
  let expiresAt = null;
  if (input.expires_at !== undefined && input.expires_at !== null && input.expires_at !== '') {
    expiresAt = parseDateToSec(input.expires_at);
  } else if (Number(settings.default_expire_days) > 0) {
    expiresAt = now + Number(settings.default_expire_days) * 86400;
  }

  const name = String(input.name || '').trim().slice(0, 60) || `user-${randomToken(4).toLowerCase()}`;
  const trojanPassword = input.trojan_password || randomPassword(18);
  const row = {
    name,
    uuid: (input.uuid || '').trim().toLowerCase() || crypto.randomUUID(),
    trojan_hash: sha224Hex(trojanPassword),
    trojan_password: trojanPassword,
    ss_password: input.ss_password || randomPassword(16),
    sub_token: randomToken(20),
    protocols: Array.isArray(input.protocols)
      ? input.protocols.join(',')
      : String(input.protocols || 'vless,trojan,ss'),
    quota_bytes: quotaBytes,
    expires_at: expiresAt,
    enabled: input.enabled === undefined ? 1 : input.enabled ? 1 : 0,
    max_conns:
      input.max_conns !== undefined
        ? Math.max(0, parseInt(input.max_conns, 10) || 0)
        : Math.max(0, parseInt(settings.default_max_conns, 10) || 0),
    note: String(input.note || '').slice(0, 500),
    created_at: now,
    updated_at: now,
  };

  const res = await db(env)
    .prepare(
      `INSERT INTO users (name, uuid, trojan_password, trojan_hash, ss_password, sub_token, protocols, quota_bytes,
        expires_at, enabled, max_conns, note, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .bind(
      row.name,
      row.uuid,
      row.trojan_password,
      row.trojan_hash,
      row.ss_password,
      row.sub_token,
      row.protocols,
      row.quota_bytes,
      row.expires_at,
      row.enabled,
      row.max_conns,
      row.note,
      row.created_at,
      row.updated_at,
    )
    .run();
  return getUser(env, res?.meta?.last_row_id);
}

export async function updateUser(env, id, patch = {}) {
  const sets = [];
  const values = [];
  if (patch.name !== undefined) {
    sets.push('name = ?');
    values.push(String(patch.name).slice(0, 60));
  }
  if (patch.uuid !== undefined) {
    sets.push('uuid = ?');
    values.push(String(patch.uuid).trim().toLowerCase());
  }
  if (patch.sub_token !== undefined) {
    sets.push('sub_token = ?');
    values.push(String(patch.sub_token));
  }
  if (patch.trojan_password !== undefined) {
    sets.push('trojan_password = ?', 'trojan_hash = ?');
    values.push(String(patch.trojan_password), sha224Hex(String(patch.trojan_password)));
  }
  if (patch.ss_password !== undefined) {
    sets.push('ss_password = ?');
    values.push(String(patch.ss_password));
  }
  if (patch.protocols !== undefined) {
    const list = Array.isArray(patch.protocols) ? patch.protocols : String(patch.protocols).split(',');
    sets.push('protocols = ?');
    values.push(list.map((p) => String(p).trim()).filter(Boolean).join(','));
  }
  if (patch.quota_bytes !== undefined) {
    sets.push('quota_bytes = ?');
    values.push(Math.max(0, parseInt(patch.quota_bytes, 10) || 0));
  }
  if (patch.expires_at !== undefined) {
    sets.push('expires_at = ?');
    values.push(patch.expires_at === null || patch.expires_at === '' ? null : parseDateToSec(patch.expires_at));
  }
  if (patch.enabled !== undefined) {
    sets.push('enabled = ?');
    values.push(patch.enabled ? 1 : 0);
  }
  if (patch.max_conns !== undefined) {
    sets.push('max_conns = ?');
    values.push(Math.max(0, parseInt(patch.max_conns, 10) || 0));
  }
  if (patch.note !== undefined) {
    sets.push('note = ?');
    values.push(String(patch.note).slice(0, 500));
  }
  if (!sets.length) return getUser(env, id);
  sets.push('updated_at = ?');
  values.push(nowSec());
  values.push(id);
  await db(env).prepare(`UPDATE users SET ${sets.join(', ')} WHERE id = ?`).bind(...values).run();
  return getUser(env, id);
}

export async function getUser(env, id) {
  return db(env).prepare(`SELECT ${PUBLIC_USER_FIELDS} FROM users WHERE id = ?`).bind(id).first();
}

export async function getUserByUuid(env, uuid) {
  return db(env).prepare(`SELECT ${PUBLIC_USER_FIELDS} FROM users WHERE uuid = ?`).bind(String(uuid).toLowerCase()).first();
}

/**
 * Trojan clients never send the password, only hex(SHA224(password)) — so the
 * lookup goes through the `trojan_hash` column.
 */
export async function getUserByTrojanHash(env, hashHex) {
  return db(env)
    .prepare(`SELECT ${PUBLIC_USER_FIELDS} FROM users WHERE trojan_hash = ?`)
    .bind(String(hashHex).toLowerCase())
    .first();
}

/** Users that may authenticate an untagged Shadowsocks connection. */
export async function listSsCandidates(env, limit = 100) {
  const res = await db(env)
    .prepare(`SELECT ${PUBLIC_USER_FIELDS} FROM users WHERE enabled = 1 ORDER BY id DESC LIMIT ?`)
    .bind(limit)
    .all();
  return res.results || [];
}

export async function getUserBySsPassword(env, password) {
  return db(env).prepare(`SELECT ${PUBLIC_USER_FIELDS} FROM users WHERE ss_password = ?`).bind(String(password)).first();
}

export async function getUserBySubToken(env, token) {
  return db(env).prepare(`SELECT ${PUBLIC_USER_FIELDS} FROM users WHERE sub_token = ?`).bind(String(token)).first();
}

export async function deleteUser(env, id) {
  await db(env).prepare('DELETE FROM users WHERE id = ?').bind(id).run();
  await db(env).prepare('DELETE FROM usage_daily WHERE user_id = ?').bind(id).run();
  await db(env).prepare('DELETE FROM conn_logs WHERE user_id = ?').bind(id).run();
}

/** Deletes several users with a single batch. */
export async function deleteUsers(env, ids) {
  const list = ids.map((i) => parseInt(i, 10)).filter(Number.isFinite);
  if (!list.length) return 0;
  const marks = list.map(() => '?').join(',');
  await db(env).batch([
    db(env).prepare(`DELETE FROM users WHERE id IN (${marks})`).bind(...list),
    db(env).prepare(`DELETE FROM usage_daily WHERE user_id IN (${marks})`).bind(...list),
    db(env).prepare(`DELETE FROM conn_logs WHERE user_id IN (${marks})`).bind(...list),
  ]);
  return list.length;
}

export async function resetUserTraffic(env, id) {
  await db(env)
    .prepare('UPDATE users SET up_bytes = 0, down_bytes = 0, used_bytes = 0, updated_at = ? WHERE id = ?')
    .bind(nowSec(), id)
    .run();
}

export async function bulkUpdate(env, ids, patch) {
  const list = ids.map((i) => parseInt(i, 10)).filter(Number.isFinite);
  if (!list.length) return 0;
  const sets = [];
  const values = [];
  if (patch.enabled !== undefined) {
    sets.push('enabled = ?');
    values.push(patch.enabled ? 1 : 0);
  }
  if (patch.quota_bytes !== undefined) {
    sets.push('quota_bytes = ?');
    values.push(Math.max(0, parseInt(patch.quota_bytes, 10) || 0));
  }
  if (patch.expires_at !== undefined) {
    sets.push('expires_at = ?');
    values.push(patch.expires_at === null ? null : parseDateToSec(patch.expires_at));
  }
  if (!sets.length) return 0;
  sets.push('updated_at = ?');
  values.push(nowSec());
  const marks = list.map(() => '?').join(',');
  await db(env)
    .prepare(`UPDATE users SET ${sets.join(', ')} WHERE id IN (${marks})`)
    .bind(...values, ...list)
    .run();
  return list.length;
}

const SORT_MAP = {
  created: 'created_at DESC',
  created_asc: 'created_at ASC',
  used: 'used_bytes DESC',
  used_asc: 'used_bytes ASC',
  name: 'name COLLATE NOCASE ASC',
  expiry: 'expires_at IS NULL, expires_at ASC',
  last_seen: 'last_seen_at IS NULL, last_seen_at DESC',
  id: 'id DESC',
};

export async function listUsers(env, { search = '', status = 'all', page = 1, perPage = 20, sort = 'id' } = {}) {
  const now = nowSec();
  const where = [];
  const params = [];
  if (search) {
    where.push('(name LIKE ? OR uuid LIKE ? OR note LIKE ? OR last_ip LIKE ? OR trojan_password LIKE ?)');
    const like = `%${search}%`;
    params.push(like, like, like, like, like);
  }
  switch (status) {
    case 'active':
      where.push('enabled = 1 AND (expires_at IS NULL OR expires_at > ?) AND (quota_bytes = 0 OR used_bytes < quota_bytes)');
      params.push(now);
      break;
    case 'disabled':
      where.push('enabled = 0');
      break;
    case 'expired':
      where.push('expires_at IS NOT NULL AND expires_at <= ?');
      params.push(now);
      break;
    case 'depleted':
      where.push('quota_bytes > 0 AND used_bytes >= quota_bytes');
      break;
    case 'online':
      where.push('last_seen_at IS NOT NULL AND last_seen_at > ?');
      params.push(now - 300);
      break;
    default:
      break;
  }
  const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
  const order = SORT_MAP[sort] || SORT_MAP.id;
  const limit = Math.min(200, Math.max(1, perPage));
  const offset = (Math.max(1, page) - 1) * limit;

  const [rows, countRow] = await Promise.all([
    db(env)
      .prepare(`SELECT ${PUBLIC_USER_FIELDS} FROM users ${whereSql} ORDER BY ${order} LIMIT ? OFFSET ?`)
      .bind(...params, limit, offset)
      .all(),
    db(env).prepare(`SELECT COUNT(*) AS c FROM users ${whereSql}`).bind(...params).first(),
  ]);
  return {
    users: rows.results || [],
    total: Number(countRow?.c || 0),
    page: Math.max(1, page),
    perPage: limit,
    pages: Math.max(1, Math.ceil(Number(countRow?.c || 0) / limit)),
  };
}

export async function countUsers(env) {
  const row = await db(env).prepare('SELECT COUNT(*) AS c FROM users').first();
  return Number(row?.c || 0);
}

/* ------------------------------------------------------------------ */
/*                        traffic accounting                          */
/* ------------------------------------------------------------------ */

export async function addUsage(env, userId, { up = 0, down = 0, ip = null, country = null, conns = 0 } = {}) {
  if (!userId) return;
  const now = nowSec();
  const day = dayKey();
  const upInt = Math.max(0, Math.round(up));
  const downInt = Math.max(0, Math.round(down));
  const statements = [
    db(env)
      .prepare(
        `UPDATE users
            SET up_bytes = up_bytes + ?, down_bytes = down_bytes + ?, used_bytes = used_bytes + ?,
                last_seen_at = ?, last_ip = COALESCE(?, last_ip), total_conns = total_conns + ?
          WHERE id = ?`,
      )
      .bind(upInt, downInt, upInt + downInt, now, ip || null, conns, userId),
    db(env)
      .prepare(
        `INSERT INTO usage_daily (day, user_id, up_bytes, down_bytes, conns)
         VALUES (?, ?, ?, ?, ?)
         ON CONFLICT(day, user_id) DO UPDATE SET
           up_bytes = up_bytes + excluded.up_bytes,
           down_bytes = down_bytes + excluded.down_bytes,
           conns = conns + excluded.conns`,
      )
      .bind(day, userId, upInt, downInt, conns),
  ];
  try {
    await db(env).batch(statements);
  } catch (err) {
    console.error('addUsage failed', err?.message);
  }
}

export async function fetchQuotaState(env, userId) {
  const row = await db(env)
    .prepare('SELECT used_bytes, quota_bytes, enabled, expires_at FROM users WHERE id = ?')
    .bind(userId)
    .first();
  return row || null;
}

/* ------------------------------------------------------------------ */
/*                             logs                                   */
/* ------------------------------------------------------------------ */

export async function logConnectionStart(env, entry) {
  const res = await db(env)
    .prepare(
      `INSERT INTO conn_logs (user_id, username, proto, ip, country, host, port, started_at, ua, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .bind(
      entry.user_id || null,
      entry.username || null,
      entry.proto || null,
      entry.ip || null,
      entry.country || null,
      entry.host || null,
      entry.port || null,
      entry.started_at || nowSec(),
      entry.ua ? String(entry.ua).slice(0, 200) : null,
      entry.status || 'open',
    )
    .run();
  return res?.meta?.last_row_id ?? null;
}

export async function logConnectionEnd(env, id, { up = 0, down = 0, duration = 0, status = 'ok' } = {}) {
  if (!id) return;
  await db(env)
    .prepare('UPDATE conn_logs SET up_bytes = ?, down_bytes = ?, duration = ?, ended_at = ?, status = ? WHERE id = ?')
    .bind(Math.round(up), Math.round(down), Math.round(duration), nowSec(), status, id)
    .run();
}

export async function listLogs(env, { page = 1, perPage = 25, userId = null, proto = null, search = '' } = {}) {
  const where = [];
  const params = [];
  if (userId) {
    where.push('user_id = ?');
    params.push(userId);
  }
  if (proto) {
    where.push('proto = ?');
    params.push(proto);
  }
  if (search) {
    where.push('(host LIKE ? OR ip LIKE ? OR username LIKE ?)');
    const like = `%${search}%`;
    params.push(like, like, like);
  }
  const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
  const limit = Math.min(200, Math.max(1, perPage));
  const offset = (Math.max(1, page) - 1) * limit;
  const [rows, countRow] = await Promise.all([
    db(env)
      .prepare(`SELECT * FROM conn_logs ${whereSql} ORDER BY id DESC LIMIT ? OFFSET ?`)
      .bind(...params, limit, offset)
      .all(),
    db(env).prepare(`SELECT COUNT(*) AS c FROM conn_logs ${whereSql}`).bind(...params).first(),
  ]);
  return {
    logs: rows.results || [],
    total: Number(countRow?.c || 0),
    page: Math.max(1, page),
    perPage: limit,
    pages: Math.max(1, Math.ceil(Number(countRow?.c || 0) / limit)),
  };
}

export async function clearLogs(env) {
  await db(env).prepare('DELETE FROM conn_logs').run();
}

/* ------------------------------------------------------------------ */
/*                              stats                                 */
/* ------------------------------------------------------------------ */

export async function overview(env) {
  const now = nowSec();
  const today = dayKey();
  const [agg, todayRow, onlineRow, series, top, protoRow] = await Promise.all([
    db(env)
      .prepare(
        `SELECT COUNT(*) AS total,
                SUM(CASE WHEN enabled = 1 THEN 1 ELSE 0 END) AS enabled,
                SUM(CASE WHEN expires_at IS NOT NULL AND expires_at <= ? THEN 1 ELSE 0 END) AS expired,
                SUM(CASE WHEN quota_bytes > 0 AND used_bytes >= quota_bytes THEN 1 ELSE 0 END) AS depleted,
                SUM(up_bytes) AS up, SUM(down_bytes) AS down, SUM(used_bytes) AS used
           FROM users`,
      )
      .bind(now)
      .first(),
    db(env)
      .prepare('SELECT SUM(up_bytes) AS up, SUM(down_bytes) AS down, SUM(conns) AS conns FROM usage_daily WHERE day = ?')
      .bind(today)
      .first(),
    db(env)
      .prepare('SELECT COUNT(*) AS c FROM users WHERE last_seen_at IS NOT NULL AND last_seen_at > ?')
      .bind(now - 300)
      .first(),
    db(env)
      .prepare(
        `SELECT day, SUM(up_bytes + down_bytes) AS total, SUM(conns) AS conns
           FROM usage_daily WHERE day >= ? GROUP BY day ORDER BY day ASC`,
      )
      .bind(dayKey(Date.now() - 13 * 86400_000))
      .all(),
    db(env)
      .prepare(
        `SELECT id, name, used_bytes, quota_bytes, last_seen_at FROM users
          WHERE used_bytes > 0 ORDER BY used_bytes DESC LIMIT 5`,
      )
      .all(),
    db(env)
      .prepare(
        `SELECT proto, COUNT(*) AS c FROM conn_logs
          WHERE started_at > ? GROUP BY proto ORDER BY c DESC`,
      )
      .bind(now - 7 * 86400)
      .all(),
  ]);

  const todayUsage = todayRow;

  const total = Number(agg?.total || 0);
  return {
    total_users: total,
    enabled_users: Number(agg?.enabled || 0),
    expired_users: Number(agg?.expired || 0),
    depleted_users: Number(agg?.depleted || 0),
    online_users: Number(onlineRow?.c || 0),
    total_up: Number(agg?.up || 0),
    total_down: Number(agg?.down || 0),
    total_used: Number(agg?.used || 0),
    today_up: Number(todayUsage?.up || 0),
    today_down: Number(todayUsage?.down || 0),
    today_conns: Number(todayUsage?.conns || 0),
    series: (series.results || []).map((r) => ({
      day: r.day,
      total: Number(r.total || 0),
      conns: Number(r.conns || 0),
    })),
    top_users: (top.results || []).map((r) => ({
      id: r.id,
      name: r.name,
      used_bytes: Number(r.used_bytes || 0),
      quota_bytes: Number(r.quota_bytes || 0),
      last_seen_at: r.last_seen_at,
    })),
    protocols: (protoRow.results || []).map((r) => ({ proto: r.proto || 'other', count: Number(r.c || 0) })),
  };
}

export async function dailySeries(env, userId, days = 30) {
  const from = dayKey(Date.now() - (days - 1) * 86400_000);
  const res = await db(env)
    .prepare(
      `SELECT day, SUM(up_bytes) AS up, SUM(down_bytes) AS down, SUM(conns) AS conns
         FROM usage_daily WHERE user_id = ? AND day >= ? GROUP BY day ORDER BY day ASC`,
    )
    .bind(userId, from)
    .all();
  return res.results || [];
}

/* ------------------------------------------------------------------ */
/*                            api tokens                              */
/* ------------------------------------------------------------------ */

export async function createApiToken(env, name) {
  const token = `vp_${randomToken(32)}`;
  const hash = toHex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(token)));
  await db(env)
    .prepare('INSERT INTO api_tokens (name, token_hash, prefix, created_at) VALUES (?, ?, ?, ?)')
    .bind(String(name || 'token').slice(0, 60), hash, token.slice(0, 10), nowSec())
    .run();
  return token;
}

export async function verifyApiToken(env, token) {
  if (!token || !token.startsWith('vp_')) return null;
  const hash = toHex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(token)));
  const row = await db(env).prepare('SELECT * FROM api_tokens WHERE token_hash = ?').bind(hash).first();
  if (!row) return null;
  await db(env).prepare('UPDATE api_tokens SET last_used_at = ? WHERE id = ?').bind(nowSec(), row.id).run();
  return row;
}

export async function listApiTokens(env) {
  const res = await db(env)
    .prepare('SELECT id, name, prefix, created_at, last_used_at FROM api_tokens ORDER BY id DESC')
    .all();
  return res.results || [];
}

export async function deleteApiToken(env, id) {
  await db(env).prepare('DELETE FROM api_tokens WHERE id = ?').bind(id).run();
}

/* ------------------------------------------------------------------ */
/*                        maintenance / cron                          */
/* ------------------------------------------------------------------ */

export async function cleanup(env) {
  const settings = await getSettings(env);
  const retention = Math.max(1, Number(settings.log_retention_days) || 7);
  const cutoff = nowSec() - retention * 86400;
  const oldUsage = dayKey(Date.now() - 120 * 86400_000);
  await db(env).batch([
    db(env).prepare('DELETE FROM conn_logs WHERE started_at < ?').bind(cutoff),
    db(env).prepare('DELETE FROM usage_daily WHERE day < ?').bind(oldUsage),
    db(env).prepare('DELETE FROM login_attempts WHERE ts < ?').bind(nowSec() - 86400),
  ]);
}

/** Monthly traffic reset (setting `monthly_reset_day`). */
export async function monthlyReset(env, { force = false } = {}) {
  const settings = await getSettings(env);
  const targetDay = Number(settings.monthly_reset_day) || 0;
  const today = new Date();
  const todayDay = today.getUTCDate();
  if (!force) {
    if (!targetDay || todayDay !== targetDay) return { reset: false };
  }
  const last = await db(env).prepare("SELECT value FROM meta WHERE key = 'last_reset'").first();
  const lastDay = last?.value || '';
  const stamp = dayKey();
  if (!force && lastDay === `${stamp}`) return { reset: false };
  await db(env).batch([
    db(env).prepare('UPDATE users SET up_bytes = 0, down_bytes = 0, used_bytes = 0'),
    db(env)
      .prepare("INSERT INTO meta (key, value) VALUES ('last_reset', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value")
      .bind(stamp),
  ]);
  return { reset: true };
}

/* ------------------------------------------------------------------ */
/*                         backup / restore                           */
/* ------------------------------------------------------------------ */

export async function exportBackup(env) {
  const [usersRes, settingsRows] = await Promise.all([
    db(env).prepare('SELECT * FROM users ORDER BY id').all(),
    db(env).prepare('SELECT key, value FROM settings').all(),
  ]);
  const settings = {};
  for (const row of settingsRows.results || []) {
    if (row.key === 'jwt_secret') continue;
    settings[row.key] = row.value;
  }
  return {
    version: 1,
    generated_at: new Date().toISOString(),
    users: usersRes.results || [],
    settings,
  };
}

export async function importBackup(env, payload, { wipe = false } = {}) {
  if (!payload || !Array.isArray(payload.users)) throw new Error('invalid backup file');
  if (wipe) {
    await db(env).batch([db(env).prepare('DELETE FROM users'), db(env).prepare('DELETE FROM usage_daily')]);
  }
  let created = 0;
  for (const u of payload.users.slice(0, 5000)) {
    try {
      await db(env)
        .prepare(
          `INSERT INTO users (name, uuid, trojan_password, trojan_hash, ss_password, sub_token, protocols, quota_bytes,
             up_bytes, down_bytes, used_bytes, expires_at, enabled, max_conns, note, created_at, updated_at,
             last_seen_at, last_ip, total_conns)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
           ON CONFLICT(uuid) DO NOTHING`,
        )
        .bind(
          u.name || 'imported',
          u.uuid || crypto.randomUUID(),
          u.trojan_password || randomPassword(18),
          sha224Hex(u.trojan_password || 'x'),
          u.ss_password || randomPassword(16),
          u.sub_token || randomToken(20),
          u.protocols || 'vless,trojan,ss',
          Number(u.quota_bytes) || 0,
          Number(u.up_bytes) || 0,
          Number(u.down_bytes) || 0,
          Number(u.used_bytes) || 0,
          u.expires_at ?? null,
          u.enabled === undefined ? 1 : Number(u.enabled) ? 1 : 0,
          Number(u.max_conns) || 0,
          u.note || '',
          Number(u.created_at) || nowSec(),
          nowSec(),
          u.last_seen_at ?? null,
          u.last_ip ?? null,
          Number(u.total_conns) || 0,
        )
        .run();
      created++;
    } catch (err) {
      console.error('import user failed', err?.message);
    }
  }
  if (payload.settings && typeof payload.settings === 'object') {
    await saveSettings(env, payload.settings);
  }
  return { created };
}

/* ------------------------------------------------------------------ */
/*                       public info (cached)                         */
/* ------------------------------------------------------------------ */

let publicInfoCache = null;
let publicInfoCacheAt = 0;

export async function getPublicInfo(env, { fresh = false } = {}) {
  const now = Date.now();
  if (!fresh && publicInfoCache && now - publicInfoCacheAt < 20_000) return publicInfoCache;
  const settings = await getSettings(env);
  const users = await countUsers(env);
  const info = {
    title: settings.panel_title,
    description: settings.panel_desc,
    landing_enabled: Boolean(settings.landing_enabled),
    landing_message: settings.landing_message,
    public_stats: Boolean(settings.public_stats),
    maintenance: Boolean(settings.maintenance),
    users,
    protocols: String(settings.protocols || '').split(',').filter(Boolean),
    install_id: (await rawSetting(env, 'install_id')) || '',
  };
  publicInfoCache = info;
  publicInfoCacheAt = now;
  return info;
}

export async function getMeta(env, key) {
  const row = await db(env).prepare('SELECT value FROM meta WHERE key = ?').bind(key).first();
  return row?.value ?? null;
}

export async function setMeta(env, key, value) {
  await db(env)
    .prepare('INSERT INTO meta (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value')
    .bind(key, String(value))
    .run();
}
