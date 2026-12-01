/**
 * D1 schema definition.
 *
 * This array is the single source of truth: the Worker applies it on boot and
 * `npm run schema:build` regenerates `schema.sql` from it (so the file that
 * ships in the repo can never drift from the runtime migrations).
 */

export const SCHEMA_STATEMENTS = [
  `CREATE TABLE IF NOT EXISTS admins (
    id            INTEGER PRIMARY KEY AUTOINCREMENT,
    username      TEXT    NOT NULL UNIQUE,
    password_hash TEXT    NOT NULL,
    role          TEXT    NOT NULL DEFAULT 'owner',
    created_at    INTEGER NOT NULL,
    last_login_at INTEGER,
    last_login_ip TEXT
  )`,

  `CREATE TABLE IF NOT EXISTS users (
    id              INTEGER PRIMARY KEY AUTOINCREMENT,
    name            TEXT    NOT NULL,
    uuid            TEXT    NOT NULL UNIQUE,
    trojan_password TEXT    NOT NULL,
    trojan_hash     TEXT    NOT NULL DEFAULT '',
    ss_password     TEXT    NOT NULL,
    sub_token       TEXT    NOT NULL UNIQUE,
    protocols       TEXT    NOT NULL DEFAULT 'vless,trojan,ss',
    quota_bytes     INTEGER NOT NULL DEFAULT 0,
    up_bytes        INTEGER NOT NULL DEFAULT 0,
    down_bytes      INTEGER NOT NULL DEFAULT 0,
    used_bytes      INTEGER NOT NULL DEFAULT 0,
    expires_at      INTEGER,
    enabled         INTEGER NOT NULL DEFAULT 1,
    max_conns       INTEGER NOT NULL DEFAULT 0,
    note            TEXT,
    created_at      INTEGER NOT NULL,
    updated_at      INTEGER NOT NULL,
    last_seen_at    INTEGER,
    last_ip         TEXT,
    total_conns     INTEGER NOT NULL DEFAULT 0
  )`,

  `CREATE INDEX IF NOT EXISTS idx_users_uuid    ON users (uuid)`,
  `CREATE INDEX IF NOT EXISTS idx_users_trojan  ON users (trojan_password)`,
  `CREATE INDEX IF NOT EXISTS idx_users_trojan_hash ON users (trojan_hash)`,
  `CREATE INDEX IF NOT EXISTS idx_users_ss      ON users (ss_password)`,
  `CREATE INDEX IF NOT EXISTS idx_users_token   ON users (sub_token)`,
  `CREATE INDEX IF NOT EXISTS idx_users_created ON users (created_at)`,

  `CREATE TABLE IF NOT EXISTS settings (
    key   TEXT PRIMARY KEY,
    value TEXT NOT NULL
  )`,

  `CREATE TABLE IF NOT EXISTS conn_logs (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id    INTEGER,
    username   TEXT,
    proto      TEXT,
    ip         TEXT,
    country    TEXT,
    host       TEXT,
    port       INTEGER,
    up_bytes   INTEGER NOT NULL DEFAULT 0,
    down_bytes INTEGER NOT NULL DEFAULT 0,
    started_at INTEGER NOT NULL,
    ended_at   INTEGER,
    duration   INTEGER,
    ua         TEXT,
    status     TEXT
  )`,

  `CREATE INDEX IF NOT EXISTS idx_logs_started ON conn_logs (started_at)`,
  `CREATE INDEX IF NOT EXISTS idx_logs_user    ON conn_logs (user_id)`,

  `CREATE TABLE IF NOT EXISTS usage_daily (
    day        TEXT    NOT NULL,
    user_id    INTEGER NOT NULL,
    up_bytes   INTEGER NOT NULL DEFAULT 0,
    down_bytes INTEGER NOT NULL DEFAULT 0,
    conns      INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY (day, user_id)
  )`,

  `CREATE TABLE IF NOT EXISTS login_attempts (
    ip    TEXT PRIMARY KEY,
    count INTEGER NOT NULL DEFAULT 0,
    ts    INTEGER NOT NULL
  )`,

  `CREATE TABLE IF NOT EXISTS api_tokens (
    id           INTEGER PRIMARY KEY AUTOINCREMENT,
    name         TEXT NOT NULL,
    token_hash   TEXT NOT NULL UNIQUE,
    prefix       TEXT NOT NULL,
    created_at   INTEGER NOT NULL,
    last_used_at INTEGER
  )`,

  `CREATE TABLE IF NOT EXISTS meta (
    key   TEXT PRIMARY KEY,
    value TEXT NOT NULL
  )`,
];

export function schemaToSql() {
  return `-- =====================================================================
--  CF VPN Panel — D1 schema
--  GENERATED FILE — do not edit, run "npm run schema:build" instead.
--
--  The Worker applies this schema automatically on first boot, so running
--  this script manually is optional:
--      npx wrangler d1 execute vpn_panel --remote --file=./schema.sql
-- =====================================================================

${SCHEMA_STATEMENTS.map((s) => `${s.trim()};`).join('\n\n')}
`;
}
