/* CF VPN Panel — single-file build.
 * Deploy: Cloudflare dashboard -> Workers & Pages -> Create -> Worker
 *         -> Edit code -> paste this whole file -> Deploy
 *         -> Settings -> Bindings -> Add -> D1 database, variable name: DB
 */
var __defProp = Object.defineProperty;
var __name = (target, value) => __defProp(target, "name", { value, configurable: true });

// src/index.js
import { connect } from "cloudflare:sockets";

// src/lib/schema.js
var SCHEMA_STATEMENTS = [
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
  )`
];

// src/lib/settings.js
var DEFAULT_SETTINGS = {
  /* identity ------------------------------------------------------- */
  panel_title: "CF VPN Panel",
  panel_desc: "\u067E\u0646\u0644 \u0645\u062F\u06CC\u0631\u06CC\u062A \u06A9\u0627\u0646\u0641\u06CC\u06AF\u200C\u0647\u0627\u06CC \u0627\u0645\u0646 \u0631\u0648\u06CC Cloudflare Workers",
  timezone: "Asia/Tehran",
  theme: "dark",
  /* server / connection -------------------------------------------- */
  server_host: "",
  // empty -> host of the incoming request
  server_port: 443,
  sni: "",
  // empty -> server_host
  ws_path: "/ws",
  // proxy endpoint used by every protocol
  early_data: 0,
  // 0 disables; clients may still send early data on their own
  alpn: "h2,http/1.1",
  fingerprint: "chrome",
  // uTLS fingerprint for clients
  protocols: "vless,trojan,ss",
  ss_method: "aes-256-gcm",
  preferred_ips: "",
  // newline separated CDN IPs (optional)
  use_preferred_ip: false,
  remark_template: "{name}",
  /* defaults for new users ----------------------------------------- */
  default_quota_gb: 0,
  default_expire_days: 0,
  default_max_conns: 0,
  /* security ------------------------------------------------------- */
  block_private_ips: 1,
  blocked_ports: "25,135,137,138,139,445,465,587",
  allowed_hosts: "",
  // empty = allow every destination
  user_limit: 0,
  // 0 = unlimited
  login_max_attempts: 8,
  session_hours: 12,
  /* logging -------------------------------------------------------- */
  track_connections: 1,
  log_retention_days: 7,
  usage_flush_seconds: 45,
  /* public site ---------------------------------------------------- */
  landing_enabled: 1,
  landing_message: "",
  public_stats: 1,
  maintenance: 0,
  /* subscription --------------------------------------------------- */
  sub_format_default: "base64",
  sub_custom_domain: "",
  /* housekeeping --------------------------------------------------- */
  monthly_reset_day: 0
  // 1-28, 0 = disabled
};
var SETTINGS_SCHEMA = {
  panel_title: { type: "string", group: "ui", max: 64, label: "\u0639\u0646\u0648\u0627\u0646 \u067E\u0646\u0644" },
  panel_desc: { type: "string", group: "ui", max: 160, label: "\u062A\u0648\u0636\u06CC\u062D \u06A9\u0648\u062A\u0627\u0647" },
  timezone: { type: "string", group: "ui", max: 64, label: "\u0645\u0646\u0637\u0642\u0647 \u0632\u0645\u0627\u0646\u06CC" },
  theme: { type: "enum", group: "ui", values: ["dark", "light"], label: "\u062A\u0645 \u067E\u06CC\u0634\u200C\u0641\u0631\u0636" },
  server_host: { type: "string", group: "server", max: 190, label: "\u0622\u062F\u0631\u0633 \u062F\u0627\u0645\u0646\u0647 \u0633\u0631\u0648\u0631" },
  server_port: { type: "int", group: "server", min: 1, max: 65535, label: "\u067E\u0648\u0631\u062A \u0627\u062A\u0635\u0627\u0644" },
  sni: { type: "string", group: "server", max: 190, label: "SNI" },
  ws_path: { type: "string", group: "server", max: 120, label: "\u0645\u0633\u06CC\u0631 WebSocket" },
  early_data: { type: "int", group: "server", min: 0, max: 4096, label: "Early Data" },
  alpn: { type: "string", group: "server", max: 60, label: "ALPN" },
  fingerprint: {
    type: "enum",
    group: "server",
    values: ["chrome", "firefox", "safari", "ios", "android", "edge", "random", "randomized"],
    label: "Fingerprint"
  },
  protocols: { type: "string", group: "server", max: 60, label: "\u067E\u0631\u0648\u062A\u06A9\u0644\u200C\u0647\u0627\u06CC \u0641\u0639\u0627\u0644" },
  ss_method: {
    type: "enum",
    group: "server",
    values: ["aes-128-gcm", "aes-256-gcm"],
    label: "\u0645\u062A\u062F Shadowsocks"
  },
  preferred_ips: { type: "text", group: "server", max: 4e3, label: "\u0622\u06CC\u200C\u067E\u06CC\u200C\u0647\u0627\u06CC \u067E\u06CC\u0634\u0646\u0647\u0627\u062F\u06CC" },
  use_preferred_ip: { type: "bool", group: "server", label: "\u0627\u0633\u062A\u0641\u0627\u062F\u0647 \u0627\u0632 \u0622\u06CC\u200C\u067E\u06CC \u067E\u06CC\u0634\u0646\u0647\u0627\u062F\u06CC \u062F\u0631 \u06A9\u0627\u0646\u0641\u06CC\u06AF" },
  remark_template: { type: "string", group: "server", max: 80, label: "\u0642\u0627\u0644\u0628 \u0646\u0627\u0645 \u06A9\u0627\u0646\u0641\u06CC\u06AF" },
  default_quota_gb: { type: "int", group: "defaults", min: 0, max: 102400, label: "\u062D\u062C\u0645 \u067E\u06CC\u0634\u200C\u0641\u0631\u0636 (GB)" },
  default_expire_days: { type: "int", group: "defaults", min: 0, max: 3650, label: "\u0627\u0639\u062A\u0628\u0627\u0631 \u067E\u06CC\u0634\u200C\u0641\u0631\u0636 (\u0631\u0648\u0632)" },
  default_max_conns: { type: "int", group: "defaults", min: 0, max: 1e3, label: "\u062D\u062F\u0627\u06A9\u062B\u0631 \u0627\u062A\u0635\u0627\u0644 \u0647\u0645\u0632\u0645\u0627\u0646" },
  block_private_ips: { type: "bool", group: "security", label: "\u0628\u0644\u0627\u06A9 \u0622\u06CC\u200C\u067E\u06CC\u200C\u0647\u0627\u06CC \u062F\u0627\u062E\u0644\u06CC" },
  blocked_ports: { type: "string", group: "security", max: 400, label: "\u067E\u0648\u0631\u062A\u200C\u0647\u0627\u06CC \u0645\u0633\u062F\u0648\u062F" },
  allowed_hosts: { type: "text", group: "security", max: 2e3, label: "\u0645\u0642\u0627\u0635\u062F \u0645\u062C\u0627\u0632 (\u062E\u0627\u0644\u06CC = \u0647\u0645\u0647)" },
  user_limit: { type: "int", group: "security", min: 0, max: 1e5, label: "\u0633\u0642\u0641 \u062A\u0639\u062F\u0627\u062F \u06A9\u0627\u0631\u0628\u0631" },
  login_max_attempts: { type: "int", group: "security", min: 3, max: 100, label: "\u062D\u062F\u0627\u06A9\u062B\u0631 \u062A\u0644\u0627\u0634 \u0648\u0631\u0648\u062F" },
  session_hours: { type: "int", group: "security", min: 1, max: 720, label: "\u0645\u062F\u062A \u0646\u0634\u0633\u062A (\u0633\u0627\u0639\u062A)" },
  track_connections: { type: "bool", group: "logging", label: "\u062B\u0628\u062A \u0627\u062A\u0635\u0627\u0644\u200C\u0647\u0627" },
  log_retention_days: { type: "int", group: "logging", min: 1, max: 180, label: "\u0646\u06AF\u0647\u062F\u0627\u0631\u06CC \u0644\u0627\u06AF (\u0631\u0648\u0632)" },
  usage_flush_seconds: { type: "int", group: "logging", min: 10, max: 300, label: "\u0628\u0627\u0632\u0647 \u0630\u062E\u06CC\u0631\u0647 \u0645\u0635\u0631\u0641" },
  landing_enabled: { type: "bool", group: "site", label: "\u0635\u0641\u062D\u0647 \u0627\u0635\u0644\u06CC \u0639\u0645\u0648\u0645\u06CC" },
  landing_message: { type: "text", group: "site", max: 1e3, label: "\u067E\u06CC\u0627\u0645 \u0635\u0641\u062D\u0647 \u0627\u0635\u0644\u06CC" },
  public_stats: { type: "bool", group: "site", label: "\u0646\u0645\u0627\u06CC\u0634 \u0622\u0645\u0627\u0631 \u0639\u0645\u0648\u0645\u06CC" },
  maintenance: { type: "bool", group: "site", label: "\u062D\u0627\u0644\u062A \u062A\u0639\u0645\u06CC\u0631\u0627\u062A" },
  sub_format_default: {
    type: "enum",
    group: "sub",
    values: ["base64", "plain", "clash", "singbox"],
    label: "\u0641\u0631\u0645\u062A \u067E\u06CC\u0634\u200C\u0641\u0631\u0636 \u0627\u0634\u062A\u0631\u0627\u06A9"
  },
  sub_custom_domain: { type: "string", group: "sub", max: 190, label: "\u062F\u0627\u0645\u0646\u0647 \u0627\u062E\u062A\u0635\u0627\u0635\u06CC \u0644\u06CC\u0646\u06A9 \u0627\u0634\u062A\u0631\u0627\u06A9" },
  monthly_reset_day: { type: "int", group: "housekeeping", min: 0, max: 28, label: "\u0631\u0648\u0632 \u0631\u06CC\u0633\u062A \u0645\u0627\u0647\u0627\u0646\u0647" }
};
function coerceSetting(key, value) {
  const schema = SETTINGS_SCHEMA[key];
  if (!schema) return void 0;
  switch (schema.type) {
    case "int": {
      const n = parseInt(value, 10);
      if (!Number.isFinite(n)) return void 0;
      return Math.min(schema.max ?? Number.MAX_SAFE_INTEGER, Math.max(schema.min ?? 0, n));
    }
    case "bool":
      return value === true || value === 1 || value === "1" || value === "true" || value === "on" ? 1 : 0;
    case "enum":
      return schema.values.includes(String(value)) ? String(value) : void 0;
    default: {
      const s = String(value ?? "");
      if (schema.max && s.length > schema.max) return s.slice(0, schema.max);
      return s;
    }
  }
}
__name(coerceSetting, "coerceSetting");
function normalizeSettingsPatch(patch) {
  const out = {};
  if (!patch || typeof patch !== "object") return out;
  for (const [key, raw] of Object.entries(patch)) {
    if (!SETTINGS_SCHEMA[key]) continue;
    const value = coerceSetting(key, raw);
    if (value !== void 0) out[key] = value;
  }
  return out;
}
__name(normalizeSettingsPatch, "normalizeSettingsPatch");
function enabledProtocols(settings) {
  return String(settings.protocols || "").split(",").map((p) => p.trim().toLowerCase()).filter((p) => ["vless", "trojan", "ss"].includes(p));
}
__name(enabledProtocols, "enabledProtocols");
function parseList(value) {
  return String(value || "").split(/[\s,،]+/).map((s) => s.trim()).filter(Boolean);
}
__name(parseList, "parseList");
function parsePortList(value) {
  return parseList(value).map((p) => parseInt(p, 10)).filter((p) => Number.isFinite(p) && p > 0 && p < 65536);
}
__name(parsePortList, "parsePortList");

// src/lib/crypto.js
var enc = new TextEncoder();
var dec = new TextDecoder();
function utf8(str) {
  return enc.encode(str);
}
__name(utf8, "utf8");
function fromUtf8(buf) {
  return dec.decode(buf);
}
__name(fromUtf8, "fromUtf8");
function randomBytes(length) {
  const out = new Uint8Array(length);
  crypto.getRandomValues(out);
  return out;
}
__name(randomBytes, "randomBytes");
function toHex(input) {
  const bytes = input instanceof ArrayBuffer ? new Uint8Array(input) : input;
  let s = "";
  for (let i = 0; i < bytes.length; i++) s += bytes[i].toString(16).padStart(2, "0");
  return s;
}
__name(toHex, "toHex");
function concatBytes(...chunks) {
  let len = 0;
  for (const c of chunks) len += c.length;
  const out = new Uint8Array(len);
  let off = 0;
  for (const c of chunks) {
    out.set(c, off);
    off += c.length;
  }
  return out;
}
__name(concatBytes, "concatBytes");
function bytesEqual(a, b) {
  if (!a || !b || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a[i] ^ b[i];
  return diff === 0;
}
__name(bytesEqual, "bytesEqual");
function bytesToBase64(bytes) {
  let binary = "";
  const chunk = 32768;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}
__name(bytesToBase64, "bytesToBase64");
function base64ToBytes(b64) {
  const binary = atob(b64);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) out[i] = binary.charCodeAt(i);
  return out;
}
__name(base64ToBytes, "base64ToBytes");
function bytesToBase64Url(bytes) {
  return bytesToBase64(bytes).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
__name(bytesToBase64Url, "bytesToBase64Url");
function base64UrlToBytes(s) {
  const pad = s.length % 4 === 0 ? "" : "=".repeat(4 - s.length % 4);
  return base64ToBytes(s.replace(/-/g, "+").replace(/_/g, "/") + pad);
}
__name(base64UrlToBytes, "base64UrlToBytes");
function utf8ToBase64Url(str) {
  return bytesToBase64Url(utf8(str));
}
__name(utf8ToBase64Url, "utf8ToBase64Url");
function base64UrlToUtf8(str) {
  return fromUtf8(base64UrlToBytes(str));
}
__name(base64UrlToUtf8, "base64UrlToUtf8");
function utf8ToBase64(str) {
  return bytesToBase64(utf8(str));
}
__name(utf8ToBase64, "utf8ToBase64");
var SHA256_K = new Uint32Array([
  1116352408,
  1899447441,
  3049323471,
  3921009573,
  961987163,
  1508970993,
  2453635748,
  2870763221,
  3624381080,
  310598401,
  607225278,
  1426881987,
  1925078388,
  2162078206,
  2614888103,
  3248222580,
  3835390401,
  4022224774,
  264347078,
  604807628,
  770255983,
  1249150122,
  1555081692,
  1996064986,
  2554220882,
  2821834349,
  2952996808,
  3210313671,
  3336571891,
  3584528711,
  113926993,
  338241895,
  666307205,
  773529912,
  1294757372,
  1396182291,
  1695183700,
  1986661051,
  2177026350,
  2456956037,
  2730485921,
  2820302411,
  3259730800,
  3345764771,
  3516065817,
  3600352804,
  4094571909,
  275423344,
  430227734,
  506948616,
  659060556,
  883997877,
  958139571,
  1322822218,
  1537002063,
  1747873779,
  1955562222,
  2024104815,
  2227730452,
  2361852424,
  2428436474,
  2756734187,
  3204031479,
  3329325298
]);
var SHA224_IV = new Uint32Array([
  3238371032,
  914150663,
  812702999,
  4144912697,
  4290775857,
  1750603025,
  1694076839,
  3204075428
]);
function rotr(x, n) {
  return x >>> n | x << 32 - n;
}
__name(rotr, "rotr");
function sha256Block(h, block, w) {
  for (let i = 0; i < 16; i++) {
    w[i] = block[i * 4] << 24 | block[i * 4 + 1] << 16 | block[i * 4 + 2] << 8 | block[i * 4 + 3];
  }
  for (let i = 16; i < 64; i++) {
    const s0 = rotr(w[i - 15], 7) ^ rotr(w[i - 15], 18) ^ w[i - 15] >>> 3;
    const s1 = rotr(w[i - 2], 17) ^ rotr(w[i - 2], 19) ^ w[i - 2] >>> 10;
    w[i] = w[i - 16] + s0 + w[i - 7] + s1 | 0;
  }
  let [a, b, c, d, e, f, g, hh] = h;
  for (let i = 0; i < 64; i++) {
    const S1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
    const ch = e & f ^ ~e & g;
    const t1 = hh + S1 + ch + SHA256_K[i] + w[i] | 0;
    const S0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
    const maj = a & b ^ a & c ^ b & c;
    const t2 = S0 + maj | 0;
    hh = g;
    g = f;
    f = e;
    e = d + t1 | 0;
    d = c;
    c = b;
    b = a;
    a = t1 + t2 | 0;
  }
  h[0] = h[0] + a | 0;
  h[1] = h[1] + b | 0;
  h[2] = h[2] + c | 0;
  h[3] = h[3] + d | 0;
  h[4] = h[4] + e | 0;
  h[5] = h[5] + f | 0;
  h[6] = h[6] + g | 0;
  h[7] = h[7] + hh | 0;
}
__name(sha256Block, "sha256Block");
function sha224(data) {
  const bytes = data instanceof Uint8Array ? data : utf8(data);
  const bitLen = bytes.length * 8;
  const withPad = new Uint8Array((bytes.length + 9 >> 6) + 1 << 6);
  withPad.set(bytes);
  withPad[bytes.length] = 128;
  const dv = new DataView(withPad.buffer);
  dv.setUint32(withPad.length - 8, Math.floor(bitLen / 4294967296));
  dv.setUint32(withPad.length - 4, bitLen >>> 0);
  const h = new Int32Array(SHA224_IV);
  const w = new Int32Array(64);
  for (let off = 0; off < withPad.length; off += 64) {
    sha256Block(h, withPad.subarray(off, off + 64), w);
  }
  const out = new Uint8Array(28);
  for (let i = 0; i < 7; i++) {
    out[i * 4] = h[i] >>> 24 & 255;
    out[i * 4 + 1] = h[i] >>> 16 & 255;
    out[i * 4 + 2] = h[i] >>> 8 & 255;
    out[i * 4 + 3] = h[i] & 255;
  }
  return out;
}
__name(sha224, "sha224");
function sha224Hex(data) {
  return toHex(sha224(data));
}
__name(sha224Hex, "sha224Hex");
var MD5_S = [
  7,
  12,
  17,
  22,
  7,
  12,
  17,
  22,
  7,
  12,
  17,
  22,
  7,
  12,
  17,
  22,
  5,
  9,
  14,
  20,
  5,
  9,
  14,
  20,
  5,
  9,
  14,
  20,
  5,
  9,
  14,
  20,
  4,
  11,
  16,
  23,
  4,
  11,
  16,
  23,
  4,
  11,
  16,
  23,
  4,
  11,
  16,
  23,
  6,
  10,
  15,
  21,
  6,
  10,
  15,
  21,
  6,
  10,
  15,
  21,
  6,
  10,
  15,
  21
];
var MD5_K = new Uint32Array(64);
for (let i = 0; i < 64; i++) MD5_K[i] = Math.floor(Math.abs(Math.sin(i + 1)) * 4294967296) >>> 0;
function md5(data) {
  const bytes = data instanceof Uint8Array ? data : utf8(data);
  const bitLen = bytes.length * 8;
  const withPad = new Uint8Array((bytes.length + 9 >> 6) + 1 << 6);
  withPad.set(bytes);
  withPad[bytes.length] = 128;
  const dv = new DataView(withPad.buffer);
  dv.setUint32(withPad.length - 8, bitLen >>> 0, true);
  dv.setUint32(withPad.length - 4, Math.floor(bitLen / 4294967296), true);
  let a0 = 1732584193;
  let b0 = 4023233417;
  let c0 = 2562383102;
  let d0 = 271733878;
  const M = new Uint32Array(16);
  for (let off = 0; off < withPad.length; off += 64) {
    for (let i = 0; i < 16; i++) {
      M[i] = withPad[off + i * 4] | withPad[off + i * 4 + 1] << 8 | withPad[off + i * 4 + 2] << 16 | withPad[off + i * 4 + 3] << 24;
    }
    let A = a0;
    let B = b0;
    let C = c0;
    let D = d0;
    for (let i = 0; i < 64; i++) {
      let F;
      let g;
      if (i < 16) {
        F = B & C | ~B & D;
        g = i;
      } else if (i < 32) {
        F = D & B | ~D & C;
        g = (5 * i + 1) % 16;
      } else if (i < 48) {
        F = B ^ C ^ D;
        g = (3 * i + 5) % 16;
      } else {
        F = C ^ (B | ~D);
        g = 7 * i % 16;
      }
      F = F + A + MD5_K[i] + M[g] | 0;
      A = D;
      D = C;
      C = B;
      B = B + (F << MD5_S[i] | F >>> 32 - MD5_S[i]) | 0;
    }
    a0 = a0 + A | 0;
    b0 = b0 + B | 0;
    c0 = c0 + C | 0;
    d0 = d0 + D | 0;
  }
  const out = new Uint8Array(16);
  const outDv = new DataView(out.buffer);
  outDv.setUint32(0, a0 >>> 0, true);
  outDv.setUint32(4, b0 >>> 0, true);
  outDv.setUint32(8, c0 >>> 0, true);
  outDv.setUint32(12, d0 >>> 0, true);
  return out;
}
__name(md5, "md5");
function evpBytesToKey(password, keyLen) {
  const pw = utf8(password);
  let prev = new Uint8Array(0);
  const out = new Uint8Array(0);
  const chunks = [];
  let total = 0;
  while (total < keyLen) {
    prev = md5(concatBytes(prev, pw));
    chunks.push(prev);
    total += prev.length;
  }
  return concatBytes(out, ...chunks).subarray(0, keyLen);
}
__name(evpBytesToKey, "evpBytesToKey");
async function hmacSha256(keyBytes, messageBytes) {
  const key = await crypto.subtle.importKey(
    "raw",
    keyBytes instanceof Uint8Array ? keyBytes : utf8(keyBytes),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const sig = await crypto.subtle.sign("HMAC", key, messageBytes instanceof Uint8Array ? messageBytes : utf8(messageBytes));
  return new Uint8Array(sig);
}
__name(hmacSha256, "hmacSha256");
var PBKDF2_ITERATIONS = 1e5;
async function hashPassword(password, iterations = PBKDF2_ITERATIONS) {
  const salt = randomBytes(16);
  const hash = await pbkdf2(password, salt, iterations, 32);
  return `pbkdf2$sha256$${iterations}$${bytesToBase64(salt)}$${bytesToBase64(hash)}`;
}
__name(hashPassword, "hashPassword");
async function verifyPassword(password, stored) {
  try {
    const parts = String(stored).split("$");
    if (parts.length !== 5 || parts[0] !== "pbkdf2") return false;
    const iterations = parseInt(parts[2], 10);
    const salt = base64ToBytes(parts[3]);
    const expected = base64ToBytes(parts[4]);
    const actual = await pbkdf2(password, salt, iterations || PBKDF2_ITERATIONS, expected.length);
    return bytesEqual(actual, expected);
  } catch {
    return false;
  }
}
__name(verifyPassword, "verifyPassword");
async function pbkdf2(password, salt, iterations, length) {
  const key = await crypto.subtle.importKey("raw", utf8(password), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits({ name: "PBKDF2", salt, iterations, hash: "SHA-256" }, key, length * 8);
  return new Uint8Array(bits);
}
__name(pbkdf2, "pbkdf2");
async function signJwt(payload, secret, expiresInSeconds = 43200) {
  const header = { alg: "HS256", typ: "JWT" };
  const now = Math.floor(Date.now() / 1e3);
  const body = { ...payload, iat: now, exp: now + expiresInSeconds };
  const data = `${utf8ToBase64Url(JSON.stringify(header))}.${utf8ToBase64Url(JSON.stringify(body))}`;
  const sig = await hmacSha256(utf8(secret), utf8(data));
  return `${data}.${bytesToBase64Url(sig)}`;
}
__name(signJwt, "signJwt");
async function verifyJwt(token, secret) {
  if (typeof token !== "string") return null;
  const parts = token.split(".");
  if (parts.length !== 3) return null;
  const data = `${parts[0]}.${parts[1]}`;
  const expected = await hmacSha256(utf8(secret), utf8(data));
  let given;
  try {
    given = base64UrlToBytes(parts[2]);
  } catch {
    return null;
  }
  if (!bytesEqual(expected, given)) return null;
  try {
    const payload = JSON.parse(base64UrlToUtf8(parts[1]));
    if (payload.exp && payload.exp < Math.floor(Date.now() / 1e3)) return null;
    return payload;
  } catch {
    return null;
  }
}
__name(verifyJwt, "verifyJwt");
function uuidBytesToString(bytes) {
  const hex = toHex(bytes);
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}
__name(uuidBytesToString, "uuidBytesToString");
function randomHex(bytes = 16) {
  return toHex(randomBytes(bytes));
}
__name(randomHex, "randomHex");
function randomToken(bytes = 18) {
  let out = "";
  const alphabet = "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";
  const raw = randomBytes(bytes);
  for (let i = 0; i < raw.length; i++) out += alphabet[raw[i] % alphabet.length];
  return out;
}
__name(randomToken, "randomToken");
function randomPassword(length = 20) {
  const alphabet = "abcdefghijkmnopqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const raw = randomBytes(length);
  let out = "";
  for (let i = 0; i < length; i++) out += alphabet[raw[i] % alphabet.length];
  return out;
}
__name(randomPassword, "randomPassword");

// src/lib/utils.js
var GB = 1024 ** 3;
var MB = 1024 ** 2;
function humanBytes(bytes, digits = 2) {
  const n = Number(bytes) || 0;
  if (n <= 0) return "0 B";
  const units = ["B", "KB", "MB", "GB", "TB", "PB"];
  const i = Math.min(units.length - 1, Math.floor(Math.log(n) / Math.log(1024)));
  const v = n / 1024 ** i;
  return `${i === 0 ? v.toFixed(0) : v.toFixed(digits)} ${units[i]}`;
}
__name(humanBytes, "humanBytes");
function parseSize(input) {
  if (input === null || input === void 0 || input === "") return 0;
  if (typeof input === "number") return Math.max(0, Math.round(input));
  const s = String(input).trim().toLowerCase().replace(/\s+/g, "");
  const m = /^([\d.]+)\s*(b|kb|mb|gb|tb|kib|mib|gib|tib)?$/.exec(s);
  if (!m) return 0;
  const value = parseFloat(m[1]);
  if (!Number.isFinite(value) || value <= 0) return 0;
  const mult = { b: 1, kb: 1024, mb: MB, gb: GB, tb: 1024 ** 4, kib: 1024, mib: MB, gib: GB, tib: 1024 ** 4 }[m[2] || "b"];
  return Math.round(value * mult);
}
__name(parseSize, "parseSize");
function nowSec() {
  return Math.floor(Date.now() / 1e3);
}
__name(nowSec, "nowSec");
function dayKey(ts = Date.now()) {
  return new Date(ts).toISOString().slice(0, 10);
}
__name(dayKey, "dayKey");
function parseDateToSec(input) {
  if (input === null || input === void 0 || input === "" || input === 0) return null;
  if (typeof input === "number") {
    return input > 1e12 ? Math.floor(input / 1e3) : Math.floor(input);
  }
  const s = String(input).trim();
  if (/^\d+$/.test(s)) {
    const n = parseInt(s, 10);
    return n > 1e12 ? Math.floor(n / 1e3) : n;
  }
  const ts = Date.parse(s.length <= 10 ? `${s}T23:59:59Z` : s);
  return Number.isFinite(ts) ? Math.floor(ts / 1e3) : null;
}
__name(parseDateToSec, "parseDateToSec");
function escapeHtml(str) {
  return String(str ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}
__name(escapeHtml, "escapeHtml");
function slugifyName(name, fallback = "user") {
  const s = String(name || "").trim().replace(/[\u200c\u200f\u200e]/g, "").replace(/[^\w\u0600-\u06FF\- ]+/g, "").replace(/\s+/g, "-").slice(0, 40);
  return s || fallback;
}
__name(slugifyName, "slugifyName");
function normalizeIp(ip) {
  if (!ip) return "";
  let s = String(ip).trim();
  if (s.startsWith("::ffff:") && s.includes(".")) s = s.slice(7);
  return s;
}
__name(normalizeIp, "normalizeIp");
function isIPv4(str) {
  const parts = String(str).split(".");
  if (parts.length !== 4) return false;
  return parts.every((p) => /^\d{1,3}$/.test(p) && Number(p) <= 255);
}
__name(isIPv4, "isIPv4");
function isIPv6(str) {
  const s = String(str);
  if (!s.includes(":")) return false;
  if (s.includes("::") && s.indexOf("::") !== s.lastIndexOf("::")) return false;
  return /^[0-9a-fA-F:.]+$/.test(s) && s.length <= 45;
}
__name(isIPv6, "isIPv6");
var PRIVATE_V4 = [
  [/^0\./, "this-network"],
  [/^10\./, "private"],
  [/^100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\./, "cgnat"],
  [/^127\./, "loopback"],
  [/^169\.254\./, "link-local"],
  [/^172\.(1[6-9]|2\d|3[01])\./, "private"],
  [/^192\.0\.0\./, "ietf"],
  [/^192\.168\./, "private"],
  [/^198\.1[89]\./, "benchmark"],
  [/^2(2[4-9]|3\d)\./, "multicast"],
  [/^255\./, "broadcast"]
];
var PRIVATE_V6 = [
  [/^::1$/, "loopback"],
  [/^::$/, "unspecified"],
  [/^f[cd]/i, "unique-local"],
  [/^fe[89ab]/i, "link-local"],
  [/^ff/i, "multicast"],
  [/^::ffff:/i, "mapped"],
  [/^100::/i, "discard"]
];
function isBlockedDestination(host) {
  const h = normalizeIp(String(host || "").toLowerCase());
  if (!h) return true;
  if (h === "localhost" || h.endsWith(".localhost") || h.endsWith(".internal") || h.endsWith(".local")) return true;
  if (isIPv4(h)) {
    for (const [re] of PRIVATE_V4) if (re.test(h)) return true;
    return false;
  }
  if (isIPv6(h)) {
    for (const [re] of PRIVATE_V6) if (re.test(h)) return true;
    return false;
  }
  return false;
}
__name(isBlockedDestination, "isBlockedDestination");
function json(data, init = {}) {
  const headers = new Headers(init.headers || {});
  headers.set("content-type", "application/json; charset=utf-8");
  headers.set("cache-control", "no-store");
  return new Response(JSON.stringify(data), { ...init, headers });
}
__name(json, "json");
function ok(data = {}, init = {}) {
  return json({ ok: true, ...data }, init);
}
__name(ok, "ok");
function fail(message, status = 400, extra = {}) {
  return json({ ok: false, error: message, ...extra }, { status });
}
__name(fail, "fail");
function getClientIp(request) {
  return normalizeIp(
    request.headers.get("cf-connecting-ip") || request.headers.get("x-real-ip") || (request.headers.get("x-forwarded-for") || "").split(",")[0] || ""
  );
}
__name(getClientIp, "getClientIp");
function getCookie(request, name) {
  const cookie = request.headers.get("cookie") || "";
  for (const part of cookie.split(";")) {
    const idx = part.indexOf("=");
    if (idx === -1) continue;
    if (part.slice(0, idx).trim() === name) return decodeURIComponent(part.slice(idx + 1).trim());
  }
  return null;
}
__name(getCookie, "getCookie");
function setCookie(name, value, opts = {}) {
  const parts = [`${name}=${encodeURIComponent(value)}`];
  parts.push(`Path=${opts.path || "/"}`);
  if (opts.maxAge !== void 0) parts.push(`Max-Age=${opts.maxAge}`);
  if (opts.httpOnly !== false) parts.push("HttpOnly");
  parts.push(`SameSite=${opts.sameSite || "Lax"}`);
  if (opts.secure !== false) parts.push("Secure");
  return parts.join("; ");
}
__name(setCookie, "setCookie");
async function readJson(request, limit = 256 * 1024) {
  const len = Number(request.headers.get("content-length") || 0);
  if (len > limit) throw new Error("payload too large");
  const raw = await request.text();
  if (raw.length > limit) throw new Error("payload too large");
  if (!raw) return {};
  try {
    return JSON.parse(raw);
  } catch {
    throw new Error("invalid JSON body");
  }
}
__name(readJson, "readJson");
function isSameOrigin(request, url) {
  const origin = request.headers.get("origin");
  if (!origin) {
    const referer = request.headers.get("referer");
    if (!referer) return true;
    try {
      return new URL(referer).host === url.host;
    } catch {
      return false;
    }
  }
  try {
    const o = new URL(origin);
    return o.host === url.host;
  } catch {
    return false;
  }
}
__name(isSameOrigin, "isSameOrigin");

// src/lib/store.js
var StorageUnavailableError = class extends Error {
  static {
    __name(this, "StorageUnavailableError");
  }
  constructor(message = "D1 database is not bound") {
    super(message);
    this.name = "StorageUnavailableError";
    this.code = "NO_DB";
  }
};
var schemaPromise = null;
var settingsCache = null;
var settingsCacheAt = 0;
var SETTINGS_TTL = 15e3;
function db(env) {
  const database = env?.DB || env?.D1 || globalThis.__DB__;
  if (!database || typeof database.prepare !== "function") throw new StorageUnavailableError();
  return database;
}
__name(db, "db");
function hasDatabase(env) {
  const database = env?.DB || env?.D1;
  return Boolean(database && typeof database.prepare === "function");
}
__name(hasDatabase, "hasDatabase");
async function ensureSchema(env) {
  if (schemaPromise) return schemaPromise;
  const database = db(env);
  schemaPromise = (async () => {
    const statements = SCHEMA_STATEMENTS.map((s) => database.prepare(s));
    try {
      await database.batch(statements);
    } catch (err) {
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
__name(ensureSchema, "ensureSchema");
async function bootstrapSecrets(env) {
  const secret = await rawSetting(env, "jwt_secret");
  if (!secret) {
    await setSetting(env, "jwt_secret", randomHex(32));
  }
  const installId = await rawSetting(env, "install_id");
  if (!installId) await setSetting(env, "install_id", randomToken(10));
  await setSetting(env, "schema_version", "1");
}
__name(bootstrapSecrets, "bootstrapSecrets");
async function bootstrapAdmin(env) {
  const existing = await db(env).prepare("SELECT COUNT(*) AS c FROM admins").first();
  if (Number(existing?.c || 0) > 0) return;
  const password = env.ADMIN_PASSWORD || env.PANEL_PASSWORD;
  if (!password) return;
  const username = env.ADMIN_USERNAME || "admin";
  await createAdmin(env, { username, password, role: "owner" });
}
__name(bootstrapAdmin, "bootstrapAdmin");
async function rawSetting(env, key) {
  const row = await db(env).prepare("SELECT value FROM settings WHERE key = ?").bind(key).first();
  return row ? row.value : null;
}
__name(rawSetting, "rawSetting");
async function getSettings(env, { fresh = false } = {}) {
  const now = Date.now();
  if (!fresh && settingsCache && now - settingsCacheAt < SETTINGS_TTL) return settingsCache;
  let rows = [];
  try {
    const res = await db(env).prepare("SELECT key, value FROM settings").all();
    rows = res.results || [];
  } catch (err) {
    throw err;
  }
  const merged = { ...DEFAULT_SETTINGS };
  const internal = {};
  for (const row of rows) {
    if (SETTINGS_SCHEMA[row.key]) {
      const schema = SETTINGS_SCHEMA[row.key];
      merged[row.key] = schema.type === "int" ? parseInt(row.value, 10) : schema.type === "bool" ? row.value === "1" ? 1 : 0 : row.value;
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
__name(getSettings, "getSettings");
function invalidateSettingsCache() {
  settingsCache = null;
  settingsCacheAt = 0;
  publicInfoCache = null;
  publicInfoCacheAt = 0;
}
__name(invalidateSettingsCache, "invalidateSettingsCache");
async function setSetting(env, key, value) {
  await db(env).prepare("INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value").bind(key, String(value)).run();
  invalidateSettingsCache();
}
__name(setSetting, "setSetting");
async function saveSettings(env, patch) {
  const clean = normalizeSettingsPatch(patch);
  const statements = Object.entries(clean).map(
    ([key, value]) => db(env).prepare("INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value").bind(key, String(value))
  );
  if (statements.length) await db(env).batch(statements);
  invalidateSettingsCache();
  return getSettings(env, { fresh: true });
}
__name(saveSettings, "saveSettings");
async function getJwtSecret(env) {
  let secret = await rawSetting(env, "jwt_secret");
  if (!secret) {
    secret = randomHex(32);
    await setSetting(env, "jwt_secret", secret);
  }
  return secret;
}
__name(getJwtSecret, "getJwtSecret");
async function countAdmins(env) {
  const row = await db(env).prepare("SELECT COUNT(*) AS c FROM admins").first();
  return Number(row?.c || 0);
}
__name(countAdmins, "countAdmins");
async function createAdmin(env, { username, password, role = "owner" }) {
  const hash = await hashPassword(password);
  const res = await db(env).prepare("INSERT INTO admins (username, password_hash, role, created_at) VALUES (?, ?, ?, ?)").bind(String(username).toLowerCase().slice(0, 40), hash, role, nowSec()).run();
  return res?.meta?.last_row_id ?? null;
}
__name(createAdmin, "createAdmin");
async function getAdminByUsername(env, username) {
  return db(env).prepare("SELECT * FROM admins WHERE username = ?").bind(String(username).toLowerCase()).first();
}
__name(getAdminByUsername, "getAdminByUsername");
async function getAdmin(env, id) {
  return db(env).prepare("SELECT * FROM admins WHERE id = ?").bind(id).first();
}
__name(getAdmin, "getAdmin");
async function listAdmins(env) {
  const res = await db(env).prepare("SELECT id, username, role, created_at, last_login_at, last_login_ip FROM admins ORDER BY id").all();
  return res.results || [];
}
__name(listAdmins, "listAdmins");
async function updateAdminPassword(env, id, password) {
  const hash = await hashPassword(password);
  await db(env).prepare("UPDATE admins SET password_hash = ? WHERE id = ?").bind(hash, id).run();
}
__name(updateAdminPassword, "updateAdminPassword");
async function deleteAdmin(env, id) {
  await db(env).prepare("DELETE FROM admins WHERE id = ?").bind(id).run();
}
__name(deleteAdmin, "deleteAdmin");
async function touchAdminLogin(env, id, ip) {
  await db(env).prepare("UPDATE admins SET last_login_at = ?, last_login_ip = ? WHERE id = ?").bind(nowSec(), ip || null, id).run();
}
__name(touchAdminLogin, "touchAdminLogin");
async function checkLoginRate(env, ip, maxAttempts = 8, windowSec = 600) {
  const row = await db(env).prepare("SELECT count, ts FROM login_attempts WHERE ip = ?").bind(ip).first();
  const now = nowSec();
  if (!row || now - row.ts > windowSec) return { blocked: false, remaining: maxAttempts };
  if (row.count >= maxAttempts) {
    return { blocked: true, retryAfter: Math.max(1, windowSec - (now - row.ts)), remaining: 0 };
  }
  return { blocked: false, remaining: Math.max(0, maxAttempts - row.count) };
}
__name(checkLoginRate, "checkLoginRate");
async function registerLoginFailure(env, ip, windowSec = 600) {
  const now = nowSec();
  const row = await db(env).prepare("SELECT count, ts FROM login_attempts WHERE ip = ?").bind(ip).first();
  if (!row || now - row.ts > windowSec) {
    await db(env).prepare("INSERT INTO login_attempts (ip, count, ts) VALUES (?, 1, ?) ON CONFLICT(ip) DO UPDATE SET count = 1, ts = excluded.ts").bind(ip, now).run();
  } else {
    await db(env).prepare("UPDATE login_attempts SET count = count + 1, ts = ? WHERE ip = ?").bind(now, ip).run();
  }
}
__name(registerLoginFailure, "registerLoginFailure");
async function clearLoginFailures(env, ip) {
  await db(env).prepare("DELETE FROM login_attempts WHERE ip = ?").bind(ip).run();
}
__name(clearLoginFailures, "clearLoginFailures");
var PUBLIC_USER_FIELDS = `id, name, uuid, trojan_password, ss_password, sub_token, protocols,
  quota_bytes, up_bytes, down_bytes, used_bytes, expires_at, enabled, max_conns, note,
  created_at, updated_at, last_seen_at, last_ip, total_conns`;
function userStatus(user, now = nowSec()) {
  if (!user) return "unknown";
  if (!Number(user.enabled)) return "disabled";
  if (user.expires_at && Number(user.expires_at) <= now) return "expired";
  if (Number(user.quota_bytes) > 0 && Number(user.used_bytes) >= Number(user.quota_bytes)) return "depleted";
  return "active";
}
__name(userStatus, "userStatus");
function rejectReason(user, now = nowSec()) {
  if (!user) return "not-found";
  if (!Number(user.enabled)) return "disabled";
  if (user.expires_at && Number(user.expires_at) <= now) return "expired";
  if (Number(user.quota_bytes) > 0 && Number(user.used_bytes) >= Number(user.quota_bytes)) return "quota";
  return null;
}
__name(rejectReason, "rejectReason");
async function createUser(env, input = {}) {
  const settings = await getSettings(env);
  const now = nowSec();
  const quotaBytes = input.quota_bytes !== void 0 ? Math.max(0, parseInt(input.quota_bytes, 10) || 0) : Math.max(0, Math.round((Number(settings.default_quota_gb) || 0) * 1024 ** 3));
  let expiresAt = null;
  if (input.expires_at !== void 0 && input.expires_at !== null && input.expires_at !== "") {
    expiresAt = parseDateToSec(input.expires_at);
  } else if (Number(settings.default_expire_days) > 0) {
    expiresAt = now + Number(settings.default_expire_days) * 86400;
  }
  const name = String(input.name || "").trim().slice(0, 60) || `user-${randomToken(4).toLowerCase()}`;
  const trojanPassword = input.trojan_password || randomPassword(18);
  const row = {
    name,
    uuid: (input.uuid || "").trim().toLowerCase() || crypto.randomUUID(),
    trojan_hash: sha224Hex(trojanPassword),
    trojan_password: trojanPassword,
    ss_password: input.ss_password || randomPassword(16),
    sub_token: randomToken(20),
    protocols: Array.isArray(input.protocols) ? input.protocols.join(",") : String(input.protocols || "vless,trojan,ss"),
    quota_bytes: quotaBytes,
    expires_at: expiresAt,
    enabled: input.enabled === void 0 ? 1 : input.enabled ? 1 : 0,
    max_conns: input.max_conns !== void 0 ? Math.max(0, parseInt(input.max_conns, 10) || 0) : Math.max(0, parseInt(settings.default_max_conns, 10) || 0),
    note: String(input.note || "").slice(0, 500),
    created_at: now,
    updated_at: now
  };
  const res = await db(env).prepare(
    `INSERT INTO users (name, uuid, trojan_password, trojan_hash, ss_password, sub_token, protocols, quota_bytes,
        expires_at, enabled, max_conns, note, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).bind(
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
    row.updated_at
  ).run();
  return getUser(env, res?.meta?.last_row_id);
}
__name(createUser, "createUser");
async function updateUser(env, id, patch = {}) {
  const sets = [];
  const values = [];
  if (patch.name !== void 0) {
    sets.push("name = ?");
    values.push(String(patch.name).slice(0, 60));
  }
  if (patch.uuid !== void 0) {
    sets.push("uuid = ?");
    values.push(String(patch.uuid).trim().toLowerCase());
  }
  if (patch.sub_token !== void 0) {
    sets.push("sub_token = ?");
    values.push(String(patch.sub_token));
  }
  if (patch.trojan_password !== void 0) {
    sets.push("trojan_password = ?", "trojan_hash = ?");
    values.push(String(patch.trojan_password), sha224Hex(String(patch.trojan_password)));
  }
  if (patch.ss_password !== void 0) {
    sets.push("ss_password = ?");
    values.push(String(patch.ss_password));
  }
  if (patch.protocols !== void 0) {
    const list = Array.isArray(patch.protocols) ? patch.protocols : String(patch.protocols).split(",");
    sets.push("protocols = ?");
    values.push(list.map((p) => String(p).trim()).filter(Boolean).join(","));
  }
  if (patch.quota_bytes !== void 0) {
    sets.push("quota_bytes = ?");
    values.push(Math.max(0, parseInt(patch.quota_bytes, 10) || 0));
  }
  if (patch.expires_at !== void 0) {
    sets.push("expires_at = ?");
    values.push(patch.expires_at === null || patch.expires_at === "" ? null : parseDateToSec(patch.expires_at));
  }
  if (patch.enabled !== void 0) {
    sets.push("enabled = ?");
    values.push(patch.enabled ? 1 : 0);
  }
  if (patch.max_conns !== void 0) {
    sets.push("max_conns = ?");
    values.push(Math.max(0, parseInt(patch.max_conns, 10) || 0));
  }
  if (patch.note !== void 0) {
    sets.push("note = ?");
    values.push(String(patch.note).slice(0, 500));
  }
  if (!sets.length) return getUser(env, id);
  sets.push("updated_at = ?");
  values.push(nowSec());
  values.push(id);
  await db(env).prepare(`UPDATE users SET ${sets.join(", ")} WHERE id = ?`).bind(...values).run();
  return getUser(env, id);
}
__name(updateUser, "updateUser");
async function getUser(env, id) {
  return db(env).prepare(`SELECT ${PUBLIC_USER_FIELDS} FROM users WHERE id = ?`).bind(id).first();
}
__name(getUser, "getUser");
async function getUserByUuid(env, uuid) {
  return db(env).prepare(`SELECT ${PUBLIC_USER_FIELDS} FROM users WHERE uuid = ?`).bind(String(uuid).toLowerCase()).first();
}
__name(getUserByUuid, "getUserByUuid");
async function getUserByTrojanHash(env, hashHex) {
  return db(env).prepare(`SELECT ${PUBLIC_USER_FIELDS} FROM users WHERE trojan_hash = ?`).bind(String(hashHex).toLowerCase()).first();
}
__name(getUserByTrojanHash, "getUserByTrojanHash");
async function listSsCandidates(env, limit = 100) {
  const res = await db(env).prepare(`SELECT ${PUBLIC_USER_FIELDS} FROM users WHERE enabled = 1 ORDER BY id DESC LIMIT ?`).bind(limit).all();
  return res.results || [];
}
__name(listSsCandidates, "listSsCandidates");
async function getUserBySubToken(env, token) {
  return db(env).prepare(`SELECT ${PUBLIC_USER_FIELDS} FROM users WHERE sub_token = ?`).bind(String(token)).first();
}
__name(getUserBySubToken, "getUserBySubToken");
async function deleteUser(env, id) {
  await db(env).prepare("DELETE FROM users WHERE id = ?").bind(id).run();
  await db(env).prepare("DELETE FROM usage_daily WHERE user_id = ?").bind(id).run();
  await db(env).prepare("DELETE FROM conn_logs WHERE user_id = ?").bind(id).run();
}
__name(deleteUser, "deleteUser");
async function deleteUsers(env, ids) {
  const list = ids.map((i) => parseInt(i, 10)).filter(Number.isFinite);
  if (!list.length) return 0;
  const marks = list.map(() => "?").join(",");
  await db(env).batch([
    db(env).prepare(`DELETE FROM users WHERE id IN (${marks})`).bind(...list),
    db(env).prepare(`DELETE FROM usage_daily WHERE user_id IN (${marks})`).bind(...list),
    db(env).prepare(`DELETE FROM conn_logs WHERE user_id IN (${marks})`).bind(...list)
  ]);
  return list.length;
}
__name(deleteUsers, "deleteUsers");
async function resetUserTraffic(env, id) {
  await db(env).prepare("UPDATE users SET up_bytes = 0, down_bytes = 0, used_bytes = 0, updated_at = ? WHERE id = ?").bind(nowSec(), id).run();
}
__name(resetUserTraffic, "resetUserTraffic");
async function bulkUpdate(env, ids, patch) {
  const list = ids.map((i) => parseInt(i, 10)).filter(Number.isFinite);
  if (!list.length) return 0;
  const sets = [];
  const values = [];
  if (patch.enabled !== void 0) {
    sets.push("enabled = ?");
    values.push(patch.enabled ? 1 : 0);
  }
  if (patch.quota_bytes !== void 0) {
    sets.push("quota_bytes = ?");
    values.push(Math.max(0, parseInt(patch.quota_bytes, 10) || 0));
  }
  if (patch.expires_at !== void 0) {
    sets.push("expires_at = ?");
    values.push(patch.expires_at === null ? null : parseDateToSec(patch.expires_at));
  }
  if (!sets.length) return 0;
  sets.push("updated_at = ?");
  values.push(nowSec());
  const marks = list.map(() => "?").join(",");
  await db(env).prepare(`UPDATE users SET ${sets.join(", ")} WHERE id IN (${marks})`).bind(...values, ...list).run();
  return list.length;
}
__name(bulkUpdate, "bulkUpdate");
var SORT_MAP = {
  created: "created_at DESC",
  created_asc: "created_at ASC",
  used: "used_bytes DESC",
  used_asc: "used_bytes ASC",
  name: "name COLLATE NOCASE ASC",
  expiry: "expires_at IS NULL, expires_at ASC",
  last_seen: "last_seen_at IS NULL, last_seen_at DESC",
  id: "id DESC"
};
async function listUsers(env, { search = "", status = "all", page = 1, perPage = 20, sort = "id" } = {}) {
  const now = nowSec();
  const where = [];
  const params = [];
  if (search) {
    where.push("(name LIKE ? OR uuid LIKE ? OR note LIKE ? OR last_ip LIKE ? OR trojan_password LIKE ?)");
    const like = `%${search}%`;
    params.push(like, like, like, like, like);
  }
  switch (status) {
    case "active":
      where.push("enabled = 1 AND (expires_at IS NULL OR expires_at > ?) AND (quota_bytes = 0 OR used_bytes < quota_bytes)");
      params.push(now);
      break;
    case "disabled":
      where.push("enabled = 0");
      break;
    case "expired":
      where.push("expires_at IS NOT NULL AND expires_at <= ?");
      params.push(now);
      break;
    case "depleted":
      where.push("quota_bytes > 0 AND used_bytes >= quota_bytes");
      break;
    case "online":
      where.push("last_seen_at IS NOT NULL AND last_seen_at > ?");
      params.push(now - 300);
      break;
    default:
      break;
  }
  const whereSql = where.length ? `WHERE ${where.join(" AND ")}` : "";
  const order = SORT_MAP[sort] || SORT_MAP.id;
  const limit = Math.min(200, Math.max(1, perPage));
  const offset = (Math.max(1, page) - 1) * limit;
  const [rows, countRow] = await Promise.all([
    db(env).prepare(`SELECT ${PUBLIC_USER_FIELDS} FROM users ${whereSql} ORDER BY ${order} LIMIT ? OFFSET ?`).bind(...params, limit, offset).all(),
    db(env).prepare(`SELECT COUNT(*) AS c FROM users ${whereSql}`).bind(...params).first()
  ]);
  return {
    users: rows.results || [],
    total: Number(countRow?.c || 0),
    page: Math.max(1, page),
    perPage: limit,
    pages: Math.max(1, Math.ceil(Number(countRow?.c || 0) / limit))
  };
}
__name(listUsers, "listUsers");
async function countUsers(env) {
  const row = await db(env).prepare("SELECT COUNT(*) AS c FROM users").first();
  return Number(row?.c || 0);
}
__name(countUsers, "countUsers");
async function addUsage(env, userId, { up = 0, down = 0, ip = null, country = null, conns = 0 } = {}) {
  if (!userId) return;
  const now = nowSec();
  const day = dayKey();
  const upInt = Math.max(0, Math.round(up));
  const downInt = Math.max(0, Math.round(down));
  const statements = [
    db(env).prepare(
      `UPDATE users
            SET up_bytes = up_bytes + ?, down_bytes = down_bytes + ?, used_bytes = used_bytes + ?,
                last_seen_at = ?, last_ip = COALESCE(?, last_ip), total_conns = total_conns + ?
          WHERE id = ?`
    ).bind(upInt, downInt, upInt + downInt, now, ip || null, conns, userId),
    db(env).prepare(
      `INSERT INTO usage_daily (day, user_id, up_bytes, down_bytes, conns)
         VALUES (?, ?, ?, ?, ?)
         ON CONFLICT(day, user_id) DO UPDATE SET
           up_bytes = up_bytes + excluded.up_bytes,
           down_bytes = down_bytes + excluded.down_bytes,
           conns = conns + excluded.conns`
    ).bind(day, userId, upInt, downInt, conns)
  ];
  try {
    await db(env).batch(statements);
  } catch (err) {
    console.error("addUsage failed", err?.message);
  }
}
__name(addUsage, "addUsage");
async function fetchQuotaState(env, userId) {
  const row = await db(env).prepare("SELECT used_bytes, quota_bytes, enabled, expires_at FROM users WHERE id = ?").bind(userId).first();
  return row || null;
}
__name(fetchQuotaState, "fetchQuotaState");
async function logConnectionStart(env, entry) {
  const res = await db(env).prepare(
    `INSERT INTO conn_logs (user_id, username, proto, ip, country, host, port, started_at, ua, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).bind(
    entry.user_id || null,
    entry.username || null,
    entry.proto || null,
    entry.ip || null,
    entry.country || null,
    entry.host || null,
    entry.port || null,
    entry.started_at || nowSec(),
    entry.ua ? String(entry.ua).slice(0, 200) : null,
    entry.status || "open"
  ).run();
  return res?.meta?.last_row_id ?? null;
}
__name(logConnectionStart, "logConnectionStart");
async function logConnectionEnd(env, id, { up = 0, down = 0, duration = 0, status = "ok" } = {}) {
  if (!id) return;
  await db(env).prepare("UPDATE conn_logs SET up_bytes = ?, down_bytes = ?, duration = ?, ended_at = ?, status = ? WHERE id = ?").bind(Math.round(up), Math.round(down), Math.round(duration), nowSec(), status, id).run();
}
__name(logConnectionEnd, "logConnectionEnd");
async function listLogs(env, { page = 1, perPage = 25, userId = null, proto = null, search = "" } = {}) {
  const where = [];
  const params = [];
  if (userId) {
    where.push("user_id = ?");
    params.push(userId);
  }
  if (proto) {
    where.push("proto = ?");
    params.push(proto);
  }
  if (search) {
    where.push("(host LIKE ? OR ip LIKE ? OR username LIKE ?)");
    const like = `%${search}%`;
    params.push(like, like, like);
  }
  const whereSql = where.length ? `WHERE ${where.join(" AND ")}` : "";
  const limit = Math.min(200, Math.max(1, perPage));
  const offset = (Math.max(1, page) - 1) * limit;
  const [rows, countRow] = await Promise.all([
    db(env).prepare(`SELECT * FROM conn_logs ${whereSql} ORDER BY id DESC LIMIT ? OFFSET ?`).bind(...params, limit, offset).all(),
    db(env).prepare(`SELECT COUNT(*) AS c FROM conn_logs ${whereSql}`).bind(...params).first()
  ]);
  return {
    logs: rows.results || [],
    total: Number(countRow?.c || 0),
    page: Math.max(1, page),
    perPage: limit,
    pages: Math.max(1, Math.ceil(Number(countRow?.c || 0) / limit))
  };
}
__name(listLogs, "listLogs");
async function clearLogs(env) {
  await db(env).prepare("DELETE FROM conn_logs").run();
}
__name(clearLogs, "clearLogs");
async function overview(env) {
  const now = nowSec();
  const today = dayKey();
  const [agg, todayRow, onlineRow, series, top, protoRow] = await Promise.all([
    db(env).prepare(
      `SELECT COUNT(*) AS total,
                SUM(CASE WHEN enabled = 1 THEN 1 ELSE 0 END) AS enabled,
                SUM(CASE WHEN expires_at IS NOT NULL AND expires_at <= ? THEN 1 ELSE 0 END) AS expired,
                SUM(CASE WHEN quota_bytes > 0 AND used_bytes >= quota_bytes THEN 1 ELSE 0 END) AS depleted,
                SUM(up_bytes) AS up, SUM(down_bytes) AS down, SUM(used_bytes) AS used
           FROM users`
    ).bind(now).first(),
    db(env).prepare("SELECT SUM(up_bytes) AS up, SUM(down_bytes) AS down, SUM(conns) AS conns FROM usage_daily WHERE day = ?").bind(today).first(),
    db(env).prepare("SELECT COUNT(*) AS c FROM users WHERE last_seen_at IS NOT NULL AND last_seen_at > ?").bind(now - 300).first(),
    db(env).prepare(
      `SELECT day, SUM(up_bytes + down_bytes) AS total, SUM(conns) AS conns
           FROM usage_daily WHERE day >= ? GROUP BY day ORDER BY day ASC`
    ).bind(dayKey(Date.now() - 13 * 864e5)).all(),
    db(env).prepare(
      `SELECT id, name, used_bytes, quota_bytes, last_seen_at FROM users
          WHERE used_bytes > 0 ORDER BY used_bytes DESC LIMIT 5`
    ).all(),
    db(env).prepare(
      `SELECT proto, COUNT(*) AS c FROM conn_logs
          WHERE started_at > ? GROUP BY proto ORDER BY c DESC`
    ).bind(now - 7 * 86400).all()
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
      conns: Number(r.conns || 0)
    })),
    top_users: (top.results || []).map((r) => ({
      id: r.id,
      name: r.name,
      used_bytes: Number(r.used_bytes || 0),
      quota_bytes: Number(r.quota_bytes || 0),
      last_seen_at: r.last_seen_at
    })),
    protocols: (protoRow.results || []).map((r) => ({ proto: r.proto || "other", count: Number(r.c || 0) }))
  };
}
__name(overview, "overview");
async function dailySeries(env, userId, days = 30) {
  const from = dayKey(Date.now() - (days - 1) * 864e5);
  const res = await db(env).prepare(
    `SELECT day, SUM(up_bytes) AS up, SUM(down_bytes) AS down, SUM(conns) AS conns
         FROM usage_daily WHERE user_id = ? AND day >= ? GROUP BY day ORDER BY day ASC`
  ).bind(userId, from).all();
  return res.results || [];
}
__name(dailySeries, "dailySeries");
async function createApiToken(env, name) {
  const token = `vp_${randomToken(32)}`;
  const hash = toHex(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(token)));
  await db(env).prepare("INSERT INTO api_tokens (name, token_hash, prefix, created_at) VALUES (?, ?, ?, ?)").bind(String(name || "token").slice(0, 60), hash, token.slice(0, 10), nowSec()).run();
  return token;
}
__name(createApiToken, "createApiToken");
async function verifyApiToken(env, token) {
  if (!token || !token.startsWith("vp_")) return null;
  const hash = toHex(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(token)));
  const row = await db(env).prepare("SELECT * FROM api_tokens WHERE token_hash = ?").bind(hash).first();
  if (!row) return null;
  await db(env).prepare("UPDATE api_tokens SET last_used_at = ? WHERE id = ?").bind(nowSec(), row.id).run();
  return row;
}
__name(verifyApiToken, "verifyApiToken");
async function listApiTokens(env) {
  const res = await db(env).prepare("SELECT id, name, prefix, created_at, last_used_at FROM api_tokens ORDER BY id DESC").all();
  return res.results || [];
}
__name(listApiTokens, "listApiTokens");
async function deleteApiToken(env, id) {
  await db(env).prepare("DELETE FROM api_tokens WHERE id = ?").bind(id).run();
}
__name(deleteApiToken, "deleteApiToken");
async function cleanup(env) {
  const settings = await getSettings(env);
  const retention = Math.max(1, Number(settings.log_retention_days) || 7);
  const cutoff = nowSec() - retention * 86400;
  const oldUsage = dayKey(Date.now() - 120 * 864e5);
  await db(env).batch([
    db(env).prepare("DELETE FROM conn_logs WHERE started_at < ?").bind(cutoff),
    db(env).prepare("DELETE FROM usage_daily WHERE day < ?").bind(oldUsage),
    db(env).prepare("DELETE FROM login_attempts WHERE ts < ?").bind(nowSec() - 86400)
  ]);
}
__name(cleanup, "cleanup");
async function monthlyReset(env, { force = false } = {}) {
  const settings = await getSettings(env);
  const targetDay = Number(settings.monthly_reset_day) || 0;
  const today = /* @__PURE__ */ new Date();
  const todayDay = today.getUTCDate();
  if (!force) {
    if (!targetDay || todayDay !== targetDay) return { reset: false };
  }
  const last = await db(env).prepare("SELECT value FROM meta WHERE key = 'last_reset'").first();
  const lastDay = last?.value || "";
  const stamp = dayKey();
  if (!force && lastDay === `${stamp}`) return { reset: false };
  await db(env).batch([
    db(env).prepare("UPDATE users SET up_bytes = 0, down_bytes = 0, used_bytes = 0"),
    db(env).prepare("INSERT INTO meta (key, value) VALUES ('last_reset', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value").bind(stamp)
  ]);
  return { reset: true };
}
__name(monthlyReset, "monthlyReset");
async function exportBackup(env) {
  const [usersRes, settingsRows] = await Promise.all([
    db(env).prepare("SELECT * FROM users ORDER BY id").all(),
    db(env).prepare("SELECT key, value FROM settings").all()
  ]);
  const settings = {};
  for (const row of settingsRows.results || []) {
    if (row.key === "jwt_secret") continue;
    settings[row.key] = row.value;
  }
  return {
    version: 1,
    generated_at: (/* @__PURE__ */ new Date()).toISOString(),
    users: usersRes.results || [],
    settings
  };
}
__name(exportBackup, "exportBackup");
async function importBackup(env, payload, { wipe = false } = {}) {
  if (!payload || !Array.isArray(payload.users)) throw new Error("invalid backup file");
  if (wipe) {
    await db(env).batch([db(env).prepare("DELETE FROM users"), db(env).prepare("DELETE FROM usage_daily")]);
  }
  let created = 0;
  for (const u of payload.users.slice(0, 5e3)) {
    try {
      await db(env).prepare(
        `INSERT INTO users (name, uuid, trojan_password, trojan_hash, ss_password, sub_token, protocols, quota_bytes,
             up_bytes, down_bytes, used_bytes, expires_at, enabled, max_conns, note, created_at, updated_at,
             last_seen_at, last_ip, total_conns)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
           ON CONFLICT(uuid) DO NOTHING`
      ).bind(
        u.name || "imported",
        u.uuid || crypto.randomUUID(),
        u.trojan_password || randomPassword(18),
        sha224Hex(u.trojan_password || "x"),
        u.ss_password || randomPassword(16),
        u.sub_token || randomToken(20),
        u.protocols || "vless,trojan,ss",
        Number(u.quota_bytes) || 0,
        Number(u.up_bytes) || 0,
        Number(u.down_bytes) || 0,
        Number(u.used_bytes) || 0,
        u.expires_at ?? null,
        u.enabled === void 0 ? 1 : Number(u.enabled) ? 1 : 0,
        Number(u.max_conns) || 0,
        u.note || "",
        Number(u.created_at) || nowSec(),
        nowSec(),
        u.last_seen_at ?? null,
        u.last_ip ?? null,
        Number(u.total_conns) || 0
      ).run();
      created++;
    } catch (err) {
      console.error("import user failed", err?.message);
    }
  }
  if (payload.settings && typeof payload.settings === "object") {
    await saveSettings(env, payload.settings);
  }
  return { created };
}
__name(importBackup, "importBackup");
var publicInfoCache = null;
var publicInfoCacheAt = 0;
async function getPublicInfo(env, { fresh = false } = {}) {
  const now = Date.now();
  if (!fresh && publicInfoCache && now - publicInfoCacheAt < 2e4) return publicInfoCache;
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
    protocols: String(settings.protocols || "").split(",").filter(Boolean),
    install_id: await rawSetting(env, "install_id") || ""
  };
  publicInfoCache = info;
  publicInfoCacheAt = now;
  return info;
}
__name(getPublicInfo, "getPublicInfo");

// src/lib/auth.js
var SESSION_COOKIE = "cfvp_session";
async function createSession(env, admin, settings = {}) {
  const secret = await getJwtSecret(env);
  const hours = Math.min(720, Math.max(1, Number(settings.session_hours) || 12));
  const token = await signJwt(
    { sub: admin.id, usr: admin.username, role: admin.role || "owner" },
    secret,
    hours * 3600
  );
  return {
    token,
    maxAge: hours * 3600,
    cookie: setCookie(SESSION_COOKIE, token, { maxAge: hours * 3600, sameSite: "Strict" })
  };
}
__name(createSession, "createSession");
function clearSessionCookie() {
  return setCookie(SESSION_COOKIE, "", { maxAge: 0, sameSite: "Strict" });
}
__name(clearSessionCookie, "clearSessionCookie");
function bearerToken(request) {
  const header = request.headers.get("authorization") || "";
  if (!header.toLowerCase().startsWith("bearer ")) return null;
  return header.slice(7).trim();
}
__name(bearerToken, "bearerToken");
async function authenticate(request, env) {
  const apiToken = request.headers.get("x-api-token") || request.headers.get("x-api-key");
  if (apiToken) {
    const row = await verifyApiToken(env, apiToken);
    if (row) return { admin: { id: 0, username: `token:${row.name}`, role: "api" }, via: "token" };
  }
  const bearer = bearerToken(request);
  if (bearer && bearer.startsWith("vp_")) {
    const row = await verifyApiToken(env, bearer);
    if (row) return { admin: { id: 0, username: `token:${row.name}`, role: "api" }, via: "token" };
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
    admin: { id: admin.id, username: admin.username, role: admin.role || "owner" },
    via: "session"
  };
}
__name(authenticate, "authenticate");

// src/api/auth.js
var MIN_PASSWORD = 8;
async function apiAuthStatus({ env, principal }) {
  const admins = await countAdmins(env);
  return ok({
    needs_setup: admins === 0,
    authenticated: Boolean(principal?.admin),
    admin: principal?.admin || null
  });
}
__name(apiAuthStatus, "apiAuthStatus");
async function apiSetup({ env, body = {} }) {
  const admins = await countAdmins(env);
  if (admins > 0) return fail("setup already completed", 409);
  const username = String(body.username || "admin").trim().toLowerCase();
  const password = String(body.password || "");
  if (!/^[a-z0-9._-]{3,32}$/.test(username)) {
    return fail("\u0646\u0627\u0645 \u06A9\u0627\u0631\u0628\u0631\u06CC \u0628\u0627\u06CC\u062F \u06F3 \u062A\u0627 \u06F3\u06F2 \u06A9\u0627\u0631\u0627\u06A9\u062A\u0631 \u0648 \u0634\u0627\u0645\u0644 \u062D\u0631\u0648\u0641 \u06A9\u0648\u0686\u06A9/\u0639\u062F\u062F \u0628\u0627\u0634\u062F", 422);
  }
  if (password.length < MIN_PASSWORD) {
    return fail(`\u0631\u0645\u0632 \u0639\u0628\u0648\u0631 \u0628\u0627\u06CC\u062F \u062D\u062F\u0627\u0642\u0644 ${MIN_PASSWORD} \u06A9\u0627\u0631\u0627\u06A9\u062A\u0631 \u0628\u0627\u0634\u062F`, 422);
  }
  const id = await createAdmin(env, { username, password, role: "owner" });
  if (body.panel_title) await setSetting(env, "panel_title", String(body.panel_title).slice(0, 64));
  await saveSettings(env, { setup_completed: 1 });
  const admin = await getAdmin(env, id);
  const session = await createSession(env, admin, {});
  return ok(
    { admin: { id, username, role: "owner" } },
    { headers: { "set-cookie": session.cookie } }
  );
}
__name(apiSetup, "apiSetup");
async function apiLogin({ request, env, body = {} }) {
  const ip = getClientIp(request);
  const username = String(body.username || "").trim().toLowerCase();
  const password = String(body.password || "");
  if (!username || !password) return fail("\u0646\u0627\u0645 \u06A9\u0627\u0631\u0628\u0631\u06CC \u0648 \u0631\u0645\u0632 \u0639\u0628\u0648\u0631 \u0627\u0644\u0632\u0627\u0645\u06CC \u0627\u0633\u062A", 422);
  const limiter = await checkLoginRate(env, ip).catch(() => ({ blocked: false }));
  if (limiter.blocked) {
    return fail("\u062A\u0644\u0627\u0634\u200C\u0647\u0627\u06CC \u0646\u0627\u0645\u0648\u0641\u0642 \u0632\u06CC\u0627\u062F \u0627\u0633\u062A. \u0686\u0646\u062F \u062F\u0642\u06CC\u0642\u0647 \u062F\u06CC\u06AF\u0631 \u062F\u0648\u0628\u0627\u0631\u0647 \u062A\u0644\u0627\u0634 \u06A9\u0646\u06CC\u062F.", 429, {
      retry_after: limiter.retryAfter
    });
  }
  const admin = await getAdminByUsername(env, username);
  const valid = admin ? await verifyPassword(password, admin.password_hash) : false;
  if (!valid) {
    await registerLoginFailure(env, ip).catch(() => {
    });
    return fail("\u0646\u0627\u0645 \u06A9\u0627\u0631\u0628\u0631\u06CC \u06CC\u0627 \u0631\u0645\u0632 \u0639\u0628\u0648\u0631 \u0627\u0634\u062A\u0628\u0627\u0647 \u0627\u0633\u062A", 401);
  }
  await clearLoginFailures(env, ip).catch(() => {
  });
  await touchAdminLogin(env, admin.id, ip).catch(() => {
  });
  const session = await createSession(env, admin, {});
  return ok(
    { admin: { id: admin.id, username: admin.username, role: admin.role } },
    { headers: { "set-cookie": session.cookie } }
  );
}
__name(apiLogin, "apiLogin");
async function apiLogout() {
  return ok({}, { headers: { "set-cookie": clearSessionCookie() } });
}
__name(apiLogout, "apiLogout");
async function apiMe({ request, env, principal }) {
  const admin = principal?.admin;
  if (!admin) return fail("unauthorized", 401);
  let record = null;
  if (admin.id) record = await getAdmin(env, admin.id);
  return ok({
    admin: {
      id: admin.id,
      username: admin.username,
      role: admin.role,
      last_login_at: record?.last_login_at || null,
      last_login_ip: record?.last_login_ip || null,
      created_at: record?.created_at || null
    },
    via: principal?.via || "session"
  });
}
__name(apiMe, "apiMe");
async function apiChangePassword({ env, principal, body = {} }) {
  if (!principal?.admin?.id) return fail("token authentication cannot change passwords", 403);
  const current = String(body.current || "");
  const next = String(body.password || body.next || "");
  if (next.length < MIN_PASSWORD) return fail(`\u0631\u0645\u0632 \u0639\u0628\u0648\u0631 \u0628\u0627\u06CC\u062F \u062D\u062F\u0627\u0642\u0644 ${MIN_PASSWORD} \u06A9\u0627\u0631\u0627\u06A9\u062A\u0631 \u0628\u0627\u0634\u062F`, 422);
  const admin = await getAdmin(env, principal.admin.id);
  if (!admin) return fail("admin not found", 404);
  if (!await verifyPassword(current, admin.password_hash)) return fail("\u0631\u0645\u0632 \u0639\u0628\u0648\u0631 \u0641\u0639\u0644\u06CC \u0627\u0634\u062A\u0628\u0627\u0647 \u0627\u0633\u062A", 401);
  await updateAdminPassword(env, admin.id, next);
  return ok({ changed: true });
}
__name(apiChangePassword, "apiChangePassword");

// src/lib/links.js
function normalizePath(wsPath) {
  let p = String(wsPath || "/ws").trim();
  if (!p.startsWith("/")) p = `/${p}`;
  if (p.length > 1 && p.endsWith("/")) p = p.slice(0, -1);
  return p;
}
__name(normalizePath, "normalizePath");
function buildEndpoint(settings, url) {
  const hostFromRequest = url ? url.hostname : "localhost";
  const host = String(settings.server_host || "").trim() || hostFromRequest;
  const port = Number(settings.server_port) || 443;
  const sni = String(settings.sni || "").trim() || host;
  const path = normalizePath(settings.ws_path);
  const alpn = String(settings.alpn || "h2,http/1.1").split(",").map((s) => s.trim()).filter(Boolean);
  const security = "tls";
  const fingerprint = String(settings.fingerprint || "chrome");
  const earlyData = Math.max(0, Number(settings.early_data) || 0);
  const preferredIps = parseList(settings.preferred_ips).filter((ip) => ip !== host);
  const address = settings.use_preferred_ip && preferredIps.length ? preferredIps[0] : host;
  return {
    host,
    // domain that appears in Host header / SNI
    address,
    // ip or domain clients dial (CDN optimised when preferred IP is on)
    port,
    sni,
    path,
    alpn,
    security,
    fingerprint,
    earlyData,
    preferredIps,
    origin: url ? url.origin : `https://${host}`
  };
}
__name(buildEndpoint, "buildEndpoint");
var PROTO_LABEL = { vless: "VLESS", trojan: "Trojan", ss: "SS" };
function buildRemark(template, user, { proto, endpoint, index = 0 } = {}) {
  const raw = String(template || "{name}").replace(/\{name\}/g, user.name || "user").replace(/\{proto\}/g, PROTO_LABEL[proto] || proto || "").replace(/\{host\}/g, endpoint?.host || "").replace(/\{port\}/g, String(endpoint?.port || "")).replace(/\{id\}/g, String(user.id || "")).replace(/\{index\}/g, String(index + 1)).trim();
  return raw.slice(0, 60) || `${user.name || "user"} ${PROTO_LABEL[proto] || ""}`.trim();
}
__name(buildRemark, "buildRemark");
function enc2(value) {
  return encodeURIComponent(String(value ?? ""));
}
__name(enc2, "enc");
function vlessUri(user, endpoint, remark) {
  const params = new URLSearchParams();
  params.set("encryption", "none");
  params.set("security", endpoint.security);
  params.set("sni", endpoint.sni);
  params.set("fp", endpoint.fingerprint);
  if (endpoint.alpn.length) params.set("alpn", endpoint.alpn.join(","));
  params.set("type", "ws");
  params.set("host", endpoint.host);
  params.set("path", endpoint.path);
  if (endpoint.earlyData > 0) params.set("ed", String(endpoint.earlyData));
  params.set("headerType", "none");
  return `vless://${user.uuid}@${endpoint.address}:${endpoint.port}?${params.toString()}#${enc2(remark)}`;
}
__name(vlessUri, "vlessUri");
function trojanUri(user, endpoint, remark) {
  const params = new URLSearchParams();
  params.set("security", endpoint.security);
  params.set("sni", endpoint.sni);
  params.set("fp", endpoint.fingerprint);
  if (endpoint.alpn.length) params.set("alpn", endpoint.alpn.join(","));
  params.set("type", "ws");
  params.set("host", endpoint.host);
  params.set("path", endpoint.path);
  params.set("headerType", "none");
  return `trojan://${enc2(user.trojan_password)}@${endpoint.address}:${endpoint.port}?${params.toString()}#${enc2(remark)}`;
}
__name(trojanUri, "trojanUri");
function ssUri(user, endpoint, remark, method = "aes-256-gcm") {
  const userInfo = utf8ToBase64(`${method}:${user.ss_password}`).replace(/=+$/, "");
  return `ss://${userInfo}@${endpoint.host}:${endpoint.port}#${enc2(remark)}`;
}
__name(ssUri, "ssUri");
function buildUserConfig(settings, user, url) {
  const endpoint = buildEndpoint(settings, url);
  const activeProtos = enabledProtocols(settings);
  const userProtos = String(user.protocols || "").split(",").map((p) => p.trim().toLowerCase()).filter(Boolean);
  const protocols = activeProtos.filter((p) => !userProtos.length || userProtos.includes(p));
  const links = {};
  if (protocols.includes("vless")) {
    links.vless = vlessUri(user, endpoint, buildRemark(settings.remark_template, user, { proto: "vless", endpoint }));
  }
  if (protocols.includes("trojan")) {
    links.trojan = trojanUri(user, endpoint, buildRemark(settings.remark_template, user, { proto: "trojan", endpoint }));
  }
  if (protocols.includes("ss")) {
    const ssPath = `${endpoint.path}/${user.sub_token}`;
    links.ss = {
      method: settings.ss_method || "aes-256-gcm",
      server: endpoint.address,
      port: endpoint.port,
      password: user.ss_password,
      tls: true,
      sni: endpoint.sni,
      host: endpoint.host,
      path: ssPath,
      remark: buildRemark(settings.remark_template, user, { proto: "ss", endpoint }),
      uri: ssUri(user, endpoint, buildRemark(settings.remark_template, user, { proto: "ss", endpoint }), settings.ss_method)
    };
  }
  return {
    endpoint,
    protocols,
    links,
    subscription_format: settings.sub_format_default
  };
}
__name(buildUserConfig, "buildUserConfig");
function uriList(settings, user, url) {
  const cfg = buildUserConfig(settings, user, url);
  const out = [];
  if (cfg.links.vless) out.push(cfg.links.vless);
  if (cfg.links.trojan) out.push(cfg.links.trojan);
  return out;
}
__name(uriList, "uriList");
function yamlString(value) {
  return `"${String(value ?? "").replace(/\\/g, "\\\\").replace(/"/g, '\\"')}"`;
}
__name(yamlString, "yamlString");
function clashConfig(settings, user, url) {
  const cfg = buildUserConfig(settings, user, url);
  const { endpoint } = cfg;
  const proxies = [];
  const names = [];
  if (cfg.links.vless) {
    const name = buildRemark(settings.remark_template, user, { proto: "vless", endpoint });
    names.push(name);
    proxies.push(
      [
        `  - name: ${yamlString(name)}`,
        `    type: vless`,
        `    server: ${endpoint.address}`,
        `    port: ${endpoint.port}`,
        `    uuid: ${user.uuid}`,
        `    udp: false`,
        `    tls: true`,
        `    skip-cert-verify: false`,
        `    servername: ${endpoint.sni}`,
        `    client-fingerprint: ${endpoint.fingerprint}`,
        `    network: ws`,
        `    ws-opts:`,
        `      path: ${yamlString(endpoint.path)}`,
        `      headers:`,
        `        Host: ${yamlString(endpoint.host)}`
      ].join("\n")
    );
  }
  if (cfg.links.trojan) {
    const name = buildRemark(settings.remark_template, user, { proto: "trojan", endpoint });
    names.push(name);
    proxies.push(
      [
        `  - name: ${yamlString(name)}`,
        `    type: trojan`,
        `    server: ${endpoint.address}`,
        `    port: ${endpoint.port}`,
        `    password: ${yamlString(user.trojan_password)}`,
        `    udp: false`,
        `    sni: ${endpoint.sni}`,
        `    skip-cert-verify: false`,
        `    client-fingerprint: ${endpoint.fingerprint}`,
        `    network: ws`,
        `    ws-opts:`,
        `      path: ${yamlString(endpoint.path)}`,
        `      headers:`,
        `        Host: ${yamlString(endpoint.host)}`
      ].join("\n")
    );
  }
  if (cfg.links.ss) {
    const name = cfg.links.ss.remark;
    names.push(name);
    proxies.push(
      [
        `  - name: ${yamlString(name)}`,
        `    type: ss`,
        `    server: ${endpoint.address}`,
        `    port: ${endpoint.port}`,
        `    cipher: ${cfg.links.ss.method}`,
        `    password: ${yamlString(user.ss_password)}`,
        `    udp: false`,
        `    plugin: v2ray-plugin`,
        `    plugin-opts:`,
        `      mode: websocket`,
        `      tls: true`,
        `      host: ${yamlString(endpoint.host)}`,
        `      path: ${yamlString(cfg.links.ss.path)}`,
        `      skip-cert-verify: false`
      ].join("\n")
    );
  }
  const groupMembers = names.length ? names : ["DIRECT"];
  return `# ${settings.panel_title || "CF VPN Panel"} \u2014 Clash / mihomo profile
mixed-port: 7890
allow-lan: false
mode: rule
log-level: info
ipv6: false
unified-delay: true
tcp-concurrent: true

proxies:
${proxies.join("\n") || "  []"}

proxy-groups:
  - name: "PROXY"
    type: select
    proxies:
${groupMembers.map((n) => `      - ${yamlString(n)}`).join("\n")}
  - name: "AUTO"
    type: url-test
    url: "https://www.gstatic.com/generate_204"
    interval: 300
    tolerance: 50
    proxies:
${groupMembers.map((n) => `      - ${yamlString(n)}`).join("\n")}

rules:
  - GEOIP,PRIVATE,DIRECT,no-resolve
  - MATCH,PROXY
`;
}
__name(clashConfig, "clashConfig");
function singboxConfig(settings, user, url) {
  const cfg = buildUserConfig(settings, user, url);
  const { endpoint } = cfg;
  const outbounds = [];
  const tags = [];
  if (cfg.links.vless) {
    const tag = buildRemark(settings.remark_template, user, { proto: "vless", endpoint });
    tags.push(tag);
    outbounds.push({
      type: "vless",
      tag,
      server: endpoint.address,
      server_port: endpoint.port,
      uuid: user.uuid,
      packet_encoding: "xudp",
      tls: {
        enabled: true,
        server_name: endpoint.sni,
        insecure: false,
        alpn: endpoint.alpn,
        utls: { enabled: true, fingerprint: endpoint.fingerprint }
      },
      transport: {
        type: "ws",
        path: endpoint.path,
        headers: { Host: endpoint.host },
        max_early_data: endpoint.earlyData,
        early_data_header_name: endpoint.earlyData > 0 ? "Sec-WebSocket-Protocol" : void 0
      }
    });
  }
  if (cfg.links.trojan) {
    const tag = buildRemark(settings.remark_template, user, { proto: "trojan", endpoint });
    tags.push(tag);
    outbounds.push({
      type: "trojan",
      tag,
      server: endpoint.address,
      server_port: endpoint.port,
      password: user.trojan_password,
      tls: {
        enabled: true,
        server_name: endpoint.sni,
        insecure: false,
        alpn: endpoint.alpn,
        utls: { enabled: true, fingerprint: endpoint.fingerprint }
      },
      transport: { type: "ws", path: endpoint.path, headers: { Host: endpoint.host } }
    });
  }
  if (cfg.links.ss) {
    const tag = cfg.links.ss.remark;
    tags.push(tag);
    outbounds.push({
      type: "shadowsocks",
      tag,
      server: endpoint.address,
      server_port: endpoint.port,
      method: cfg.links.ss.method,
      password: user.ss_password,
      plugin: "v2ray-plugin",
      plugin_opts: `mode=websocket;tls;host=${endpoint.host};path=${cfg.links.ss.path}`
    });
  }
  const config = {
    log: { level: "info", timestamp: true },
    dns: {
      servers: [
        { tag: "google", address: "tls://8.8.8.8" },
        { tag: "cloudflare", address: "https://1.1.1.1/dns-query" }
      ],
      final: "cloudflare",
      strategy: "ipv4_only"
    },
    inbounds: [
      {
        type: "mixed",
        tag: "mixed-in",
        listen: "127.0.0.1",
        listen_port: 2080,
        sniff: true,
        sniff_override_destination: false
      }
    ],
    outbounds: [
      ...outbounds,
      { type: "selector", tag: "PROXY", outbounds: tags.length ? tags : ["direct"], default: tags[0] },
      { type: "direct", tag: "direct" },
      { type: "block", tag: "block" }
    ],
    route: {
      rules: [
        { protocol: "dns", outbound: "dns-out" },
        { ip_is_private: true, outbound: "direct" }
      ],
      final: "PROXY",
      auto_detect_interface: true
    },
    experimental: { cache_file: { enabled: true, path: "cache.db" } }
  };
  config.outbounds.splice(config.outbounds.length - 2, 0, { type: "dns", tag: "dns-out" });
  return JSON.stringify(config, null, 2);
}
__name(singboxConfig, "singboxConfig");
function v2rayClientConfig(settings, user, url) {
  const cfg = buildUserConfig(settings, user, url);
  const { endpoint } = cfg;
  const outbounds = [];
  if (cfg.links.vless) {
    outbounds.push({
      tag: "proxy-vless",
      protocol: "vless",
      settings: {
        vnext: [
          {
            address: endpoint.address,
            port: endpoint.port,
            users: [{ id: user.uuid, encryption: "none", level: 0 }]
          }
        ]
      },
      streamSettings: {
        network: "ws",
        security: "tls",
        tlsSettings: { serverName: endpoint.sni, alpn: endpoint.alpn, fingerprint: endpoint.fingerprint },
        wsSettings: { path: endpoint.path, headers: { Host: endpoint.host } }
      },
      mux: { enabled: false }
    });
  }
  if (cfg.links.trojan) {
    outbounds.push({
      tag: "proxy-trojan",
      protocol: "trojan",
      settings: { servers: [{ address: endpoint.address, port: endpoint.port, password: user.trojan_password, level: 0 }] },
      streamSettings: {
        network: "ws",
        security: "tls",
        tlsSettings: { serverName: endpoint.sni, alpn: endpoint.alpn, fingerprint: endpoint.fingerprint },
        wsSettings: { path: endpoint.path, headers: { Host: endpoint.host } }
      }
    });
  }
  return JSON.stringify(
    {
      log: { loglevel: "warning" },
      inbounds: [
        {
          tag: "socks",
          port: 10808,
          listen: "127.0.0.1",
          protocol: "socks",
          sniffing: { enabled: true, destOverride: ["http", "tls"] },
          settings: { auth: "noauth", udp: false }
        },
        {
          tag: "http",
          port: 10809,
          listen: "127.0.0.1",
          protocol: "http",
          settings: {}
        }
      ],
      outbounds: [...outbounds, { tag: "direct", protocol: "freedom" }, { tag: "block", protocol: "blackhole" }],
      routing: {
        domainStrategy: "IPIfNonMatch",
        rules: [
          { type: "field", ip: ["geoip:private"], outbound: "direct" },
          { type: "field", network: "tcp,udp", outbound: outbounds[0]?.tag || "direct" }
        ]
      }
    },
    null,
    2
  );
}
__name(v2rayClientConfig, "v2rayClientConfig");
var SUB_FORMATS = ["base64", "plain", "clash", "singbox", "v2ray", "json"];
function detectFormat(format, userAgent = "") {
  const f = String(format || "").toLowerCase();
  if (SUB_FORMATS.includes(f)) return f;
  const ua = String(userAgent).toLowerCase();
  if (/clash|mihomo|stash|meta/.test(ua)) return "clash";
  if (/sing-box|singbox|sfa|sfi|sfm/.test(ua)) return "singbox";
  if (/v2raytun|v2rayng|nekobox|hiddify|streisand|shadowrocket|kitsunebi|loon|quantumult/.test(ua)) return "base64";
  return null;
}
__name(detectFormat, "detectFormat");
function subscriptionPayload(settings, user, url, format) {
  switch (format) {
    case "clash":
      return {
        body: clashConfig(settings, user, url),
        contentType: "text/yaml; charset=utf-8",
        filename: `${slugifyName(user.name)}.yaml`
      };
    case "singbox":
    case "json":
      return {
        body: singboxConfig(settings, user, url),
        contentType: "application/json; charset=utf-8",
        filename: `${slugifyName(user.name)}-singbox.json`
      };
    case "v2ray":
      return {
        body: v2rayClientConfig(settings, user, url),
        contentType: "application/json; charset=utf-8",
        filename: `${slugifyName(user.name)}-v2ray.json`
      };
    case "plain":
      return {
        body: `${uriList(settings, user, url).join("\n")}
`,
        contentType: "text/plain; charset=utf-8",
        filename: `${slugifyName(user.name)}.txt`
      };
    case "base64":
    default:
      return {
        body: utf8ToBase64(`${uriList(settings, user, url).join("\n")}
`),
        contentType: "text/plain; charset=utf-8",
        filename: `${slugifyName(user.name)}.txt`
      };
  }
}
__name(subscriptionPayload, "subscriptionPayload");
function subscriptionHeaders(user, settings) {
  const now = nowSec();
  const total = Number(user.quota_bytes) || 0;
  const used = Number(user.used_bytes) || 0;
  const expire = Number(user.expires_at) || 0;
  return {
    "profile-title": `base64:${utf8ToBase64(String(settings.panel_title || "VPN"))}`,
    "profile-update-interval": "12",
    "subscription-userinfo": `upload=${Number(user.up_bytes) || 0}; download=${Number(user.down_bytes) || 0}; total=${total}; expire=${expire}`,
    "support-url": "",
    "profile-web-page-url": "",
    "content-disposition": `attachment; filename*=UTF-8''${encodeURIComponent(`${slugifyName(user.name)}`)}`,
    "cache-control": "no-store",
    "x-traffic-used": `${used}`,
    "x-traffic-total": `${total}`,
    "x-traffic-left": `${total > 0 ? Math.max(0, total - used) : -1}`,
    "x-expire-at": `${expire}`,
    "x-days-left": `${expire > 0 ? Math.max(0, Math.floor((expire - now) / 86400)) : -1}`
  };
}
__name(subscriptionHeaders, "subscriptionHeaders");
function quotaSummary(user) {
  const total = Number(user.quota_bytes) || 0;
  const used = Number(user.used_bytes) || 0;
  return {
    used_label: humanBytes(used),
    total_label: total > 0 ? humanBytes(total) : "\u221E",
    percent: total > 0 ? Math.min(100, Math.round(used / total * 100)) : 0
  };
}
__name(quotaSummary, "quotaSummary");

// src/api/helpers.js
function baseOrigin(request, settings) {
  if (settings?.sub_custom_domain) {
    const domain = String(settings.sub_custom_domain).trim().replace(/^https?:\/\//, "").replace(/\/+$/, "");
    return `https://${domain}`;
  }
  return new URL(request.url).origin;
}
__name(baseOrigin, "baseOrigin");
function serializeUser(user, settings, request, { withLinks = false } = {}) {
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
    protocols: String(user.protocols || "").split(",").filter(Boolean),
    quota_bytes: quota,
    used_bytes: used,
    up_bytes: Number(user.up_bytes) || 0,
    down_bytes: Number(user.down_bytes) || 0,
    remaining_bytes: quota > 0 ? Math.max(0, quota - used) : -1,
    expires_at: expiresAt,
    days_left: expiresAt ? Math.max(0, Math.ceil((expiresAt - now) / 86400)) : -1,
    enabled: Boolean(Number(user.enabled)),
    max_conns: Number(user.max_conns) || 0,
    note: user.note || "",
    status,
    created_at: Number(user.created_at) || 0,
    updated_at: Number(user.updated_at) || 0,
    last_seen_at: Number(user.last_seen_at) || 0,
    last_ip: user.last_ip || "",
    total_conns: Number(user.total_conns) || 0,
    labels: {
      used: humanBytes(used),
      quota: quota > 0 ? humanBytes(quota) : "\u0646\u0627\u0645\u062D\u062F\u0648\u062F",
      remaining: quota > 0 ? humanBytes(Math.max(0, quota - used)) : "\u0646\u0627\u0645\u062D\u062F\u0648\u062F",
      percent: quota > 0 ? Math.min(100, Math.round(used / quota * 100)) : 0
    }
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
      v2ray: `${subUrl}?target=v2ray`
    };
    out.qr = {
      vless: cfg.links.vless ? `${origin}/qr/${user.sub_token}/vless` : null,
      trojan: cfg.links.trojan ? `${origin}/qr/${user.sub_token}/trojan` : null,
      sub: `${origin}/qr/${user.sub_token}/sub`
    };
  }
  return out;
}
__name(serializeUser, "serializeUser");
function serializeEndpoint(settings, request) {
  const endpoint = buildEndpoint(settings, new URL(request.url));
  return {
    ...endpoint,
    ws_path_full: `wss://${endpoint.host}${endpoint.path}`,
    sub_base: `${baseOrigin(request, settings)}/sub/`
  };
}
__name(serializeEndpoint, "serializeEndpoint");
function pagination(query) {
  const page = Math.max(1, parseInt(query.get("page") || "1", 10) || 1);
  const perPage = Math.min(200, Math.max(5, parseInt(query.get("perPage") || "20", 10) || 20));
  const search = String(query.get("search") || "").slice(0, 80);
  const status = String(query.get("status") || "all");
  const sort = String(query.get("sort") || "id");
  return { page, perPage, search, status, sort };
}
__name(pagination, "pagination");

// src/vendor/qrcode.mjs
var qrcode = /* @__PURE__ */ __name(function(typeNumber, errorCorrectionLevel) {
  const PAD0 = 236;
  const PAD1 = 17;
  let _typeNumber = typeNumber;
  const _errorCorrectionLevel = QRErrorCorrectionLevel[errorCorrectionLevel];
  let _modules = null;
  let _moduleCount = 0;
  let _dataCache = null;
  const _dataList = [];
  const _this = {};
  const makeImpl = /* @__PURE__ */ __name(function(test, maskPattern) {
    _moduleCount = _typeNumber * 4 + 17;
    _modules = (function(moduleCount) {
      const modules = new Array(moduleCount);
      for (let row = 0; row < moduleCount; row += 1) {
        modules[row] = new Array(moduleCount);
        for (let col = 0; col < moduleCount; col += 1) {
          modules[row][col] = null;
        }
      }
      return modules;
    })(_moduleCount);
    setupPositionProbePattern(0, 0);
    setupPositionProbePattern(_moduleCount - 7, 0);
    setupPositionProbePattern(0, _moduleCount - 7);
    setupPositionAdjustPattern();
    setupTimingPattern();
    setupTypeInfo(test, maskPattern);
    if (_typeNumber >= 7) {
      setupTypeNumber(test);
    }
    if (_dataCache == null) {
      _dataCache = createData(_typeNumber, _errorCorrectionLevel, _dataList);
    }
    mapData(_dataCache, maskPattern);
  }, "makeImpl");
  const setupPositionProbePattern = /* @__PURE__ */ __name(function(row, col) {
    for (let r = -1; r <= 7; r += 1) {
      if (row + r <= -1 || _moduleCount <= row + r) continue;
      for (let c = -1; c <= 7; c += 1) {
        if (col + c <= -1 || _moduleCount <= col + c) continue;
        if (0 <= r && r <= 6 && (c == 0 || c == 6) || 0 <= c && c <= 6 && (r == 0 || r == 6) || 2 <= r && r <= 4 && 2 <= c && c <= 4) {
          _modules[row + r][col + c] = true;
        } else {
          _modules[row + r][col + c] = false;
        }
      }
    }
  }, "setupPositionProbePattern");
  const getBestMaskPattern = /* @__PURE__ */ __name(function() {
    let minLostPoint = 0;
    let pattern = 0;
    for (let i = 0; i < 8; i += 1) {
      makeImpl(true, i);
      const lostPoint = QRUtil.getLostPoint(_this);
      if (i == 0 || minLostPoint > lostPoint) {
        minLostPoint = lostPoint;
        pattern = i;
      }
    }
    return pattern;
  }, "getBestMaskPattern");
  const setupTimingPattern = /* @__PURE__ */ __name(function() {
    for (let r = 8; r < _moduleCount - 8; r += 1) {
      if (_modules[r][6] != null) {
        continue;
      }
      _modules[r][6] = r % 2 == 0;
    }
    for (let c = 8; c < _moduleCount - 8; c += 1) {
      if (_modules[6][c] != null) {
        continue;
      }
      _modules[6][c] = c % 2 == 0;
    }
  }, "setupTimingPattern");
  const setupPositionAdjustPattern = /* @__PURE__ */ __name(function() {
    const pos = QRUtil.getPatternPosition(_typeNumber);
    for (let i = 0; i < pos.length; i += 1) {
      for (let j = 0; j < pos.length; j += 1) {
        const row = pos[i];
        const col = pos[j];
        if (_modules[row][col] != null) {
          continue;
        }
        for (let r = -2; r <= 2; r += 1) {
          for (let c = -2; c <= 2; c += 1) {
            if (r == -2 || r == 2 || c == -2 || c == 2 || r == 0 && c == 0) {
              _modules[row + r][col + c] = true;
            } else {
              _modules[row + r][col + c] = false;
            }
          }
        }
      }
    }
  }, "setupPositionAdjustPattern");
  const setupTypeNumber = /* @__PURE__ */ __name(function(test) {
    const bits = QRUtil.getBCHTypeNumber(_typeNumber);
    for (let i = 0; i < 18; i += 1) {
      const mod2 = !test && (bits >> i & 1) == 1;
      _modules[Math.floor(i / 3)][i % 3 + _moduleCount - 8 - 3] = mod2;
    }
    for (let i = 0; i < 18; i += 1) {
      const mod2 = !test && (bits >> i & 1) == 1;
      _modules[i % 3 + _moduleCount - 8 - 3][Math.floor(i / 3)] = mod2;
    }
  }, "setupTypeNumber");
  const setupTypeInfo = /* @__PURE__ */ __name(function(test, maskPattern) {
    const data = _errorCorrectionLevel << 3 | maskPattern;
    const bits = QRUtil.getBCHTypeInfo(data);
    for (let i = 0; i < 15; i += 1) {
      const mod2 = !test && (bits >> i & 1) == 1;
      if (i < 6) {
        _modules[i][8] = mod2;
      } else if (i < 8) {
        _modules[i + 1][8] = mod2;
      } else {
        _modules[_moduleCount - 15 + i][8] = mod2;
      }
    }
    for (let i = 0; i < 15; i += 1) {
      const mod2 = !test && (bits >> i & 1) == 1;
      if (i < 8) {
        _modules[8][_moduleCount - i - 1] = mod2;
      } else if (i < 9) {
        _modules[8][15 - i - 1 + 1] = mod2;
      } else {
        _modules[8][15 - i - 1] = mod2;
      }
    }
    _modules[_moduleCount - 8][8] = !test;
  }, "setupTypeInfo");
  const mapData = /* @__PURE__ */ __name(function(data, maskPattern) {
    let inc = -1;
    let row = _moduleCount - 1;
    let bitIndex = 7;
    let byteIndex = 0;
    const maskFunc = QRUtil.getMaskFunction(maskPattern);
    for (let col = _moduleCount - 1; col > 0; col -= 2) {
      if (col == 6) col -= 1;
      while (true) {
        for (let c = 0; c < 2; c += 1) {
          if (_modules[row][col - c] == null) {
            let dark = false;
            if (byteIndex < data.length) {
              dark = (data[byteIndex] >>> bitIndex & 1) == 1;
            }
            const mask = maskFunc(row, col - c);
            if (mask) {
              dark = !dark;
            }
            _modules[row][col - c] = dark;
            bitIndex -= 1;
            if (bitIndex == -1) {
              byteIndex += 1;
              bitIndex = 7;
            }
          }
        }
        row += inc;
        if (row < 0 || _moduleCount <= row) {
          row -= inc;
          inc = -inc;
          break;
        }
      }
    }
  }, "mapData");
  const createBytes = /* @__PURE__ */ __name(function(buffer, rsBlocks) {
    let offset = 0;
    let maxDcCount = 0;
    let maxEcCount = 0;
    const dcdata = new Array(rsBlocks.length);
    const ecdata = new Array(rsBlocks.length);
    for (let r = 0; r < rsBlocks.length; r += 1) {
      const dcCount = rsBlocks[r].dataCount;
      const ecCount = rsBlocks[r].totalCount - dcCount;
      maxDcCount = Math.max(maxDcCount, dcCount);
      maxEcCount = Math.max(maxEcCount, ecCount);
      dcdata[r] = new Array(dcCount);
      for (let i = 0; i < dcdata[r].length; i += 1) {
        dcdata[r][i] = 255 & buffer.getBuffer()[i + offset];
      }
      offset += dcCount;
      const rsPoly = QRUtil.getErrorCorrectPolynomial(ecCount);
      const rawPoly = qrPolynomial(dcdata[r], rsPoly.getLength() - 1);
      const modPoly = rawPoly.mod(rsPoly);
      ecdata[r] = new Array(rsPoly.getLength() - 1);
      for (let i = 0; i < ecdata[r].length; i += 1) {
        const modIndex = i + modPoly.getLength() - ecdata[r].length;
        ecdata[r][i] = modIndex >= 0 ? modPoly.getAt(modIndex) : 0;
      }
    }
    let totalCodeCount = 0;
    for (let i = 0; i < rsBlocks.length; i += 1) {
      totalCodeCount += rsBlocks[i].totalCount;
    }
    const data = new Array(totalCodeCount);
    let index = 0;
    for (let i = 0; i < maxDcCount; i += 1) {
      for (let r = 0; r < rsBlocks.length; r += 1) {
        if (i < dcdata[r].length) {
          data[index] = dcdata[r][i];
          index += 1;
        }
      }
    }
    for (let i = 0; i < maxEcCount; i += 1) {
      for (let r = 0; r < rsBlocks.length; r += 1) {
        if (i < ecdata[r].length) {
          data[index] = ecdata[r][i];
          index += 1;
        }
      }
    }
    return data;
  }, "createBytes");
  const createData = /* @__PURE__ */ __name(function(typeNumber2, errorCorrectionLevel2, dataList) {
    const rsBlocks = QRRSBlock.getRSBlocks(typeNumber2, errorCorrectionLevel2);
    const buffer = qrBitBuffer();
    for (let i = 0; i < dataList.length; i += 1) {
      const data = dataList[i];
      buffer.put(data.getMode(), 4);
      buffer.put(data.getLength(), QRUtil.getLengthInBits(data.getMode(), typeNumber2));
      data.write(buffer);
    }
    let totalDataCount = 0;
    for (let i = 0; i < rsBlocks.length; i += 1) {
      totalDataCount += rsBlocks[i].dataCount;
    }
    if (buffer.getLengthInBits() > totalDataCount * 8) {
      throw "code length overflow. (" + buffer.getLengthInBits() + ">" + totalDataCount * 8 + ")";
    }
    if (buffer.getLengthInBits() + 4 <= totalDataCount * 8) {
      buffer.put(0, 4);
    }
    while (buffer.getLengthInBits() % 8 != 0) {
      buffer.putBit(false);
    }
    while (true) {
      if (buffer.getLengthInBits() >= totalDataCount * 8) {
        break;
      }
      buffer.put(PAD0, 8);
      if (buffer.getLengthInBits() >= totalDataCount * 8) {
        break;
      }
      buffer.put(PAD1, 8);
    }
    return createBytes(buffer, rsBlocks);
  }, "createData");
  _this.addData = function(data, mode) {
    mode = mode || "Byte";
    let newData = null;
    switch (mode) {
      case "Numeric":
        newData = qrNumber(data);
        break;
      case "Alphanumeric":
        newData = qrAlphaNum(data);
        break;
      case "Byte":
        newData = qr8BitByte(data);
        break;
      case "Kanji":
        newData = qrKanji(data);
        break;
      default:
        throw "mode:" + mode;
    }
    _dataList.push(newData);
    _dataCache = null;
  };
  _this.isDark = function(row, col) {
    if (row < 0 || _moduleCount <= row || col < 0 || _moduleCount <= col) {
      throw row + "," + col;
    }
    return _modules[row][col];
  };
  _this.getModuleCount = function() {
    return _moduleCount;
  };
  _this.make = function() {
    if (_typeNumber < 1) {
      let typeNumber2 = 1;
      for (; typeNumber2 < 40; typeNumber2++) {
        const rsBlocks = QRRSBlock.getRSBlocks(typeNumber2, _errorCorrectionLevel);
        const buffer = qrBitBuffer();
        for (let i = 0; i < _dataList.length; i++) {
          const data = _dataList[i];
          buffer.put(data.getMode(), 4);
          buffer.put(data.getLength(), QRUtil.getLengthInBits(data.getMode(), typeNumber2));
          data.write(buffer);
        }
        let totalDataCount = 0;
        for (let i = 0; i < rsBlocks.length; i++) {
          totalDataCount += rsBlocks[i].dataCount;
        }
        if (buffer.getLengthInBits() <= totalDataCount * 8) {
          break;
        }
      }
      _typeNumber = typeNumber2;
    }
    makeImpl(false, getBestMaskPattern());
  };
  _this.createTableTag = function(cellSize, margin) {
    cellSize = cellSize || 2;
    margin = typeof margin == "undefined" ? cellSize * 4 : margin;
    let qrHtml = "";
    qrHtml += '<table style="';
    qrHtml += " border-width: 0px; border-style: none;";
    qrHtml += " border-collapse: collapse;";
    qrHtml += " padding: 0px; margin: " + margin + "px;";
    qrHtml += '">';
    qrHtml += "<tbody>";
    for (let r = 0; r < _this.getModuleCount(); r += 1) {
      qrHtml += "<tr>";
      for (let c = 0; c < _this.getModuleCount(); c += 1) {
        qrHtml += '<td style="';
        qrHtml += " border-width: 0px; border-style: none;";
        qrHtml += " border-collapse: collapse;";
        qrHtml += " padding: 0px; margin: 0px;";
        qrHtml += " width: " + cellSize + "px;";
        qrHtml += " height: " + cellSize + "px;";
        qrHtml += " background-color: ";
        qrHtml += _this.isDark(r, c) ? "#000000" : "#ffffff";
        qrHtml += ";";
        qrHtml += '"/>';
      }
      qrHtml += "</tr>";
    }
    qrHtml += "</tbody>";
    qrHtml += "</table>";
    return qrHtml;
  };
  _this.createSvgTag = function(cellSize, margin, alt, title) {
    let opts = {};
    if (typeof arguments[0] == "object") {
      opts = arguments[0];
      cellSize = opts.cellSize;
      margin = opts.margin;
      alt = opts.alt;
      title = opts.title;
    }
    cellSize = cellSize || 2;
    margin = typeof margin == "undefined" ? cellSize * 4 : margin;
    alt = typeof alt === "string" ? { text: alt } : alt || {};
    alt.text = alt.text || null;
    alt.id = alt.text ? alt.id || "qrcode-description" : null;
    title = typeof title === "string" ? { text: title } : title || {};
    title.text = title.text || null;
    title.id = title.text ? title.id || "qrcode-title" : null;
    const size = _this.getModuleCount() * cellSize + margin * 2;
    let c, mc, r, mr, qrSvg2 = "", rect;
    rect = "l" + cellSize + ",0 0," + cellSize + " -" + cellSize + ",0 0,-" + cellSize + "z ";
    qrSvg2 += '<svg version="1.1" xmlns="http://www.w3.org/2000/svg"';
    qrSvg2 += !opts.scalable ? ' width="' + size + 'px" height="' + size + 'px"' : "";
    qrSvg2 += ' viewBox="0 0 ' + size + " " + size + '" ';
    qrSvg2 += ' preserveAspectRatio="xMinYMin meet"';
    qrSvg2 += title.text || alt.text ? ' role="img" aria-labelledby="' + escapeXml([title.id, alt.id].join(" ").trim()) + '"' : "";
    qrSvg2 += ">";
    qrSvg2 += title.text ? '<title id="' + escapeXml(title.id) + '">' + escapeXml(title.text) + "</title>" : "";
    qrSvg2 += alt.text ? '<description id="' + escapeXml(alt.id) + '">' + escapeXml(alt.text) + "</description>" : "";
    qrSvg2 += '<rect width="100%" height="100%" fill="white" cx="0" cy="0"/>';
    qrSvg2 += '<path d="';
    for (r = 0; r < _this.getModuleCount(); r += 1) {
      mr = r * cellSize + margin;
      for (c = 0; c < _this.getModuleCount(); c += 1) {
        if (_this.isDark(r, c)) {
          mc = c * cellSize + margin;
          qrSvg2 += "M" + mc + "," + mr + rect;
        }
      }
    }
    qrSvg2 += '" stroke="transparent" fill="black"/>';
    qrSvg2 += "</svg>";
    return qrSvg2;
  };
  _this.createDataURL = function(cellSize, margin) {
    cellSize = cellSize || 2;
    margin = typeof margin == "undefined" ? cellSize * 4 : margin;
    const size = _this.getModuleCount() * cellSize + margin * 2;
    const min = margin;
    const max = size - margin;
    return createDataURL(size, size, function(x, y) {
      if (min <= x && x < max && min <= y && y < max) {
        const c = Math.floor((x - min) / cellSize);
        const r = Math.floor((y - min) / cellSize);
        return _this.isDark(r, c) ? 0 : 1;
      } else {
        return 1;
      }
    });
  };
  _this.createImgTag = function(cellSize, margin, alt) {
    cellSize = cellSize || 2;
    margin = typeof margin == "undefined" ? cellSize * 4 : margin;
    const size = _this.getModuleCount() * cellSize + margin * 2;
    let img = "";
    img += "<img";
    img += ' src="';
    img += _this.createDataURL(cellSize, margin);
    img += '"';
    img += ' width="';
    img += size;
    img += '"';
    img += ' height="';
    img += size;
    img += '"';
    if (alt) {
      img += ' alt="';
      img += escapeXml(alt);
      img += '"';
    }
    img += "/>";
    return img;
  };
  const escapeXml = /* @__PURE__ */ __name(function(s) {
    let escaped = "";
    for (let i = 0; i < s.length; i += 1) {
      const c = s.charAt(i);
      switch (c) {
        case "<":
          escaped += "&lt;";
          break;
        case ">":
          escaped += "&gt;";
          break;
        case "&":
          escaped += "&amp;";
          break;
        case '"':
          escaped += "&quot;";
          break;
        default:
          escaped += c;
          break;
      }
    }
    return escaped;
  }, "escapeXml");
  const _createHalfASCII = /* @__PURE__ */ __name(function(margin) {
    const cellSize = 1;
    margin = typeof margin == "undefined" ? cellSize * 2 : margin;
    const size = _this.getModuleCount() * cellSize + margin * 2;
    const min = margin;
    const max = size - margin;
    let y, x, r1, r2, p;
    const blocks = {
      "\u2588\u2588": "\u2588",
      "\u2588 ": "\u2580",
      " \u2588": "\u2584",
      "  ": " "
    };
    const blocksLastLineNoMargin = {
      "\u2588\u2588": "\u2580",
      "\u2588 ": "\u2580",
      " \u2588": " ",
      "  ": " "
    };
    let ascii = "";
    for (y = 0; y < size; y += 2) {
      r1 = Math.floor((y - min) / cellSize);
      r2 = Math.floor((y + 1 - min) / cellSize);
      for (x = 0; x < size; x += 1) {
        p = "\u2588";
        if (min <= x && x < max && min <= y && y < max && _this.isDark(r1, Math.floor((x - min) / cellSize))) {
          p = " ";
        }
        if (min <= x && x < max && min <= y + 1 && y + 1 < max && _this.isDark(r2, Math.floor((x - min) / cellSize))) {
          p += " ";
        } else {
          p += "\u2588";
        }
        ascii += margin < 1 && y + 1 >= max ? blocksLastLineNoMargin[p] : blocks[p];
      }
      ascii += "\n";
    }
    if (size % 2 && margin > 0) {
      return ascii.substring(0, ascii.length - size - 1) + Array(size + 1).join("\u2580");
    }
    return ascii.substring(0, ascii.length - 1);
  }, "_createHalfASCII");
  _this.createASCII = function(cellSize, margin) {
    cellSize = cellSize || 1;
    if (cellSize < 2) {
      return _createHalfASCII(margin);
    }
    cellSize -= 1;
    margin = typeof margin == "undefined" ? cellSize * 2 : margin;
    const size = _this.getModuleCount() * cellSize + margin * 2;
    const min = margin;
    const max = size - margin;
    let y, x, r, p;
    const white = Array(cellSize + 1).join("\u2588\u2588");
    const black = Array(cellSize + 1).join("  ");
    let ascii = "";
    let line = "";
    for (y = 0; y < size; y += 1) {
      r = Math.floor((y - min) / cellSize);
      line = "";
      for (x = 0; x < size; x += 1) {
        p = 1;
        if (min <= x && x < max && min <= y && y < max && _this.isDark(r, Math.floor((x - min) / cellSize))) {
          p = 0;
        }
        line += p ? white : black;
      }
      for (r = 0; r < cellSize; r += 1) {
        ascii += line + "\n";
      }
    }
    return ascii.substring(0, ascii.length - 1);
  };
  _this.renderTo2dContext = function(context, cellSize) {
    cellSize = cellSize || 2;
    const length = _this.getModuleCount();
    for (let row = 0; row < length; row++) {
      for (let col = 0; col < length; col++) {
        context.fillStyle = _this.isDark(row, col) ? "black" : "white";
        context.fillRect(col * cellSize, row * cellSize, cellSize, cellSize);
      }
    }
  };
  return _this;
}, "qrcode");
qrcode.stringToBytes = function(s) {
  const bytes = [];
  for (let i = 0; i < s.length; i += 1) {
    const c = s.charCodeAt(i);
    bytes.push(c & 255);
  }
  return bytes;
};
qrcode.createStringToBytes = function(unicodeData, numChars) {
  const unicodeMap = (function() {
    const bin = base64DecodeInputStream(unicodeData);
    const read = /* @__PURE__ */ __name(function() {
      const b = bin.read();
      if (b == -1) throw "eof";
      return b;
    }, "read");
    let count = 0;
    const unicodeMap2 = {};
    while (true) {
      const b0 = bin.read();
      if (b0 == -1) break;
      const b1 = read();
      const b2 = read();
      const b3 = read();
      const k = String.fromCharCode(b0 << 8 | b1);
      const v = b2 << 8 | b3;
      unicodeMap2[k] = v;
      count += 1;
    }
    if (count != numChars) {
      throw count + " != " + numChars;
    }
    return unicodeMap2;
  })();
  const unknownChar = "?".charCodeAt(0);
  return function(s) {
    const bytes = [];
    for (let i = 0; i < s.length; i += 1) {
      const c = s.charCodeAt(i);
      if (c < 128) {
        bytes.push(c);
      } else {
        const b = unicodeMap[s.charAt(i)];
        if (typeof b == "number") {
          if ((b & 255) == b) {
            bytes.push(b);
          } else {
            bytes.push(b >>> 8);
            bytes.push(b & 255);
          }
        } else {
          bytes.push(unknownChar);
        }
      }
    }
    return bytes;
  };
};
var QRMode = {
  MODE_NUMBER: 1 << 0,
  MODE_ALPHA_NUM: 1 << 1,
  MODE_8BIT_BYTE: 1 << 2,
  MODE_KANJI: 1 << 3
};
var QRErrorCorrectionLevel = {
  L: 1,
  M: 0,
  Q: 3,
  H: 2
};
var QRMaskPattern = {
  PATTERN000: 0,
  PATTERN001: 1,
  PATTERN010: 2,
  PATTERN011: 3,
  PATTERN100: 4,
  PATTERN101: 5,
  PATTERN110: 6,
  PATTERN111: 7
};
var QRUtil = (function() {
  const PATTERN_POSITION_TABLE = [
    [],
    [6, 18],
    [6, 22],
    [6, 26],
    [6, 30],
    [6, 34],
    [6, 22, 38],
    [6, 24, 42],
    [6, 26, 46],
    [6, 28, 50],
    [6, 30, 54],
    [6, 32, 58],
    [6, 34, 62],
    [6, 26, 46, 66],
    [6, 26, 48, 70],
    [6, 26, 50, 74],
    [6, 30, 54, 78],
    [6, 30, 56, 82],
    [6, 30, 58, 86],
    [6, 34, 62, 90],
    [6, 28, 50, 72, 94],
    [6, 26, 50, 74, 98],
    [6, 30, 54, 78, 102],
    [6, 28, 54, 80, 106],
    [6, 32, 58, 84, 110],
    [6, 30, 58, 86, 114],
    [6, 34, 62, 90, 118],
    [6, 26, 50, 74, 98, 122],
    [6, 30, 54, 78, 102, 126],
    [6, 26, 52, 78, 104, 130],
    [6, 30, 56, 82, 108, 134],
    [6, 34, 60, 86, 112, 138],
    [6, 30, 58, 86, 114, 142],
    [6, 34, 62, 90, 118, 146],
    [6, 30, 54, 78, 102, 126, 150],
    [6, 24, 50, 76, 102, 128, 154],
    [6, 28, 54, 80, 106, 132, 158],
    [6, 32, 58, 84, 110, 136, 162],
    [6, 26, 54, 82, 110, 138, 166],
    [6, 30, 58, 86, 114, 142, 170]
  ];
  const G15 = 1 << 10 | 1 << 8 | 1 << 5 | 1 << 4 | 1 << 2 | 1 << 1 | 1 << 0;
  const G18 = 1 << 12 | 1 << 11 | 1 << 10 | 1 << 9 | 1 << 8 | 1 << 5 | 1 << 2 | 1 << 0;
  const G15_MASK = 1 << 14 | 1 << 12 | 1 << 10 | 1 << 4 | 1 << 1;
  const _this = {};
  const getBCHDigit = /* @__PURE__ */ __name(function(data) {
    let digit = 0;
    while (data != 0) {
      digit += 1;
      data >>>= 1;
    }
    return digit;
  }, "getBCHDigit");
  _this.getBCHTypeInfo = function(data) {
    let d = data << 10;
    while (getBCHDigit(d) - getBCHDigit(G15) >= 0) {
      d ^= G15 << getBCHDigit(d) - getBCHDigit(G15);
    }
    return (data << 10 | d) ^ G15_MASK;
  };
  _this.getBCHTypeNumber = function(data) {
    let d = data << 12;
    while (getBCHDigit(d) - getBCHDigit(G18) >= 0) {
      d ^= G18 << getBCHDigit(d) - getBCHDigit(G18);
    }
    return data << 12 | d;
  };
  _this.getPatternPosition = function(typeNumber) {
    return PATTERN_POSITION_TABLE[typeNumber - 1];
  };
  _this.getMaskFunction = function(maskPattern) {
    switch (maskPattern) {
      case QRMaskPattern.PATTERN000:
        return function(i, j) {
          return (i + j) % 2 == 0;
        };
      case QRMaskPattern.PATTERN001:
        return function(i, j) {
          return i % 2 == 0;
        };
      case QRMaskPattern.PATTERN010:
        return function(i, j) {
          return j % 3 == 0;
        };
      case QRMaskPattern.PATTERN011:
        return function(i, j) {
          return (i + j) % 3 == 0;
        };
      case QRMaskPattern.PATTERN100:
        return function(i, j) {
          return (Math.floor(i / 2) + Math.floor(j / 3)) % 2 == 0;
        };
      case QRMaskPattern.PATTERN101:
        return function(i, j) {
          return i * j % 2 + i * j % 3 == 0;
        };
      case QRMaskPattern.PATTERN110:
        return function(i, j) {
          return (i * j % 2 + i * j % 3) % 2 == 0;
        };
      case QRMaskPattern.PATTERN111:
        return function(i, j) {
          return (i * j % 3 + (i + j) % 2) % 2 == 0;
        };
      default:
        throw "bad maskPattern:" + maskPattern;
    }
  };
  _this.getErrorCorrectPolynomial = function(errorCorrectLength) {
    let a = qrPolynomial([1], 0);
    for (let i = 0; i < errorCorrectLength; i += 1) {
      a = a.multiply(qrPolynomial([1, QRMath.gexp(i)], 0));
    }
    return a;
  };
  _this.getLengthInBits = function(mode, type) {
    if (1 <= type && type < 10) {
      switch (mode) {
        case QRMode.MODE_NUMBER:
          return 10;
        case QRMode.MODE_ALPHA_NUM:
          return 9;
        case QRMode.MODE_8BIT_BYTE:
          return 8;
        case QRMode.MODE_KANJI:
          return 8;
        default:
          throw "mode:" + mode;
      }
    } else if (type < 27) {
      switch (mode) {
        case QRMode.MODE_NUMBER:
          return 12;
        case QRMode.MODE_ALPHA_NUM:
          return 11;
        case QRMode.MODE_8BIT_BYTE:
          return 16;
        case QRMode.MODE_KANJI:
          return 10;
        default:
          throw "mode:" + mode;
      }
    } else if (type < 41) {
      switch (mode) {
        case QRMode.MODE_NUMBER:
          return 14;
        case QRMode.MODE_ALPHA_NUM:
          return 13;
        case QRMode.MODE_8BIT_BYTE:
          return 16;
        case QRMode.MODE_KANJI:
          return 12;
        default:
          throw "mode:" + mode;
      }
    } else {
      throw "type:" + type;
    }
  };
  _this.getLostPoint = function(qrcode2) {
    const moduleCount = qrcode2.getModuleCount();
    let lostPoint = 0;
    for (let row = 0; row < moduleCount; row += 1) {
      for (let col = 0; col < moduleCount; col += 1) {
        let sameCount = 0;
        const dark = qrcode2.isDark(row, col);
        for (let r = -1; r <= 1; r += 1) {
          if (row + r < 0 || moduleCount <= row + r) {
            continue;
          }
          for (let c = -1; c <= 1; c += 1) {
            if (col + c < 0 || moduleCount <= col + c) {
              continue;
            }
            if (r == 0 && c == 0) {
              continue;
            }
            if (dark == qrcode2.isDark(row + r, col + c)) {
              sameCount += 1;
            }
          }
        }
        if (sameCount > 5) {
          lostPoint += 3 + sameCount - 5;
        }
      }
    }
    ;
    for (let row = 0; row < moduleCount - 1; row += 1) {
      for (let col = 0; col < moduleCount - 1; col += 1) {
        let count = 0;
        if (qrcode2.isDark(row, col)) count += 1;
        if (qrcode2.isDark(row + 1, col)) count += 1;
        if (qrcode2.isDark(row, col + 1)) count += 1;
        if (qrcode2.isDark(row + 1, col + 1)) count += 1;
        if (count == 0 || count == 4) {
          lostPoint += 3;
        }
      }
    }
    for (let row = 0; row < moduleCount; row += 1) {
      for (let col = 0; col < moduleCount - 6; col += 1) {
        if (qrcode2.isDark(row, col) && !qrcode2.isDark(row, col + 1) && qrcode2.isDark(row, col + 2) && qrcode2.isDark(row, col + 3) && qrcode2.isDark(row, col + 4) && !qrcode2.isDark(row, col + 5) && qrcode2.isDark(row, col + 6)) {
          lostPoint += 40;
        }
      }
    }
    for (let col = 0; col < moduleCount; col += 1) {
      for (let row = 0; row < moduleCount - 6; row += 1) {
        if (qrcode2.isDark(row, col) && !qrcode2.isDark(row + 1, col) && qrcode2.isDark(row + 2, col) && qrcode2.isDark(row + 3, col) && qrcode2.isDark(row + 4, col) && !qrcode2.isDark(row + 5, col) && qrcode2.isDark(row + 6, col)) {
          lostPoint += 40;
        }
      }
    }
    let darkCount = 0;
    for (let col = 0; col < moduleCount; col += 1) {
      for (let row = 0; row < moduleCount; row += 1) {
        if (qrcode2.isDark(row, col)) {
          darkCount += 1;
        }
      }
    }
    const ratio = Math.abs(100 * darkCount / moduleCount / moduleCount - 50) / 5;
    lostPoint += ratio * 10;
    return lostPoint;
  };
  return _this;
})();
var QRMath = (function() {
  const EXP_TABLE = new Array(256);
  const LOG_TABLE = new Array(256);
  for (let i = 0; i < 8; i += 1) {
    EXP_TABLE[i] = 1 << i;
  }
  for (let i = 8; i < 256; i += 1) {
    EXP_TABLE[i] = EXP_TABLE[i - 4] ^ EXP_TABLE[i - 5] ^ EXP_TABLE[i - 6] ^ EXP_TABLE[i - 8];
  }
  for (let i = 0; i < 255; i += 1) {
    LOG_TABLE[EXP_TABLE[i]] = i;
  }
  const _this = {};
  _this.glog = function(n) {
    if (n < 1) {
      throw "glog(" + n + ")";
    }
    return LOG_TABLE[n];
  };
  _this.gexp = function(n) {
    while (n < 0) {
      n += 255;
    }
    while (n >= 256) {
      n -= 255;
    }
    return EXP_TABLE[n];
  };
  return _this;
})();
var qrPolynomial = /* @__PURE__ */ __name(function(num, shift) {
  if (typeof num.length == "undefined") {
    throw num.length + "/" + shift;
  }
  const _num = (function() {
    let offset = 0;
    while (offset < num.length && num[offset] == 0) {
      offset += 1;
    }
    const _num2 = new Array(num.length - offset + shift);
    for (let i = 0; i < num.length - offset; i += 1) {
      _num2[i] = num[i + offset];
    }
    return _num2;
  })();
  const _this = {};
  _this.getAt = function(index) {
    return _num[index];
  };
  _this.getLength = function() {
    return _num.length;
  };
  _this.multiply = function(e) {
    const num2 = new Array(_this.getLength() + e.getLength() - 1);
    for (let i = 0; i < _this.getLength(); i += 1) {
      for (let j = 0; j < e.getLength(); j += 1) {
        num2[i + j] ^= QRMath.gexp(QRMath.glog(_this.getAt(i)) + QRMath.glog(e.getAt(j)));
      }
    }
    return qrPolynomial(num2, 0);
  };
  _this.mod = function(e) {
    if (_this.getLength() - e.getLength() < 0) {
      return _this;
    }
    const ratio = QRMath.glog(_this.getAt(0)) - QRMath.glog(e.getAt(0));
    const num2 = new Array(_this.getLength());
    for (let i = 0; i < _this.getLength(); i += 1) {
      num2[i] = _this.getAt(i);
    }
    for (let i = 0; i < e.getLength(); i += 1) {
      num2[i] ^= QRMath.gexp(QRMath.glog(e.getAt(i)) + ratio);
    }
    return qrPolynomial(num2, 0).mod(e);
  };
  return _this;
}, "qrPolynomial");
var QRRSBlock = (function() {
  const RS_BLOCK_TABLE = [
    // L
    // M
    // Q
    // H
    // 1
    [1, 26, 19],
    [1, 26, 16],
    [1, 26, 13],
    [1, 26, 9],
    // 2
    [1, 44, 34],
    [1, 44, 28],
    [1, 44, 22],
    [1, 44, 16],
    // 3
    [1, 70, 55],
    [1, 70, 44],
    [2, 35, 17],
    [2, 35, 13],
    // 4
    [1, 100, 80],
    [2, 50, 32],
    [2, 50, 24],
    [4, 25, 9],
    // 5
    [1, 134, 108],
    [2, 67, 43],
    [2, 33, 15, 2, 34, 16],
    [2, 33, 11, 2, 34, 12],
    // 6
    [2, 86, 68],
    [4, 43, 27],
    [4, 43, 19],
    [4, 43, 15],
    // 7
    [2, 98, 78],
    [4, 49, 31],
    [2, 32, 14, 4, 33, 15],
    [4, 39, 13, 1, 40, 14],
    // 8
    [2, 121, 97],
    [2, 60, 38, 2, 61, 39],
    [4, 40, 18, 2, 41, 19],
    [4, 40, 14, 2, 41, 15],
    // 9
    [2, 146, 116],
    [3, 58, 36, 2, 59, 37],
    [4, 36, 16, 4, 37, 17],
    [4, 36, 12, 4, 37, 13],
    // 10
    [2, 86, 68, 2, 87, 69],
    [4, 69, 43, 1, 70, 44],
    [6, 43, 19, 2, 44, 20],
    [6, 43, 15, 2, 44, 16],
    // 11
    [4, 101, 81],
    [1, 80, 50, 4, 81, 51],
    [4, 50, 22, 4, 51, 23],
    [3, 36, 12, 8, 37, 13],
    // 12
    [2, 116, 92, 2, 117, 93],
    [6, 58, 36, 2, 59, 37],
    [4, 46, 20, 6, 47, 21],
    [7, 42, 14, 4, 43, 15],
    // 13
    [4, 133, 107],
    [8, 59, 37, 1, 60, 38],
    [8, 44, 20, 4, 45, 21],
    [12, 33, 11, 4, 34, 12],
    // 14
    [3, 145, 115, 1, 146, 116],
    [4, 64, 40, 5, 65, 41],
    [11, 36, 16, 5, 37, 17],
    [11, 36, 12, 5, 37, 13],
    // 15
    [5, 109, 87, 1, 110, 88],
    [5, 65, 41, 5, 66, 42],
    [5, 54, 24, 7, 55, 25],
    [11, 36, 12, 7, 37, 13],
    // 16
    [5, 122, 98, 1, 123, 99],
    [7, 73, 45, 3, 74, 46],
    [15, 43, 19, 2, 44, 20],
    [3, 45, 15, 13, 46, 16],
    // 17
    [1, 135, 107, 5, 136, 108],
    [10, 74, 46, 1, 75, 47],
    [1, 50, 22, 15, 51, 23],
    [2, 42, 14, 17, 43, 15],
    // 18
    [5, 150, 120, 1, 151, 121],
    [9, 69, 43, 4, 70, 44],
    [17, 50, 22, 1, 51, 23],
    [2, 42, 14, 19, 43, 15],
    // 19
    [3, 141, 113, 4, 142, 114],
    [3, 70, 44, 11, 71, 45],
    [17, 47, 21, 4, 48, 22],
    [9, 39, 13, 16, 40, 14],
    // 20
    [3, 135, 107, 5, 136, 108],
    [3, 67, 41, 13, 68, 42],
    [15, 54, 24, 5, 55, 25],
    [15, 43, 15, 10, 44, 16],
    // 21
    [4, 144, 116, 4, 145, 117],
    [17, 68, 42],
    [17, 50, 22, 6, 51, 23],
    [19, 46, 16, 6, 47, 17],
    // 22
    [2, 139, 111, 7, 140, 112],
    [17, 74, 46],
    [7, 54, 24, 16, 55, 25],
    [34, 37, 13],
    // 23
    [4, 151, 121, 5, 152, 122],
    [4, 75, 47, 14, 76, 48],
    [11, 54, 24, 14, 55, 25],
    [16, 45, 15, 14, 46, 16],
    // 24
    [6, 147, 117, 4, 148, 118],
    [6, 73, 45, 14, 74, 46],
    [11, 54, 24, 16, 55, 25],
    [30, 46, 16, 2, 47, 17],
    // 25
    [8, 132, 106, 4, 133, 107],
    [8, 75, 47, 13, 76, 48],
    [7, 54, 24, 22, 55, 25],
    [22, 45, 15, 13, 46, 16],
    // 26
    [10, 142, 114, 2, 143, 115],
    [19, 74, 46, 4, 75, 47],
    [28, 50, 22, 6, 51, 23],
    [33, 46, 16, 4, 47, 17],
    // 27
    [8, 152, 122, 4, 153, 123],
    [22, 73, 45, 3, 74, 46],
    [8, 53, 23, 26, 54, 24],
    [12, 45, 15, 28, 46, 16],
    // 28
    [3, 147, 117, 10, 148, 118],
    [3, 73, 45, 23, 74, 46],
    [4, 54, 24, 31, 55, 25],
    [11, 45, 15, 31, 46, 16],
    // 29
    [7, 146, 116, 7, 147, 117],
    [21, 73, 45, 7, 74, 46],
    [1, 53, 23, 37, 54, 24],
    [19, 45, 15, 26, 46, 16],
    // 30
    [5, 145, 115, 10, 146, 116],
    [19, 75, 47, 10, 76, 48],
    [15, 54, 24, 25, 55, 25],
    [23, 45, 15, 25, 46, 16],
    // 31
    [13, 145, 115, 3, 146, 116],
    [2, 74, 46, 29, 75, 47],
    [42, 54, 24, 1, 55, 25],
    [23, 45, 15, 28, 46, 16],
    // 32
    [17, 145, 115],
    [10, 74, 46, 23, 75, 47],
    [10, 54, 24, 35, 55, 25],
    [19, 45, 15, 35, 46, 16],
    // 33
    [17, 145, 115, 1, 146, 116],
    [14, 74, 46, 21, 75, 47],
    [29, 54, 24, 19, 55, 25],
    [11, 45, 15, 46, 46, 16],
    // 34
    [13, 145, 115, 6, 146, 116],
    [14, 74, 46, 23, 75, 47],
    [44, 54, 24, 7, 55, 25],
    [59, 46, 16, 1, 47, 17],
    // 35
    [12, 151, 121, 7, 152, 122],
    [12, 75, 47, 26, 76, 48],
    [39, 54, 24, 14, 55, 25],
    [22, 45, 15, 41, 46, 16],
    // 36
    [6, 151, 121, 14, 152, 122],
    [6, 75, 47, 34, 76, 48],
    [46, 54, 24, 10, 55, 25],
    [2, 45, 15, 64, 46, 16],
    // 37
    [17, 152, 122, 4, 153, 123],
    [29, 74, 46, 14, 75, 47],
    [49, 54, 24, 10, 55, 25],
    [24, 45, 15, 46, 46, 16],
    // 38
    [4, 152, 122, 18, 153, 123],
    [13, 74, 46, 32, 75, 47],
    [48, 54, 24, 14, 55, 25],
    [42, 45, 15, 32, 46, 16],
    // 39
    [20, 147, 117, 4, 148, 118],
    [40, 75, 47, 7, 76, 48],
    [43, 54, 24, 22, 55, 25],
    [10, 45, 15, 67, 46, 16],
    // 40
    [19, 148, 118, 6, 149, 119],
    [18, 75, 47, 31, 76, 48],
    [34, 54, 24, 34, 55, 25],
    [20, 45, 15, 61, 46, 16]
  ];
  const qrRSBlock = /* @__PURE__ */ __name(function(totalCount, dataCount) {
    const _this2 = {};
    _this2.totalCount = totalCount;
    _this2.dataCount = dataCount;
    return _this2;
  }, "qrRSBlock");
  const _this = {};
  const getRsBlockTable = /* @__PURE__ */ __name(function(typeNumber, errorCorrectionLevel) {
    switch (errorCorrectionLevel) {
      case QRErrorCorrectionLevel.L:
        return RS_BLOCK_TABLE[(typeNumber - 1) * 4 + 0];
      case QRErrorCorrectionLevel.M:
        return RS_BLOCK_TABLE[(typeNumber - 1) * 4 + 1];
      case QRErrorCorrectionLevel.Q:
        return RS_BLOCK_TABLE[(typeNumber - 1) * 4 + 2];
      case QRErrorCorrectionLevel.H:
        return RS_BLOCK_TABLE[(typeNumber - 1) * 4 + 3];
      default:
        return void 0;
    }
  }, "getRsBlockTable");
  _this.getRSBlocks = function(typeNumber, errorCorrectionLevel) {
    const rsBlock = getRsBlockTable(typeNumber, errorCorrectionLevel);
    if (typeof rsBlock == "undefined") {
      throw "bad rs block @ typeNumber:" + typeNumber + "/errorCorrectionLevel:" + errorCorrectionLevel;
    }
    const length = rsBlock.length / 3;
    const list = [];
    for (let i = 0; i < length; i += 1) {
      const count = rsBlock[i * 3 + 0];
      const totalCount = rsBlock[i * 3 + 1];
      const dataCount = rsBlock[i * 3 + 2];
      for (let j = 0; j < count; j += 1) {
        list.push(qrRSBlock(totalCount, dataCount));
      }
    }
    return list;
  };
  return _this;
})();
var qrBitBuffer = /* @__PURE__ */ __name(function() {
  const _buffer = [];
  let _length = 0;
  const _this = {};
  _this.getBuffer = function() {
    return _buffer;
  };
  _this.getAt = function(index) {
    const bufIndex = Math.floor(index / 8);
    return (_buffer[bufIndex] >>> 7 - index % 8 & 1) == 1;
  };
  _this.put = function(num, length) {
    for (let i = 0; i < length; i += 1) {
      _this.putBit((num >>> length - i - 1 & 1) == 1);
    }
  };
  _this.getLengthInBits = function() {
    return _length;
  };
  _this.putBit = function(bit) {
    const bufIndex = Math.floor(_length / 8);
    if (_buffer.length <= bufIndex) {
      _buffer.push(0);
    }
    if (bit) {
      _buffer[bufIndex] |= 128 >>> _length % 8;
    }
    _length += 1;
  };
  return _this;
}, "qrBitBuffer");
var qrNumber = /* @__PURE__ */ __name(function(data) {
  const _mode = QRMode.MODE_NUMBER;
  const _data = data;
  const _this = {};
  _this.getMode = function() {
    return _mode;
  };
  _this.getLength = function(buffer) {
    return _data.length;
  };
  _this.write = function(buffer) {
    const data2 = _data;
    let i = 0;
    while (i + 2 < data2.length) {
      buffer.put(strToNum(data2.substring(i, i + 3)), 10);
      i += 3;
    }
    if (i < data2.length) {
      if (data2.length - i == 1) {
        buffer.put(strToNum(data2.substring(i, i + 1)), 4);
      } else if (data2.length - i == 2) {
        buffer.put(strToNum(data2.substring(i, i + 2)), 7);
      }
    }
  };
  const strToNum = /* @__PURE__ */ __name(function(s) {
    let num = 0;
    for (let i = 0; i < s.length; i += 1) {
      num = num * 10 + chatToNum(s.charAt(i));
    }
    return num;
  }, "strToNum");
  const chatToNum = /* @__PURE__ */ __name(function(c) {
    if ("0" <= c && c <= "9") {
      return c.charCodeAt(0) - "0".charCodeAt(0);
    }
    throw "illegal char :" + c;
  }, "chatToNum");
  return _this;
}, "qrNumber");
var qrAlphaNum = /* @__PURE__ */ __name(function(data) {
  const _mode = QRMode.MODE_ALPHA_NUM;
  const _data = data;
  const _this = {};
  _this.getMode = function() {
    return _mode;
  };
  _this.getLength = function(buffer) {
    return _data.length;
  };
  _this.write = function(buffer) {
    const s = _data;
    let i = 0;
    while (i + 1 < s.length) {
      buffer.put(
        getCode(s.charAt(i)) * 45 + getCode(s.charAt(i + 1)),
        11
      );
      i += 2;
    }
    if (i < s.length) {
      buffer.put(getCode(s.charAt(i)), 6);
    }
  };
  const getCode = /* @__PURE__ */ __name(function(c) {
    if ("0" <= c && c <= "9") {
      return c.charCodeAt(0) - "0".charCodeAt(0);
    } else if ("A" <= c && c <= "Z") {
      return c.charCodeAt(0) - "A".charCodeAt(0) + 10;
    } else {
      switch (c) {
        case " ":
          return 36;
        case "$":
          return 37;
        case "%":
          return 38;
        case "*":
          return 39;
        case "+":
          return 40;
        case "-":
          return 41;
        case ".":
          return 42;
        case "/":
          return 43;
        case ":":
          return 44;
        default:
          throw "illegal char :" + c;
      }
    }
  }, "getCode");
  return _this;
}, "qrAlphaNum");
var qr8BitByte = /* @__PURE__ */ __name(function(data) {
  const _mode = QRMode.MODE_8BIT_BYTE;
  const _data = data;
  const _bytes = qrcode.stringToBytes(data);
  const _this = {};
  _this.getMode = function() {
    return _mode;
  };
  _this.getLength = function(buffer) {
    return _bytes.length;
  };
  _this.write = function(buffer) {
    for (let i = 0; i < _bytes.length; i += 1) {
      buffer.put(_bytes[i], 8);
    }
  };
  return _this;
}, "qr8BitByte");
var qrKanji = /* @__PURE__ */ __name(function(data) {
  const _mode = QRMode.MODE_KANJI;
  const _data = data;
  const stringToBytes2 = qrcode.stringToBytes;
  !(function(c, code) {
    const test = stringToBytes2(c);
    if (test.length != 2 || (test[0] << 8 | test[1]) != code) {
      throw "sjis not supported.";
    }
  })("\u53CB", 38726);
  const _bytes = stringToBytes2(data);
  const _this = {};
  _this.getMode = function() {
    return _mode;
  };
  _this.getLength = function(buffer) {
    return ~~(_bytes.length / 2);
  };
  _this.write = function(buffer) {
    const data2 = _bytes;
    let i = 0;
    while (i + 1 < data2.length) {
      let c = (255 & data2[i]) << 8 | 255 & data2[i + 1];
      if (33088 <= c && c <= 40956) {
        c -= 33088;
      } else if (57408 <= c && c <= 60351) {
        c -= 49472;
      } else {
        throw "illegal char at " + (i + 1) + "/" + c;
      }
      c = (c >>> 8 & 255) * 192 + (c & 255);
      buffer.put(c, 13);
      i += 2;
    }
    if (i < data2.length) {
      throw "illegal char at " + (i + 1);
    }
  };
  return _this;
}, "qrKanji");
var byteArrayOutputStream = /* @__PURE__ */ __name(function() {
  const _bytes = [];
  const _this = {};
  _this.writeByte = function(b) {
    _bytes.push(b & 255);
  };
  _this.writeShort = function(i) {
    _this.writeByte(i);
    _this.writeByte(i >>> 8);
  };
  _this.writeBytes = function(b, off, len) {
    off = off || 0;
    len = len || b.length;
    for (let i = 0; i < len; i += 1) {
      _this.writeByte(b[i + off]);
    }
  };
  _this.writeString = function(s) {
    for (let i = 0; i < s.length; i += 1) {
      _this.writeByte(s.charCodeAt(i));
    }
  };
  _this.toByteArray = function() {
    return _bytes;
  };
  _this.toString = function() {
    let s = "";
    s += "[";
    for (let i = 0; i < _bytes.length; i += 1) {
      if (i > 0) {
        s += ",";
      }
      s += _bytes[i];
    }
    s += "]";
    return s;
  };
  return _this;
}, "byteArrayOutputStream");
var base64EncodeOutputStream = /* @__PURE__ */ __name(function() {
  let _buffer = 0;
  let _buflen = 0;
  let _length = 0;
  let _base64 = "";
  const _this = {};
  const writeEncoded = /* @__PURE__ */ __name(function(b) {
    _base64 += String.fromCharCode(encode(b & 63));
  }, "writeEncoded");
  const encode = /* @__PURE__ */ __name(function(n) {
    if (n < 0) {
      throw "n:" + n;
    } else if (n < 26) {
      return 65 + n;
    } else if (n < 52) {
      return 97 + (n - 26);
    } else if (n < 62) {
      return 48 + (n - 52);
    } else if (n == 62) {
      return 43;
    } else if (n == 63) {
      return 47;
    } else {
      throw "n:" + n;
    }
  }, "encode");
  _this.writeByte = function(n) {
    _buffer = _buffer << 8 | n & 255;
    _buflen += 8;
    _length += 1;
    while (_buflen >= 6) {
      writeEncoded(_buffer >>> _buflen - 6);
      _buflen -= 6;
    }
  };
  _this.flush = function() {
    if (_buflen > 0) {
      writeEncoded(_buffer << 6 - _buflen);
      _buffer = 0;
      _buflen = 0;
    }
    if (_length % 3 != 0) {
      const padlen = 3 - _length % 3;
      for (let i = 0; i < padlen; i += 1) {
        _base64 += "=";
      }
    }
  };
  _this.toString = function() {
    return _base64;
  };
  return _this;
}, "base64EncodeOutputStream");
var base64DecodeInputStream = /* @__PURE__ */ __name(function(str) {
  const _str = str;
  let _pos = 0;
  let _buffer = 0;
  let _buflen = 0;
  const _this = {};
  _this.read = function() {
    while (_buflen < 8) {
      if (_pos >= _str.length) {
        if (_buflen == 0) {
          return -1;
        }
        throw "unexpected end of file./" + _buflen;
      }
      const c = _str.charAt(_pos);
      _pos += 1;
      if (c == "=") {
        _buflen = 0;
        return -1;
      } else if (c.match(/^\s$/)) {
        continue;
      }
      _buffer = _buffer << 6 | decode(c.charCodeAt(0));
      _buflen += 6;
    }
    const n = _buffer >>> _buflen - 8 & 255;
    _buflen -= 8;
    return n;
  };
  const decode = /* @__PURE__ */ __name(function(c) {
    if (65 <= c && c <= 90) {
      return c - 65;
    } else if (97 <= c && c <= 122) {
      return c - 97 + 26;
    } else if (48 <= c && c <= 57) {
      return c - 48 + 52;
    } else if (c == 43) {
      return 62;
    } else if (c == 47) {
      return 63;
    } else {
      throw "c:" + c;
    }
  }, "decode");
  return _this;
}, "base64DecodeInputStream");
var gifImage = /* @__PURE__ */ __name(function(width, height) {
  const _width = width;
  const _height = height;
  const _data = new Array(width * height);
  const _this = {};
  _this.setPixel = function(x, y, pixel) {
    _data[y * _width + x] = pixel;
  };
  _this.write = function(out) {
    out.writeString("GIF87a");
    out.writeShort(_width);
    out.writeShort(_height);
    out.writeByte(128);
    out.writeByte(0);
    out.writeByte(0);
    out.writeByte(0);
    out.writeByte(0);
    out.writeByte(0);
    out.writeByte(255);
    out.writeByte(255);
    out.writeByte(255);
    out.writeString(",");
    out.writeShort(0);
    out.writeShort(0);
    out.writeShort(_width);
    out.writeShort(_height);
    out.writeByte(0);
    const lzwMinCodeSize = 2;
    const raster = getLZWRaster(lzwMinCodeSize);
    out.writeByte(lzwMinCodeSize);
    let offset = 0;
    while (raster.length - offset > 255) {
      out.writeByte(255);
      out.writeBytes(raster, offset, 255);
      offset += 255;
    }
    out.writeByte(raster.length - offset);
    out.writeBytes(raster, offset, raster.length - offset);
    out.writeByte(0);
    out.writeString(";");
  };
  const bitOutputStream = /* @__PURE__ */ __name(function(out) {
    const _out = out;
    let _bitLength = 0;
    let _bitBuffer = 0;
    const _this2 = {};
    _this2.write = function(data, length) {
      if (data >>> length != 0) {
        throw "length over";
      }
      while (_bitLength + length >= 8) {
        _out.writeByte(255 & (data << _bitLength | _bitBuffer));
        length -= 8 - _bitLength;
        data >>>= 8 - _bitLength;
        _bitBuffer = 0;
        _bitLength = 0;
      }
      _bitBuffer = data << _bitLength | _bitBuffer;
      _bitLength = _bitLength + length;
    };
    _this2.flush = function() {
      if (_bitLength > 0) {
        _out.writeByte(_bitBuffer);
      }
    };
    return _this2;
  }, "bitOutputStream");
  const getLZWRaster = /* @__PURE__ */ __name(function(lzwMinCodeSize) {
    const clearCode = 1 << lzwMinCodeSize;
    const endCode = (1 << lzwMinCodeSize) + 1;
    let bitLength = lzwMinCodeSize + 1;
    const table = lzwTable();
    for (let i = 0; i < clearCode; i += 1) {
      table.add(String.fromCharCode(i));
    }
    table.add(String.fromCharCode(clearCode));
    table.add(String.fromCharCode(endCode));
    const byteOut = byteArrayOutputStream();
    const bitOut = bitOutputStream(byteOut);
    bitOut.write(clearCode, bitLength);
    let dataIndex = 0;
    let s = String.fromCharCode(_data[dataIndex]);
    dataIndex += 1;
    while (dataIndex < _data.length) {
      const c = String.fromCharCode(_data[dataIndex]);
      dataIndex += 1;
      if (table.contains(s + c)) {
        s = s + c;
      } else {
        bitOut.write(table.indexOf(s), bitLength);
        if (table.size() < 4095) {
          if (table.size() == 1 << bitLength) {
            bitLength += 1;
          }
          table.add(s + c);
        }
        s = c;
      }
    }
    bitOut.write(table.indexOf(s), bitLength);
    bitOut.write(endCode, bitLength);
    bitOut.flush();
    return byteOut.toByteArray();
  }, "getLZWRaster");
  const lzwTable = /* @__PURE__ */ __name(function() {
    const _map = {};
    let _size = 0;
    const _this2 = {};
    _this2.add = function(key) {
      if (_this2.contains(key)) {
        throw "dup key:" + key;
      }
      _map[key] = _size;
      _size += 1;
    };
    _this2.size = function() {
      return _size;
    };
    _this2.indexOf = function(key) {
      return _map[key];
    };
    _this2.contains = function(key) {
      return typeof _map[key] != "undefined";
    };
    return _this2;
  }, "lzwTable");
  return _this;
}, "gifImage");
var createDataURL = /* @__PURE__ */ __name(function(width, height, getPixel) {
  const gif = gifImage(width, height);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      gif.setPixel(x, y, getPixel(x, y));
    }
  }
  const b = byteArrayOutputStream();
  gif.write(b);
  const base64 = base64EncodeOutputStream();
  const bytes = b.toByteArray();
  for (let i = 0; i < bytes.length; i += 1) {
    base64.writeByte(bytes[i]);
  }
  base64.flush();
  return "data:image/gif;base64," + base64;
}, "createDataURL");
var qrcode_default = qrcode;
var stringToBytes = qrcode.stringToBytes;

// src/lib/qr.js
qrcode_default.stringToBytes = /* @__PURE__ */ __name(function stringToBytesUtf8(str) {
  const bytes = [];
  for (let i = 0; i < str.length; i++) {
    let code = str.charCodeAt(i);
    if (code >= 55296 && code <= 56319 && i + 1 < str.length) {
      const next = str.charCodeAt(i + 1);
      if (next >= 56320 && next <= 57343) {
        code = (code - 55296 << 10) + (next - 56320) + 65536;
        i++;
      }
    }
    if (code < 128) bytes.push(code);
    else if (code < 2048) bytes.push(192 | code >> 6, 128 | code & 63);
    else if (code < 65536) bytes.push(224 | code >> 12, 128 | code >> 6 & 63, 128 | code & 63);
    else
      bytes.push(
        240 | code >> 18,
        128 | code >> 12 & 63,
        128 | code >> 6 & 63,
        128 | code & 63
      );
  }
  return bytes;
}, "stringToBytesUtf8");
function qrSvg(text, opts = {}) {
  const ecc = opts.ecc || "M";
  const margin = opts.margin ?? 2;
  const scale = opts.scale ?? 8;
  const dark = opts.dark || "#000000";
  const light = opts.light || "#ffffff";
  const qr = qrcode_default(0, ecc);
  qr.addData(String(text || ""), "Byte");
  qr.make();
  const count = qr.getModuleCount();
  const size = (count + margin * 2) * scale;
  let path = "";
  for (let row = 0; row < count; row++) {
    for (let col = 0; col < count; col++) {
      if (!qr.isDark(row, col)) continue;
      const x = (col + margin) * scale;
      const y = (row + margin) * scale;
      path += `M${x} ${y}h${scale}v${scale}h-${scale}z`;
    }
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}" shape-rendering="crispEdges"><rect width="${size}" height="${size}" fill="${light}"/><path d="${path}" fill="${dark}"/></svg>`;
}
__name(qrSvg, "qrSvg");
function qrResponse(text, opts = {}) {
  return new Response(qrSvg(text, opts), {
    headers: {
      "content-type": "image/svg+xml; charset=utf-8",
      "cache-control": "no-store"
    }
  });
}
__name(qrResponse, "qrResponse");

// src/api/users.js
var UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
function sanitizeUserPatch(body, { creating = false } = {}) {
  const patch = {};
  if (body.name !== void 0) {
    patch.name = String(body.name).trim();
    if (!patch.name && !creating) return { error: "\u0646\u0627\u0645 \u06A9\u0627\u0631\u0628\u0631 \u0646\u0645\u06CC\u200C\u062A\u0648\u0627\u0646\u062F \u062E\u0627\u0644\u06CC \u0628\u0627\u0634\u062F" };
    if (patch.name.length > 60) return { error: "\u0646\u0627\u0645 \u06A9\u0627\u0631\u0628\u0631 \u062D\u062F\u0627\u06A9\u062B\u0631 \u06F6\u06F0 \u06A9\u0627\u0631\u0627\u06A9\u062A\u0631 \u0627\u0633\u062A" };
  }
  if (body.uuid !== void 0 && body.uuid !== "") {
    const uuid = String(body.uuid).trim().toLowerCase();
    if (!UUID_RE.test(uuid)) return { error: "UUID \u0646\u0627\u0645\u0639\u062A\u0628\u0631 \u0627\u0633\u062A" };
    patch.uuid = uuid;
  }
  if (body.trojan_password !== void 0 && body.trojan_password !== "") {
    patch.trojan_password = String(body.trojan_password).slice(0, 128);
  }
  if (body.ss_password !== void 0 && body.ss_password !== "") {
    patch.ss_password = String(body.ss_password).slice(0, 128);
  }
  if (body.protocols !== void 0) {
    const list = Array.isArray(body.protocols) ? body.protocols : String(body.protocols).split(",");
    const clean = list.map((p) => String(p).trim().toLowerCase()).filter((p) => ["vless", "trojan", "ss"].includes(p));
    if (!clean.length) return { error: "\u062D\u062F\u0627\u0642\u0644 \u06CC\u06A9 \u067E\u0631\u0648\u062A\u06A9\u0644 \u0628\u0627\u06CC\u062F \u0627\u0646\u062A\u062E\u0627\u0628 \u0634\u0648\u062F" };
    patch.protocols = clean;
  }
  if (body.quota_gb !== void 0) {
    const gb = parseFloat(body.quota_gb) || 0;
    patch.quota_bytes = Math.max(0, Math.round(gb * 1024 ** 3));
  } else if (body.quota_bytes !== void 0) {
    patch.quota_bytes = typeof body.quota_bytes === "string" && /[a-z]/i.test(body.quota_bytes) ? parseSize(body.quota_bytes) : Math.max(0, parseInt(body.quota_bytes, 10) || 0);
  } else if (body.quota !== void 0) {
    patch.quota_bytes = parseSize(body.quota);
  }
  if (body.expires_at !== void 0) {
    patch.expires_at = body.expires_at === "" || body.expires_at === 0 || body.expires_at === "never" ? null : body.expires_at;
  }
  if (body.expire_days !== void 0) {
    const days = parseInt(body.expire_days, 10) || 0;
    patch.expires_at = days > 0 ? Math.floor(Date.now() / 1e3) + days * 86400 : null;
  }
  if (body.enabled !== void 0) patch.enabled = body.enabled ? 1 : 0;
  if (body.max_conns !== void 0) patch.max_conns = Math.max(0, parseInt(body.max_conns, 10) || 0);
  if (body.note !== void 0) patch.note = String(body.note).slice(0, 500);
  return { patch };
}
__name(sanitizeUserPatch, "sanitizeUserPatch");
async function apiListUsers({ request, env, settings }) {
  const query = new URL(request.url).searchParams;
  const { page, perPage, search, status, sort } = pagination(query);
  const result = await listUsers(env, { page, perPage, search, status, sort });
  return ok({
    ...result,
    users: result.users.map((u) => serializeUser(u, settings, request))
  });
}
__name(apiListUsers, "apiListUsers");
async function apiCreateUser({ request, env, settings, body }) {
  const limit = Number(settings.user_limit) || 0;
  if (limit > 0 && await countUsers(env) >= limit) {
    return fail(`\u0633\u0642\u0641 \u062A\u0639\u062F\u0627\u062F \u06A9\u0627\u0631\u0628\u0631\u0627\u0646 (${limit}) \u067E\u0631 \u0634\u062F\u0647 \u0627\u0633\u062A`, 409);
  }
  const { patch, error } = sanitizeUserPatch(body, { creating: true });
  if (error) return fail(error, 422);
  try {
    const user = await createUser(env, patch);
    return ok({ user: serializeUser(user, settings, request, { withLinks: true }) });
  } catch (err) {
    if (/UNIQUE/i.test(String(err?.message))) return fail("\u06A9\u0627\u0631\u0628\u0631\u06CC \u0628\u0627 \u0627\u06CC\u0646 UUID \u06CC\u0627 \u062A\u0648\u06A9\u0646 \u0648\u062C\u0648\u062F \u062F\u0627\u0631\u062F", 409);
    throw err;
  }
}
__name(apiCreateUser, "apiCreateUser");
async function apiGetUser({ request, env, settings, params }) {
  const user = await getUser(env, Number(params.id));
  if (!user) return fail("\u06A9\u0627\u0631\u0628\u0631 \u067E\u06CC\u062F\u0627 \u0646\u0634\u062F", 404);
  const series = await dailySeries(env, user.id, 30);
  return ok({
    user: serializeUser(user, settings, request, { withLinks: true }),
    series
  });
}
__name(apiGetUser, "apiGetUser");
async function apiUpdateUser({ request, env, settings, params, body }) {
  const id = Number(params.id);
  const existing = await getUser(env, id);
  if (!existing) return fail("\u06A9\u0627\u0631\u0628\u0631 \u067E\u06CC\u062F\u0627 \u0646\u0634\u062F", 404);
  const { patch, error } = sanitizeUserPatch(body);
  if (error) return fail(error, 422);
  try {
    const user = await updateUser(env, id, patch);
    return ok({ user: serializeUser(user, settings, request, { withLinks: true }) });
  } catch (err) {
    if (/UNIQUE/i.test(String(err?.message))) return fail("\u0645\u0642\u062F\u0627\u0631 \u062A\u06A9\u0631\u0627\u0631\u06CC \u0627\u0633\u062A", 409);
    throw err;
  }
}
__name(apiUpdateUser, "apiUpdateUser");
async function apiDeleteUser({ env, params }) {
  const id = Number(params.id);
  const existing = await getUser(env, id);
  if (!existing) return fail("\u06A9\u0627\u0631\u0628\u0631 \u067E\u06CC\u062F\u0627 \u0646\u0634\u062F", 404);
  await deleteUser(env, id);
  return ok({ deleted: id });
}
__name(apiDeleteUser, "apiDeleteUser");
async function apiResetUser({ env, params }) {
  const id = Number(params.id);
  const existing = await getUser(env, id);
  if (!existing) return fail("\u06A9\u0627\u0631\u0628\u0631 \u067E\u06CC\u062F\u0627 \u0646\u0634\u062F", 404);
  await resetUserTraffic(env, id);
  return ok({ reset: id });
}
__name(apiResetUser, "apiResetUser");
async function apiBulkUsers({ env, body }) {
  const ids = Array.isArray(body.ids) ? body.ids.map(Number).filter(Boolean) : [];
  if (!ids.length) return fail("\u0644\u06CC\u0633\u062A \u06A9\u0627\u0631\u0628\u0631\u0627\u0646 \u062E\u0627\u0644\u06CC \u0627\u0633\u062A", 422);
  const action = String(body.action || "");
  switch (action) {
    case "delete":
      await deleteUsers(env, ids);
      return ok({ affected: ids.length, action });
    case "enable":
      await bulkUpdate(env, ids, { enabled: 1 });
      return ok({ affected: ids.length, action });
    case "disable":
      await bulkUpdate(env, ids, { enabled: 0 });
      return ok({ affected: ids.length, action });
    case "reset": {
      for (const id of ids.slice(0, 500)) await resetUserTraffic(env, id);
      return ok({ affected: ids.length, action });
    }
    case "extend": {
      const days = parseInt(body.days, 10) || 30;
      const users = await Promise.all(ids.map((id) => getUser(env, id)));
      for (const user of users) {
        if (!user) continue;
        const base = Math.max(Number(user.expires_at) || 0, Math.floor(Date.now() / 1e3));
        await updateUser(env, user.id, { expires_at: base + days * 86400 });
      }
      return ok({ affected: ids.length, action, days });
    }
    case "quota": {
      const bytes = parseSize(body.quota);
      await bulkUpdate(env, ids, { quota_bytes: bytes });
      return ok({ affected: ids.length, action, quota_bytes: bytes });
    }
    default:
      return fail("\u0639\u0645\u0644\u06CC\u0627\u062A \u0646\u0627\u0634\u0646\u0627\u062E\u062A\u0647 \u0627\u0633\u062A", 422);
  }
}
__name(apiBulkUsers, "apiBulkUsers");
async function apiRotateToken({ request, env, settings, params }) {
  const id = Number(params.id);
  const existing = await getUser(env, id);
  if (!existing) return fail("\u06A9\u0627\u0631\u0628\u0631 \u067E\u06CC\u062F\u0627 \u0646\u0634\u062F", 404);
  const user = await updateUser(env, id, { sub_token: randomToken(20) });
  return ok({ user: serializeUser(user, settings, request, { withLinks: true }) });
}
__name(apiRotateToken, "apiRotateToken");
async function apiUserLinks({ request, env, settings, params }) {
  const user = await getUser(env, Number(params.id));
  if (!user) return fail("\u06A9\u0627\u0631\u0628\u0631 \u067E\u06CC\u062F\u0627 \u0646\u0634\u062F", 404);
  const cfg = buildUserConfig(settings, user, new URL(request.url));
  return ok({
    user: serializeUser(user, settings, request, { withLinks: true }),
    links: cfg.links,
    endpoint: cfg.endpoint,
    active_protocols: cfg.protocols,
    uri_list: uriList(settings, user, new URL(request.url)),
    quota: quotaSummary(user)
  });
}
__name(apiUserLinks, "apiUserLinks");
async function apiUserLogs({ request, env, params }) {
  const query = new URL(request.url).searchParams;
  const result = await listLogs(env, {
    page: Math.max(1, parseInt(query.get("page") || "1", 10) || 1),
    perPage: 25,
    userId: Number(params.id)
  });
  return ok(result);
}
__name(apiUserLogs, "apiUserLogs");
function apiQr({ request, env, settings }) {
  const url = new URL(request.url);
  const parts = url.pathname.split("/").filter(Boolean);
  const token = parts[1];
  const type = (parts[2] || "sub").toLowerCase();
  return getUserBySubToken(env, token).then((user) => {
    if (!user) return new Response("Not found", { status: 404 });
    const cfg = buildUserConfig(settings, user, url);
    let payload;
    if (type === "vless") payload = cfg.links.vless;
    else if (type === "trojan") payload = cfg.links.trojan;
    else payload = `${url.origin}/sub/${token}`;
    if (!payload) return new Response("protocol disabled", { status: 404 });
    return qrResponse(payload, { scale: 8, margin: 2 });
  });
}
__name(apiQr, "apiQr");

// src/api/system.js
async function apiGetSettings({ request, env }) {
  const settings = await getSettings(env, { fresh: true });
  const publicSettings = {};
  for (const key of Object.keys(SETTINGS_SCHEMA)) publicSettings[key] = settings[key] ?? DEFAULT_SETTINGS[key];
  return ok({ settings: publicSettings, endpoint: serializeEndpoint(settings, request) });
}
__name(apiGetSettings, "apiGetSettings");
async function apiUpdateSettings({ env, body }) {
  if (!body || typeof body !== "object") return fail("\u0628\u062F\u0646\u0647 \u062F\u0631\u062E\u0648\u0627\u0633\u062A \u0646\u0627\u0645\u0639\u062A\u0628\u0631 \u0627\u0633\u062A", 422);
  const settings = await saveSettings(env, body);
  const publicSettings = {};
  for (const key of Object.keys(SETTINGS_SCHEMA)) publicSettings[key] = settings[key] ?? DEFAULT_SETTINGS[key];
  return ok({ settings: publicSettings, saved: true });
}
__name(apiUpdateSettings, "apiUpdateSettings");
function apiSettingsSchema() {
  return ok({ schema: SETTINGS_SCHEMA, defaults: DEFAULT_SETTINGS });
}
__name(apiSettingsSchema, "apiSettingsSchema");
async function apiOverview({ request, env }) {
  const settings = await getSettings(env);
  const data = await overview(env);
  return ok({ overview: data, endpoint: serializeEndpoint(settings, request) });
}
__name(apiOverview, "apiOverview");
async function apiLogs({ request, env }) {
  const query = new URL(request.url).searchParams;
  const result = await listLogs(env, {
    page: Math.max(1, parseInt(query.get("page") || "1", 10) || 1),
    perPage: Math.min(100, Math.max(5, parseInt(query.get("perPage") || "25", 10) || 25)),
    userId: query.get("user_id") ? Number(query.get("user_id")) : null,
    proto: query.get("proto") || null,
    search: String(query.get("search") || "").slice(0, 80)
  });
  return ok(result);
}
__name(apiLogs, "apiLogs");
async function apiClearLogs({ env }) {
  await clearLogs(env);
  return ok({ cleared: true });
}
__name(apiClearLogs, "apiClearLogs");
async function apiSystem({ request, env, ctx }) {
  const settings = await getSettings(env);
  const admins = await countAdmins(env);
  return ok({
    version: "1.0.0",
    runtime: {
      cf_ray: request.headers.get("cf-ray") || null,
      colo: request.cf?.colo || null,
      country: request.cf?.country || null,
      tz: request.cf?.timezone || null
    },
    capabilities: {
      protocols: ["vless", "trojan", "ss"],
      transports: ["ws", "wss"],
      udp: false,
      wireguard: false,
      openvpn: false,
      tcp_direct: false
    },
    limits: {
      worker_subrequests: 6,
      free_plan_requests_per_day: 1e5
    },
    admins,
    settings_preview: {
      protocols: settings.protocols,
      ws_path: settings.ws_path,
      server_host: settings.server_host
    },
    endpoint: serializeEndpoint(settings, request),
    now: nowSec(),
    has_ctx: Boolean(ctx)
  });
}
__name(apiSystem, "apiSystem");
async function apiMaintenance({ env, body }) {
  const action = String(body.action || "");
  if (action === "cleanup") {
    await cleanup(env);
    return ok({ done: "cleanup" });
  }
  if (action === "reset-traffic") {
    const result = await monthlyReset(env, { force: true });
    return ok(result);
  }
  return fail("\u0639\u0645\u0644\u06CC\u0627\u062A \u0646\u0627\u0634\u0646\u0627\u062E\u062A\u0647 \u0627\u0633\u062A", 422);
}
__name(apiMaintenance, "apiMaintenance");
async function apiBackup({ env }) {
  const backup = await exportBackup(env);
  return new Response(JSON.stringify(backup, null, 2), {
    headers: {
      "content-type": "application/json; charset=utf-8",
      "content-disposition": `attachment; filename="cf-vpn-backup-${(/* @__PURE__ */ new Date()).toISOString().slice(0, 10)}.json"`,
      "cache-control": "no-store"
    }
  });
}
__name(apiBackup, "apiBackup");
async function apiRestore({ env, body }) {
  const payload = body?.backup || body;
  if (!payload?.users) return fail("\u0641\u0627\u06CC\u0644 \u067E\u0634\u062A\u06CC\u0628\u0627\u0646 \u0646\u0627\u0645\u0639\u062A\u0628\u0631 \u0627\u0633\u062A", 422);
  const result = await importBackup(env, payload, { wipe: Boolean(body.wipe) });
  return ok(result);
}
__name(apiRestore, "apiRestore");
async function apiListAdmins({ env }) {
  return ok({ admins: await listAdmins(env) });
}
__name(apiListAdmins, "apiListAdmins");
async function apiCreateAdmin({ env, body }) {
  const username = String(body.username || "").trim().toLowerCase();
  const password = String(body.password || "");
  if (!/^[a-z0-9._-]{3,32}$/.test(username)) return fail("\u0646\u0627\u0645 \u06A9\u0627\u0631\u0628\u0631\u06CC \u0646\u0627\u0645\u0639\u062A\u0628\u0631 \u0627\u0633\u062A", 422);
  if (password.length < 8) return fail("\u0631\u0645\u0632 \u0639\u0628\u0648\u0631 \u062D\u062F\u0627\u0642\u0644 \u06F8 \u06A9\u0627\u0631\u0627\u06A9\u062A\u0631 \u0628\u0627\u0634\u062F", 422);
  try {
    const id = await createAdmin(env, { username, password, role: body.role === "owner" ? "owner" : "admin" });
    return ok({ id });
  } catch (err) {
    if (/UNIQUE/i.test(String(err?.message))) return fail("\u0627\u06CC\u0646 \u0646\u0627\u0645 \u06A9\u0627\u0631\u0628\u0631\u06CC \u0648\u062C\u0648\u062F \u062F\u0627\u0631\u062F", 409);
    throw err;
  }
}
__name(apiCreateAdmin, "apiCreateAdmin");
async function apiDeleteAdmin({ env, params, principal }) {
  const id = Number(params.id);
  if (principal?.admin?.id === id) return fail("\u062D\u0633\u0627\u0628 \u062E\u0648\u062F\u062A\u0627\u0646 \u0631\u0627 \u0646\u0645\u06CC\u200C\u062A\u0648\u0627\u0646\u06CC\u062F \u062D\u0630\u0641 \u06A9\u0646\u06CC\u062F", 400);
  if (await countAdmins(env) <= 1) return fail("\u062D\u062F\u0627\u0642\u0644 \u06CC\u06A9 \u0645\u062F\u06CC\u0631 \u0628\u0627\u06CC\u062F \u0628\u0627\u0642\u06CC \u0628\u0645\u0627\u0646\u062F", 400);
  await deleteAdmin(env, id);
  return ok({ deleted: id });
}
__name(apiDeleteAdmin, "apiDeleteAdmin");
async function apiResetAdminPassword({ env, params, body }) {
  const password = String(body.password || "");
  if (password.length < 8) return fail("\u0631\u0645\u0632 \u0639\u0628\u0648\u0631 \u062D\u062F\u0627\u0642\u0644 \u06F8 \u06A9\u0627\u0631\u0627\u06A9\u062A\u0631 \u0628\u0627\u0634\u062F", 422);
  await updateAdminPassword(env, Number(params.id), password);
  return ok({ updated: Number(params.id) });
}
__name(apiResetAdminPassword, "apiResetAdminPassword");
async function apiListTokens({ env }) {
  return ok({ tokens: await listApiTokens(env) });
}
__name(apiListTokens, "apiListTokens");
async function apiCreateToken({ env, body }) {
  const name = String(body.name || "automation").slice(0, 60);
  const token = await createApiToken(env, name);
  return ok({ token, note: "\u0627\u06CC\u0646 \u062A\u0648\u06A9\u0646 \u0641\u0642\u0637 \u06CC\u06A9 \u0628\u0627\u0631 \u0646\u0645\u0627\u06CC\u0634 \u062F\u0627\u062F\u0647 \u0645\u06CC\u200C\u0634\u0648\u062F" });
}
__name(apiCreateToken, "apiCreateToken");
async function apiDeleteToken({ env, params }) {
  await deleteApiToken(env, Number(params.id));
  return ok({ deleted: Number(params.id) });
}
__name(apiDeleteToken, "apiDeleteToken");

// src/api/public.js
async function apiPublicInfo({ request, env, settings }) {
  const info = await getPublicInfo(env);
  return ok({
    ...info,
    endpoint: serializeEndpoint(settings, request),
    version: "1.0.0"
  });
}
__name(apiPublicInfo, "apiPublicInfo");
async function apiPublicStats({ env, settings }) {
  if (!Number(settings.public_stats)) return fail("stats are private", 403);
  const data = await overview(env);
  return ok({
    users: data.total_users,
    active_users: data.enabled_users,
    total_traffic: humanBytes(data.total_used),
    today_traffic: humanBytes(data.today_up + data.today_down)
  });
}
__name(apiPublicStats, "apiPublicStats");
async function apiPublicUser({ env, settings, params }) {
  const user = await getUserBySubToken(env, params.token);
  if (!user) return fail("not found", 404);
  const quota = quotaSummary(user);
  const endpoint = buildEndpoint(settings, new URL(`https://${settings.server_host || "example.com"}`));
  return ok({
    name: user.name,
    enabled: Boolean(Number(user.enabled)),
    used_bytes: Number(user.used_bytes),
    quota_bytes: Number(user.quota_bytes),
    remaining: quota.total_label === "\u221E" ? "\u221E" : quota.total_label,
    percent: quota.percent,
    expires_at: Number(user.expires_at) || null,
    protocols: String(user.protocols || "").split(",").filter(Boolean),
    host: endpoint.host,
    path: endpoint.path
  });
}
__name(apiPublicUser, "apiPublicUser");

// src/api/index.js
var ROUTES = [
  /* ---------------------------- public --------------------------- */
  { method: "GET", pattern: /^\/api\/auth\/status$/, handler: apiAuthStatus, public: true },
  { method: "POST", pattern: /^\/api\/auth\/setup$/, handler: apiSetup, public: true },
  { method: "POST", pattern: /^\/api\/auth\/login$/, handler: apiLogin, public: true },
  { method: "POST", pattern: /^\/api\/auth\/logout$/, handler: apiLogout, public: true },
  { method: "GET", pattern: /^\/api\/public\/info$/, handler: apiPublicInfo, public: true },
  { method: "GET", pattern: /^\/api\/public\/stats$/, handler: apiPublicStats, public: true },
  { method: "GET", pattern: /^\/api\/public\/user\/(?<token>[\w-]{6,64})$/, handler: apiPublicUser, public: true },
  { method: "GET", pattern: /^\/api\/public\/version$/, handler: /* @__PURE__ */ __name(() => Response.json({ ok: true, version: "1.0.0" }), "handler"), public: true },
  /* ----------------------------- auth ---------------------------- */
  { method: "GET", pattern: /^\/api\/auth\/me$/, handler: apiMe },
  { method: "POST", pattern: /^\/api\/auth\/password$/, handler: apiChangePassword },
  /* ----------------------------- users --------------------------- */
  { method: "GET", pattern: /^\/api\/users$/, handler: apiListUsers },
  { method: "POST", pattern: /^\/api\/users$/, handler: apiCreateUser },
  { method: "POST", pattern: /^\/api\/users\/bulk$/, handler: apiBulkUsers },
  { method: "GET", pattern: /^\/api\/users\/(?<id>\d+)$/, handler: apiGetUser },
  { method: "PATCH", pattern: /^\/api\/users\/(?<id>\d+)$/, handler: apiUpdateUser },
  { method: "PUT", pattern: /^\/api\/users\/(?<id>\d+)$/, handler: apiUpdateUser },
  { method: "DELETE", pattern: /^\/api\/users\/(?<id>\d+)$/, handler: apiDeleteUser },
  { method: "POST", pattern: /^\/api\/users\/(?<id>\d+)\/reset$/, handler: apiResetUser },
  { method: "GET", pattern: /^\/api\/users\/(?<id>\d+)\/links$/, handler: apiUserLinks },
  { method: "POST", pattern: /^\/api\/users\/(?<id>\d+)\/token$/, handler: apiRotateToken },
  { method: "GET", pattern: /^\/api\/users\/(?<id>\d+)\/logs$/, handler: apiUserLogs },
  /* ---------------------------- system --------------------------- */
  { method: "GET", pattern: /^\/api\/system$/, handler: apiSystem },
  { method: "GET", pattern: /^\/api\/stats\/overview$/, handler: apiOverview },
  { method: "GET", pattern: /^\/api\/logs$/, handler: apiLogs },
  { method: "DELETE", pattern: /^\/api\/logs$/, handler: apiClearLogs },
  { method: "POST", pattern: /^\/api\/maintenance$/, handler: apiMaintenance },
  /* --------------------------- settings -------------------------- */
  { method: "GET", pattern: /^\/api\/settings$/, handler: apiGetSettings },
  { method: "PUT", pattern: /^\/api\/settings$/, handler: apiUpdateSettings },
  { method: "POST", pattern: /^\/api\/settings$/, handler: apiUpdateSettings },
  { method: "GET", pattern: /^\/api\/settings\/schema$/, handler: apiSettingsSchema },
  { method: "GET", pattern: /^\/api\/backup$/, handler: apiBackup },
  { method: "POST", pattern: /^\/api\/backup\/restore$/, handler: apiRestore },
  /* --------------------------- admins ---------------------------- */
  { method: "GET", pattern: /^\/api\/admins$/, handler: apiListAdmins },
  { method: "POST", pattern: /^\/api\/admins$/, handler: apiCreateAdmin },
  { method: "DELETE", pattern: /^\/api\/admins\/(?<id>\d+)$/, handler: apiDeleteAdmin },
  { method: "POST", pattern: /^\/api\/admins\/(?<id>\d+)\/password$/, handler: apiResetAdminPassword },
  /* ---------------------------- tokens ---------------------------- */
  { method: "GET", pattern: /^\/api\/tokens$/, handler: apiListTokens },
  { method: "POST", pattern: /^\/api\/tokens$/, handler: apiCreateToken },
  { method: "DELETE", pattern: /^\/api\/tokens\/(?<id>\d+)$/, handler: apiDeleteToken }
];
var MUTATING = /* @__PURE__ */ new Set(["POST", "PATCH", "PUT", "DELETE"]);
async function handleApi(request, env, ctx, settings) {
  const url = new URL(request.url);
  const path = url.pathname.replace(/\/+$/, "") || "/api";
  const method = request.method.toUpperCase();
  let matched = null;
  let params = {};
  let pathExists = false;
  for (const route of ROUTES) {
    const m = route.pattern.exec(path);
    if (!m) continue;
    pathExists = true;
    if (route.method !== method) continue;
    matched = route;
    params = m.groups ? { ...m.groups } : {};
    break;
  }
  if (!matched) {
    return pathExists ? fail("method not allowed", 405) : fail("not found", 404);
  }
  if (MUTATING.has(method) && !request.headers.get("x-api-token")) {
    const bearer = request.headers.get("authorization") || "";
    const tokenAuth = bearer.toLowerCase().startsWith("bearer vp_");
    if (!tokenAuth && !isSameOrigin(request, url)) {
      return fail("cross-origin request blocked", 403);
    }
  }
  let principal = null;
  if (!matched.public) {
    principal = await authenticate(request, env);
    if (!principal) return fail("unauthorized", 401);
  } else if (request.headers.get("cookie") || request.headers.get("authorization")) {
    principal = await authenticate(request, env).catch(() => null);
  }
  let body = {};
  if (MUTATING.has(method)) {
    try {
      body = await readJson(request);
    } catch (err) {
      return fail(err.message || "invalid body", 400);
    }
  }
  try {
    const response = await matched.handler({
      request,
      env,
      ctx,
      url,
      params,
      body,
      settings,
      principal
    });
    return response || fail("empty response", 500);
  } catch (err) {
    console.error(`API ${method} ${path} failed:`, err?.stack || err?.message || err);
    if (err?.code === "NO_DB") return fail("database not configured", 503);
    return fail("internal server error", 500);
  }
}
__name(handleApi, "handleApi");

// src/api/sub.js
var STATUS_TEXT = {
  disabled: "this subscription has been disabled",
  expired: "this subscription has expired",
  depleted: "traffic limit reached"
};
async function handleSubscription(request, env, { token, url }) {
  const settings = await getSettings(env);
  if (Number(settings.maintenance)) {
    return new Response("server is under maintenance", { status: 503, headers: { "content-type": "text/plain" } });
  }
  const user = await getUserBySubToken(env, token);
  if (!user) return new Response("not found", { status: 404, headers: { "content-type": "text/plain" } });
  if (url.pathname.endsWith("/info")) {
    const quota = quotaSummary(user);
    return json({
      ok: true,
      name: user.name,
      status: userStatus(user),
      used_bytes: Number(user.used_bytes) || 0,
      quota_bytes: Number(user.quota_bytes) || 0,
      percent: quota.percent,
      expires_at: Number(user.expires_at) || null,
      protocols: String(user.protocols || "").split(",").filter(Boolean),
      now: nowSec()
    });
  }
  const status = userStatus(user);
  if (status !== "active") {
    return new Response(STATUS_TEXT[status] || "subscription unavailable", {
      status: 403,
      headers: {
        "content-type": "text/plain; charset=utf-8",
        "cache-control": "no-store",
        ...subscriptionHeaders(user, settings)
      }
    });
  }
  const requested = url.searchParams.get("target") || url.searchParams.get("format");
  const detected = detectFormat(requested, request.headers.get("user-agent") || "");
  const format = detected || detectFormat(settings.sub_format_default, "") || "base64";
  const payload = subscriptionPayload(settings, user, url, format);
  const headers = new Headers(subscriptionHeaders(user, settings));
  headers.set("content-type", payload.contentType);
  headers.set("profile-update-interval", "12");
  if (url.searchParams.get("download") === "1") {
    headers.set("content-disposition", `attachment; filename="${payload.filename}"`);
  }
  return new Response(payload.body, { status: 200, headers });
}
__name(handleSubscription, "handleSubscription");

// src/proxy/relay.js
var activeSessions = /* @__PURE__ */ new Map();
function activeSessionCount(userId) {
  return activeSessions.get(userId) || 0;
}
__name(activeSessionCount, "activeSessionCount");
function incSessions(userId) {
  activeSessions.set(userId, (activeSessions.get(userId) || 0) + 1);
}
__name(incSessions, "incSessions");
function decSessions(userId) {
  const next = (activeSessions.get(userId) || 1) - 1;
  if (next <= 0) activeSessions.delete(userId);
  else activeSessions.set(userId, next);
}
__name(decSessions, "decSessions");
function toBytes(data) {
  if (data instanceof ArrayBuffer) return new Uint8Array(data);
  if (data instanceof Uint8Array) return data;
  if (typeof data === "string") return new TextEncoder().encode(data);
  if (ArrayBuffer.isView(data)) return new Uint8Array(data.buffer, data.byteOffset, data.byteLength);
  return new Uint8Array(0);
}
__name(toBytes, "toBytes");
function sendBinary(ws, bytes) {
  try {
    if (ws.readyState === 1) {
      ws.send(bytes);
      return true;
    }
  } catch {
  }
  return false;
}
__name(sendBinary, "sendBinary");
function safeClose(ws, code = 1e3, reason = "") {
  try {
    if (ws.readyState === 0 || ws.readyState === 1) ws.close(code, reason);
  } catch {
  }
}
__name(safeClose, "safeClose");
var ByteReader = class {
  static {
    __name(this, "ByteReader");
  }
  constructor() {
    this.chunks = [];
    this.length = 0;
    this.waiters = [];
    this.sizeWaiters = [];
    this.ended = false;
    this.error = null;
    this.onAvailable = null;
  }
  push(data) {
    const bytes = toBytes(data);
    if (!bytes.length) return;
    this.chunks.push(bytes);
    this.length += bytes.length;
    this._drain();
    this._checkSizeWaiters();
    if (this.onAvailable) {
      try {
        this.onAvailable();
      } catch {
      }
    }
  }
  end(reason) {
    this.ended = true;
    this.error = reason || this.error;
    this._drain();
    this._checkSizeWaiters();
    if (this.onAvailable) {
      try {
        this.onAvailable();
      } catch {
      }
    }
  }
  _checkSizeWaiters() {
    if (!this.sizeWaiters.length) return;
    const remaining = [];
    for (const waiter of this.sizeWaiters) {
      if (this.length >= waiter.n || this.ended) waiter.resolve(this.length >= waiter.n);
      else remaining.push(waiter);
    }
    this.sizeWaiters = remaining;
  }
  /** Waits until at least `n` bytes are buffered (without consuming them). */
  waitFor(n, timeoutMs = 1e3) {
    if (this.length >= n) return Promise.resolve(true);
    if (this.ended) return Promise.resolve(false);
    return new Promise((resolve) => {
      const waiter = {
        n,
        resolve: /* @__PURE__ */ __name((value) => {
          clearTimeout(timer);
          resolve(value);
        }, "resolve")
      };
      const timer = setTimeout(() => {
        const idx = this.sizeWaiters.indexOf(waiter);
        if (idx >= 0) this.sizeWaiters.splice(idx, 1);
        resolve(this.length >= n);
      }, timeoutMs);
      this.sizeWaiters.push(waiter);
    });
  }
  /** Copies (without consuming) the first `n` buffered bytes. */
  peek(n) {
    const out = new Uint8Array(Math.min(n, this.length));
    let off = 0;
    for (const chunk of this.chunks) {
      if (off >= out.length) break;
      const take = Math.min(chunk.length, out.length - off);
      out.set(chunk.subarray(0, take), off);
      off += take;
    }
    return out;
  }
  /** Puts bytes back at the head of the stream (used when peeking). */
  unshift(bytes) {
    if (!bytes || !bytes.length) return;
    const copy = toBytes(bytes);
    this.chunks.unshift(copy);
    this.length += copy.length;
  }
  _drain() {
    while (this.waiters.length) {
      const waiter = this.waiters[0];
      if (this.length >= waiter.n) {
        this.waiters.shift();
        waiter.resolve(this._take(waiter.n));
      } else if (this.ended) {
        this.waiters.shift();
        waiter.reject(new Error(this.error || "stream ended"));
      } else {
        break;
      }
    }
  }
  _take(n) {
    const out = new Uint8Array(n);
    let off = 0;
    while (off < n) {
      const head = this.chunks[0];
      const need = n - off;
      if (head.length <= need) {
        out.set(head, off);
        off += head.length;
        this.chunks.shift();
      } else {
        out.set(head.subarray(0, need), off);
        this.chunks[0] = head.subarray(need);
        off += need;
      }
    }
    this.length -= n;
    return out;
  }
  /** Resolves with exactly n bytes (or rejects when the stream ends). */
  read(n) {
    if (n === 0) return Promise.resolve(new Uint8Array(0));
    if (this.length >= n) return Promise.resolve(this._take(n));
    if (this.ended) return Promise.reject(new Error(this.error || "stream ended"));
    return new Promise((resolve, reject) => {
      this.waiters.push({ n, resolve, reject });
    });
  }
  /** Returns whatever is buffered right now (possibly empty). */
  takeAvailable() {
    if (!this.length) return new Uint8Array(0);
    return this._take(this.length);
  }
};
async function openTunnel({ ws, target, connectFn, meta, inbound, initialPayload, encode }) {
  const { env, settings, user, proto, ip, country, ua, request } = meta;
  const startedAt = nowSec();
  let up = 0;
  let down = 0;
  let flushedUp = 0;
  let flushedDown = 0;
  let closed = false;
  let socket = null;
  let logId = null;
  let flushTimer = null;
  let quotaExceeded = false;
  let countedConnection = false;
  incSessions(user.id);
  if (settings.track_connections) {
    try {
      logId = await logConnectionStart(env, {
        user_id: user.id,
        username: user.name,
        proto,
        ip,
        country,
        host: target.host,
        port: target.port,
        started_at: startedAt,
        ua,
        status: "open"
      });
    } catch (err) {
      console.warn("log start failed", err?.message);
    }
  }
  const flush = /* @__PURE__ */ __name(async ({ final = false } = {}) => {
    const dUp = up - flushedUp;
    const dDown = down - flushedDown;
    if (dUp <= 0 && dDown <= 0 && !final) return;
    flushedUp = up;
    flushedDown = down;
    const conns = countedConnection ? 0 : 1;
    countedConnection = true;
    try {
      await addUsage(env, user.id, { up: dUp, down: dDown, ip, country, conns });
    } catch (err) {
      console.warn("usage flush failed", err?.message);
    }
    if (!final) {
      try {
        const state = await fetchQuotaState(env, user.id);
        if (state) {
          const quota = Number(state.quota_bytes) || 0;
          const used = Number(state.used_bytes) || 0;
          if (quota > 0 && used >= quota) {
            quotaExceeded = true;
            close("quota-exceeded");
          }
          if (!Number(state.enabled)) close("disabled");
          if (state.expires_at && Number(state.expires_at) <= nowSec()) close("expired");
        }
      } catch {
      }
    }
  }, "flush");
  const close = /* @__PURE__ */ __name((reason = "closed") => {
    if (closed) return;
    closed = true;
    if (flushTimer) clearTimeout(flushTimer);
    flushTimer = null;
    decSessions(user.id);
    try {
      if (socket) socket.close();
    } catch {
    }
    safeClose(ws, 1e3, "");
    (async () => {
      await flush({ final: true });
      try {
        if (logId) {
          await logConnectionEnd(env, logId, {
            up,
            down,
            duration: nowSec() - startedAt,
            status: quotaExceeded ? "quota" : reason
          });
        }
      } catch (err) {
        console.warn("log end failed", err?.message);
      }
    })();
  }, "close");
  const scheduleFlush = /* @__PURE__ */ __name(() => {
    const delay = Math.max(10, Number(settings.usage_flush_seconds) || 45) * 1e3;
    flushTimer = setTimeout(async () => {
      if (closed) return;
      await flush();
      if (!closed) scheduleFlush();
    }, delay);
  }, "scheduleFlush");
  try {
    socket = connectFn({ hostname: target.host, port: target.port });
  } catch (err) {
    console.warn("connect failed", err?.message);
    close("connect-failed");
    return;
  }
  const writer = socket.writable.getWriter();
  let writeChain = Promise.resolve();
  let readChain = Promise.resolve();
  const writeToSocket = /* @__PURE__ */ __name((bytes) => {
    writeChain = writeChain.then(async () => {
      if (bytes && bytes.length) await writer.write(bytes);
    }).catch((err) => {
      console.warn("socket write failed", err?.message);
      close("write-error");
    });
  }, "writeToSocket");
  const pumpInbound = /* @__PURE__ */ __name(() => {
    if (closed) return;
    const chunk = inbound ? inbound.takeAvailable() : new Uint8Array(0);
    if (chunk.length) {
      up += chunk.length;
      writeToSocket(chunk);
    }
    if (inbound && inbound.ended) close("client-eof");
  }, "pumpInbound");
  if (inbound) {
    inbound.onAvailable = pumpInbound;
    pumpInbound();
  }
  ws.addEventListener("close", () => close("ws-closed"));
  ws.addEventListener("error", () => close("ws-error"));
  (async () => {
    let reader;
    try {
      reader = socket.readable.getReader();
    } catch (err) {
      close("read-init-failed");
      return;
    }
    try {
      for (; ; ) {
        const { value, done } = await reader.read();
        if (done) break;
        if (!value || !value.byteLength) continue;
        down += value.byteLength;
        const out = encode ? await encode(value) : value;
        if (!out || !out.length) continue;
        if (!sendBinary(ws, out)) break;
      }
    } catch (err) {
    } finally {
      try {
        reader.releaseLock();
      } catch {
      }
      close("eof");
    }
  })();
  scheduleFlush();
  return { writeToSocket, close, startedAt, socket };
}
__name(openTunnel, "openTunnel");
async function readAddress(reader) {
  const atyp = (await reader.read(1))[0];
  if (atyp === 1) {
    const b = await reader.read(4);
    return `${b[0]}.${b[1]}.${b[2]}.${b[3]}`;
  }
  if (atyp === 2) {
    const len = (await reader.read(1))[0];
    const b = await reader.read(len);
    return new TextDecoder().decode(b);
  }
  if (atyp === 3) {
    const b = await reader.read(16);
    const groups = [];
    for (let i = 0; i < 16; i += 2) groups.push((b[i] << 8 | b[i + 1]).toString(16));
    let best = { start: -1, len: 0 };
    let run = { start: -1, len: 0 };
    for (let i = 0; i < 8; i++) {
      if (groups[i] === "0") {
        if (run.start === -1) run = { start: i, len: 0 };
        run.len++;
        if (run.len > best.len) best = { ...run };
      } else {
        run = { start: -1, len: 0 };
      }
    }
    if (best.len > 1) {
      const head = groups.slice(0, best.start).join(":");
      const tail = groups.slice(best.start + best.len).join(":");
      return `${head}::${tail}`;
    }
    return groups.join(":");
  }
  throw new Error(`unsupported address type ${atyp}`);
}
__name(readAddress, "readAddress");
async function readPort(reader) {
  const b = await reader.read(2);
  return b[0] << 8 | b[1];
}
__name(readPort, "readPort");

// src/proxy/guard.js
function authorizeUser(user, settings, now = nowSec()) {
  const reason = rejectReason(user, now);
  if (reason) return { ok: false, reason };
  const maxConns = Number(user.max_conns) || 0;
  if (maxConns > 0 && activeSessionCount(user.id) >= maxConns) {
    return { ok: false, reason: "connection-limit" };
  }
  return { ok: true, reason: null };
}
__name(authorizeUser, "authorizeUser");
function checkTarget(host, port, settings) {
  const cleanHost = String(host || "").trim().toLowerCase().replace(/^\[|\]$/g, "");
  const cleanPort = Number(port);
  if (!cleanHost) return { ok: false, reason: "empty-host" };
  if (!Number.isFinite(cleanPort) || cleanPort <= 0 || cleanPort > 65535) {
    return { ok: false, reason: "bad-port" };
  }
  const blockedPorts = parsePortList(settings.blocked_ports);
  if (blockedPorts.includes(cleanPort)) return { ok: false, reason: "blocked-port" };
  if (Number(settings.block_private_ips) && isBlockedDestination(cleanHost)) {
    return { ok: false, reason: "private-address" };
  }
  const allowList = parseList(settings.allowed_hosts);
  if (allowList.length) {
    const match = allowList.some((entry) => {
      const rule = entry.toLowerCase();
      if (rule.startsWith("*.")) return cleanHost.endsWith(rule.slice(1));
      if (rule.startsWith(".")) return cleanHost === rule.slice(1) || cleanHost.endsWith(rule);
      return cleanHost === rule;
    });
    if (!match) return { ok: false, reason: "host-not-allowed" };
  }
  return { ok: true, reason: null };
}
__name(checkTarget, "checkTarget");
var REASON_TEXT = {
  "not-found": "unknown account",
  disabled: "account disabled",
  expired: "subscription expired",
  quota: "traffic limit reached",
  "connection-limit": "too many concurrent connections",
  "private-address": "destination blocked (private address)",
  "blocked-port": "destination blocked (port)",
  "host-not-allowed": "destination not in allow list",
  "bad-port": "invalid destination port",
  "empty-host": "empty destination host",
  "udp-unsupported": "UDP is not supported by this server"
};
function rejectText(reason) {
  return `403 ${REASON_TEXT[reason] || reason || "forbidden"}`;
}
__name(rejectText, "rejectText");

// src/proxy/vless.js
var PROTO = "vless";
function vlessResponse(version = 0) {
  return new Uint8Array([version, 0]);
}
__name(vlessResponse, "vlessResponse");
async function handleVless({ ws, reader, env, settings, connectFn, meta }) {
  let head;
  try {
    head = await reader.read(18);
  } catch {
    return safeClose(ws, 1002, "invalid handshake");
  }
  const version = head[0];
  if (version !== 0) return safeClose(ws, 1002, "unsupported vless version");
  const uuid = uuidBytesToString(head.subarray(1, 17));
  const optLen = head[17];
  if (optLen) {
    try {
      await reader.read(optLen);
    } catch {
      return safeClose(ws, 1002, "truncated options");
    }
  }
  let cmd;
  let port;
  let host;
  try {
    const cmdPort = await reader.read(3);
    cmd = cmdPort[0];
    port = cmdPort[1] << 8 | cmdPort[2];
    host = await readAddress(reader);
  } catch {
    return safeClose(ws, 1002, "truncated request");
  }
  if (cmd !== 1) {
    sendBinary(ws, vlessResponse());
    return safeClose(ws, 1003, "udponly-unsupported");
  }
  const user = await getUserByUuid(env, uuid);
  if (!user) {
    console.log("vless: unknown uuid", uuid);
    return safeClose(ws, 1008, "unknown-account");
  }
  const auth = authorizeUser(user, settings);
  if (!auth.ok) return safeClose(ws, 1008, rejectText(auth.reason));
  const target = checkTarget(host, port, settings);
  if (!target.ok) {
    console.warn(`vless: target rejected (${target.reason}) ${host}:${port} user=${user.name}`);
    sendBinary(ws, vlessResponse());
    return safeClose(ws, 1008, rejectText(target.reason));
  }
  sendBinary(ws, vlessResponse());
  await openTunnel({
    ws,
    target: { host, port },
    connectFn,
    inbound: reader,
    meta: { ...meta, user, proto: PROTO }
  });
}
__name(handleVless, "handleVless");

// src/proxy/trojan.js
var PROTO2 = "trojan";
var HEX_RE = /^[0-9a-f]{56}$/;
async function handleTrojan({ ws, reader, env, settings, connectFn, meta }) {
  let hashBytes;
  try {
    hashBytes = await reader.read(56);
  } catch {
    return safeClose(ws, 1002, "invalid handshake");
  }
  const hash = new TextDecoder().decode(hashBytes).toLowerCase();
  if (!HEX_RE.test(hash)) return safeClose(ws, 1002, "invalid trojan auth");
  try {
    const crlf = await reader.read(2);
    if (!(crlf[0] === 13 && crlf[1] === 10)) return safeClose(ws, 1002, "bad delimiter");
  } catch {
    return safeClose(ws, 1002, "truncated");
  }
  let cmd;
  let host;
  let port;
  try {
    cmd = (await reader.read(1))[0];
    if (cmd === 3) {
      return safeClose(ws, 1003, "udp-unsupported");
    }
    if (cmd !== 1) return safeClose(ws, 1002, "unsupported command");
    host = await readAddress(reader);
    port = await readPort(reader);
    const tail = await reader.read(2);
    if (!(tail[0] === 13 && tail[1] === 10)) reader.unshift(tail);
  } catch {
    return safeClose(ws, 1002, "truncated request");
  }
  const user = await getUserByTrojanHash(env, hash);
  if (!user) {
    console.log("trojan: unknown credential");
    return safeClose(ws, 1008, "unknown-account");
  }
  const auth = authorizeUser(user, settings);
  if (!auth.ok) return safeClose(ws, 1008, rejectText(auth.reason));
  const target = checkTarget(host, port, settings);
  if (!target.ok) {
    console.warn(`trojan: target rejected (${target.reason}) ${host}:${port} user=${user.name}`);
    return safeClose(ws, 1008, rejectText(target.reason));
  }
  await openTunnel({
    ws,
    target: { host, port },
    connectFn,
    inbound: reader,
    meta: { ...meta, user, proto: PROTO2 }
  });
}
__name(handleTrojan, "handleTrojan");

// src/proxy/shadowsocks.js
var PROTO3 = "ss";
var METHODS = {
  "aes-128-gcm": { keyLen: 16, saltLen: 16 },
  "aes-256-gcm": { keyLen: 32, saltLen: 32 }
};
var MAX_CHUNK = 16383;
async function hkdfSha1(ikm, salt, info, length) {
  const key = await crypto.subtle.importKey("raw", ikm, "HKDF", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits(
    { name: "HKDF", hash: "SHA-1", salt, info: utf8(info) },
    key,
    length * 8
  );
  return new Uint8Array(bits);
}
__name(hkdfSha1, "hkdfSha1");
function nonceFor(counter) {
  const nonce = new Uint8Array(12);
  let value = counter;
  for (let i = 0; i < 6; i++) {
    nonce[i] = value & 255;
    value = Math.floor(value / 256);
  }
  return nonce;
}
__name(nonceFor, "nonceFor");
var AeadGcm = class {
  static {
    __name(this, "AeadGcm");
  }
  constructor(keyBytes) {
    this.counter = 0;
    this.keyPromise = crypto.subtle.importKey("raw", keyBytes, "AES-GCM", false, ["encrypt", "decrypt"]);
  }
  async seal(plain) {
    const key = await this.keyPromise;
    const iv = nonceFor(this.counter++);
    const out = await crypto.subtle.encrypt({ name: "AES-GCM", iv, tagLength: 128 }, key, plain);
    return new Uint8Array(out);
  }
  async open(cipher) {
    const key = await this.keyPromise;
    const iv = nonceFor(this.counter++);
    const out = await crypto.subtle.decrypt({ name: "AES-GCM", iv, tagLength: 128 }, key, cipher);
    return new Uint8Array(out);
  }
};
var SsEncoder = class {
  static {
    __name(this, "SsEncoder");
  }
  constructor(aead, salt) {
    this.aead = aead;
    this.salt = salt;
    this.started = false;
    this.queue = Promise.resolve();
  }
  encode(bytes) {
    const run = /* @__PURE__ */ __name(async () => {
      const parts = [];
      if (!this.started) {
        this.started = true;
        parts.push(this.salt);
      }
      for (let off = 0; off < bytes.length; off += MAX_CHUNK) {
        const slice = bytes.subarray(off, Math.min(off + MAX_CHUNK, bytes.length));
        const lenBytes = new Uint8Array([slice.length >> 8 & 255, slice.length & 255]);
        parts.push(await this.aead.seal(lenBytes));
        parts.push(await this.aead.seal(slice));
      }
      return concatBytes(...parts);
    }, "run");
    const next = this.queue.then(run, run);
    this.queue = next.catch(() => {
    });
    return next;
  }
};
var SsDecoder = class {
  static {
    __name(this, "SsDecoder");
  }
  constructor(reader, aead, plain, firstLength) {
    this.reader = reader;
    this.aead = aead;
    this.plain = plain;
    this.firstLength = firstLength;
  }
  start() {
    (async () => {
      let len = this.firstLength;
      try {
        for (; ; ) {
          const payloadBlock = await this.reader.read(len + 16);
          const payload = await this.aead.open(payloadBlock);
          this.plain.push(payload);
          const lengthBlock = await this.reader.read(18);
          const lenBytes = await this.aead.open(lengthBlock);
          len = lenBytes[0] << 8 | lenBytes[1];
          if (!len || len > MAX_CHUNK) throw new Error("invalid chunk length");
        }
      } catch (err) {
        this.plain.end("ss-stream-ended");
      }
    })();
  }
};
async function handleShadowsocks({ ws, reader, env, settings, connectFn, meta, pathToken }) {
  const method = METHODS[settings.ss_method] ? settings.ss_method : "aes-256-gcm";
  const spec = METHODS[method];
  let salt;
  let firstBlock;
  try {
    salt = await reader.read(spec.saltLen);
    firstBlock = await reader.read(18);
  } catch {
    return safeClose(ws, 1002, "invalid ss handshake");
  }
  let tokenUser = null;
  if (pathToken) {
    tokenUser = await getUserBySubToken(env, pathToken);
  }
  const candidates = tokenUser ? [tokenUser] : await listSsCandidates(env, 100);
  let user = null;
  let aead = null;
  let firstLength = 0;
  for (const candidate of candidates) {
    if (!candidate || !candidate.ss_password) continue;
    let subkey;
    try {
      const master = evpBytesToKey(candidate.ss_password, spec.keyLen);
      subkey = await hkdfSha1(master, salt, "ss-subkey", spec.keyLen);
    } catch {
      continue;
    }
    const probe2 = new AeadGcm(subkey);
    try {
      const lenBytes = await probe2.open(firstBlock);
      const len = lenBytes[0] << 8 | lenBytes[1];
      if (!len || len > MAX_CHUNK) continue;
      user = candidate;
      aead = new AeadGcm(subkey);
      firstLength = len;
      break;
    } catch {
    }
  }
  if (!user) {
    console.log("ss: no account matched the supplied key");
    return safeClose(ws, 1008, "unknown-account");
  }
  const auth = authorizeUser(user, settings);
  if (!auth.ok) return safeClose(ws, 1008, rejectText(auth.reason));
  try {
    await aead.open(firstBlock);
  } catch {
    return safeClose(ws, 1002, "ss decrypt failed");
  }
  const plain = new ByteReader();
  const decoder = new SsDecoder(reader, aead, plain, firstLength);
  decoder.start();
  let host;
  let port;
  try {
    host = await readAddress(plain);
    port = await readPort(plain);
  } catch {
    return safeClose(ws, 1002, "ss bad target");
  }
  const target = checkTarget(host, port, settings);
  if (!target.ok) {
    console.warn(`ss: target rejected (${target.reason}) ${host}:${port} user=${user.name}`);
    return safeClose(ws, 1008, rejectText(target.reason));
  }
  const outSalt = randomBytes(spec.saltLen);
  const outSubkey = await hkdfSha1(
    evpBytesToKey(user.ss_password, spec.keyLen),
    outSalt,
    "ss-subkey",
    spec.keyLen
  );
  const encoder = new SsEncoder(new AeadGcm(outSubkey), outSalt);
  await openTunnel({
    ws,
    target: { host, port },
    connectFn,
    inbound: plain,
    encode: /* @__PURE__ */ __name((bytes) => encoder.encode(bytes), "encode"),
    meta: { ...meta, user, proto: PROTO3 }
  });
}
__name(handleShadowsocks, "handleShadowsocks");

// src/proxy/index.js
var PROTOCOLS = ["vless", "trojan", "ss"];
function parseProxyPath(pathname, wsPath) {
  const base = normalizePath(wsPath);
  const clean = pathname.replace(/\/+$/, "") || "/";
  let rest = null;
  if (clean === base) return { proto: null, token: null };
  if (clean.startsWith(`${base}/`)) {
    rest = clean.slice(base.length + 1);
  } else if (clean === "/vless" || clean === "/trojan" || clean === "/ss" || clean === "/connect") {
    rest = clean.slice(1);
  } else if (/^\/(vless|trojan|ss)\//.test(clean)) {
    rest = clean.slice(1);
  } else {
    return null;
  }
  const parts = rest.split("/").filter(Boolean);
  const first = parts[0] || null;
  if (first && PROTOCOLS.includes(first)) {
    return { proto: first, token: parts[1] || null };
  }
  if (first === "connect") return { proto: null, token: parts[1] || null };
  return { proto: null, token: first };
}
__name(parseProxyPath, "parseProxyPath");
function isWebSocketRequest(request) {
  return (request.headers.get("upgrade") || "").toLowerCase() === "websocket";
}
__name(isWebSocketRequest, "isWebSocketRequest");
function decodeEarlyData(header) {
  if (!header) return new Uint8Array(0);
  const clean = header.split(",")[0].trim();
  if (!/^[A-Za-z0-9_-]{16,}$/.test(clean)) return new Uint8Array(0);
  try {
    const bytes = base64UrlToBytes(clean);
    return bytes.length >= 12 ? bytes : new Uint8Array(0);
  } catch {
    return new Uint8Array(0);
  }
}
__name(decodeEarlyData, "decodeEarlyData");
async function detectProtocol(reader, env) {
  await reader.waitFor(18, 1500);
  const head = reader.peek(Math.min(reader.length, 18));
  if (!head.length) return "ss";
  if (head[0] === 0 && head.length >= 18) {
    const uuid = uuidBytesToString(head.subarray(1, 17));
    if (await getUserByUuid(env, uuid)) return "vless";
    await reader.waitFor(24, 150);
    const buf = reader.peek(reader.length);
    const optLen = buf.length > 17 ? buf[17] : 0;
    const cmdIndex = 18 + optLen;
    if (buf.length >= cmdIndex + 4) {
      const cmd = buf[cmdIndex];
      const atyp = buf[cmdIndex + 3];
      if ((cmd === 1 || cmd === 2) && (atyp === 1 || atyp === 2 || atyp === 3)) return "vless";
    }
  }
  await reader.waitFor(58, 400);
  const full = reader.peek(Math.min(reader.length, 58));
  if (full.length >= 58) {
    const hex = new TextDecoder().decode(full.subarray(0, 56));
    if (/^[0-9a-fA-F]{56}$/.test(hex) && full[56] === 13 && full[57] === 10) return "trojan";
  }
  return "ss";
}
__name(detectProtocol, "detectProtocol");
async function handleProxyRequest({ request, env, ctx, settings, connectFn, url }) {
  if (!isWebSocketRequest(request)) {
    return new Response("Expected a WebSocket upgrade request", { status: 426, headers: { upgrade: "websocket" } });
  }
  if (Number(settings.maintenance)) {
    return new Response("503 service under maintenance", { status: 503 });
  }
  const parsed = parseProxyPath(url.pathname, settings.ws_path);
  if (!parsed) return new Response("Not found", { status: 404 });
  const { proto: forcedProto, token } = parsed === true ? { proto: null, token: null } : parsed;
  const pair = new WebSocketPair();
  const [client, server] = Object.values(pair);
  server.accept();
  const ip = getClientIp(request);
  const country = request.cf?.country || null;
  const ua = request.headers.get("user-agent") || "";
  const earlyData = decodeEarlyData(request.headers.get("sec-websocket-protocol"));
  const run = /* @__PURE__ */ __name(async () => {
    const reader = new ByteReader();
    server.addEventListener("message", (event) => {
      if (typeof event.data === "string") {
        reader.push(new TextEncoder().encode(event.data));
      } else {
        reader.push(event.data);
      }
    });
    server.addEventListener("close", () => reader.end("ws-closed"));
    server.addEventListener("error", () => reader.end("ws-error"));
    if (earlyData.length) reader.push(earlyData);
    const meta = { env, ctx, settings, ip, country, ua, request, url };
    const common = { ws: server, reader, env, settings, connectFn, meta, pathToken: token, ctx };
    try {
      let proto = forcedProto;
      if (!proto && token) proto = "ss";
      if (!proto) proto = await detectProtocol(reader, env);
      if (proto === "vless") await handleVless(common);
      else if (proto === "trojan") await handleTrojan(common);
      else await handleShadowsocks(common);
    } catch (err) {
      console.error("proxy session error", err?.stack || err?.message || err);
      try {
        if (server.readyState === 1) server.close(1011, "internal error");
      } catch {
      }
    }
  }, "run");
  if (ctx?.waitUntil) ctx.waitUntil(run().catch(() => {
  }));
  else run().catch(() => {
  });
  return new Response(null, { status: 101, webSocket: client });
}
__name(handleProxyRequest, "handleProxyRequest");

// src/ui/setup.js
var STYLES = `
  *{box-sizing:border-box}
  body{margin:0;min-height:100vh;font-family:"Vazirmatn","Segoe UI",system-ui,Tahoma,sans-serif;
    background:radial-gradient(1000px 500px at 80% -10%,rgba(109,140,255,.22),transparent 60%),#070a14;
    color:#e8ecf8;display:grid;place-items:center;padding:26px;line-height:1.8}
  .wrap{width:min(760px,100%)}
  .logo{width:52px;height:52px;border-radius:16px;background:linear-gradient(135deg,#6d8cff,#a06dff);
    display:grid;place-items:center;font-weight:800;color:#fff;margin-bottom:16px}
  h1{font-size:1.5rem;margin:0 0 6px}
  p{color:#93a0c2;margin:0 0 14px}
  .card{background:rgba(18,24,42,.78);border:1px solid rgba(122,145,200,.18);border-radius:18px;
    padding:22px;margin-bottom:14px;box-shadow:0 20px 50px -30px #000}
  h2{font-size:1rem;margin:0 0 10px}
  ol{padding-inline-start:20px;margin:0;color:#c3ccdf}
  li{margin-bottom:10px}
  code{font-family:ui-monospace,SFMono-Regular,Menlo,monospace;background:rgba(255,255,255,.07);
    padding:2px 6px;border-radius:6px;direction:ltr;display:inline-block;font-size:.85em;color:#dfe6ff}
  pre{background:#050810;border:1px solid rgba(122,145,200,.2);border-radius:12px;padding:14px;
    overflow:auto;direction:ltr;text-align:left;font-size:.8rem;color:#b9c6e6;margin:10px 0 0}
  .badge{display:inline-block;padding:3px 10px;border-radius:999px;font-size:.72rem;
    background:rgba(240,180,41,.14);color:#ffce5c;border:1px solid rgba(240,180,41,.3);margin-bottom:12px}
  a{color:#7aa2ff}
  .muted{color:#6c789a;font-size:.8rem}
`;
function shell({ reason, message }) {
  const isDb = reason === "database";
  return `<!doctype html>
<html lang="fa" dir="rtl"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>\u0631\u0627\u0647\u200C\u0627\u0646\u062F\u0627\u0632\u06CC \u067E\u0646\u0644</title><style>${STYLES}</style></head>
<body><div class="wrap">
  <div class="logo">VPN</div>
  <h1>${isDb ? "\u0641\u0642\u0637 \u06CC\u06A9 \u0642\u062F\u0645 \u0645\u0627\u0646\u062F\u0647: \u0627\u062A\u0635\u0627\u0644 \u062F\u06CC\u062A\u0627\u0628\u06CC\u0633" : "\u067E\u06CC\u06A9\u0631\u0628\u0646\u062F\u06CC \u0646\u0627\u0642\u0635 \u0627\u0633\u062A"}</h1>
  <p>${isDb ? "Worker \u0645\u0646\u062A\u0634\u0631 \u0634\u062F\u0647\u060C \u0627\u0645\u0627 \u062F\u06CC\u062A\u0627\u0628\u06CC\u0633 D1 \u0628\u0647 \u0622\u0646 \u0648\u0635\u0644 \u0646\u06CC\u0633\u062A. \u06A9\u0627\u0631\u0628\u0631\u0627\u0646\u060C \u062D\u062C\u0645 \u0648 \u062A\u0646\u0638\u06CC\u0645\u0627\u062A \u062F\u0627\u062E\u0644 D1 \u0630\u062E\u06CC\u0631\u0647 \u0645\u06CC\u200C\u0634\u0648\u0646\u062F." : "\u06CC\u06A9\u06CC \u0627\u0632 \u0645\u0646\u0627\u0628\u0639 \u0645\u0648\u0631\u062F \u0646\u06CC\u0627\u0632 Worker (\u062F\u06CC\u062A\u0627\u0628\u06CC\u0633 \u06CC\u0627 \u0641\u0627\u06CC\u0644\u200C\u0647\u0627\u06CC \u0627\u0633\u062A\u0627\u062A\u06CC\u06A9) \u062F\u0631 \u062F\u0633\u062A\u0631\u0633 \u0646\u06CC\u0633\u062A."}</p>
  <div class="badge">${isDb ? "D1 binding missing" : escapeHtml(reason)}</div>
  ${message ? `<div class="card"><h2>\u062C\u0632\u0626\u06CC\u0627\u062A \u062E\u0637\u0627</h2><pre>${escapeHtml(message)}</pre></div>` : ""}

  <div class="card">
    <h2>\u06F1) \u0633\u0627\u062E\u062A \u062F\u06CC\u062A\u0627\u0628\u06CC\u0633</h2>
    <p class="muted">\u062F\u0627\u0634\u0628\u0648\u0631\u062F Cloudflare \u2192 <b>Workers &amp; Pages</b> \u2192 <b>D1 SQL Database</b> \u2192 <b>Create</b> \u2192
      \u0646\u0627\u0645: <code>vpn_panel</code> \u2192 Create. \u06CC\u0627 \u0628\u0627 CLI:</p>
    <pre>npx wrangler d1 create vpn_panel</pre>
  </div>

  <div class="card">
    <h2>\u06F2) \u0648\u0635\u0644 \u06A9\u0631\u062F\u0646 \u062F\u06CC\u062A\u0627\u0628\u06CC\u0633 \u0628\u0647 Worker</h2>
    <p class="muted">\u0633\u0627\u062F\u0647\u200C\u062A\u0631\u06CC\u0646 \u0631\u0627\u0647 \u0627\u0632 \u062F\u0627\u0634\u0628\u0648\u0631\u062F: Worker \u2192 <b>Settings</b> \u2192 <b>Bindings</b> \u2192 <b>Add</b> \u2192
      <b>D1 database</b> \u2192 \u0646\u0627\u0645 \u0645\u062A\u063A\u06CC\u0631 \u0631\u0627 \u062F\u0642\u06CC\u0642\u0627\u064B <code>DB</code> \u0628\u06AF\u0630\u0627\u0631\u06CC\u062F \u0648 \u062F\u06CC\u062A\u0627\u0628\u06CC\u0633 \u0631\u0627 \u0627\u0646\u062A\u062E\u0627\u0628 \u06A9\u0646\u06CC\u062F \u2192 Save.</p>
    <p class="muted">\u06CC\u0627 \u062F\u0631 \u0641\u0627\u06CC\u0644 \u067E\u06CC\u06A9\u0631\u0628\u0646\u062F\u06CC:</p>
    <pre>[[d1_databases]]
binding = "DB"
database_name = "vpn_panel"
database_id = "xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx"</pre>
  </div>

  <div class="card">
    <h2>\u06F3) \u0627\u0646\u062A\u0634\u0627\u0631 \u062F\u0648\u0628\u0627\u0631\u0647</h2>
    <pre>npm run deploy</pre>
    <p class="muted">
      \u062C\u062F\u0648\u0644\u200C\u0647\u0627 \u062E\u0648\u062F\u06A9\u0627\u0631 \u0633\u0627\u062E\u062A\u0647 \u0645\u06CC\u200C\u0634\u0648\u0646\u062F (\u0647\u06CC\u0686 migration \u062F\u0633\u062A\u06CC \u0644\u0627\u0632\u0645 \u0646\u06CC\u0633\u062A). \u0633\u067E\u0633
      <a href="/panel">\u0635\u0641\u062D\u0647 \u067E\u0646\u0644</a> \u0631\u0627 \u0628\u0627\u0632 \u06A9\u0646\u06CC\u062F \u062A\u0627 \u062D\u0633\u0627\u0628 \u0645\u062F\u06CC\u0631 \u0633\u0627\u062E\u062A\u0647 \u0634\u0648\u062F.
    </p>
  </div>

  <div class="card">
    <h2>\u{1F4A1} \u0646\u06A9\u062A\u0647</h2>
    <p class="muted">
      \u0627\u06AF\u0631 \u0628\u0627 <code>npm run deploy</code> \u06CC\u0627 \u062F\u06A9\u0645\u0647 Deploy \u0645\u0646\u062A\u0634\u0631 \u06A9\u0631\u062F\u0647\u200C\u0627\u06CC\u062F \u0648 \u0646\u0633\u062E\u0647 wrangler \u0634\u0645\u0627 \u06F4 \u0628\u0647 \u0628\u0627\u0644\u0627 \u0628\u0627\u0634\u062F\u060C
      \u062F\u06CC\u062A\u0627\u0628\u06CC\u0633 \u0628\u0627\u06CC\u062F \u062E\u0648\u062F\u06A9\u0627\u0631 \u0633\u0627\u062E\u062A\u0647 \u0648 \u0648\u0635\u0644 \u0634\u0648\u062F. \u0627\u06AF\u0631 \u0627\u06CC\u0646 \u0635\u0641\u062D\u0647 \u0631\u0627 \u0645\u06CC\u200C\u0628\u06CC\u0646\u06CC\u062F \u06CC\u0639\u0646\u06CC \u062D\u0633\u0627\u0628 Cloudflare \u0627\u062C\u0627\u0632\u0647 \u0633\u0627\u062E\u062A
      \u062E\u0648\u062F\u06A9\u0627\u0631 \u0646\u062F\u0627\u062F\u0647 \u0627\u0633\u062A\u061B \u0645\u0631\u0627\u062D\u0644 \u0628\u0627\u0644\u0627 \u0631\u0627 \u06CC\u06A9\u200C\u0628\u0627\u0631 \u062F\u0633\u062A\u06CC \u0627\u0646\u062C\u0627\u0645 \u062F\u0647\u06CC\u062F.
    </p>
  </div>
</div></body></html>`;
}
__name(shell, "shell");
function setupPage({ reason = "database", message = "" } = {}) {
  return shell({ reason, message });
}
__name(setupPage, "setupPage");

// src/lib/embedded.js
var EMBEDDED_ASSETS = { "/assets/access.js": `/* =====================================================================
   Admins + API tokens view
   ===================================================================== */

import {
  api,
  state,
  qs,
  on,
  escapeHtml,
  fmtDate,
  fmtRelative,
  modal,
  confirmDialog,
  toast,
  copy,
  setBusy,
  bindCopyButtons,
} from './core.js';

export async function render(view) {
  const [{ admins }, { tokens }] = await Promise.all([api('/api/admins'), api('/api/tokens')]);

  view.innerHTML = \`
    <div class="topbar">
      <div class="topbar-title">
        <h1>\u0645\u062F\u06CC\u0631\u0627\u0646 \u0648 \u062A\u0648\u06A9\u0646\u200C\u0647\u0627</h1>
        <span class="sub">\u062F\u0633\u062A\u0631\u0633\u06CC\u200C\u0647\u0627\u06CC \u067E\u0646\u0644 \u0648 \u06A9\u0644\u06CC\u062F\u0647\u0627\u06CC API \u0628\u0631\u0627\u06CC \u0627\u062A\u0648\u0645\u0627\u0633\u06CC\u0648\u0646</span>
      </div>
      <div class="topbar-actions">
        <button class="btn" id="new-admin">+ \u0645\u062F\u06CC\u0631 \u062C\u062F\u06CC\u062F</button>
        <button class="btn primary" id="new-token">+ \u062A\u0648\u06A9\u0646 API</button>
      </div>
    </div>

    <div class="card">
      <div class="card-head"><h2>\u{1F464} \u0645\u062F\u06CC\u0631\u0627\u0646</h2></div>
      <div class="table-wrap">
        <table style="min-width:0">
          <thead><tr><th>\u0646\u0627\u0645 \u06A9\u0627\u0631\u0628\u0631\u06CC</th><th>\u0646\u0642\u0634</th><th>\u0622\u062E\u0631\u06CC\u0646 \u0648\u0631\u0648\u062F</th><th>IP</th><th></th></tr></thead>
          <tbody>
            \${admins
              .map(
                (a) => \`<tr>
                  <td><b>\${escapeHtml(a.username)}</b></td>
                  <td><span class="badge proto">\${escapeHtml(a.role || 'admin')}</span></td>
                  <td class="tiny">\${a.last_login_at ? fmtRelative(a.last_login_at) : '\u2014'}</td>
                  <td class="mono tiny">\${escapeHtml(a.last_login_ip || '')}</td>
                  <td>
                    <button class="btn sm" data-pw="\${a.id}">\u062A\u063A\u06CC\u06CC\u0631 \u0631\u0645\u0632</button>
                    <button class="btn sm danger" data-del-admin="\${a.id}">\u062D\u0630\u0641</button>
                  </td>
                </tr>\`,
              )
              .join('')}
          </tbody>
        </table>
      </div>
    </div>

    <div class="card">
      <div class="card-head"><h2>\u{1F511} \u062A\u0648\u06A9\u0646\u200C\u0647\u0627\u06CC API</h2>
        <span class="tiny muted">\u0628\u0627 \u0647\u062F\u0631 <code>X-API-Token</code> \u0628\u0647 \u0647\u0645\u0647 API\u0647\u0627 \u062F\u0633\u062A\u0631\u0633\u06CC \u0645\u06CC\u200C\u062F\u0647\u0646\u062F</span></div>
      \${
        tokens.length
          ? \`<div class="table-wrap"><table style="min-width:0">
              <thead><tr><th>\u0646\u0627\u0645</th><th>\u067E\u06CC\u0634\u0648\u0646\u062F</th><th>\u0633\u0627\u062E\u062A\u0647 \u0634\u062F\u0647</th><th>\u0622\u062E\u0631\u06CC\u0646 \u0627\u0633\u062A\u0641\u0627\u062F\u0647</th><th></th></tr></thead>
              <tbody>\${tokens
                .map(
                  (t) => \`<tr>
                    <td>\${escapeHtml(t.name)}</td>
                    <td class="mono tiny">\${escapeHtml(t.prefix)}\u2026</td>
                    <td class="tiny">\${fmtDate(t.created_at)}</td>
                    <td class="tiny">\${t.last_used_at ? fmtRelative(t.last_used_at) : '\u2014'}</td>
                    <td><button class="btn sm danger" data-del-token="\${t.id}">\u062D\u0630\u0641</button></td>
                  </tr>\`,
                )
                .join('')}</tbody></table></div>\`
          : '<p class="tiny muted">\u062A\u0648\u06A9\u0646\u06CC \u0633\u0627\u062E\u062A\u0647 \u0646\u0634\u062F\u0647 \u0627\u0633\u062A.</p>'
      }
    </div>
  \`;

  qs('#new-admin', view).addEventListener('click', () => openAdminModal());
  qs('#new-token', view).addEventListener('click', openTokenModal);

  on(view, '[data-pw]', 'click', (e, btn) => openPasswordModal(Number(btn.dataset.pw)));
  on(view, '[data-del-admin]', 'click', async (e, btn) => {
    if (!(await confirmDialog('\u0627\u06CC\u0646 \u0645\u062F\u06CC\u0631 \u062D\u0630\u0641 \u0634\u0648\u062F\u061F'))) return;
    try {
      await api(\`/api/admins/\${btn.dataset.delAdmin}\`, { method: 'DELETE' });
      toast('\u0645\u062F\u06CC\u0631 \u062D\u0630\u0641 \u0634\u062F', 'success');
      render(view);
    } catch (err) {
      toast(err.message, 'error');
    }
  });
  on(view, '[data-del-token]', 'click', async (e, btn) => {
    if (!(await confirmDialog('\u0627\u06CC\u0646 \u062A\u0648\u06A9\u0646 \u062D\u0630\u0641 \u0634\u0648\u062F\u061F'))) return;
    await api(\`/api/tokens/\${btn.dataset.delToken}\`, { method: 'DELETE' });
    toast('\u062A\u0648\u06A9\u0646 \u062D\u0630\u0641 \u0634\u062F', 'success');
    render(view);
  });
}

function openAdminModal() {
  const m = modal({
    title: '\u0645\u062F\u06CC\u0631 \u062C\u062F\u06CC\u062F',
    body: \`<label class="field"><span class="lbl">\u0646\u0627\u0645 \u06A9\u0627\u0631\u0628\u0631\u06CC</span>
        <input id="adm-username" autocomplete="off" placeholder="operator"></label>
      <label class="field"><span class="lbl">\u0631\u0645\u0632 \u0639\u0628\u0648\u0631</span>
        <input id="adm-password" type="password" autocomplete="new-password" minlength="8"></label>\`,
    footer: \`<button class="btn ghost" data-close>\u0627\u0646\u0635\u0631\u0627\u0641</button>
      <button class="btn primary" data-ok>\u0633\u0627\u062E\u062A \u0645\u062F\u06CC\u0631</button>\`,
  });
  qs('[data-ok]', m.overlay).addEventListener('click', async (e) => {
    const btn = e.currentTarget;
    setBusy(btn, true);
    try {
      await api('/api/admins', {
        method: 'POST',
        body: { username: qs('#adm-username', m.overlay).value, password: qs('#adm-password', m.overlay).value },
      });
      toast('\u0645\u062F\u06CC\u0631 \u0633\u0627\u062E\u062A\u0647 \u0634\u062F', 'success');
      m.close();
      render(qs('#view'));
    } catch (err) {
      toast(err.message, 'error');
      setBusy(btn, false);
    }
  });
}

function openPasswordModal(id) {
  const m = modal({
    title: '\u062A\u063A\u06CC\u06CC\u0631 \u0631\u0645\u0632 \u0645\u062F\u06CC\u0631',
    body: \`<label class="field"><span class="lbl">\u0631\u0645\u0632 \u062C\u062F\u06CC\u062F</span>
      <input id="new-pw" type="password" minlength="8" autocomplete="new-password"></label>\`,
    footer: \`<button class="btn ghost" data-close>\u0627\u0646\u0635\u0631\u0627\u0641</button>
      <button class="btn primary" data-ok>\u0630\u062E\u06CC\u0631\u0647</button>\`,
  });
  qs('[data-ok]', m.overlay).addEventListener('click', async () => {
    await api(\`/api/admins/\${id}/password\`, { method: 'POST', body: { password: qs('#new-pw', m.overlay).value } });
    toast('\u0631\u0645\u0632 \u062A\u063A\u06CC\u06CC\u0631 \u06A9\u0631\u062F', 'success');
    m.close();
  });
}

function openTokenModal() {
  const m = modal({
    title: '\u062A\u0648\u06A9\u0646 API \u062C\u062F\u06CC\u062F',
    body: \`<label class="field"><span class="lbl">\u0646\u0627\u0645 \u062A\u0648\u06A9\u0646</span>
      <input id="tok-name" placeholder="\u0645\u062B\u0644\u0627\u064B bot-telegram"></label>
      <div id="tok-result"></div>\`,
    footer: \`<button class="btn ghost" data-close>\u0628\u0633\u062A\u0646</button>
      <button class="btn primary" data-ok>\u0633\u0627\u062E\u062A</button>\`,
  });
  qs('[data-ok]', m.overlay).addEventListener('click', async (e) => {
    const btn = e.currentTarget;
    setBusy(btn, true);
    try {
      const res = await api('/api/tokens', { method: 'POST', body: { name: qs('#tok-name', m.overlay).value } });
      qs('#tok-result', m.overlay).innerHTML = \`
        <p class="tiny muted">\u062A\u0648\u06A9\u0646 \u0631\u0627 \u0647\u0645\u06CC\u0646 \u062D\u0627\u0644\u0627 \u06A9\u067E\u06CC \u06A9\u0646\u06CC\u062F\u061B \u062F\u06CC\u06AF\u0631 \u0646\u0645\u0627\u06CC\u0634 \u062F\u0627\u062F\u0647 \u0646\u0645\u06CC\u200C\u0634\u0648\u062F.</p>
        <div class="copy-field"><input id="tok-value" readonly class="mono" value="\${escapeHtml(res.token)}">
        <button class="btn sm" data-copy="tok-value">\u06A9\u067E\u06CC</button></div>\`;
      bindCopyButtons(m.overlay);
      btn.textContent = '\u0633\u0627\u062E\u062A\u0647 \u0634\u062F';
      btn.disabled = true;
      copy(res.token, '\u062A\u0648\u06A9\u0646 \u06A9\u067E\u06CC \u0634\u062F');
      render(qs('#view'));
    } catch (err) {
      toast(err.message, 'error');
      setBusy(btn, false);
    }
  });
}
`, "/assets/app.js": `/* =====================================================================
   Panel bootstrap: authentication, shell layout and hash router.
   ===================================================================== */

import { api, state, h, qs, toast, applyTheme, currentTheme, initThemeToggle, escapeHtml } from './core.js';
import * as dashboard from './dashboard.js';
import * as users from './users.js';
import * as settingsView from './settings.js';
import * as logsView from './logs.js';
import * as accessView from './access.js';
import * as backupView from './backup.js';
import * as helpView from './help.js';

const NAV = [
  { id: 'dashboard', label: '\u062F\u0627\u0634\u0628\u0648\u0631\u062F', icon: '\u{1F4CA}', view: dashboard },
  { id: 'users', label: '\u06A9\u0627\u0631\u0628\u0631\u0627\u0646', icon: '\u{1F465}', view: users },
  { id: 'logs', label: '\u0627\u062A\u0635\u0627\u0644\u200C\u0647\u0627', icon: '\u{1F50C}', view: logsView },
  { id: 'settings', label: '\u062A\u0646\u0638\u06CC\u0645\u0627\u062A', icon: '\u2699\uFE0F', view: settingsView },
  { id: 'access', label: '\u0645\u062F\u06CC\u0631\u0627\u0646 \u0648 \u062A\u0648\u06A9\u0646\u200C\u0647\u0627', icon: '\u{1F510}', view: accessView },
  { id: 'backup', label: '\u067E\u0634\u062A\u06CC\u0628\u0627\u0646\u200C\u06AF\u06CC\u0631\u06CC', icon: '\u{1F4BE}', view: backupView },
  { id: 'help', label: '\u0631\u0627\u0647\u0646\u0645\u0627', icon: '\u{1F4D8}', view: helpView },
];

const root = () => document.getElementById('app');

/* ------------------------------- boot -------------------------------- */

document.addEventListener('DOMContentLoaded', async () => {
  initThemeToggle();
  window.addEventListener('auth:expired', () => {
    toast('\u0646\u0634\u0633\u062A \u0645\u0646\u0642\u0636\u06CC \u0634\u062F\u060C \u062F\u0648\u0628\u0627\u0631\u0647 \u0648\u0627\u0631\u062F \u0634\u0648\u06CC\u062F', 'error');
    renderLogin();
  });
  try {
    await boot();
  } catch (err) {
    root().innerHTML = \`<div class="auth-wrap"><div class="auth-card">
      <h2>\u062E\u0637\u0627 \u062F\u0631 \u0627\u062A\u0635\u0627\u0644 \u0628\u0647 \u067E\u0646\u0644</h2>
      <p class="muted">\${escapeHtml(err.message || '')}</p>
      <button class="btn primary" onclick="location.reload()">\u062A\u0644\u0627\u0634 \u062F\u0648\u0628\u0627\u0631\u0647</button>
    </div></div>\`;
  }
});

async function boot() {
  const status = await api('/api/auth/status');
  if (status.needs_setup) return renderSetup();
  if (!status.authenticated) return renderLogin();

  state.admin = status.admin;
  const [settingsRes, systemRes, schemaRes] = await Promise.all([
    api('/api/settings'),
    api('/api/system'),
    api('/api/settings/schema'),
  ]);
  state.settings = settingsRes.settings;
  state.endpoint = settingsRes.endpoint;
  state.system = systemRes;
  state.schema = schemaRes.schema;
  renderShell();
}

/* ------------------------------ login -------------------------------- */

function authCard(inner, { title, subtitle }) {
  root().innerHTML = \`
    <div class="auth-wrap">
      <div class="auth-card">
        <div class="brand-logo">VPN</div>
        <h2 style="margin-bottom:2px">\${escapeHtml(title)}</h2>
        <p class="muted tiny" style="margin-bottom:18px">\${escapeHtml(subtitle)}</p>
        \${inner}
      </div>
    </div>\`;
}

function renderLogin() {
  authCard(
    \`<form id="login-form">
      <label class="field"><span class="lbl">\u0646\u0627\u0645 \u06A9\u0627\u0631\u0628\u0631\u06CC</span>
        <input name="username" autocomplete="username" required autofocus></label>
      <label class="field"><span class="lbl">\u0631\u0645\u0632 \u0639\u0628\u0648\u0631</span>
        <input name="password" type="password" autocomplete="current-password" required></label>
      <button class="btn primary" style="width:100%;justify-content:center" type="submit">\u0648\u0631\u0648\u062F \u0628\u0647 \u067E\u0646\u0644</button>
      <p class="center tiny muted" style="margin-top:14px">
        <a href="/">\u0628\u0627\u0632\u06AF\u0634\u062A \u0628\u0647 \u0635\u0641\u062D\u0647 \u0627\u0635\u0644\u06CC</a>
      </p>
    </form>\`,
    { title: '\u0648\u0631\u0648\u062F \u0645\u062F\u06CC\u0631\u06CC\u062A', subtitle: '\u0628\u0631\u0627\u06CC \u0645\u062F\u06CC\u0631\u06CC\u062A \u06A9\u0627\u0631\u0628\u0631\u0627\u0646 \u0648 \u06A9\u0627\u0646\u0641\u06CC\u06AF\u200C\u0647\u0627 \u0648\u0627\u0631\u062F \u0634\u0648\u06CC\u062F' },
  );

  const form = qs('#login-form');
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = qs('button[type=submit]', form);
    btn.disabled = true;
    try {
      const data = Object.fromEntries(new FormData(form));
      await api('/api/auth/login', { method: 'POST', body: data });
      await boot();
    } catch (err) {
      toast(err.message, 'error');
      btn.disabled = false;
    }
  });
}

function renderSetup() {
  authCard(
    \`<form id="setup-form">
      <label class="field"><span class="lbl">\u0639\u0646\u0648\u0627\u0646 \u067E\u0646\u0644</span>
        <input name="panel_title" value="CF VPN Panel" maxlength="64"></label>
      <label class="field"><span class="lbl">\u0646\u0627\u0645 \u06A9\u0627\u0631\u0628\u0631\u06CC \u0645\u062F\u06CC\u0631</span>
        <input name="username" value="admin" autocomplete="username" required></label>
      <label class="field"><span class="lbl">\u0631\u0645\u0632 \u0639\u0628\u0648\u0631 (\u062D\u062F\u0627\u0642\u0644 \u06F8 \u06A9\u0627\u0631\u0627\u06A9\u062A\u0631)</span>
        <input name="password" type="password" minlength="8" required autocomplete="new-password"></label>
      <label class="field"><span class="lbl">\u062A\u06A9\u0631\u0627\u0631 \u0631\u0645\u0632 \u0639\u0628\u0648\u0631</span>
        <input name="password2" type="password" minlength="8" required autocomplete="new-password"></label>
      <button class="btn primary" style="width:100%;justify-content:center" type="submit">\u0633\u0627\u062E\u062A \u062D\u0633\u0627\u0628 \u0645\u062F\u06CC\u0631</button>
      <p class="tiny muted" style="margin-top:12px">
        \u0627\u06CC\u0646 \u0641\u0631\u0645 \u0641\u0642\u0637 \u06CC\u06A9\u200C\u0628\u0627\u0631 \u0646\u0645\u0627\u06CC\u0634 \u062F\u0627\u062F\u0647 \u0645\u06CC\u200C\u0634\u0648\u062F\u061B \u0627\u0648\u0644\u06CC\u0646 \u062D\u0633\u0627\u0628\u06CC \u06A9\u0647 \u0633\u0627\u062E\u062A\u0647 \u0634\u0648\u062F \u0645\u0627\u0644\u06A9 \u067E\u0646\u0644 \u062E\u0648\u0627\u0647\u062F \u0628\u0648\u062F.
      </p>
    </form>\`,
    { title: '\u0631\u0627\u0647\u200C\u0627\u0646\u062F\u0627\u0632\u06CC \u0627\u0648\u0644\u06CC\u0647', subtitle: '\u06CC\u06A9 \u062D\u0633\u0627\u0628 \u0645\u062F\u06CC\u0631 \u0628\u0631\u0627\u06CC \u067E\u0646\u0644 \u0628\u0633\u0627\u0632\u06CC\u062F' },
  );

  const form = qs('#setup-form');
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const data = Object.fromEntries(new FormData(form));
    if (data.password !== data.password2) return toast('\u0631\u0645\u0632\u0647\u0627 \u06CC\u06A9\u0633\u0627\u0646 \u0646\u06CC\u0633\u062A\u0646\u062F', 'error');
    const btn = qs('button[type=submit]', form);
    btn.disabled = true;
    try {
      await api('/api/auth/setup', {
        method: 'POST',
        body: { username: data.username, password: data.password, panel_title: data.panel_title },
      });
      toast('\u062D\u0633\u0627\u0628 \u0645\u062F\u06CC\u0631 \u0633\u0627\u062E\u062A\u0647 \u0634\u062F', 'success');
      await boot();
    } catch (err) {
      toast(err.message, 'error');
      btn.disabled = false;
    }
  });
}

/* ------------------------------- shell ------------------------------- */

function renderShell() {
  root().innerHTML = \`
    <div class="app-shell">
      <aside class="sidebar">
        <div class="brand">
          <div class="brand-logo">VPN</div>
          <div>
            <div class="brand-title">\${escapeHtml(state.settings?.panel_title || 'CF VPN Panel')}</div>
            <div class="brand-sub">Cloudflare Workers</div>
          </div>
        </div>
        \${NAV.map(
          (item) => \`<a class="nav-item" data-nav="\${item.id}" href="#/\${item.id}">
            <span class="nav-icon">\${item.icon}</span><span>\${item.label}</span>
          </a>\`,
        ).join('')}
        <div class="sidebar-footer">
          <div class="tiny muted" style="padding:0 8px">
            \${escapeHtml(state.admin?.username || '')}
          </div>
          <button class="btn ghost sm" id="logout-btn">\u062E\u0631\u0648\u062C \u0627\u0632 \u062D\u0633\u0627\u0628</button>
        </div>
      </aside>
      <main class="main">
        <div id="view"></div>
      </main>
    </div>\`;

  qs('#logout-btn').addEventListener('click', async () => {
    await api('/api/auth/logout', { method: 'POST' }).catch(() => {});
    renderLogin();
  });

  window.addEventListener('hashchange', route);
  applyTheme(currentTheme());
  if (!location.hash) location.hash = '#/dashboard';
  route();
}

export function navigate(id) {
  location.hash = \`#/\${id}\`;
}

async function route() {
  const view = qs('#view');
  if (!view) return;
  const id = (location.hash.replace(/^#\\/?/, '') || 'dashboard').split('?')[0];
  const item = NAV.find((n) => n.id === id) || NAV[0];
  document.querySelectorAll('.nav-item').forEach((el) => {
    el.classList.toggle('active', el.dataset.nav === item.id);
  });
  view.innerHTML = '<div class="loading"><div class="spinner"></div></div>';
  try {
    await item.view.render(view);
  } catch (err) {
    view.innerHTML = \`<div class="card"><h2>\u062E\u0637\u0627</h2><p class="muted">\${escapeHtml(err.message)}</p></div>\`;
  }
}

export function reloadSettingsCache() {
  return api('/api/settings').then((res) => {
    state.settings = res.settings;
    state.endpoint = res.endpoint;
  });
}

export { h, api, state, toast };
`, "/assets/backup.js": `/* =====================================================================
   Backup / restore view
   ===================================================================== */

import { api, state, qs, escapeHtml, toast, confirmDialog, setBusy, fmtDate, fmtBytes } from './core.js';

export async function render(view) {
  const { overview } = await api('/api/stats/overview');

  view.innerHTML = \`
    <div class="topbar">
      <div class="topbar-title">
        <h1>\u067E\u0634\u062A\u06CC\u0628\u0627\u0646\u200C\u06AF\u06CC\u0631\u06CC</h1>
        <span class="sub">\u062E\u0631\u0648\u062C\u06CC \u0648 \u0628\u0627\u0632\u06CC\u0627\u0628\u06CC \u06A9\u0627\u0631\u0628\u0631\u0627\u0646 \u0648 \u062A\u0646\u0638\u06CC\u0645\u0627\u062A</span>
      </div>
    </div>

    <div class="grid cols-2">
      <div class="card">
        <div class="card-head"><h2>\u{1F4E5} \u062F\u0631\u06CC\u0627\u0641\u062A \u067E\u0634\u062A\u06CC\u0628\u0627\u0646</h2></div>
        <p class="muted tiny">
          \u06CC\u06A9 \u0641\u0627\u06CC\u0644 JSON \u0634\u0627\u0645\u0644 \u062A\u0645\u0627\u0645 \u06A9\u0627\u0631\u0628\u0631\u0627\u0646 \u0648 \u062A\u0646\u0638\u06CC\u0645\u0627\u062A (\u0628\u0647\u200C\u062C\u0632 \u06A9\u0644\u06CC\u062F \u0627\u0645\u0646\u06CC\u062A\u06CC \u0646\u0634\u0633\u062A) \u062F\u0627\u0646\u0644\u0648\u062F \u0645\u06CC\u200C\u0634\u0648\u062F.
        </p>
        <dl class="kv">
          <dt>\u062A\u0639\u062F\u0627\u062F \u06A9\u0627\u0631\u0628\u0631\u0627\u0646</dt><dd>\${overview.total_users}</dd>
          <dt>\u062D\u062C\u0645 \u06A9\u0644 \u0645\u0635\u0631\u0641</dt><dd>\${fmtBytes(overview.total_used)}</dd>
          <dt>\u062A\u0627\u0631\u06CC\u062E</dt><dd>\${fmtDate(Math.floor(Date.now() / 1000))}</dd>
        </dl>
        <a class="btn primary" style="margin-top:12px" href="/api/backup" download>\u062F\u0627\u0646\u0644\u0648\u062F \u067E\u0634\u062A\u06CC\u0628\u0627\u0646</a>
      </div>

      <div class="card">
        <div class="card-head"><h2>\u{1F4E4} \u0628\u0627\u0632\u06CC\u0627\u0628\u06CC \u0627\u0632 \u0641\u0627\u06CC\u0644</h2></div>
        <p class="muted tiny">
          \u0641\u0627\u06CC\u0644 \u067E\u0634\u062A\u06CC\u0628\u0627\u0646 \u0631\u0627 \u0627\u0646\u062A\u062E\u0627\u0628 \u06A9\u0646\u06CC\u062F. \u06A9\u0627\u0631\u0628\u0631\u0627\u0646 \u0628\u0627 UUID \u06CC\u06A9\u0633\u0627\u0646 \u0646\u0627\u062F\u06CC\u062F\u0647 \u06AF\u0631\u0641\u062A\u0647 \u0645\u06CC\u200C\u0634\u0648\u0646\u062F.
        </p>
        <label class="field"><span class="lbl">\u0641\u0627\u06CC\u0644 JSON</span>
          <input type="file" id="backup-file" accept="application/json,.json"></label>
        <label class="switch" style="margin-bottom:12px">
          <input type="checkbox" id="wipe-first"><span class="tiny">\u062D\u0630\u0641 \u06A9\u0627\u0631\u0628\u0631\u0627\u0646 \u0641\u0639\u0644\u06CC \u0642\u0628\u0644 \u0627\u0632 \u0628\u0627\u0632\u06CC\u0627\u0628\u06CC</span></label>
        <button class="btn primary" id="restore-btn">\u0628\u0627\u0632\u06CC\u0627\u0628\u06CC</button>
      </div>
    </div>

    <div class="card">
      <div class="card-head"><h2>\u{1F5C2} \u0631\u0627\u0647\u0646\u0645\u0627\u06CC \u0645\u0647\u0627\u062C\u0631\u062A</h2></div>
      <ul class="help-list tiny">
        <li>\u067E\u0634\u062A\u06CC\u0628\u0627\u0646 \u0634\u0627\u0645\u0644 UUID\u060C \u0631\u0645\u0632 Trojan\u060C \u0631\u0645\u0632 Shadowsocks \u0648 \u0644\u06CC\u0646\u06A9 \u0627\u0634\u062A\u0631\u0627\u06A9 \u0647\u0631 \u06A9\u0627\u0631\u0628\u0631 \u0627\u0633\u062A\u061B \u0622\u0646 \u0631\u0627 \u0645\u062D\u0631\u0645\u0627\u0646\u0647 \u0646\u06AF\u0647 \u062F\u0627\u0631\u06CC\u062F.</li>
        <li>\u0628\u0631\u0627\u06CC \u0627\u0646\u062A\u0642\u0627\u0644 \u0628\u0647 Worker \u062F\u06CC\u06AF\u0631: \u0627\u0628\u062A\u062F\u0627 \u067E\u0634\u062A\u06CC\u0628\u0627\u0646 \u0628\u06AF\u06CC\u0631\u06CC\u062F\u060C \u0633\u067E\u0633 \u0631\u0648\u06CC \u0646\u0635\u0628 \u062C\u062F\u06CC\u062F \u0641\u0627\u06CC\u0644 \u0631\u0627 \u0628\u0627\u0632\u06CC\u0627\u0628\u06CC \u06A9\u0646\u06CC\u062F.</li>
        <li>\u062A\u0646\u0638\u06CC\u0645\u0627\u062A \u062F\u0627\u0645\u0646\u0647 \u062F\u0631 \u0641\u0627\u06CC\u0644 \u067E\u0634\u062A\u06CC\u0628\u0627\u0646 \u0647\u0633\u062A\u061B \u0627\u06AF\u0631 \u062F\u0627\u0645\u0646\u0647 \u0639\u0648\u0636 \u0634\u062F\u0647 \u0628\u0627\u0634\u062F \u0622\u0646 \u0631\u0627 \u062F\u0631 \u062A\u0646\u0638\u06CC\u0645\u0627\u062A \u0627\u0635\u0644\u0627\u062D \u06A9\u0646\u06CC\u062F.</li>
      </ul>
    </div>
  \`;

  qs('#restore-btn', view).addEventListener('click', async (e) => {
    const fileInput = qs('#backup-file', view);
    const wipe = qs('#wipe-first', view).checked;
    const file = fileInput.files?.[0];
    if (!file) return toast('\u0641\u0627\u06CC\u0644\u06CC \u0627\u0646\u062A\u062E\u0627\u0628 \u0646\u0634\u062F\u0647', 'error');
    if (wipe && !(await confirmDialog('\u062A\u0645\u0627\u0645 \u06A9\u0627\u0631\u0628\u0631\u0627\u0646 \u0641\u0639\u0644\u06CC \u062D\u0630\u0641 \u0648 \u0641\u0627\u06CC\u0644 \u062C\u0627\u06CC\u06AF\u0632\u06CC\u0646 \u0634\u0648\u062F\u061F'))) return;

    const btn = e.currentTarget;
    setBusy(btn, true, '\u062F\u0631 \u062D\u0627\u0644 \u0628\u0627\u0632\u06CC\u0627\u0628\u06CC\u2026');
    try {
      const text = await file.text();
      const backup = JSON.parse(text);
      const res = await api('/api/backup/restore', { method: 'POST', body: { backup, wipe } });
      toast(\`\${res.created} \u06A9\u0627\u0631\u0628\u0631 \u0628\u0627\u0632\u06CC\u0627\u0628\u06CC \u0634\u062F\`, 'success');
    } catch (err) {
      toast(err.message, 'error');
    } finally {
      setBusy(btn, false);
    }
  });
}
`, "/assets/core.js": "/* =====================================================================\n   Core helpers shared by every panel view: API client, formatting,\n   modals, toasts and small DOM utilities.\n   ===================================================================== */\n\nexport const state = {\n  admin: null,\n  settings: null,\n  schema: null,\n  endpoint: null,\n  system: null,\n};\n\n/* ----------------------------- API client ----------------------------- */\n\nexport async function api(path, { method = 'GET', body, raw = false } = {}) {\n  const opts = {\n    method,\n    credentials: 'same-origin',\n    headers: { accept: 'application/json' },\n  };\n  if (body !== undefined) {\n    opts.headers['content-type'] = 'application/json';\n    opts.body = JSON.stringify(body);\n  }\n  const res = await fetch(path, opts);\n  if (raw) return res;\n  let data = null;\n  const text = await res.text();\n  try {\n    data = text ? JSON.parse(text) : {};\n  } catch {\n    data = { ok: false, error: text.slice(0, 200) };\n  }\n  if (!res.ok || data.ok === false) {\n    if (res.status === 401) {\n      window.dispatchEvent(new CustomEvent('auth:expired'));\n    }\n    const message = data.error || `HTTP ${res.status}`;\n    const err = new Error(message);\n    err.status = res.status;\n    err.data = data;\n    throw err;\n  }\n  return data;\n}\n\n/* ----------------------------- formatting ----------------------------- */\n\nexport function fmtBytes(bytes, digits = 1) {\n  const n = Number(bytes) || 0;\n  if (n <= 0) return '0 B';\n  const units = ['B', 'KB', 'MB', 'GB', 'TB', 'PB'];\n  const i = Math.min(units.length - 1, Math.floor(Math.log(n) / Math.log(1024)));\n  const value = n / 1024 ** i;\n  return `${i === 0 ? value.toFixed(0) : value.toFixed(digits)} ${units[i]}`;\n}\n\nexport function fmtNumber(n) {\n  return new Intl.NumberFormat('fa-IR').format(Number(n) || 0);\n}\n\nconst PERSIAN_FMT = (() => {\n  try {\n    return new Intl.DateTimeFormat('fa-IR-u-ca-persian', { dateStyle: 'short' });\n  } catch {\n    return null;\n  }\n})();\n\nexport function fmtDate(unixSeconds, { withTime = true } = {}) {\n  const sec = Number(unixSeconds) || 0;\n  if (!sec) return '\u2014';\n  const date = new Date(sec * 1000);\n  let datePart;\n  try {\n    datePart = PERSIAN_FMT ? PERSIAN_FMT.format(date) : date.toLocaleDateString('fa-IR');\n  } catch {\n    datePart = date.toISOString().slice(0, 10);\n  }\n  if (!withTime) return datePart;\n  const time = date.toLocaleTimeString('fa-IR', { hour: '2-digit', minute: '2-digit' });\n  return `${datePart} ${time}`;\n}\n\nexport function fmtRelative(unixSeconds) {\n  const sec = Number(unixSeconds) || 0;\n  if (!sec) return '\u2014';\n  const diff = Math.floor(Date.now() / 1000) - sec;\n  if (diff < 0) {\n    const ahead = -diff;\n    if (ahead < 3600) return `${Math.round(ahead / 60)} \u062F\u0642\u06CC\u0642\u0647 \u0628\u0639\u062F`;\n    if (ahead < 86400) return `${Math.round(ahead / 3600)} \u0633\u0627\u0639\u062A \u0628\u0639\u062F`;\n    return `${Math.round(ahead / 86400)} \u0631\u0648\u0632 \u0628\u0639\u062F`;\n  }\n  if (diff < 60) return '\u0647\u0645\u06CC\u0646 \u062D\u0627\u0644\u0627';\n  if (diff < 3600) return `${Math.round(diff / 60)} \u062F\u0642\u06CC\u0642\u0647 \u067E\u06CC\u0634`;\n  if (diff < 86400) return `${Math.round(diff / 3600)} \u0633\u0627\u0639\u062A \u067E\u06CC\u0634`;\n  if (diff < 2592000) return `${Math.round(diff / 86400)} \u0631\u0648\u0632 \u067E\u06CC\u0634`;\n  return fmtDate(sec, { withTime: false });\n}\n\nexport function fmtDuration(seconds) {\n  const s = Number(seconds) || 0;\n  if (!s) return '\u2014';\n  if (s < 60) return `${s} \u062B\u0627\u0646\u06CC\u0647`;\n  if (s < 3600) return `${Math.round(s / 60)} \u062F\u0642\u06CC\u0642\u0647`;\n  if (s < 86400) return `${Math.floor(s / 3600)} \u0633\u0627\u0639\u062A`;\n  return `${Math.floor(s / 86400)} \u0631\u0648\u0632`;\n}\n\n/** `<input type=\"datetime-local\">` value for a unix timestamp. */\nexport function toDatetimeLocal(unixSeconds) {\n  const sec = Number(unixSeconds) || 0;\n  if (!sec) return '';\n  const d = new Date(sec * 1000 - new Date(sec * 1000).getTimezoneOffset() * 60000);\n  return d.toISOString().slice(0, 16);\n}\n\nexport function fromDatetimeLocal(value) {\n  if (!value) return null;\n  const ts = Date.parse(value);\n  return Number.isFinite(ts) ? Math.floor(ts / 1000) : null;\n}\n\nexport function escapeHtml(str) {\n  return String(str ?? '')\n    .replace(/&/g, '&amp;')\n    .replace(/</g, '&lt;')\n    .replace(/>/g, '&gt;')\n    .replace(/\"/g, '&quot;')\n    .replace(/'/g, '&#39;');\n}\n\n/* ------------------------------- DOM ---------------------------------- */\n\nexport function qs(sel, root = document) {\n  return root.querySelector(sel);\n}\n\nexport function qsa(sel, root = document) {\n  return Array.from(root.querySelectorAll(sel));\n}\n\nexport function h(html) {\n  const tpl = document.createElement('template');\n  tpl.innerHTML = html.trim();\n  return tpl.content.firstElementChild;\n}\n\nexport function on(root, selector, event, handler) {\n  root.addEventListener(event, (e) => {\n    const target = e.target.closest(selector);\n    if (target && root.contains(target)) handler(e, target);\n  });\n}\n\n/* ------------------------------ toasts -------------------------------- */\n\nfunction toastHost() {\n  let host = qs('.toasts');\n  if (!host) {\n    host = document.createElement('div');\n    host.className = 'toasts';\n    document.body.appendChild(host);\n  }\n  return host;\n}\n\nexport function toast(message, type = 'info', timeout = 3200) {\n  const node = document.createElement('div');\n  node.className = `toast ${type}`;\n  node.textContent = message;\n  toastHost().appendChild(node);\n  setTimeout(() => {\n    node.style.opacity = '0';\n    node.style.transform = 'translateY(6px)';\n    node.style.transition = 'all .25s ease';\n    setTimeout(() => node.remove(), 260);\n  }, timeout);\n}\n\n/* ------------------------------ modals -------------------------------- */\n\nexport function modal({ title = '', body = '', footer = '', wide = false, onClose = null }) {\n  const overlay = h(`\n    <div class=\"overlay\">\n      <div class=\"modal ${wide ? 'wide' : ''}\" role=\"dialog\" aria-modal=\"true\">\n        <div class=\"modal-head\">\n          <h3>${escapeHtml(title)}</h3>\n          <button class=\"btn icon ghost\" data-close aria-label=\"\u0628\u0633\u062A\u0646\">\u2715</button>\n        </div>\n        <div class=\"modal-body\"></div>\n        <div class=\"modal-foot\">${footer}</div>\n      </div>\n    </div>\n  `);\n  const bodyEl = qs('.modal-body', overlay);\n  if (typeof body === 'string') bodyEl.innerHTML = body;\n  else bodyEl.appendChild(body);\n\n  const close = () => {\n    overlay.remove();\n    document.removeEventListener('keydown', onKey);\n    if (onClose) onClose();\n  };\n  const onKey = (e) => {\n    if (e.key === 'Escape') close();\n  };\n  document.addEventListener('keydown', onKey);\n  overlay.addEventListener('click', (e) => {\n    if (e.target === overlay || e.target.hasAttribute('data-close')) close();\n  });\n  document.body.appendChild(overlay);\n  return { overlay, body: bodyEl, close };\n}\n\nexport function confirmDialog(message, { danger = true, okText = '\u062A\u0627\u06CC\u06CC\u062F', title = '\u062A\u0627\u06CC\u06CC\u062F \u0639\u0645\u0644\u06CC\u0627\u062A' } = {}) {\n  return new Promise((resolve) => {\n    const m = modal({\n      title,\n      body: `<p>${escapeHtml(message)}</p>`,\n      footer: `<button class=\"btn ghost\" data-close>\u0627\u0646\u0635\u0631\u0627\u0641</button>\n        <button class=\"btn ${danger ? 'danger' : 'primary'}\" data-ok>${escapeHtml(okText)}</button>`,\n      onClose: () => resolve(false),\n    });\n    qs('[data-ok]', m.overlay).addEventListener('click', () => {\n      resolve(true);\n      m.close();\n    });\n  });\n}\n\n/* --------------------------- clipboard -------------------------------- */\n\nexport async function copy(text, label = '\u06A9\u067E\u06CC \u0634\u062F') {\n  try {\n    if (navigator.clipboard && window.isSecureContext) {\n      await navigator.clipboard.writeText(text);\n    } else {\n      const ta = document.createElement('textarea');\n      ta.value = text;\n      ta.style.position = 'fixed';\n      ta.style.opacity = '0';\n      document.body.appendChild(ta);\n      ta.select();\n      document.execCommand('copy');\n      ta.remove();\n    }\n    toast(label, 'success', 1800);\n    return true;\n  } catch {\n    toast('\u06A9\u067E\u06CC \u0646\u0634\u062F\u060C \u062F\u0633\u062A\u06CC \u0627\u0646\u062A\u062E\u0627\u0628 \u06A9\u0646\u06CC\u062F', 'error');\n    return false;\n  }\n}\n\n/* ---------------------------- components ------------------------------ */\n\nexport function statusBadge(status, online = false) {\n  const map = {\n    active: ['\u0641\u0639\u0627\u0644', 'active'],\n    disabled: ['\u063A\u06CC\u0631\u0641\u0639\u0627\u0644', 'disabled'],\n    expired: ['\u0645\u0646\u0642\u0636\u06CC', 'expired'],\n    depleted: ['\u062D\u062C\u0645 \u062A\u0645\u0627\u0645', 'depleted'],\n  };\n  const [label, cls] = map[status] || ['\u0646\u0627\u0645\u0634\u062E\u0635', 'disabled'];\n  const onlineTag = online ? '<span class=\"badge online\">\u0622\u0646\u0644\u0627\u06CC\u0646</span> ' : '';\n  return `${onlineTag}<span class=\"badge ${cls}\">${label}</span>`;\n}\n\nexport function usageBar(used, quota) {\n  const total = Number(quota) || 0;\n  const value = Number(used) || 0;\n  if (!total) {\n    return `<span class=\"tiny muted\">${fmtBytes(value)} / \u221E</span>`;\n  }\n  const percent = Math.min(100, Math.round((value / total) * 100));\n  return `\n    <div style=\"min-width:130px\">\n      <div class=\"tiny\" style=\"direction:ltr;text-align:right\">${fmtBytes(value)} / ${fmtBytes(total)}</div>\n      <div class=\"bar ${percent > 85 ? 'warn' : ''}\"><i style=\"width:${percent}%\"></i></div>\n    </div>`;\n}\n\nexport function copyField(id, value, { mono = true } = {}) {\n  return `\n    <div class=\"copy-field\">\n      <input id=\"${id}\" readonly value=\"${escapeHtml(value)}\" ${mono ? 'class=\"mono\"' : ''}>\n      <button class=\"btn sm\" data-copy=\"${id}\">\u06A9\u067E\u06CC</button>\n    </div>`;\n}\n\nexport function bindCopyButtons(root) {\n  on(root, '[data-copy]', 'click', (e, btn) => {\n    const input = root.querySelector(`#${btn.dataset.copy}`) || document.getElementById(btn.dataset.copy);\n    if (input) copy(input.value || input.textContent);\n  });\n  on(root, '[data-copy-value]', 'click', (e, btn) => {\n    copy(btn.dataset.copyValue, btn.dataset.copyLabel || '\u06A9\u067E\u06CC \u0634\u062F');\n  });\n}\n\nexport function chart(series, { labels = true } = {}) {\n  const items = Array.isArray(series) ? series : [];\n  if (!items.length) return '<div class=\"empty tiny\">\u062F\u0627\u062F\u0647\u200C\u0627\u06CC \u0628\u0631\u0627\u06CC \u0646\u0645\u0627\u06CC\u0634 \u0646\u06CC\u0633\u062A</div>';\n  const max = Math.max(...items.map((i) => Number(i.total) || 0), 1);\n  return `\n    <div class=\"chart\">\n      ${items\n        .map((item) => {\n          const value = Number(item.total) || 0;\n          const height = Math.max(3, Math.round((value / max) * 100));\n          const day = item.day ? item.day.slice(5) : '';\n          return `<div class=\"bar-col\" title=\"${escapeHtml(item.day || '')} \u2014 ${fmtBytes(value)}\">\n            <i style=\"height:${height}%\"></i>\n            ${labels ? `<span>${escapeHtml(day)}</span>` : ''}\n          </div>`;\n        })\n        .join('')}\n    </div>`;\n}\n\nexport function emptyState(icon, title, subtitle = '') {\n  return `<div class=\"empty\"><div class=\"big\">${icon}</div><div>${escapeHtml(title)}</div>\n    ${subtitle ? `<div class=\"tiny muted\">${escapeHtml(subtitle)}</div>` : ''}</div>`;\n}\n\nexport function setBusy(button, busy, text = '\u0635\u0628\u0631 \u06A9\u0646\u06CC\u062F\u2026') {\n  if (!button) return;\n  if (busy) {\n    button.dataset.original = button.innerHTML;\n    button.disabled = true;\n    button.innerHTML = `<span class=\"spinner\" style=\"width:14px;height:14px;border-width:2px\"></span> ${text}`;\n  } else {\n    button.disabled = false;\n    if (button.dataset.original) button.innerHTML = button.dataset.original;\n  }\n}\n\nexport function debounce(fn, delay = 320) {\n  let timer = null;\n  return (...args) => {\n    clearTimeout(timer);\n    timer = setTimeout(() => fn(...args), delay);\n  };\n}\n\nexport function applyTheme(theme) {\n  document.documentElement.dataset.theme = theme === 'light' ? 'light' : 'dark';\n  try {\n    localStorage.setItem('cfvp_theme', theme);\n  } catch {\n    /* ignore */\n  }\n}\n\nexport function currentTheme() {\n  try {\n    return localStorage.getItem('cfvp_theme') || 'dark';\n  } catch {\n    return 'dark';\n  }\n}\n\nexport function initThemeToggle() {\n  const btn = document.getElementById('theme-toggle');\n  if (!btn) return;\n  btn.addEventListener('click', () => {\n    const next = document.documentElement.dataset.theme === 'light' ? 'dark' : 'light';\n    applyTheme(next);\n    btn.textContent = next === 'light' ? '\u2600\uFE0F' : '\u{1F319}';\n  });\n  applyTheme(currentTheme());\n  btn.textContent = document.documentElement.dataset.theme === 'light' ? '\u2600\uFE0F' : '\u{1F319}';\n}\n", "/assets/dashboard.js": `/* =====================================================================
   Dashboard view
   ===================================================================== */

import {
  api,
  state,
  qs,
  escapeHtml,
  fmtBytes,
  fmtNumber,
  fmtRelative,
  chart,
  copy,
  toast,
  emptyState,
  usageBar,
} from './core.js';
import { navigate } from './app.js';

export async function render(view) {
  const { overview, endpoint } = await api('/api/stats/overview');
  state.endpoint = endpoint;

  const today = (overview.today_up || 0) + (overview.today_down || 0);
  const protocols = (overview.protocols || [])
    .map((p) => \`<span class="badge proto">\${escapeHtml(p.proto)} \xB7 \${fmtNumber(p.count)}</span>\`)
    .join(' ');

  view.innerHTML = \`
    <div class="topbar">
      <div class="topbar-title">
        <h1>\u062F\u0627\u0634\u0628\u0648\u0631\u062F</h1>
        <span class="sub">\u0646\u0645\u0627\u06CC \u06A9\u0644\u06CC \u0648\u0636\u0639\u06CC\u062A \u0633\u0631\u0648\u0631 \u0648 \u06A9\u0627\u0631\u0628\u0631\u0627\u0646</span>
      </div>
      <div class="topbar-actions">
        <button class="btn" id="refresh">\u21BB \u0628\u0631\u0648\u0632\u0631\u0633\u0627\u0646\u06CC</button>
        <button class="btn primary" id="quick-user">+ \u06A9\u0627\u0631\u0628\u0631 \u062C\u062F\u06CC\u062F</button>
      </div>
    </div>

    <div class="grid cols-4">
      <div class="card stat">
        <div class="stat-label">\u{1F465} \u06A9\u0627\u0631\u0628\u0631\u0627\u0646</div>
        <div class="stat-value">\${fmtNumber(overview.total_users)}</div>
        <div class="stat-hint">\${fmtNumber(overview.enabled_users)} \u0641\u0639\u0627\u0644 \xB7 \${fmtNumber(overview.expired_users)} \u0645\u0646\u0642\u0636\u06CC</div>
      </div>
      <div class="card stat">
        <div class="stat-label">\u{1F7E2} \u0622\u0646\u0644\u0627\u06CC\u0646 (\u06F5 \u062F\u0642\u06CC\u0642\u0647 \u0627\u062E\u06CC\u0631)</div>
        <div class="stat-value">\${fmtNumber(overview.online_users)}</div>
        <div class="stat-hint">\${fmtNumber(overview.today_conns)} \u0627\u062A\u0635\u0627\u0644 \u0627\u0645\u0631\u0648\u0632</div>
      </div>
      <div class="card stat">
        <div class="stat-label">\u{1F4F6} \u0645\u0635\u0631\u0641 \u0627\u0645\u0631\u0648\u0632</div>
        <div class="stat-value">\${fmtBytes(today)}</div>
        <div class="stat-hint">\u2191 \${fmtBytes(overview.today_up)} \xB7 \u2193 \${fmtBytes(overview.today_down)}</div>
      </div>
      <div class="card stat">
        <div class="stat-label">\u{1F5C4} \u0645\u0635\u0631\u0641 \u06A9\u0644</div>
        <div class="stat-value">\${fmtBytes(overview.total_used)}</div>
        <div class="stat-hint">\u2191 \${fmtBytes(overview.total_up)} \xB7 \u2193 \${fmtBytes(overview.total_down)}</div>
      </div>
    </div>

    <div class="split" style="margin-top:16px">
      <div class="card">
        <div class="card-head">
          <h2>\u062A\u0631\u0627\u0641\u06CC\u06A9 \u06F1\u06F4 \u0631\u0648\u0632 \u06AF\u0630\u0634\u062A\u0647</h2>
          <span class="tiny muted">\u0645\u062C\u0645\u0648\u0639 \u0622\u067E\u0644\u0648\u062F \u0648 \u062F\u0627\u0646\u0644\u0648\u062F</span>
        </div>
        \${chart(overview.series || [])}
      </div>

      <div class="card">
        <div class="card-head"><h2>\u0633\u0631\u0648\u0631</h2></div>
        <dl class="kv">
          <dt>\u062F\u0627\u0645\u0646\u0647</dt><dd class="mono">\${escapeHtml(endpoint.host)}</dd>
          <dt>\u067E\u0648\u0631\u062A</dt><dd class="mono">\${endpoint.port}</dd>
          <dt>\u0645\u0633\u06CC\u0631 WS</dt><dd class="mono">\${escapeHtml(endpoint.path)}</dd>
          <dt>\u067E\u0631\u0648\u062A\u06A9\u0644\u200C\u0647\u0627</dt><dd>\${escapeHtml((state.settings?.protocols || '').split(',').join(' \xB7 '))}</dd>
          <dt>SNI</dt><dd class="mono">\${escapeHtml(endpoint.sni)}</dd>
        </dl>
        <div class="row" style="margin-top:12px">
          <button class="btn sm" data-copy-value="\${escapeHtml(endpoint.ws_path_full)}">\u06A9\u067E\u06CC \u0622\u062F\u0631\u0633 WS</button>
          <button class="btn sm" data-copy-value="\${escapeHtml(endpoint.origin)}">\u06A9\u067E\u06CC \u062F\u0627\u0645\u0646\u0647</button>
        </div>
      </div>
    </div>

    <div class="grid cols-2" style="margin-top:16px">
      <div class="card">
        <div class="card-head">
          <h2>\u067E\u0631\u0645\u0635\u0631\u0641\u200C\u062A\u0631\u06CC\u0646 \u06A9\u0627\u0631\u0628\u0631\u0627\u0646</h2>
          <a class="tiny" href="#/users">\u0647\u0645\u0647 \u06A9\u0627\u0631\u0628\u0631\u0627\u0646 \u2190</a>
        </div>
        \${
          (overview.top_users || []).length
            ? \`<div class="table-wrap"><table style="min-width:0">
                <tbody>
                  \${overview.top_users
                    .map(
                      (u) => \`<tr>
                        <td><a href="#/users" data-user="\${u.id}">\${escapeHtml(u.name)}</a></td>
                        <td>\${usageBar(u.used_bytes, u.quota_bytes)}</td>
                        <td class="tiny muted">\${fmtRelative(u.last_seen_at)}</td>
                      </tr>\`,
                    )
                    .join('')}
                </tbody></table></div>\`
            : emptyState('\u{1F4C9}', '\u0647\u0646\u0648\u0632 \u0645\u0635\u0631\u0641\u06CC \u062B\u0628\u062A \u0646\u0634\u062F\u0647')
        }
      </div>

      <div class="card">
        <div class="card-head"><h2>\u0648\u0636\u0639\u06CC\u062A \u0633\u06CC\u0633\u062A\u0645</h2></div>
        <dl class="kv">
          <dt>\u0646\u0633\u062E\u0647</dt><dd class="mono">\${escapeHtml(state.system?.version || '1.0.0')}</dd>
          <dt>\u062F\u06CC\u062A\u0627\u0633\u0646\u062A\u0631</dt><dd class="mono">\${escapeHtml(state.system?.runtime?.colo || '\u2014')}</dd>
          <dt>\u06A9\u0634\u0648\u0631</dt><dd>\${escapeHtml(state.system?.runtime?.country || '\u2014')}</dd>
          <dt>\u067E\u0631\u0648\u062A\u06A9\u0644\u200C\u0647\u0627</dt><dd>\${protocols || '\u2014'}</dd>
          <dt>\u06A9\u0627\u0631\u0628\u0631\u0627\u0646 \u0622\u0646\u0644\u0627\u06CC\u0646</dt><dd>\${fmtNumber(overview.online_users)} \u0627\u0632 \${fmtNumber(overview.total_users)}</dd>
        </dl>
        <p class="tiny muted" style="margin-top:10px">
          \u0627\u06CC\u0646 \u0633\u0631\u0648\u0631 \u062A\u0631\u0627\u0641\u06CC\u06A9 \u0631\u0627 \u0627\u0632 \u0637\u0631\u06CC\u0642 Cloudflare Workers \u0639\u0628\u0648\u0631 \u0645\u06CC\u200C\u062F\u0647\u062F\u061B \u067E\u0631\u0648\u062A\u06A9\u0644\u200C\u0647\u0627\u06CC UDP (\u0645\u062B\u0644 WireGuard) \u0631\u0648\u06CC Workers \u067E\u0634\u062A\u06CC\u0628\u0627\u0646\u06CC \u0646\u0645\u06CC\u200C\u0634\u0648\u0646\u062F.
        </p>
      </div>
    </div>
  \`;

  qs('#refresh', view).addEventListener('click', () => render(view));
  qs('#quick-user', view).addEventListener('click', () => {
    navigate('users');
    setTimeout(() => document.querySelector('[data-new-user]')?.click(), 400);
  });
  view.querySelectorAll('[data-copy-value]').forEach((btn) => {
    btn.addEventListener('click', () => copy(btn.dataset.copyValue));
  });
  view.querySelectorAll('[data-user]').forEach((link) => {
    link.addEventListener('click', async () => {
      const mod = await import('./users.js');
      mod.openUserModal(Number(link.dataset.user)).catch((e) => toast(e.message, 'error'));
    });
  });
}
`, "/assets/help.js": `/* =====================================================================
   Help / documentation view
   ===================================================================== */

import { state, escapeHtml, copy, api } from './core.js';

export async function render(view) {
  const endpoint = state.endpoint || {};
  const system = state.system || (await api('/api/system'));

  view.innerHTML = \`
    <div class="topbar">
      <div class="topbar-title">
        <h1>\u0631\u0627\u0647\u0646\u0645\u0627</h1>
        <span class="sub">\u0627\u062A\u0635\u0627\u0644\u060C \u06A9\u0644\u0627\u06CC\u0646\u062A\u200C\u0647\u0627\u060C API \u0648 \u0645\u062D\u062F\u0648\u062F\u06CC\u062A\u200C\u0647\u0627\u06CC \u0648\u0627\u0642\u0639\u06CC Cloudflare Workers</span>
      </div>
    </div>

    <div class="card">
      <div class="card-head"><h2>\u26A1 \u0627\u062A\u0635\u0627\u0644 \u0633\u0631\u06CC\u0639</h2></div>
      <ol class="help-list">
        <li>\u0627\u0632 \u0628\u062E\u0634 <a href="#/users">\u06A9\u0627\u0631\u0628\u0631\u0627\u0646</a> \u06CC\u06A9 \u06A9\u0627\u0631\u0628\u0631 \u0628\u0633\u0627\u0632\u06CC\u062F (\u06CC\u0627 \u06A9\u0627\u0631\u0628\u0631 \u0645\u0648\u062C\u0648\u062F \u0631\u0627 \u0628\u0627\u0632 \u06A9\u0646\u06CC\u062F).</li>
        <li>\u0631\u0648\u06CC \u{1F4CB} \u0628\u0632\u0646\u06CC\u062F \u0648 \u0644\u06CC\u0646\u06A9 VLESS \u06CC\u0627 Trojan \u0631\u0627 \u06A9\u067E\u06CC \u06A9\u0646\u06CC\u062F \u2014 \u06CC\u0627 \u06A9\u062F QR \u0631\u0627 \u0628\u0627 \u06A9\u0644\u0627\u06CC\u0646\u062A \u0645\u0648\u0628\u0627\u06CC\u0644 \u0627\u0633\u06A9\u0646 \u06A9\u0646\u06CC\u062F.</li>
        <li>\u062F\u0631 \u06A9\u0644\u0627\u06CC\u0646\u062A\u060C \u0644\u06CC\u0646\u06A9 \u0631\u0627 Import \u06A9\u0646\u06CC\u062F \u0648 \u0645\u062A\u0635\u0644 \u0634\u0648\u06CC\u062F\u061B \u0646\u06CC\u0627\u0632\u06CC \u0628\u0647 \u062A\u0646\u0638\u06CC\u0645 \u062F\u0633\u062A\u06CC \u0646\u06CC\u0633\u062A.</li>
        <li>\u0628\u0631\u0627\u06CC \u0686\u0646\u062F \u062F\u0633\u062A\u06AF\u0627\u0647\u060C \u0644\u06CC\u0646\u06A9 <b>Subscription</b> \u06A9\u0627\u0631\u0628\u0631 \u0631\u0627 \u062F\u0631 \u06A9\u0644\u0627\u06CC\u0646\u062A \u062B\u0628\u062A \u06A9\u0646\u06CC\u062F \u062A\u0627 \u06A9\u0627\u0646\u0641\u06CC\u06AF\u200C\u0647\u0627 \u062E\u0648\u062F\u06A9\u0627\u0631 \u0628\u0631\u0648\u0632\u0631\u0633\u0627\u0646\u06CC \u0634\u0648\u0646\u062F.</li>
        <li>\u0647\u0645\u06CC\u0646 \u0644\u06CC\u0646\u06A9\u200C\u0647\u0627 \u0628\u0631\u0627\u06CC \u062E\u0648\u062F \u06A9\u0627\u0631\u0628\u0631 \u0647\u0645 \u062F\u0631 \u0635\u0641\u062D\u0647 <code>/s/&lt;token&gt;</code> \u0642\u0627\u0628\u0644 \u0645\u0634\u0627\u0647\u062F\u0647 \u0627\u0633\u062A.</li>
      </ol>
      <dl class="kv" style="margin-top:10px">
        <dt>\u062F\u0627\u0645\u0646\u0647</dt><dd class="mono">\${escapeHtml(endpoint.host || '\u2014')}</dd>
        <dt>\u067E\u0648\u0631\u062A</dt><dd class="mono">\${endpoint.port || 443}</dd>
        <dt>\u0645\u0633\u06CC\u0631 WebSocket</dt><dd class="mono">\${escapeHtml(endpoint.path || '/ws')}</dd>
        <dt>SNI</dt><dd class="mono">\${escapeHtml(endpoint.sni || '')}</dd>
        <dt>\u0622\u062F\u0631\u0633 \u0627\u0634\u062A\u0631\u0627\u06A9</dt><dd class="mono">\${escapeHtml(endpoint.sub_base || '')}&lt;token&gt;</dd>
      </dl>
    </div>

    <div class="grid cols-2">
      <div class="card">
        <div class="card-head"><h2>\u{1F4F1} \u06A9\u0644\u0627\u06CC\u0646\u062A\u200C\u0647\u0627\u06CC \u067E\u06CC\u0634\u0646\u0647\u0627\u062F\u06CC</h2></div>
        <details class="acc" open><summary>\u0627\u0646\u062F\u0631\u0648\u06CC\u062F</summary>
          <ul class="help-list tiny">
            <li><b>v2rayNG</b> \u2014 \u0644\u06CC\u0646\u06A9 vless:// \u06CC\u0627 \u0644\u06CC\u0646\u06A9 \u0627\u0634\u062A\u0631\u0627\u06A9 \u0631\u0627 \u0627\u0636\u0627\u0641\u0647 \u06A9\u0646\u06CC\u062F.</li>
            <li><b>NekoBox / Hiddify</b> \u2014 \u067E\u0634\u062A\u06CC\u0628\u0627\u0646\u06CC \u06A9\u0627\u0645\u0644 \u0627\u0632 VLESS/Trojan/Shadowsocks \u0628\u0627 WS.</li>
          </ul>
        </details>
        <details class="acc"><summary>\u0648\u06CC\u0646\u062F\u0648\u0632 / \u0645\u06A9 / \u0644\u06CC\u0646\u0648\u06A9\u0633</summary>
          <ul class="help-list tiny">
            <li><b>v2rayN</b> (\u0648\u06CC\u0646\u062F\u0648\u0632) \u2014 \xABImport from clipboard\xBB \u06CC\u0627 Subscription.</li>
            <li><b>Clash Verge / mihomo</b> \u2014 \u0627\u0632 \u0644\u06CC\u0646\u06A9 <code>?target=clash</code> \u0627\u0633\u062A\u0641\u0627\u062F\u0647 \u06A9\u0646\u06CC\u062F.</li>
            <li><b>sing-box / Hiddify</b> \u2014 \u0627\u0632 \u0644\u06CC\u0646\u06A9 <code>?target=singbox</code> \u0627\u0633\u062A\u0641\u0627\u062F\u0647 \u06A9\u0646\u06CC\u062F.</li>
          </ul>
        </details>
        <details class="acc"><summary>iOS</summary>
          <ul class="help-list tiny">
            <li><b>Streisand</b> \u2014 \u0644\u06CC\u0646\u06A9 vless/trojan \u06CC\u0627 \u0644\u06CC\u0646\u06A9 \u0627\u0634\u062A\u0631\u0627\u06A9.</li>
            <li><b>Shadowrocket</b> \u2014 \u0644\u06CC\u0646\u06A9 Base64 \u0631\u0627 \u0648\u0627\u0631\u062F \u06A9\u0646\u06CC\u062F.</li>
          </ul>
        </details>
      </div>

      <div class="card">
        <div class="card-head"><h2>\u{1F9E9} \u067E\u0631\u0648\u062A\u06A9\u0644\u200C\u0647\u0627</h2></div>
        <table style="min-width:0">
          <tbody>
            <tr><td><span class="badge proto">VLESS</span></td><td class="tiny">WS + TLS\u060C \u0633\u0628\u06A9\u200C\u062A\u0631\u06CC\u0646 \u0648 \u0633\u0631\u06CC\u0639\u200C\u062A\u0631\u06CC\u0646 \u06AF\u0632\u06CC\u0646\u0647</td></tr>
            <tr><td><span class="badge proto">Trojan</span></td><td class="tiny">WS + TLS\u060C \u0633\u0627\u0632\u06AF\u0627\u0631\u06CC \u0628\u0627\u0644\u0627 \u0628\u0627 \u06A9\u0644\u0627\u06CC\u0646\u062A\u200C\u0647\u0627</td></tr>
            <tr><td><span class="badge proto">SS</span></td><td class="tiny">AEAD (AES-GCM) \u0631\u0648\u06CC WS \u2014 \u062F\u0631 Clash \u0648 sing-box</td></tr>
          </tbody>
        </table>
        <p class="tiny muted" style="margin-top:8px">
          \u0647\u0631 \u0633\u0647 \u067E\u0631\u0648\u062A\u06A9\u0644 \u0627\u0632 \u06CC\u06A9 \u062F\u0627\u0645\u0646\u0647 \u0648 \u0645\u0633\u06CC\u0631 \u0639\u0628\u0648\u0631 \u0645\u06CC\u200C\u06A9\u0646\u0646\u062F \u0648 \u062F\u0631 \u0633\u0645\u062A Worker \u062A\u0634\u062E\u06CC\u0635 \u062E\u0648\u062F\u06A9\u0627\u0631 \u0627\u0646\u062C\u0627\u0645 \u0645\u06CC\u200C\u0634\u0648\u062F.
        </p>
      </div>
    </div>

    <div class="card danger-zone">
      <div class="card-head"><h2>\u26A0\uFE0F \u0645\u062D\u062F\u0648\u062F\u06CC\u062A\u200C\u0647\u0627\u06CC \u0648\u0627\u0642\u0639\u06CC (\u0645\u0647\u0645)</h2></div>
      <ul class="help-list">
        <li><b>WireGuard\u060C OpenVPN \u0648 IKEv2 \u0631\u0648\u06CC Cloudflare Workers \u0645\u0645\u06A9\u0646 \u0646\u06CC\u0633\u062A</b>\u061B Workers \u0633\u0648\u06A9\u062A UDP \u0648\u0631\u0648\u062F\u06CC \u0646\u062F\u0627\u0631\u062F.
          \u0627\u06CC\u0646 \u067E\u0646\u0644 \u0628\u0647\u200C\u062C\u0627\u06CC \u0622\u0646 \u0627\u0632 VLESS/Trojan/Shadowsocks \u0631\u0648\u06CC WebSocket \u0627\u0633\u062A\u0641\u0627\u062F\u0647 \u0645\u06CC\u200C\u06A9\u0646\u062F \u06A9\u0647 \u0648\u0627\u0642\u0639\u0627\u064B \u06A9\u0627\u0631 \u0645\u06CC\u200C\u06A9\u0646\u062F.</li>
        <li><b>UDP \u0645\u0633\u062F\u0648\u062F \u0627\u0633\u062A</b>: \u0628\u0627\u0632\u06CC\u200C\u0647\u0627\u06CC \u0622\u0646\u0644\u0627\u06CC\u0646\u060C \u062A\u0645\u0627\u0633 \u0635\u0648\u062A\u06CC \u0648 DNS-over-UDP \u0627\u0632 \u0637\u0631\u06CC\u0642 \u0627\u06CC\u0646 \u062A\u0648\u0646\u0644 \u06A9\u0627\u0631 \u0646\u0645\u06CC\u200C\u06A9\u0646\u0646\u062F
          (\u0645\u0631\u0648\u0631 \u0648\u0628\u060C \u0627\u067E\u200C\u0647\u0627 \u0648 \u0627\u06A9\u062B\u0631 \u0633\u0631\u0648\u06CC\u0633\u200C\u0647\u0627 TCP \u0647\u0633\u062A\u0646\u062F).</li>
        <li>\u062F\u0631 \u067E\u0644\u0646 \u0631\u0627\u06CC\u06AF\u0627\u0646 Workers \u0631\u0648\u0632\u0627\u0646\u0647 <b>\u06F1\u06F0\u06F0\u066C\u06F0\u06F0\u06F0 \u062F\u0631\u062E\u0648\u0627\u0633\u062A</b> \u062F\u0627\u0631\u06CC\u062F\u061B \u0647\u0631 \u0627\u062A\u0635\u0627\u0644 WebSocket \u0637\u0648\u0644\u0627\u0646\u06CC \u06CC\u06A9 \u062F\u0631\u062E\u0648\u0627\u0633\u062A
          \u062D\u0633\u0627\u0628 \u0645\u06CC\u200C\u0634\u0648\u062F\u060C \u0627\u0645\u0627 \u062A\u0639\u062F\u0627\u062F \u06A9\u0627\u0631\u0628\u0631\u0627\u0646 \u0647\u0645\u0632\u0645\u0627\u0646 \u0628\u0627\u0644\u0627 \u0645\u06CC\u200C\u062A\u0648\u0627\u0646\u062F \u0628\u0647 \u0633\u0642\u0641 \u0628\u062E\u0648\u0631\u062F.</li>
        <li>\u067E\u0631\u0648\u06A9\u0633\u06CC \u06A9\u0631\u062F\u0646 \u062A\u0631\u0627\u0641\u06CC\u06A9 \u0628\u0647 \u0645\u0642\u0627\u0635\u062F \u062F\u0627\u062E\u0644\u06CC/\u062E\u0635\u0648\u0635\u06CC Cloudflare \u0645\u0633\u062F\u0648\u062F \u0627\u0633\u062A \u0648 \u0645\u06CC\u200C\u062A\u0648\u0627\u0646\u062F \u0645\u0646\u062C\u0631 \u0628\u0647 \u062A\u0639\u0644\u06CC\u0642 \u062D\u0633\u0627\u0628 \u0634\u0648\u062F\u061B
          \u0627\u06CC\u0646 \u067E\u0646\u0644 \u0628\u0647\u200C\u0635\u0648\u0631\u062A \u067E\u06CC\u0634\u200C\u0641\u0631\u0636 \u0622\u06CC\u200C\u067E\u06CC\u200C\u0647\u0627\u06CC \u062E\u0635\u0648\u0635\u06CC \u0648 \u067E\u0648\u0631\u062A\u200C\u0647\u0627\u06CC \u062D\u0633\u0627\u0633 \u0631\u0627 \u0645\u06CC\u200C\u0628\u0646\u062F\u062F.</li>
        <li>\u0627\u0633\u062A\u0641\u0627\u062F\u0647 \u0628\u0627\u06CC\u062F \u0645\u0637\u0627\u0628\u0642 <b>\u0642\u0648\u0627\u0646\u06CC\u0646 Cloudflare</b> \u0648 \u0642\u0648\u0627\u0646\u06CC\u0646 \u0645\u062D\u0644\u06CC \u0628\u0627\u0634\u062F\u061B \u0645\u0633\u0626\u0648\u0644\u06CC\u062A \u0627\u0633\u062A\u0641\u0627\u062F\u0647 \u0628\u0627 \u0634\u0645\u0627\u0633\u062A.</li>
        <li>\u062D\u062C\u0645 \u0645\u0635\u0631\u0641 \u0628\u0647\u200C\u0635\u0648\u0631\u062A \u062A\u0642\u0631\u06CC\u0628\u06CC \u0648 \u0647\u0631 \u0686\u0646\u062F \u062B\u0627\u0646\u06CC\u0647 \u06CC\u06A9\u200C\u0628\u0627\u0631 \u0630\u062E\u06CC\u0631\u0647 \u0645\u06CC\u200C\u0634\u0648\u062F (\u062F\u0642\u062A \u0622\u0646 \u0628\u0647 \u0628\u0627\u0632\u0647
          \xAB\u0630\u062E\u06CC\u0631\u0647 \u0645\u0635\u0631\u0641\xBB \u062F\u0631 \u062A\u0646\u0638\u06CC\u0645\u0627\u062A \u0628\u0633\u062A\u06AF\u06CC \u062F\u0627\u0631\u062F).</li>
      </ul>
    </div>

    <div class="card">
      <div class="card-head"><h2>\u{1F50C} API</h2>
        <span class="tiny muted">\u0647\u0645\u0647 \u0645\u0633\u06CC\u0631\u0647\u0627 JSON \u0647\u0633\u062A\u0646\u062F \u0648 \u0628\u0627 \u06A9\u0648\u06A9\u06CC \u06CC\u0627 <code>X-API-Token</code> \u06A9\u0627\u0631 \u0645\u06CC\u200C\u06A9\u0646\u0646\u062F</span></div>
      <pre class="mono tiny" style="background:rgba(0,0,0,.3);padding:12px;border-radius:10px;overflow:auto;direction:ltr;text-align:left">
# \u0648\u0631\u0648\u062F \u0648 \u06AF\u0631\u0641\u062A\u0646 \u06A9\u0648\u06A9\u06CC
curl -c cookies.txt -X POST https://\${escapeHtml(endpoint.host || 'your-domain')}/api/auth/login \\\\
  -H 'content-type: application/json' \\\\
  -d '{"username":"admin","password":"******"}'

# \u0633\u0627\u062E\u062A \u06A9\u0627\u0631\u0628\u0631
curl -b cookies.txt -X POST https://\${escapeHtml(endpoint.host || 'your-domain')}/api/users \\\\
  -H 'content-type: application/json' \\\\
  -d '{"name":"ali","quota_gb":50,"expire_days":30}'

# \u0644\u06CC\u0633\u062A \u06A9\u0627\u0631\u0628\u0631\u0627\u0646 / \u0622\u0645\u0627\u0631
curl -b cookies.txt https://\${escapeHtml(endpoint.host || 'your-domain')}/api/users?page=1&perPage=20
curl -b cookies.txt https://\${escapeHtml(endpoint.host || 'your-domain')}/api/stats/overview

# \u0644\u06CC\u0646\u06A9 \u0627\u0634\u062A\u0631\u0627\u06A9 \u06A9\u0627\u0631\u0628\u0631
curl https://\${escapeHtml(endpoint.host || 'your-domain')}/sub/&lt;token&gt;?target=clash</pre>
    </div>

    <div class="card">
      <div class="card-head"><h2>\u{1FA7A} \u0639\u06CC\u0628\u200C\u06CC\u0627\u0628\u06CC</h2></div>
      <details class="acc"><summary>\u06A9\u0644\u0627\u06CC\u0646\u062A \u0648\u0635\u0644 \u0646\u0645\u06CC\u200C\u0634\u0648\u062F</summary>
        <ul class="help-list tiny">
          <li>\u062F\u0631 \u0645\u0631\u0648\u0631\u06AF\u0631 <code>/health</code> \u0631\u0627 \u0628\u0627\u0632 \u06A9\u0646\u06CC\u062F\u061B \u0628\u0627\u06CC\u062F <code>{"ok":true}</code> \u0628\u0628\u06CC\u0646\u06CC\u062F.</li>
          <li>\u0645\u0637\u0645\u0626\u0646 \u0634\u0648\u06CC\u062F \u062F\u0627\u0645\u0646\u0647 \u062F\u0631 \u062A\u0646\u0638\u06CC\u0645\u0627\u062A \u0628\u0627 \u062F\u0627\u0645\u0646\u0647 \u0648\u0627\u0642\u0639\u06CC Worker \u06CC\u06A9\u06CC \u0627\u0633\u062A (\u0628\u0631\u0627\u06CC \u062F\u0627\u0645\u0646\u0647 \u0627\u062E\u062A\u0635\u0627\u0635\u06CC\u060C \u0622\u0646 \u0631\u0627 \u062F\u0631 \xAB\u0622\u062F\u0631\u0633 \u062F\u0627\u0645\u0646\u0647 \u0633\u0631\u0648\u0631\xBB \u0628\u0646\u0648\u06CC\u0633\u06CC\u062F).</li>
          <li>\u0645\u0633\u06CC\u0631 WebSocket \u0628\u0627\u06CC\u062F \u0628\u0627 <code>\${escapeHtml(endpoint.path || '/ws')}</code> \u06CC\u06A9\u0633\u0627\u0646 \u0628\u0627\u0634\u062F.</li>
          <li>\u062F\u0631 \u06A9\u0644\u0627\u06CC\u0646\u062A TLS \u0631\u0627 \u0631\u0648\u0634\u0646 \u0648 SNI \u0631\u0627 \u0628\u0631\u0627\u0628\u0631 \u062F\u0627\u0645\u0646\u0647 \u0628\u06AF\u0630\u0627\u0631\u06CC\u062F\u061B \u06AF\u0648\u0627\u0647\u06CC Cloudflare \u062E\u0648\u062F\u06A9\u0627\u0631 \u0627\u0633\u062A.</li>
        </ul>
      </details>
      <details class="acc"><summary>\u062E\u0637\u0627\u06CC \u06F4\u06F0\u06F3 / \u0642\u0637\u0639 \u0641\u0648\u0631\u06CC</summary>
        <ul class="help-list tiny">
          <li><code>account disabled</code> / <code>expired</code> / <code>traffic limit reached</code>: \u0648\u0636\u0639\u06CC\u062A \u06A9\u0627\u0631\u0628\u0631 \u062F\u0631 \u067E\u0646\u0644.</li>
          <li><code>private address</code>: \u0645\u0642\u0635\u062F \u062F\u0631 \u0644\u06CC\u0633\u062A \u0633\u06CC\u0627\u0647 \u0627\u0633\u062A (\u0645\u062B\u0644\u0627\u064B 127.0.0.1).</li>
          <li><code>destination not in allow list</code>: \u0644\u06CC\u0633\u062A \u0645\u0642\u0627\u0635\u062F \u0645\u062C\u0627\u0632 \u062F\u0631 \u062A\u0646\u0638\u06CC\u0645\u0627\u062A \u0645\u062D\u062F\u0648\u062F \u0634\u062F\u0647 \u0627\u0633\u062A.</li>
          <li><code>unknown account</code>: UUID/\u0631\u0645\u0632 \u0628\u0627 \u067E\u0646\u0644 \u0646\u0645\u06CC\u200C\u062E\u0648\u0627\u0646\u062F \u2014 \u06A9\u0627\u0646\u0641\u06CC\u06AF \u0631\u0627 \u062F\u0648\u0628\u0627\u0631\u0647 \u0627\u0632 \u067E\u0646\u0644 \u06A9\u067E\u06CC \u06A9\u0646\u06CC\u062F.</li>
        </ul>
      </details>
      <details class="acc"><summary>\u0627\u0637\u0644\u0627\u0639\u0627\u062A \u0646\u0633\u062E\u0647</summary>
        <dl class="kv tiny">
          <dt>\u0646\u0633\u062E\u0647 \u067E\u0646\u0644</dt><dd class="mono">\${escapeHtml(system.version || '1.0.0')}</dd>
          <dt>\u062F\u06CC\u062A\u0627\u0633\u0646\u062A\u0631</dt><dd class="mono">\${escapeHtml(system.runtime?.colo || '\u2014')}</dd>
          <dt>\u067E\u0634\u062A\u06CC\u0628\u0627\u0646\u06CC UDP</dt><dd>\${system.capabilities?.udp ? '\u0628\u0644\u0647' : '\u062E\u06CC\u0631'}</dd>
          <dt>WireGuard</dt><dd>\${system.capabilities?.wireguard ? '\u0628\u0644\u0647' : '\u062E\u06CC\u0631'}</dd>
        </dl>
      </details>
    </div>
  \`;
}
`, "/assets/logs.js": `/* =====================================================================
   Connection log view
   ===================================================================== */

import {
  api,
  qs,
  on,
  escapeHtml,
  fmtBytes,
  fmtDate,
  fmtDuration,
  fmtNumber,
  confirmDialog,
  toast,
  emptyState,
  debounce,
} from './core.js';

const state = { page: 1, proto: '', search: '', perPage: 25 };

export async function render(view) {
  view.innerHTML = \`
    <div class="topbar">
      <div class="topbar-title">
        <h1>\u0627\u062A\u0635\u0627\u0644\u200C\u0647\u0627</h1>
        <span class="sub">\u0633\u0648\u0627\u0628\u0642 \u0627\u062A\u0635\u0627\u0644 \u06A9\u0627\u0631\u0628\u0631\u0627\u0646\u060C \u0645\u0642\u0635\u062F \u0648 \u062D\u062C\u0645 \u0645\u0635\u0631\u0641\u06CC</span>
      </div>
      <div class="topbar-actions">
        <select id="proto-filter" style="width:140px">
          <option value="">\u0647\u0645\u0647 \u067E\u0631\u0648\u062A\u06A9\u0644\u200C\u0647\u0627</option>
          <option value="vless">VLESS</option>
          <option value="trojan">Trojan</option>
          <option value="ss">Shadowsocks</option>
        </select>
        <input id="log-search" placeholder="\u062C\u0633\u062A\u062C\u0648\u06CC \u0645\u0642\u0635\u062F \u06CC\u0627 IP" style="width:200px">
        <button class="btn danger" id="clear-logs">\u067E\u0627\u06A9 \u06A9\u0631\u062F\u0646 \u0644\u0627\u06AF\u200C\u0647\u0627</button>
      </div>
    </div>
    <div class="card"><div id="logs-body"></div><div class="pagination" id="logs-pagination"></div></div>
  \`;

  qs('#proto-filter', view).addEventListener('change', (e) => {
    state.proto = e.target.value;
    state.page = 1;
    load(view);
  });
  qs('#log-search', view).addEventListener(
    'input',
    debounce((e) => {
      state.search = e.target.value.trim();
      state.page = 1;
      load(view);
    }, 320),
  );
  qs('#clear-logs', view).addEventListener('click', async () => {
    if (!(await confirmDialog('\u062A\u0645\u0627\u0645 \u0633\u0648\u0627\u0628\u0642 \u0627\u062A\u0635\u0627\u0644 \u062D\u0630\u0641 \u0634\u0648\u0646\u062F\u061F'))) return;
    await api('/api/logs', { method: 'DELETE' });
    toast('\u0644\u0627\u06AF\u200C\u0647\u0627 \u067E\u0627\u06A9 \u0634\u062F', 'success');
    load(view);
  });

  await load(view);
}

async function load(view) {
  const body = qs('#logs-body', view);
  body.innerHTML = '<div class="loading"><div class="spinner"></div></div>';
  const params = new URLSearchParams({
    page: String(state.page),
    perPage: String(state.perPage),
    proto: state.proto,
    search: state.search,
  });
  const data = await api(\`/api/logs?\${params}\`);

  if (!data.logs.length) {
    body.innerHTML = emptyState('\u{1F50C}', '\u0627\u062A\u0635\u0627\u0644\u06CC \u062B\u0628\u062A \u0646\u0634\u062F\u0647', '\u0628\u0627 \u0627\u0648\u0644\u06CC\u0646 \u0627\u062A\u0635\u0627\u0644 \u06A9\u0627\u0631\u0628\u0631\u0627\u0646\u060C \u0633\u0648\u0627\u0628\u0642 \u0627\u06CC\u0646\u062C\u0627 \u0646\u0645\u0627\u06CC\u0634 \u062F\u0627\u062F\u0647 \u0645\u06CC\u200C\u0634\u0648\u062F');
    qs('#logs-pagination', view).innerHTML = '';
    return;
  }

  body.innerHTML = \`
    <div class="table-wrap">
      <table>
        <thead><tr>
          <th>\u0632\u0645\u0627\u0646</th><th>\u06A9\u0627\u0631\u0628\u0631</th><th>\u067E\u0631\u0648\u062A\u06A9\u0644</th><th>IP</th><th>\u0645\u0642\u0635\u062F</th>
          <th>\u0622\u067E\u0644\u0648\u062F</th><th>\u062F\u0627\u0646\u0644\u0648\u062F</th><th>\u0645\u062F\u062A</th><th>\u0648\u0636\u0639\u06CC\u062A</th>
        </tr></thead>
        <tbody>
          \${data.logs
            .map(
              (l) => \`<tr>
                <td class="tiny">\${fmtDate(l.started_at)}</td>
                <td>\${escapeHtml(l.username || '\u2014')}</td>
                <td><span class="badge proto">\${escapeHtml(l.proto || '')}</span></td>
                <td class="mono tiny">\${escapeHtml(l.ip || '')} \${l.country ? \`(\${escapeHtml(l.country)})\` : ''}</td>
                <td class="mono tiny">\${escapeHtml(l.host || '')}:\${l.port || ''}</td>
                <td class="tiny">\${fmtBytes(l.up_bytes)}</td>
                <td class="tiny">\${fmtBytes(l.down_bytes)}</td>
                <td class="tiny">\${fmtDuration(l.duration)}</td>
                <td class="tiny">\${statusLabel(l.status)}</td>
              </tr>\`,
            )
            .join('')}
        </tbody>
      </table>
    </div>\`;

  const box = qs('#logs-pagination', view);
  const pages = data.pages || 1;
  box.innerHTML =
    pages > 1
      ? \`<button class="btn sm" \${state.page <= 1 ? 'disabled' : ''} data-page="\${state.page - 1}">\u0642\u0628\u0644\u06CC</button>
         <span class="tiny muted">\u0635\u0641\u062D\u0647 \${fmtNumber(state.page)} \u0627\u0632 \${fmtNumber(pages)}</span>
         <button class="btn sm" \${state.page >= pages ? 'disabled' : ''} data-page="\${state.page + 1}">\u0628\u0639\u062F\u06CC</button>\`
      : \`<span class="tiny muted">\${fmtNumber(data.total)} \u0631\u06A9\u0648\u0631\u062F</span>\`;
  on(box, '[data-page]', 'click', (e, btn) => {
    state.page = Number(btn.dataset.page);
    load(view);
  });
}

function statusLabel(status) {
  const map = {
    ok: '<span class="badge active">\u0645\u0648\u0641\u0642</span>',
    open: '<span class="badge online">\u0628\u0627\u0632</span>',
    quota: '<span class="badge depleted">\u067E\u0627\u06CC\u0627\u0646 \u062D\u062C\u0645</span>',
    expired: '<span class="badge expired">\u0645\u0646\u0642\u0636\u06CC</span>',
    disabled: '<span class="badge disabled">\u063A\u06CC\u0631\u0641\u0639\u0627\u0644</span>',
    'ws-closed': '<span class="badge disabled">\u0628\u0633\u062A\u0647 \u0634\u062F</span>',
    rejected: '<span class="badge expired">\u0631\u062F \u0634\u062F</span>',
  };
  return map[status] || \`<span class="tiny muted">\${escapeHtml(status || '')}</span>\`;
}
`, "/assets/settings.js": `/* =====================================================================
   Settings view \u2014 rendered from the schema exposed by the Worker.
   ===================================================================== */

import {
  api,
  state,
  qs,
  qsa,
  escapeHtml,
  toast,
  modal,
  confirmDialog,
  setBusy,
  fmtBytes,
} from './core.js';

const GROUPS = [
  { id: 'server', title: '\u0627\u062A\u0635\u0627\u0644 \u0648 \u067E\u0631\u0648\u062A\u06A9\u0644\u200C\u0647\u0627', icon: '\u{1F6F0}', desc: '\u062F\u0627\u0645\u0646\u0647\u060C \u067E\u0648\u0631\u062A\u060C \u0645\u0633\u06CC\u0631 WebSocket \u0648 \u067E\u0631\u0648\u062A\u06A9\u0644\u200C\u0647\u0627\u06CC \u0641\u0639\u0627\u0644' },
  { id: 'defaults', title: '\u067E\u06CC\u0634\u200C\u0641\u0631\u0636 \u06A9\u0627\u0631\u0628\u0631\u0627\u0646 \u062C\u062F\u06CC\u062F', icon: '\u{1F464}', desc: '\u062D\u062C\u0645\u060C \u0627\u0639\u062A\u0628\u0627\u0631 \u0648 \u0645\u062D\u062F\u0648\u062F\u06CC\u062A \u0627\u062A\u0635\u0627\u0644' },
  { id: 'security', title: '\u0627\u0645\u0646\u06CC\u062A', icon: '\u{1F6E1}', desc: '\u0645\u062D\u062F\u0648\u062F\u0633\u0627\u0632\u06CC \u0645\u0642\u0627\u0635\u062F\u060C \u0648\u0631\u0648\u062F \u0648 \u0646\u0634\u0633\u062A' },
  { id: 'logging', title: '\u0645\u0635\u0631\u0641 \u0648 \u0644\u0627\u06AF', icon: '\u{1F4C8}', desc: '\u062B\u0628\u062A \u0627\u062A\u0635\u0627\u0644\u200C\u0647\u0627 \u0648 \u0630\u062E\u06CC\u0631\u0647\u200C\u0633\u0627\u0632\u06CC \u062D\u062C\u0645' },
  { id: 'sub', title: '\u0644\u06CC\u0646\u06A9 \u0627\u0634\u062A\u0631\u0627\u06A9', icon: '\u{1F517}', desc: '\u0641\u0631\u0645\u062A \u067E\u06CC\u0634\u200C\u0641\u0631\u0636 \u0648 \u062F\u0627\u0645\u0646\u0647 \u0627\u062E\u062A\u0635\u0627\u0635\u06CC' },
  { id: 'site', title: '\u0635\u0641\u062D\u0647 \u0639\u0645\u0648\u0645\u06CC', icon: '\u{1F310}', desc: '\u0635\u0641\u062D\u0647 \u0627\u0635\u0644\u06CC\u060C \u0622\u0645\u0627\u0631 \u0639\u0645\u0648\u0645\u06CC \u0648 \u062D\u0627\u0644\u062A \u062A\u0639\u0645\u06CC\u0631\u0627\u062A' },
  { id: 'ui', title: '\u0638\u0627\u0647\u0631 \u067E\u0646\u0644', icon: '\u{1F3A8}', desc: '\u0639\u0646\u0648\u0627\u0646 \u0648 \u0645\u0646\u0637\u0642\u0647 \u0632\u0645\u0627\u0646\u06CC' },
  { id: 'housekeeping', title: '\u0646\u06AF\u0647\u062F\u0627\u0631\u06CC', icon: '\u{1F9F9}', desc: '\u0631\u06CC\u0633\u062A \u0645\u0627\u0647\u0627\u0646\u0647 \u062D\u062C\u0645' },
];

const HINTS = {
  server_host: '\u062F\u0627\u0645\u0646\u0647\u200C\u0627\u06CC \u06A9\u0647 \u06A9\u0644\u0627\u06CC\u0646\u062A \u0628\u0647 \u0622\u0646 \u0648\u0635\u0644 \u0645\u06CC\u200C\u0634\u0648\u062F (\u0645\u062B\u0644\u0627\u064B vpn.example.com). \u062E\u0627\u0644\u06CC = \u062F\u0627\u0645\u0646\u0647 \u0641\u0639\u0644\u06CC Worker.',
  ws_path: '\u0645\u0633\u06CC\u0631 WebSocket. \u06A9\u0627\u0646\u0641\u06CC\u06AF\u200C\u0647\u0627 \u0628\u0647\u200C\u0635\u0648\u0631\u062A \u062E\u0648\u062F\u06A9\u0627\u0631 \u0633\u0627\u062E\u062A\u0647 \u0645\u06CC\u200C\u0634\u0648\u0646\u062F.',
  sni: '\u0627\u06AF\u0631 \u062E\u0627\u0644\u06CC \u0628\u0627\u0634\u062F \u0627\u0632 \u062F\u0627\u0645\u0646\u0647 \u0633\u0631\u0648\u0631 \u0627\u0633\u062A\u0641\u0627\u062F\u0647 \u0645\u06CC\u200C\u0634\u0648\u062F.',
  alpn: '\u0645\u0639\u0645\u0648\u0644\u0627\u064B h2,http/1.1 \u0645\u0646\u0627\u0633\u0628 \u0627\u0633\u062A.',
  early_data: '\u0645\u0642\u062F\u0627\u0631 \u06F0 \u0628\u0631\u0627\u06CC \u0628\u06CC\u0634\u062A\u0631 \u06A9\u0644\u0627\u06CC\u0646\u062A\u200C\u0647\u0627 \u067E\u0627\u06CC\u062F\u0627\u0631\u062A\u0631 \u0627\u0633\u062A\u061B \u062F\u0631 \u0635\u0648\u0631\u062A \u067E\u0634\u062A\u06CC\u0628\u0627\u0646\u06CC \u06A9\u0644\u0627\u06CC\u0646\u062A \u0645\u06CC\u200C\u062A\u0648\u0627\u0646\u06CC\u062F \u06F2\u06F0\u06F4\u06F8 \u0628\u06AF\u0630\u0627\u0631\u06CC\u062F.',
  protocols: '\u062A\u0631\u06A9\u06CC\u0628\u06CC \u0627\u0632 vless,trojan,ss \u2014 \u0628\u0627 \u06A9\u0627\u0645\u0627 \u062C\u062F\u0627 \u06A9\u0646\u06CC\u062F.',
  preferred_ips: '\u0647\u0631 \u062E\u0637 \u06CC\u06A9 IP \u06CC\u0627 \u062F\u0627\u0645\u0646\u0647 CDN. \u0641\u0642\u0637 \u0648\u0642\u062A\u06CC \u06AF\u0632\u06CC\u0646\u0647 \u0632\u06CC\u0631 \u0641\u0639\u0627\u0644 \u0628\u0627\u0634\u062F \u0627\u0633\u062A\u0641\u0627\u062F\u0647 \u0645\u06CC\u200C\u0634\u0648\u062F.',
  use_preferred_ip: '\u0622\u062F\u0631\u0633 \u0627\u062A\u0635\u0627\u0644 \u062F\u0631 \u06A9\u0627\u0646\u0641\u06CC\u06AF\u200C\u0647\u0627 \u0628\u0627 IP \u067E\u06CC\u0634\u0646\u0647\u0627\u062F\u06CC \u062C\u0627\u06CC\u06AF\u0632\u06CC\u0646 \u0645\u06CC\u200C\u0634\u0648\u062F (Host/SNI \u062A\u063A\u06CC\u06CC\u0631 \u0646\u0645\u06CC\u200C\u06A9\u0646\u062F).',
  remark_template: '\u0645\u062A\u063A\u06CC\u0631\u0647\u0627: {name} {proto} {host} {port} {id}',
  blocked_ports: '\u067E\u0648\u0631\u062A\u200C\u0647\u0627\u06CC\u06CC \u06A9\u0647 \u0647\u0631\u06AF\u0632 \u0628\u0627\u0632 \u0646\u0645\u06CC\u200C\u0634\u0648\u0646\u062F\u061B \u0628\u0627 \u06A9\u0627\u0645\u0627 \u062C\u062F\u0627 \u06A9\u0646\u06CC\u062F.',
  allowed_hosts: '\u0627\u06AF\u0631 \u067E\u0631 \u0634\u0648\u062F \u0641\u0642\u0637 \u0627\u06CC\u0646 \u062F\u0627\u0645\u0646\u0647\u200C\u0647\u0627 \u0645\u062C\u0627\u0632\u0646\u062F\u061B wildcard \u0645\u062B\u0644 *.example.com \u0647\u0645 \u067E\u0634\u062A\u06CC\u0628\u0627\u0646\u06CC \u0645\u06CC\u200C\u0634\u0648\u062F.',
  block_private_ips: '\u062C\u0644\u0648\u06AF\u06CC\u0631\u06CC \u0627\u0632 \u062F\u0633\u062A\u0631\u0633\u06CC \u0628\u0647 \u0634\u0628\u06A9\u0647 \u062F\u0627\u062E\u0644\u06CC Cloudflare (\u062A\u0648\u0635\u06CC\u0647 \u0645\u06CC\u200C\u0634\u0648\u062F \u0641\u0639\u0627\u0644 \u0628\u0645\u0627\u0646\u062F).',
  log_retention_days: '\u0644\u0627\u06AF\u200C\u0647\u0627\u06CC \u0642\u062F\u06CC\u0645\u06CC\u200C\u062A\u0631 \u062F\u0631 \u06A9\u0631\u0648\u0646 \u0631\u0648\u0632\u0627\u0646\u0647 \u067E\u0627\u06A9 \u0645\u06CC\u200C\u0634\u0648\u0646\u062F.',
  monthly_reset_day: '\u0631\u0648\u0632 \u0645\u0627\u0647 (\u06F1 \u062A\u0627 \u06F2\u06F8) \u06A9\u0647 \u0645\u0635\u0631\u0641 \u0647\u0645\u0647 \u06A9\u0627\u0631\u0628\u0631\u0627\u0646 \u0635\u0641\u0631 \u0645\u06CC\u200C\u0634\u0648\u062F. \u06F0 = \u063A\u06CC\u0631\u0641\u0639\u0627\u0644.',
  sub_custom_domain: '\u062F\u0627\u0645\u0646\u0647\u200C\u0627\u06CC \u06A9\u0647 \u062F\u0631 \u0644\u06CC\u0646\u06A9 \u0627\u0634\u062A\u0631\u0627\u06A9 \u0627\u0633\u062A\u0641\u0627\u062F\u0647 \u0645\u06CC\u200C\u0634\u0648\u062F\u061B \u062E\u0627\u0644\u06CC = \u062F\u0627\u0645\u0646\u0647 \u0641\u0639\u0644\u06CC.',
  user_limit: '\u06F0 \u06CC\u0639\u0646\u06CC \u0628\u062F\u0648\u0646 \u0645\u062D\u062F\u0648\u062F\u06CC\u062A.',
};

export async function render(view) {
  const [{ settings, endpoint }, schemaRes] = await Promise.all([api('/api/settings'), api('/api/settings/schema')]);
  state.settings = settings;
  state.schema = schemaRes.schema;
  const schema = schemaRes.schema;

  const groupHtml = (group) => {
    const fields = Object.entries(schema).filter(([, def]) => def.group === group.id);
    if (!fields.length) return '';
    return \`
      <div class="card">
        <div class="card-head">
          <div>
            <h2>\${group.icon} \${group.title}</h2>
            <div class="tiny muted">\${group.desc}</div>
          </div>
        </div>
        <div class="grid cols-2" style="gap:12px">
          \${fields.map(([key, def]) => fieldHtml(key, def, settings[key])).join('')}
        </div>
      </div>\`;
  };

  view.innerHTML = \`
    <div class="topbar">
      <div class="topbar-title">
        <h1>\u062A\u0646\u0638\u06CC\u0645\u0627\u062A</h1>
        <span class="sub">\u067E\u06CC\u06A9\u0631\u0628\u0646\u062F\u06CC \u0633\u0631\u0648\u0631\u060C \u067E\u0631\u0648\u062A\u06A9\u0644\u200C\u0647\u0627\u060C \u0627\u0645\u0646\u06CC\u062A \u0648 \u0638\u0627\u0647\u0631 \u067E\u0646\u0644</span>
      </div>
      <div class="topbar-actions">
        <button class="btn primary" id="save-settings">\u{1F4BE} \u0630\u062E\u06CC\u0631\u0647 \u062A\u0646\u0638\u06CC\u0645\u0627\u062A</button>
      </div>
    </div>

    <div class="card">
      <div class="card-head"><h2>\u{1F50E} \u067E\u06CC\u0634\u200C\u0646\u0645\u0627\u06CC\u0634 \u0627\u062A\u0635\u0627\u0644</h2>
        <span class="tiny muted">\u067E\u0633 \u0627\u0632 \u0630\u062E\u06CC\u0631\u0647\u060C \u06A9\u0627\u0646\u0641\u06CC\u06AF\u200C\u0647\u0627 \u0628\u0627 \u0627\u06CC\u0646 \u0645\u0642\u0627\u062F\u06CC\u0631 \u0633\u0627\u062E\u062A\u0647 \u0645\u06CC\u200C\u0634\u0648\u0646\u062F</span></div>
      <dl class="kv" id="endpoint-preview">
        <dt>\u062F\u0627\u0645\u0646\u0647</dt><dd class="mono">\${escapeHtml(endpoint.host)}</dd>
        <dt>\u067E\u0648\u0631\u062A / SNI</dt><dd class="mono">\${endpoint.port} / \${escapeHtml(endpoint.sni)}</dd>
        <dt>WebSocket</dt><dd class="mono">\${escapeHtml(endpoint.ws_path_full)}</dd>
      </dl>
    </div>

    <form id="settings-form">
      \${GROUPS.map(groupHtml).join('')}
    </form>

    <div class="card" style="margin-top:16px">
      <div class="card-head"><h2>\u{1F511} \u062A\u063A\u06CC\u06CC\u0631 \u0631\u0645\u0632 \u0639\u0628\u0648\u0631 \u067E\u0646\u0644</h2></div>
      <div class="grid cols-2" style="gap:12px">
        <label class="field"><span class="lbl">\u0631\u0645\u0632 \u0641\u0639\u0644\u06CC</span>
          <input id="pw-current" type="password" autocomplete="current-password"></label>
        <label class="field"><span class="lbl">\u0631\u0645\u0632 \u062C\u062F\u06CC\u062F</span>
          <input id="pw-new" type="password" autocomplete="new-password"></label>
      </div>
      <button class="btn" id="change-password">\u062A\u063A\u06CC\u06CC\u0631 \u0631\u0645\u0632</button>
    </div>

    <div class="card danger-zone" style="margin-top:16px">
      <div class="card-head"><h2>\u26A0\uFE0F \u0627\u0628\u0632\u0627\u0631\u0647\u0627\u06CC \u0646\u06AF\u0647\u062F\u0627\u0631\u06CC</h2></div>
      <div class="row">
        <button class="btn" id="cleanup-logs">\u067E\u0627\u06A9\u0633\u0627\u0632\u06CC \u0644\u0627\u06AF\u200C\u0647\u0627\u06CC \u0642\u062F\u06CC\u0645\u06CC</button>
        <button class="btn danger" id="reset-all-traffic">\u0631\u06CC\u0633\u062A \u0645\u0635\u0631\u0641 \u0647\u0645\u0647 \u06A9\u0627\u0631\u0628\u0631\u0627\u0646</button>
      </div>
      <p class="tiny muted" style="margin-top:8px">
        \u0631\u06CC\u0633\u062A \u0645\u0635\u0631\u0641 \u0647\u0645\u0647 \u06A9\u0627\u0631\u0628\u0631\u0627\u0646 \u0642\u0627\u0628\u0644 \u0628\u0627\u0632\u06AF\u0634\u062A \u0646\u06CC\u0633\u062A\u061B \u067E\u06CC\u0634 \u0627\u0632 \u0627\u0646\u062C\u0627\u0645 \u0627\u0632 \u067E\u0646\u0644 \u067E\u0634\u062A\u06CC\u0628\u0627\u0646 \u0628\u06AF\u06CC\u0631\u06CC\u062F.
      </p>
    </div>
  \`;

  qs('#save-settings', view).addEventListener('click', async (e) => {
    const btn = e.currentTarget;
    setBusy(btn, true, '\u062F\u0631 \u062D\u0627\u0644 \u0630\u062E\u06CC\u0631\u0647\u2026');
    try {
      const payload = collect(new FormData(qs('#settings-form', view)));
      const res = await api('/api/settings', { method: 'PUT', body: payload });
      state.settings = res.settings;
      state.endpoint = res.endpoint;
      toast('\u062A\u0646\u0638\u06CC\u0645\u0627\u062A \u0630\u062E\u06CC\u0631\u0647 \u0634\u062F', 'success');
      render(view);
    } catch (err) {
      toast(err.message, 'error');
      setBusy(btn, false);
    }
  });

  qs('#change-password', view).addEventListener('click', async (e) => {
    const current = qs('#pw-current', view).value;
    const next = qs('#pw-new', view).value;
    if (!current || next.length < 8) return toast('\u0631\u0645\u0632 \u062C\u062F\u06CC\u062F \u062D\u062F\u0627\u0642\u0644 \u06F8 \u06A9\u0627\u0631\u0627\u06A9\u062A\u0631 \u0628\u0627\u0634\u062F', 'error');
    const btn = e.currentTarget;
    setBusy(btn, true);
    try {
      await api('/api/auth/password', { method: 'POST', body: { current, password: next } });
      toast('\u0631\u0645\u0632 \u0639\u0628\u0648\u0631 \u062A\u063A\u06CC\u06CC\u0631 \u06A9\u0631\u062F', 'success');
      qs('#pw-current', view).value = '';
      qs('#pw-new', view).value = '';
    } catch (err) {
      toast(err.message, 'error');
    } finally {
      setBusy(btn, false);
    }
  });

  qs('#cleanup-logs', view).addEventListener('click', async () => {
    await api('/api/maintenance', { method: 'POST', body: { action: 'cleanup' } });
    toast('\u067E\u0627\u06A9\u0633\u0627\u0632\u06CC \u0627\u0646\u062C\u0627\u0645 \u0634\u062F', 'success');
  });

  qs('#reset-all-traffic', view).addEventListener('click', async () => {
    if (!(await confirmDialog('\u0645\u0635\u0631\u0641 \u062A\u0645\u0627\u0645 \u06A9\u0627\u0631\u0628\u0631\u0627\u0646 \u0635\u0641\u0631 \u0634\u0648\u062F\u061F \u0627\u06CC\u0646 \u0639\u0645\u0644 \u0628\u0627\u0632\u06AF\u0634\u062A\u200C\u067E\u0630\u06CC\u0631 \u0646\u06CC\u0633\u062A.'))) return;
    await api('/api/maintenance', { method: 'POST', body: { action: 'reset-traffic' } });
    toast('\u0645\u0635\u0631\u0641 \u0647\u0645\u0647 \u06A9\u0627\u0631\u0628\u0631\u0627\u0646 \u0631\u06CC\u0633\u062A \u0634\u062F', 'success');
  });
}

function fieldHtml(key, def, value) {
  const label = escapeHtml(def.label || key);
  const hint = HINTS[key] ? \`<div class="hint">\${escapeHtml(HINTS[key])}</div>\` : '';
  if (def.type === 'bool') {
    return \`<label class="field"><span class="lbl">\${label}</span>
      <label class="switch"><input type="checkbox" name="\${key}" \${Number(value) ? 'checked' : ''}>
        <span class="tiny">\${Number(value) ? '\u0641\u0639\u0627\u0644' : '\u063A\u06CC\u0631\u0641\u0639\u0627\u0644'}</span></label>\${hint}</label>\`;
  }
  if (def.type === 'enum') {
    return \`<label class="field"><span class="lbl">\${label}</span>
      <select name="\${key}">
        \${def.values.map((v) => \`<option value="\${v}" \${String(value) === v ? 'selected' : ''}>\${v}</option>\`).join('')}
      </select>\${hint}</label>\`;
  }
  if (def.type === 'text') {
    return \`<label class="field" style="grid-column:1/-1"><span class="lbl">\${label}</span>
      <textarea name="\${key}">\${escapeHtml(value ?? '')}</textarea>\${hint}</label>\`;
  }
  if (def.type === 'int') {
    return \`<label class="field"><span class="lbl">\${label}</span>
      <input type="number" name="\${key}" value="\${escapeHtml(value ?? 0)}"
        min="\${def.min ?? 0}" max="\${def.max ?? ''}" step="1">\${hint}</label>\`;
  }
  return \`<label class="field"><span class="lbl">\${label}</span>
    <input name="\${key}" value="\${escapeHtml(value ?? '')}" maxlength="\${def.max || 200}">\${hint}</label>\`;
}

function collect(formData) {
  const payload = {};
  for (const [key, def] of Object.entries(state.schema || {})) {
    if (def.type === 'bool') payload[key] = formData.get(key) === 'on' ? 1 : 0;
    else if (def.type === 'int') payload[key] = parseInt(formData.get(key) ?? '0', 10) || 0;
    else payload[key] = formData.get(key) ?? '';
  }
  return payload;
}

export function formatQuota(bytes) {
  return fmtBytes(bytes);
}

export const _internals = { GROUPS, HINTS };
`, "/assets/style.css": '/* =====================================================================\n   CF VPN Panel \u2014 admin UI stylesheet\n   RTL first, dark theme by default, light theme via [data-theme="light"]\n   ===================================================================== */\n\n:root {\n  --bg: #070a14;\n  --bg-soft: #0c1120;\n  --panel: rgba(18, 24, 42, 0.72);\n  --panel-solid: #111729;\n  --card: rgba(22, 29, 51, 0.66);\n  --border: rgba(122, 145, 200, 0.16);\n  --border-strong: rgba(122, 145, 200, 0.3);\n  --text: #e8ecf8;\n  --muted: #93a0c2;\n  --muted-2: #6c789a;\n  --accent: #6d8cff;\n  --accent-2: #a06dff;\n  --accent-soft: rgba(109, 140, 255, 0.14);\n  --success: #2fbf87;\n  --warning: #f0b429;\n  --danger: #ef5f6b;\n  --info: #35b6d8;\n  --radius: 16px;\n  --radius-sm: 10px;\n  --shadow: 0 18px 40px -24px rgba(0, 0, 0, 0.9);\n  --font: "Vazirmatn", "IRANSansX", "Segoe UI", system-ui, -apple-system, "Noto Sans Arabic", Tahoma, sans-serif;\n  --mono: "JetBrains Mono", "Fira Code", ui-monospace, SFMono-Regular, Menlo, monospace;\n}\n\n[data-theme="light"] {\n  --bg: #f2f5fc;\n  --bg-soft: #e9eefa;\n  --panel: rgba(255, 255, 255, 0.86);\n  --panel-solid: #ffffff;\n  --card: rgba(255, 255, 255, 0.92);\n  --border: rgba(24, 39, 75, 0.12);\n  --border-strong: rgba(24, 39, 75, 0.22);\n  --text: #101828;\n  --muted: #5b6b8c;\n  --muted-2: #8592ad;\n  --accent: #3b5bfd;\n  --accent-2: #7c3aed;\n  --accent-soft: rgba(59, 91, 253, 0.1);\n  --shadow: 0 16px 36px -28px rgba(13, 27, 62, 0.6);\n}\n\n* {\n  box-sizing: border-box;\n}\n\nhtml,\nbody {\n  margin: 0;\n  padding: 0;\n  min-height: 100%;\n}\n\nbody {\n  font-family: var(--font);\n  background:\n    radial-gradient(1200px 600px at 85% -10%, rgba(109, 140, 255, 0.18), transparent 60%),\n    radial-gradient(900px 500px at 5% 0%, rgba(160, 109, 255, 0.14), transparent 55%),\n    var(--bg);\n  color: var(--text);\n  font-size: 14.5px;\n  line-height: 1.7;\n  -webkit-font-smoothing: antialiased;\n}\n\na {\n  color: var(--accent);\n  text-decoration: none;\n}\n\na:hover {\n  text-decoration: underline;\n}\n\nh1,\nh2,\nh3,\nh4 {\n  margin: 0 0 0.4rem;\n  line-height: 1.4;\n  font-weight: 700;\n}\n\nh1 {\n  font-size: 1.5rem;\n}\n\nh2 {\n  font-size: 1.15rem;\n}\n\nh3 {\n  font-size: 1rem;\n}\n\np {\n  margin: 0 0 0.8rem;\n}\n\nsmall {\n  color: var(--muted);\n}\n\ncode,\n.mono {\n  font-family: var(--mono);\n  font-size: 0.86em;\n  direction: ltr;\n  unicode-bidi: embed;\n}\n\n/* ---------------------------- layout ----------------------------- */\n\n.app-shell {\n  display: grid;\n  grid-template-columns: 250px 1fr;\n  min-height: 100vh;\n}\n\n.sidebar {\n  position: sticky;\n  top: 0;\n  align-self: start;\n  height: 100vh;\n  display: flex;\n  flex-direction: column;\n  gap: 6px;\n  padding: 20px 14px;\n  border-left: 1px solid var(--border);\n  background: linear-gradient(180deg, rgba(13, 18, 33, 0.92), rgba(9, 13, 26, 0.96));\n  backdrop-filter: blur(14px);\n}\n\n[data-theme="light"] .sidebar {\n  background: linear-gradient(180deg, rgba(255, 255, 255, 0.94), rgba(240, 244, 253, 0.96));\n}\n\n.brand {\n  display: flex;\n  align-items: center;\n  gap: 10px;\n  padding: 4px 8px 16px;\n}\n\n.brand-logo {\n  width: 38px;\n  height: 38px;\n  border-radius: 12px;\n  background: linear-gradient(135deg, var(--accent), var(--accent-2));\n  display: grid;\n  place-items: center;\n  color: #fff;\n  font-weight: 800;\n  box-shadow: 0 10px 24px -12px var(--accent);\n}\n\n.brand-title {\n  font-weight: 800;\n  font-size: 0.98rem;\n}\n\n.brand-sub {\n  font-size: 0.72rem;\n  color: var(--muted-2);\n}\n\n.nav-item {\n  display: flex;\n  align-items: center;\n  gap: 10px;\n  padding: 10px 12px;\n  border-radius: 12px;\n  color: var(--muted);\n  cursor: pointer;\n  border: 1px solid transparent;\n  font-weight: 500;\n  transition: all 0.16s ease;\n  user-select: none;\n}\n\n.nav-item:hover {\n  background: var(--accent-soft);\n  color: var(--text);\n  text-decoration: none;\n}\n\n.nav-item.active {\n  background: linear-gradient(90deg, var(--accent-soft), transparent);\n  border-color: var(--border-strong);\n  color: var(--text);\n  font-weight: 700;\n}\n\n.nav-item .nav-icon {\n  width: 20px;\n  text-align: center;\n  opacity: 0.9;\n}\n\n.sidebar-footer {\n  margin-top: auto;\n  display: flex;\n  flex-direction: column;\n  gap: 8px;\n  padding: 10px 6px 0;\n  border-top: 1px solid var(--border);\n}\n\n.main {\n  padding: 22px 26px 60px;\n  min-width: 0;\n}\n\n.topbar {\n  display: flex;\n  align-items: center;\n  justify-content: space-between;\n  gap: 14px;\n  margin-bottom: 20px;\n  flex-wrap: wrap;\n}\n\n.topbar-title {\n  display: flex;\n  flex-direction: column;\n}\n\n.topbar-title .sub {\n  color: var(--muted);\n  font-size: 0.82rem;\n}\n\n.topbar-actions {\n  display: flex;\n  align-items: center;\n  gap: 8px;\n  flex-wrap: wrap;\n}\n\n/* ---------------------------- cards ------------------------------ */\n\n.card {\n  background: var(--card);\n  border: 1px solid var(--border);\n  border-radius: var(--radius);\n  padding: 18px;\n  box-shadow: var(--shadow);\n  backdrop-filter: blur(10px);\n}\n\n.card + .card {\n  margin-top: 16px;\n}\n\n.card-head {\n  display: flex;\n  align-items: center;\n  justify-content: space-between;\n  gap: 10px;\n  margin-bottom: 14px;\n  flex-wrap: wrap;\n}\n\n.card-head h2,\n.card-head h3 {\n  margin: 0;\n}\n\n.grid {\n  display: grid;\n  gap: 16px;\n}\n\n.grid.cols-2 {\n  grid-template-columns: repeat(2, minmax(0, 1fr));\n}\n\n.grid.cols-3 {\n  grid-template-columns: repeat(3, minmax(0, 1fr));\n}\n\n.grid.cols-4 {\n  grid-template-columns: repeat(4, minmax(0, 1fr));\n}\n\n.stat {\n  position: relative;\n  overflow: hidden;\n  padding: 16px 18px;\n}\n\n.stat::after {\n  content: "";\n  position: absolute;\n  inset: auto -30% -60% auto;\n  width: 160px;\n  height: 160px;\n  background: radial-gradient(circle, var(--accent-soft), transparent 70%);\n  pointer-events: none;\n}\n\n.stat-label {\n  color: var(--muted);\n  font-size: 0.78rem;\n  display: flex;\n  align-items: center;\n  gap: 6px;\n}\n\n.stat-value {\n  font-size: 1.55rem;\n  font-weight: 800;\n  letter-spacing: -0.01em;\n  margin-top: 4px;\n  direction: ltr;\n  text-align: right;\n}\n\n.stat-hint {\n  font-size: 0.74rem;\n  color: var(--muted-2);\n  margin-top: 2px;\n}\n\n/* --------------------------- controls ---------------------------- */\n\n.btn {\n  appearance: none;\n  border: 1px solid var(--border-strong);\n  background: rgba(255, 255, 255, 0.04);\n  color: var(--text);\n  padding: 9px 14px;\n  border-radius: 11px;\n  font-family: inherit;\n  font-size: 0.85rem;\n  font-weight: 600;\n  cursor: pointer;\n  display: inline-flex;\n  align-items: center;\n  gap: 7px;\n  transition: all 0.15s ease;\n  white-space: nowrap;\n}\n\n.btn:hover {\n  background: var(--accent-soft);\n  border-color: var(--accent);\n}\n\n.btn:disabled {\n  opacity: 0.5;\n  cursor: not-allowed;\n}\n\n.btn.primary {\n  background: linear-gradient(135deg, var(--accent), var(--accent-2));\n  border-color: transparent;\n  color: #fff;\n  box-shadow: 0 12px 24px -14px var(--accent);\n}\n\n.btn.primary:hover {\n  filter: brightness(1.08);\n}\n\n.btn.ghost {\n  background: transparent;\n  border-color: var(--border);\n  color: var(--muted);\n}\n\n.btn.danger {\n  border-color: rgba(239, 95, 107, 0.5);\n  color: #ff8b94;\n  background: rgba(239, 95, 107, 0.08);\n}\n\n.btn.danger:hover {\n  background: rgba(239, 95, 107, 0.18);\n}\n\n.btn.sm {\n  padding: 6px 10px;\n  font-size: 0.78rem;\n  border-radius: 9px;\n}\n\n.btn.icon {\n  padding: 7px 9px;\n}\n\ninput,\nselect,\ntextarea {\n  width: 100%;\n  font-family: inherit;\n  font-size: 0.87rem;\n  color: var(--text);\n  background: rgba(9, 13, 26, 0.55);\n  border: 1px solid var(--border);\n  border-radius: 10px;\n  padding: 9px 12px;\n  transition: border-color 0.15s ease, box-shadow 0.15s ease;\n}\n\n[data-theme="light"] input,\n[data-theme="light"] select,\n[data-theme="light"] textarea {\n  background: #fff;\n}\n\ninput:focus,\nselect:focus,\ntextarea:focus {\n  outline: none;\n  border-color: var(--accent);\n  box-shadow: 0 0 0 3px var(--accent-soft);\n}\n\ntextarea {\n  min-height: 88px;\n  resize: vertical;\n  font-family: var(--mono);\n  font-size: 0.8rem;\n  direction: ltr;\n  text-align: left;\n}\n\nlabel.field {\n  display: block;\n  margin-bottom: 12px;\n}\n\nlabel.field > span.lbl {\n  display: block;\n  font-size: 0.78rem;\n  color: var(--muted);\n  margin-bottom: 5px;\n  font-weight: 600;\n}\n\nlabel.field .hint {\n  font-size: 0.72rem;\n  color: var(--muted-2);\n  margin-top: 4px;\n}\n\n.row {\n  display: flex;\n  gap: 10px;\n  align-items: center;\n  flex-wrap: wrap;\n}\n\n.row.between {\n  justify-content: space-between;\n}\n\n.switch {\n  display: inline-flex;\n  align-items: center;\n  gap: 8px;\n  cursor: pointer;\n  user-select: none;\n}\n\n.switch input {\n  appearance: none;\n  width: 42px;\n  height: 24px;\n  border-radius: 999px;\n  background: rgba(120, 135, 175, 0.3);\n  position: relative;\n  cursor: pointer;\n  transition: background 0.18s ease;\n  border: none;\n  padding: 0;\n  flex: none;\n}\n\n.switch input::after {\n  content: "";\n  position: absolute;\n  top: 3px;\n  right: 3px;\n  width: 18px;\n  height: 18px;\n  border-radius: 50%;\n  background: #fff;\n  transition: transform 0.18s ease;\n}\n\n.switch input:checked {\n  background: linear-gradient(135deg, var(--accent), var(--accent-2));\n}\n\n.switch input:checked::after {\n  transform: translateX(-18px);\n}\n\n/* ---------------------------- tables ----------------------------- */\n\n.table-wrap {\n  overflow-x: auto;\n  border-radius: var(--radius-sm);\n  border: 1px solid var(--border);\n}\n\ntable {\n  width: 100%;\n  border-collapse: collapse;\n  font-size: 0.83rem;\n  min-width: 720px;\n}\n\nth,\ntd {\n  padding: 10px 12px;\n  text-align: right;\n  border-bottom: 1px solid var(--border);\n  white-space: nowrap;\n}\n\nth {\n  background: rgba(255, 255, 255, 0.03);\n  color: var(--muted);\n  font-weight: 600;\n  font-size: 0.75rem;\n  position: sticky;\n  top: 0;\n  backdrop-filter: blur(6px);\n  z-index: 1;\n}\n\ntbody tr:hover {\n  background: var(--accent-soft);\n}\n\ntbody tr:last-child td {\n  border-bottom: none;\n}\n\ntd.wrap {\n  white-space: normal;\n  min-width: 160px;\n}\n\n/* --------------------------- badges ------------------------------ */\n\n.badge {\n  display: inline-flex;\n  align-items: center;\n  gap: 5px;\n  padding: 3px 9px;\n  border-radius: 999px;\n  font-size: 0.72rem;\n  font-weight: 700;\n  border: 1px solid transparent;\n}\n\n.badge.active {\n  background: rgba(47, 191, 135, 0.12);\n  color: #4ad9a1;\n  border-color: rgba(47, 191, 135, 0.3);\n}\n\n.badge.disabled,\n.badge.depleted {\n  background: rgba(240, 180, 41, 0.12);\n  color: #ffce5c;\n  border-color: rgba(240, 180, 41, 0.3);\n}\n\n.badge.expired {\n  background: rgba(239, 95, 107, 0.12);\n  color: #ff8b94;\n  border-color: rgba(239, 95, 107, 0.3);\n}\n\n.badge.online {\n  background: rgba(53, 182, 216, 0.14);\n  color: #57d2f0;\n  border-color: rgba(53, 182, 216, 0.32);\n}\n\n.badge.proto {\n  background: var(--accent-soft);\n  color: var(--accent);\n  border-color: var(--border-strong);\n  text-transform: uppercase;\n  font-size: 0.68rem;\n  letter-spacing: 0.04em;\n}\n\n/* ---------------------------- progress --------------------------- */\n\n.bar {\n  height: 7px;\n  border-radius: 999px;\n  background: rgba(120, 135, 175, 0.22);\n  overflow: hidden;\n  min-width: 70px;\n}\n\n.bar > i {\n  display: block;\n  height: 100%;\n  border-radius: 999px;\n  background: linear-gradient(90deg, var(--accent), var(--accent-2));\n}\n\n.bar.warn > i {\n  background: linear-gradient(90deg, #f0b429, #ef5f6b);\n}\n\n/* ----------------------------- modal ----------------------------- */\n\n.overlay {\n  position: fixed;\n  inset: 0;\n  background: rgba(4, 7, 15, 0.72);\n  backdrop-filter: blur(4px);\n  display: grid;\n  place-items: center;\n  padding: 20px;\n  z-index: 60;\n  animation: fade 0.15s ease;\n}\n\n.modal {\n  width: min(760px, 100%);\n  max-height: 88vh;\n  overflow: auto;\n  background: var(--panel-solid);\n  border: 1px solid var(--border-strong);\n  border-radius: 18px;\n  padding: 20px;\n  box-shadow: 0 30px 80px -30px rgba(0, 0, 0, 0.9);\n  animation: pop 0.16s ease;\n}\n\n.modal.wide {\n  width: min(980px, 100%);\n}\n\n.modal-head {\n  display: flex;\n  align-items: center;\n  justify-content: space-between;\n  gap: 10px;\n  margin-bottom: 14px;\n}\n\n.modal-foot {\n  display: flex;\n  justify-content: flex-start;\n  gap: 8px;\n  margin-top: 18px;\n  padding-top: 14px;\n  border-top: 1px solid var(--border);\n  flex-wrap: wrap;\n}\n\n@keyframes fade {\n  from {\n    opacity: 0;\n  }\n}\n\n@keyframes pop {\n  from {\n    opacity: 0;\n    transform: translateY(8px) scale(0.99);\n  }\n}\n\n/* ----------------------------- toasts ---------------------------- */\n\n.toasts {\n  position: fixed;\n  bottom: 18px;\n  left: 18px;\n  display: flex;\n  flex-direction: column;\n  gap: 8px;\n  z-index: 90;\n}\n\n.toast {\n  padding: 10px 14px;\n  border-radius: 12px;\n  background: var(--panel-solid);\n  border: 1px solid var(--border-strong);\n  box-shadow: var(--shadow);\n  font-size: 0.82rem;\n  min-width: 220px;\n  animation: pop 0.18s ease;\n}\n\n.toast.success {\n  border-color: rgba(47, 191, 135, 0.5);\n  color: #63e2b0;\n}\n\n.toast.error {\n  border-color: rgba(239, 95, 107, 0.5);\n  color: #ff98a0;\n}\n\n/* ------------------------- login / setup ------------------------- */\n\n.auth-wrap {\n  min-height: 100vh;\n  display: grid;\n  place-items: center;\n  padding: 24px;\n}\n\n.auth-card {\n  width: min(420px, 100%);\n  background: var(--panel-solid);\n  border: 1px solid var(--border-strong);\n  border-radius: 20px;\n  padding: 28px;\n  box-shadow: 0 40px 90px -40px rgba(0, 0, 0, 0.9);\n}\n\n.auth-card .brand-logo {\n  width: 52px;\n  height: 52px;\n  border-radius: 16px;\n  margin-bottom: 14px;\n  font-size: 1.1rem;\n}\n\n/* ------------------------- misc helpers -------------------------- */\n\n.chip-row {\n  display: flex;\n  flex-wrap: wrap;\n  gap: 6px;\n}\n\n.chip {\n  padding: 4px 10px;\n  border-radius: 999px;\n  background: rgba(255, 255, 255, 0.05);\n  border: 1px solid var(--border);\n  font-size: 0.74rem;\n  color: var(--muted);\n  cursor: pointer;\n  transition: all 0.15s ease;\n  font-family: var(--mono);\n}\n\n.chip:hover {\n  border-color: var(--accent);\n  color: var(--text);\n}\n\n.kv {\n  display: grid;\n  grid-template-columns: 130px 1fr;\n  gap: 8px 12px;\n  font-size: 0.82rem;\n}\n\n.kv dt {\n  color: var(--muted);\n}\n\n.kv dd {\n  margin: 0;\n  word-break: break-all;\n}\n\n.copy-field {\n  display: flex;\n  gap: 6px;\n  align-items: stretch;\n}\n\n.copy-field input {\n  font-family: var(--mono);\n  font-size: 0.76rem;\n  direction: ltr;\n  text-align: left;\n  background: rgba(0, 0, 0, 0.25);\n}\n\n.split {\n  display: grid;\n  grid-template-columns: 1fr 260px;\n  gap: 16px;\n}\n\n.empty {\n  text-align: center;\n  padding: 34px 12px;\n  color: var(--muted);\n}\n\n.empty .big {\n  font-size: 2rem;\n  margin-bottom: 6px;\n  opacity: 0.7;\n}\n\n.tag-dot {\n  width: 8px;\n  height: 8px;\n  border-radius: 50%;\n  display: inline-block;\n}\n\n.muted {\n  color: var(--muted);\n}\n\n.tiny {\n  font-size: 0.74rem;\n}\n\n.center {\n  text-align: center;\n}\n\n.spacer {\n  flex: 1;\n}\n\n.pagination {\n  display: flex;\n  align-items: center;\n  gap: 8px;\n  justify-content: center;\n  margin-top: 14px;\n  flex-wrap: wrap;\n}\n\n.qr-box {\n  background: #fff;\n  padding: 10px;\n  border-radius: 14px;\n  display: inline-grid;\n  place-items: center;\n  line-height: 0;\n}\n\n.qr-box svg {\n  width: 168px;\n  height: 168px;\n}\n\n.chart {\n  display: flex;\n  align-items: flex-end;\n  gap: 6px;\n  height: 130px;\n  padding-top: 8px;\n}\n\n.chart .bar-col {\n  flex: 1;\n  display: flex;\n  flex-direction: column;\n  justify-content: flex-end;\n  align-items: center;\n  gap: 6px;\n  height: 100%;\n  min-width: 0;\n}\n\n.chart .bar-col i {\n  display: block;\n  width: 100%;\n  border-radius: 6px 6px 2px 2px;\n  background: linear-gradient(180deg, var(--accent), rgba(109, 140, 255, 0.25));\n  min-height: 3px;\n  transition: height 0.3s ease;\n}\n\n.chart .bar-col span {\n  font-size: 0.62rem;\n  color: var(--muted-2);\n  white-space: nowrap;\n}\n\n.danger-zone {\n  border-color: rgba(239, 95, 107, 0.4) !important;\n}\n\n.loading {\n  display: grid;\n  place-items: center;\n  padding: 60px;\n  color: var(--muted);\n}\n\n.spinner {\n  width: 26px;\n  height: 26px;\n  border-radius: 50%;\n  border: 3px solid var(--border);\n  border-top-color: var(--accent);\n  animation: spin 0.8s linear infinite;\n}\n\n@keyframes spin {\n  to {\n    transform: rotate(360deg);\n  }\n}\n\n.help-list li {\n  margin-bottom: 8px;\n  color: var(--muted);\n}\n\n.help-list code {\n  background: rgba(255, 255, 255, 0.06);\n  padding: 1px 6px;\n  border-radius: 6px;\n  color: var(--text);\n}\n\ndetails.acc {\n  border: 1px solid var(--border);\n  border-radius: 12px;\n  padding: 10px 14px;\n  margin-bottom: 8px;\n  background: rgba(255, 255, 255, 0.02);\n}\n\ndetails.acc > summary {\n  cursor: pointer;\n  font-weight: 600;\n  font-size: 0.86rem;\n}\n\ndetails.acc[open] > summary {\n  margin-bottom: 8px;\n}\n\n/* --------------------------- responsive -------------------------- */\n\n@media (max-width: 1100px) {\n  .grid.cols-4 {\n    grid-template-columns: repeat(2, minmax(0, 1fr));\n  }\n  .grid.cols-3 {\n    grid-template-columns: repeat(2, minmax(0, 1fr));\n  }\n  .split {\n    grid-template-columns: 1fr;\n  }\n}\n\n@media (max-width: 820px) {\n  .app-shell {\n    grid-template-columns: 1fr;\n  }\n  .sidebar {\n    position: static;\n    height: auto;\n    flex-direction: row;\n    overflow-x: auto;\n    padding: 10px;\n    border-left: none;\n    border-bottom: 1px solid var(--border);\n    align-items: center;\n  }\n  .sidebar .brand,\n  .sidebar-footer {\n    display: none;\n  }\n  .nav-item {\n    white-space: nowrap;\n    padding: 8px 12px;\n  }\n  .main {\n    padding: 16px 14px 50px;\n  }\n  .grid.cols-2,\n  .grid.cols-3,\n  .grid.cols-4 {\n    grid-template-columns: 1fr;\n  }\n  .kv {\n    grid-template-columns: 100px 1fr;\n  }\n}\n', "/assets/users.js": `/* =====================================================================
   Users view: list, filters, bulk actions, create/edit modal, details.
   ===================================================================== */

import {
  api,
  state,
  qs,
  qsa,
  h,
  on,
  escapeHtml,
  fmtBytes,
  fmtDate,
  fmtRelative,
  fmtNumber,
  usageBar,
  statusBadge,
  modal,
  confirmDialog,
  toast,
  copy,
  setBusy,
  debounce,
  toDatetimeLocal,
  fromDatetimeLocal,
  emptyState,
  chart,
  bindCopyButtons,
} from './core.js';

const filters = {
  page: 1,
  perPage: 20,
  search: '',
  status: 'all',
  sort: 'id',
};

let selected = new Set();
let cache = { users: [], total: 0, pages: 1 };

const STATUS_TABS = [
  { id: 'all', label: '\u0647\u0645\u0647' },
  { id: 'active', label: '\u0641\u0639\u0627\u0644' },
  { id: 'online', label: '\u0622\u0646\u0644\u0627\u06CC\u0646' },
  { id: 'disabled', label: '\u063A\u06CC\u0631\u0641\u0639\u0627\u0644' },
  { id: 'expired', label: '\u0645\u0646\u0642\u0636\u06CC' },
  { id: 'depleted', label: '\u062D\u062C\u0645 \u062A\u0645\u0627\u0645' },
];

const SORTS = [
  { id: 'id', label: '\u062C\u062F\u06CC\u062F\u062A\u0631\u06CC\u0646' },
  { id: 'created_asc', label: '\u0642\u062F\u06CC\u0645\u06CC\u200C\u062A\u0631\u06CC\u0646' },
  { id: 'used', label: '\u067E\u0631\u0645\u0635\u0631\u0641\u200C\u062A\u0631\u06CC\u0646' },
  { id: 'name', label: '\u0646\u0627\u0645 (\u0627\u0644\u0641\u0628\u0627)' },
  { id: 'expiry', label: '\u0646\u0632\u062F\u06CC\u06A9\u200C\u062A\u0631\u06CC\u0646 \u0627\u0646\u0642\u0636\u0627' },
  { id: 'last_seen', label: '\u0622\u062E\u0631\u06CC\u0646 \u0627\u062A\u0635\u0627\u0644' },
];

export async function render(view) {
  view.innerHTML = \`
    <div class="topbar">
      <div class="topbar-title">
        <h1>\u06A9\u0627\u0631\u0628\u0631\u0627\u0646</h1>
        <span class="sub">\u0645\u062F\u06CC\u0631\u06CC\u062A \u06A9\u0627\u0631\u0628\u0631\u0627\u0646\u060C \u062D\u062C\u0645\u060C \u0627\u0646\u0642\u0636\u0627 \u0648 \u06A9\u0627\u0646\u0641\u06CC\u06AF\u200C\u0647\u0627</span>
      </div>
      <div class="topbar-actions">
        <button class="btn" id="export-users">\u{1F4E4} \u062E\u0631\u0648\u062C\u06CC JSON</button>
        <button class="btn primary" data-new-user>+ \u06A9\u0627\u0631\u0628\u0631 \u062C\u062F\u06CC\u062F</button>
      </div>
    </div>

    <div class="card">
      <div class="row between" style="margin-bottom:12px">
        <div class="chip-row" id="status-tabs">
          \${STATUS_TABS.map(
            (t) => \`<button class="chip \${filters.status === t.id ? 'active' : ''}" data-status="\${t.id}"
              style="\${filters.status === t.id ? 'border-color:var(--accent);color:var(--text)' : ''}">\${t.label}</button>\`,
          ).join('')}
        </div>
        <div class="row">
          <input id="search-input" placeholder="\u062C\u0633\u062A\u062C\u0648\u06CC \u0646\u0627\u0645\u060C UUID\u060C IP\u2026" style="width:220px"
            value="\${escapeHtml(filters.search)}">
          <select id="sort-select" style="width:150px">
            \${SORTS.map((s) => \`<option value="\${s.id}" \${filters.sort === s.id ? 'selected' : ''}>\${s.label}</option>\`).join('')}
          </select>
        </div>
      </div>

      <div id="bulk-bar" class="row" style="display:none;margin-bottom:10px;padding:8px 10px;border:1px dashed var(--border-strong);border-radius:10px">
        <span class="tiny" id="bulk-count"></span>
        <button class="btn sm" data-bulk="enable">\u0641\u0639\u0627\u0644\u200C\u0633\u0627\u0632\u06CC</button>
        <button class="btn sm" data-bulk="disable">\u063A\u06CC\u0631\u0641\u0639\u0627\u0644\u200C\u0633\u0627\u0632\u06CC</button>
        <button class="btn sm" data-bulk="reset">\u0631\u06CC\u0633\u062A \u0645\u0635\u0631\u0641</button>
        <button class="btn sm" data-bulk="extend">\u062A\u0645\u062F\u06CC\u062F \u06F3\u06F0 \u0631\u0648\u0632</button>
        <button class="btn sm" data-bulk="quota">\u062A\u0639\u06CC\u06CC\u0646 \u062D\u062C\u0645</button>
        <button class="btn sm danger" data-bulk="delete">\u062D\u0630\u0641</button>
      </div>

      <div id="users-table"></div>
      <div class="pagination" id="pagination"></div>
    </div>
  \`;

  qs('[data-new-user]', view).addEventListener('click', () => openUserModal());
  qs('#export-users', view).addEventListener('click', exportUsers);

  const reload = () => load(view);
  qs('#search-input', view).addEventListener(
    'input',
    debounce((e) => {
      filters.search = e.target.value.trim();
      filters.page = 1;
      reload();
    }, 300),
  );
  qs('#sort-select', view).addEventListener('change', (e) => {
    filters.sort = e.target.value;
    reload();
  });
  on(qs('#status-tabs', view), '[data-status]', 'click', (e, btn) => {
    filters.status = btn.dataset.status;
    filters.page = 1;
    qsa('[data-status]', view).forEach((b) => (b.style.borderColor = ''));
    btn.style.borderColor = 'var(--accent)';
    reload();
  });
  on(qs('#bulk-bar', view), '[data-bulk]', 'click', (e, btn) => bulkAction(btn.dataset.bulk, view));

  await load(view);
}

async function load(view) {
  const table = qs('#users-table', view);
  if (!table) return;
  table.innerHTML = '<div class="loading"><div class="spinner"></div></div>';
  const params = new URLSearchParams({
    page: String(filters.page),
    perPage: String(filters.perPage),
    search: filters.search,
    status: filters.status,
    sort: filters.sort,
  });
  const data = await api(\`/api/users?\${params}\`);
  cache = data;
  renderTable(view);
}

function renderTable(view) {
  const table = qs('#users-table', view);
  const users = cache.users || [];

  if (!users.length) {
    table.innerHTML = emptyState('\u{1F464}', '\u06A9\u0627\u0631\u0628\u0631\u06CC \u067E\u06CC\u062F\u0627 \u0646\u0634\u062F', '\u0627\u0648\u0644\u06CC\u0646 \u06A9\u0627\u0631\u0628\u0631 \u0631\u0627 \u0628\u0633\u0627\u0632\u06CC\u062F \u06CC\u0627 \u0641\u06CC\u0644\u062A\u0631\u0647\u0627 \u0631\u0627 \u062A\u063A\u06CC\u06CC\u0631 \u062F\u0647\u06CC\u062F');
    qs('#pagination', view).innerHTML = '';
    updateBulkBar(view);
    return;
  }

  table.innerHTML = \`
    <div class="table-wrap">
      <table>
        <thead>
          <tr>
            <th style="width:28px"><input type="checkbox" id="select-all" style="width:16px;height:16px"></th>
            <th>\u06A9\u0627\u0631\u0628\u0631</th>
            <th>\u0648\u0636\u0639\u06CC\u062A</th>
            <th>\u067E\u0631\u0648\u062A\u06A9\u0644</th>
            <th>\u0645\u0635\u0631\u0641</th>
            <th>\u0627\u0646\u0642\u0636\u0627</th>
            <th>\u0622\u062E\u0631\u06CC\u0646 \u0627\u062A\u0635\u0627\u0644</th>
            <th style="width:170px">\u0639\u0645\u0644\u06CC\u0627\u062A</th>
          </tr>
        </thead>
        <tbody>
          \${users
            .map((u) => {
              const online = u.last_seen_at && Date.now() / 1000 - u.last_seen_at < 300;
              return \`<tr data-row="\${u.id}">
                <td><input type="checkbox" class="row-check" data-id="\${u.id}"
                  \${selected.has(u.id) ? 'checked' : ''} style="width:16px;height:16px"></td>
                <td class="wrap">
                  <div style="font-weight:700">\${escapeHtml(u.name)}</div>
                  <div class="tiny muted mono">\${escapeHtml(u.uuid.slice(0, 18))}\u2026</div>
                </td>
                <td>\${statusBadge(u.status, online)}</td>
                <td>\${(u.protocols || []).map((p) => \`<span class="badge proto">\${p}</span>\`).join(' ')}</td>
                <td>\${usageBar(u.used_bytes, u.quota_bytes)}</td>
                <td class="tiny">\${u.expires_at ? \`\${fmtDate(u.expires_at, { withTime: false })}<br>
                  <span class="muted">\${u.days_left} \u0631\u0648\u0632 \u0645\u0627\u0646\u062F\u0647</span>\` : '<span class="muted">\u0646\u0627\u0645\u062D\u062F\u0648\u062F</span>'}</td>
                <td class="tiny">\${u.last_seen_at ? fmtRelative(u.last_seen_at) : '\u2014'}
                  \${u.last_ip ? \`<br><span class="mono muted">\${escapeHtml(u.last_ip)}</span>\` : ''}</td>
                <td>
                  <button class="btn sm" data-action="links" data-id="\${u.id}" title="\u06A9\u0627\u0646\u0641\u06CC\u06AF\u200C\u0647\u0627">\u{1F4CB}</button>
                  <button class="btn sm" data-action="edit" data-id="\${u.id}" title="\u0648\u06CC\u0631\u0627\u06CC\u0634">\u270F\uFE0F</button>
                  <button class="btn sm" data-action="toggle" data-id="\${u.id}" title="\u0641\u0639\u0627\u0644/\u063A\u06CC\u0631\u0641\u0639\u0627\u0644">\${
                    u.enabled ? '\u23F8' : '\u25B6\uFE0F'
                  }</button>
                  <button class="btn sm danger" data-action="delete" data-id="\${u.id}" title="\u062D\u0630\u0641">\u{1F5D1}</button>
                </td>
              </tr>\`;
            })
            .join('')}
        </tbody>
      </table>
    </div>\`;

  qs('#select-all', table)?.addEventListener('change', (e) => {
    qsa('.row-check', table).forEach((cb) => {
      cb.checked = e.target.checked;
      if (e.target.checked) selected.add(Number(cb.dataset.id));
      else selected.delete(Number(cb.dataset.id));
    });
    updateBulkBar(view);
  });
  on(table, '.row-check', 'change', (e, cb) => {
    if (cb.checked) selected.add(Number(cb.dataset.id));
    else selected.delete(Number(cb.dataset.id));
    updateBulkBar(view);
  });
  on(table, '[data-action]', 'click', (e, btn) => {
    const id = Number(btn.dataset.id);
    const action = btn.dataset.action;
    if (action === 'links') openUserDetail(id);
    if (action === 'edit') openUserModal(id);
    if (action === 'toggle') toggleUser(id, view);
    if (action === 'delete') removeUser(id, view);
  });
  on(table, '[data-row]', 'dblclick', (e, row) => openUserDetail(Number(row.dataset.row)));

  renderPagination(view);
  updateBulkBar(view);
}

function renderPagination(view) {
  const box = qs('#pagination', view);
  const pages = cache.pages || 1;
  if (pages <= 1) {
    box.innerHTML = \`<span class="tiny muted">\${fmtNumber(cache.total)} \u06A9\u0627\u0631\u0628\u0631</span>\`;
    return;
  }
  box.innerHTML = \`
    <button class="btn sm" \${filters.page <= 1 ? 'disabled' : ''} data-page="\${filters.page - 1}">\u0642\u0628\u0644\u06CC</button>
    <span class="tiny muted">\u0635\u0641\u062D\u0647 \${fmtNumber(filters.page)} \u0627\u0632 \${fmtNumber(pages)} \u2014 \${fmtNumber(cache.total)} \u06A9\u0627\u0631\u0628\u0631</span>
    <button class="btn sm" \${filters.page >= pages ? 'disabled' : ''} data-page="\${filters.page + 1}">\u0628\u0639\u062F\u06CC</button>\`;
  on(box, '[data-page]', 'click', (e, btn) => {
    filters.page = Number(btn.dataset.page);
    load(view);
  });
}

function updateBulkBar(view) {
  const bar = qs('#bulk-bar', view);
  if (!bar) return;
  if (selected.size) {
    bar.style.display = 'flex';
    qs('#bulk-count', bar).textContent = \`\${fmtNumber(selected.size)} \u06A9\u0627\u0631\u0628\u0631 \u0627\u0646\u062A\u062E\u0627\u0628 \u0634\u062F\u0647\`;
  } else {
    bar.style.display = 'none';
  }
}

/* ---------------------------- actions -------------------------------- */

async function toggleUser(id, view) {
  const user = cache.users.find((u) => u.id === id);
  if (!user) return;
  await api(\`/api/users/\${id}\`, { method: 'PATCH', body: { enabled: !user.enabled } });
  toast(user.enabled ? '\u06A9\u0627\u0631\u0628\u0631 \u063A\u06CC\u0631\u0641\u0639\u0627\u0644 \u0634\u062F' : '\u06A9\u0627\u0631\u0628\u0631 \u0641\u0639\u0627\u0644 \u0634\u062F', 'success');
  load(view);
}

async function removeUser(id, view) {
  const user = cache.users.find((u) => u.id === id);
  if (!(await confirmDialog(\`\u06A9\u0627\u0631\u0628\u0631 \xAB\${user?.name || id}\xBB \u0648 \u062A\u0645\u0627\u0645 \u0633\u0648\u0627\u0628\u0642\u0634 \u062D\u0630\u0641 \u0634\u0648\u062F\u061F\`))) return;
  await api(\`/api/users/\${id}\`, { method: 'DELETE' });
  selected.delete(id);
  toast('\u06A9\u0627\u0631\u0628\u0631 \u062D\u0630\u0641 \u0634\u062F', 'success');
  load(view);
}

async function bulkAction(action, view) {
  const ids = Array.from(selected);
  if (!ids.length) return;
  const body = { action, ids };
  if (action === 'delete') {
    if (!(await confirmDialog(\`\${ids.length} \u06A9\u0627\u0631\u0628\u0631 \u062D\u0630\u0641 \u0634\u0648\u0646\u062F\u061F\`))) return;
  }
  if (action === 'extend') {
    const days = prompt('\u0686\u0646\u062F \u0631\u0648\u0632 \u062A\u0645\u062F\u06CC\u062F \u0634\u0648\u062F\u061F', '30');
    if (!days) return;
    body.days = Number(days);
  }
  if (action === 'quota') {
    const quota = prompt('\u062D\u062C\u0645 \u062C\u062F\u06CC\u062F \u0628\u0631\u0627\u06CC \u0647\u0631 \u06A9\u0627\u0631\u0628\u0631 (\u0645\u062B\u0644\u0627\u064B 50GB \u06CC\u0627 0 \u0628\u0631\u0627\u06CC \u0646\u0627\u0645\u062D\u062F\u0648\u062F):', '50GB');
    if (quota === null) return;
    body.quota = quota;
  }
  const res = await api('/api/users/bulk', { method: 'POST', body });
  toast(\`\${fmtNumber(res.affected)} \u06A9\u0627\u0631\u0628\u0631 \u0628\u0631\u0648\u0632\u0631\u0633\u0627\u0646\u06CC \u0634\u062F\`, 'success');
  selected.clear();
  load(view);
}

async function exportUsers() {
  const data = await api('/api/users?perPage=200&page=1');
  const blob = new Blob([JSON.stringify(data.users, null, 2)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = \`users-\${new Date().toISOString().slice(0, 10)}.json\`;
  a.click();
  URL.revokeObjectURL(a.href);
}

/* ------------------------- create / edit ----------------------------- */

export async function openUserModal(id = null) {
  let user = null;
  if (id) {
    const data = await api(\`/api/users/\${id}\`);
    user = data.user;
  }
  const settings = state.settings || {};
  const protocols = user?.protocols || ['vless', 'trojan', 'ss'];

  const body = \`
    <form id="user-form" class="grid" style="gap:0">
      <div class="grid cols-2" style="gap:12px">
        <label class="field"><span class="lbl">\u0646\u0627\u0645 \u06A9\u0627\u0631\u0628\u0631 *</span>
          <input name="name" required maxlength="60" value="\${escapeHtml(user?.name || '')}"
            placeholder="\u0645\u062B\u0644\u0627\u064B \u0639\u0644\u06CC \u0631\u0636\u0627\u06CC\u06CC"></label>
        <label class="field"><span class="lbl">\u067E\u0631\u0648\u062A\u06A9\u0644\u200C\u0647\u0627</span>
          <div class="chip-row" style="padding-top:4px">
            \${['vless', 'trojan', 'ss']
              .map(
                (p) => \`<label class="switch"><input type="checkbox" name="proto_\${p}" \${
                  protocols.includes(p) ? 'checked' : ''
                }><span class="tiny">\${p.toUpperCase()}</span></label>\`,
              )
              .join('')}
          </div>
        </label>
        <label class="field"><span class="lbl">\u062D\u062C\u0645 \u0645\u062C\u0627\u0632 (GB\u060C \u06F0 = \u0646\u0627\u0645\u062D\u062F\u0648\u062F)</span>
          <input name="quota_gb" type="number" min="0" step="0.5"
            value="\${user ? (user.quota_bytes / 1024 ** 3).toFixed(2) : settings.default_quota_gb || 0}"></label>
        <label class="field"><span class="lbl">\u062A\u0627\u0631\u06CC\u062E \u0627\u0646\u0642\u0636\u0627 (\u062E\u0627\u0644\u06CC = \u0646\u0627\u0645\u062D\u062F\u0648\u062F)</span>
          <input name="expires_at" type="datetime-local" value="\${user?.expires_at ? toDatetimeLocal(user.expires_at) : ''}"></label>
        <label class="field"><span class="lbl">\u062D\u062F\u0627\u06A9\u062B\u0631 \u0627\u062A\u0635\u0627\u0644 \u0647\u0645\u0632\u0645\u0627\u0646 (\u06F0 = \u0646\u0627\u0645\u062D\u062F\u0648\u062F)</span>
          <input name="max_conns" type="number" min="0" value="\${user?.max_conns ?? settings.default_max_conns ?? 0}"></label>
        <label class="field"><span class="lbl">\u0648\u0636\u0639\u06CC\u062A</span>
          <label class="switch" style="padding-top:6px">
            <input type="checkbox" name="enabled" \${user ? (user.enabled ? 'checked' : '') : 'checked'}>
            <span class="tiny">\u062D\u0633\u0627\u0628 \u0641\u0639\u0627\u0644 \u0628\u0627\u0634\u062F</span></label></label>
        <label class="field" style="grid-column:1/-1"><span class="lbl">\u06CC\u0627\u062F\u062F\u0627\u0634\u062A</span>
          <input name="note" maxlength="500" value="\${escapeHtml(user?.note || '')}" placeholder="\u0627\u062E\u062A\u06CC\u0627\u0631\u06CC"></label>
      </div>
      \${
        user
          ? \`<details class="acc" style="margin-top:6px"><summary>\u0634\u0646\u0627\u0633\u0647\u200C\u0647\u0627 \u0648 \u0631\u0645\u0632\u0647\u0627</summary>
              <label class="field"><span class="lbl">UUID</span>
                <input name="uuid" value="\${escapeHtml(user.uuid)}" class="mono"></label>
              <label class="field"><span class="lbl">\u0631\u0645\u0632 Trojan</span>
                <input name="trojan_password" value="\${escapeHtml(user.trojan_password)}" class="mono"></label>
              <label class="field"><span class="lbl">\u0631\u0645\u0632 Shadowsocks</span>
                <input name="ss_password" value="\${escapeHtml(user.ss_password)}" class="mono"></label>
            </details>\`
          : ''
      }
    </form>\`;

  const m = modal({
    title: id ? \`\u0648\u06CC\u0631\u0627\u06CC\u0634 \${user?.name || ''}\` : '\u06A9\u0627\u0631\u0628\u0631 \u062C\u062F\u06CC\u062F',
    body,
    footer: \`<button class="btn ghost" data-close>\u0627\u0646\u0635\u0631\u0627\u0641</button>
      <button class="btn primary" data-save>\${id ? '\u0630\u062E\u06CC\u0631\u0647 \u062A\u063A\u06CC\u06CC\u0631\u0627\u062A' : '\u0633\u0627\u062E\u062A \u06A9\u0627\u0631\u0628\u0631'}</button>\`,
  });

  qs('[data-save]', m.overlay).addEventListener('click', async (e) => {
    const form = qs('#user-form', m.overlay);
    if (!form.reportValidity()) return;
    const fd = new FormData(form);
    const payload = {
      name: fd.get('name'),
      protocols: ['vless', 'trojan', 'ss'].filter((p) => fd.get(\`proto_\${p}\`)),
      quota_gb: Number(fd.get('quota_gb')) || 0,
      max_conns: Number(fd.get('max_conns')) || 0,
      enabled: fd.get('enabled') === 'on',
      note: fd.get('note') || '',
      expires_at: fromDatetimeLocal(fd.get('expires_at')),
    };
    if (fd.get('uuid')) payload.uuid = fd.get('uuid');
    if (fd.get('trojan_password')) payload.trojan_password = fd.get('trojan_password');
    if (fd.get('ss_password')) payload.ss_password = fd.get('ss_password');

    const btn = e.currentTarget;
    setBusy(btn, true);
    try {
      if (id) {
        await api(\`/api/users/\${id}\`, { method: 'PATCH', body: payload });
        toast('\u06A9\u0627\u0631\u0628\u0631 \u0628\u0631\u0648\u0632\u0631\u0633\u0627\u0646\u06CC \u0634\u062F', 'success');
      } else {
        const res = await api('/api/users', { method: 'POST', body: payload });
        toast('\u06A9\u0627\u0631\u0628\u0631 \u0633\u0627\u062E\u062A\u0647 \u0634\u062F', 'success');
        m.close();
        openUserDetail(res.user.id).catch(() => {});
        const view = qs('#view');
        if (view && location.hash.includes('users')) load(view);
        return;
      }
      m.close();
      const view = qs('#view');
      if (view) load(view);
    } catch (err) {
      toast(err.message, 'error');
    } finally {
      setBusy(btn, false);
    }
  });
}

/* ---------------------------- details -------------------------------- */

export async function openUserDetail(id) {
  const { user, series } = await api(\`/api/users/\${id}\`);
  const logs = await api(\`/api/users/\${id}/logs?page=1\`).catch(() => ({ logs: [] }));
  const links = user.links || {};
  const endpoint = user.endpoint || {};
  const subLinks = user.sub_links || {};

  const linkBlock = (label, value) =>
    value
      ? \`<label class="field"><span class="lbl">\${label}</span>
          \${\`<div class="copy-field">
            <input id="lnk-\${label.replace(/\\s/g, '')}" readonly value="\${escapeHtml(value)}" class="mono">
            <button class="btn sm" data-copy="lnk-\${label.replace(/\\s/g, '')}">\u06A9\u067E\u06CC</button>
          </div>\`}</label>\`
      : '';

  const ss = links.ss;
  const body = \`
    <div class="row between" style="margin-bottom:12px">
      <div>
        <h2 style="margin:0">\${escapeHtml(user.name)}</h2>
        <div class="tiny muted">\${statusBadge(user.enabled ? user.status : 'disabled')}
          \${user.expires_at ? \` \xB7 \u0627\u0646\u0642\u0636\u0627: \${fmtDate(user.expires_at, { withTime: false })}\` : ' \xB7 \u0628\u062F\u0648\u0646 \u0627\u0646\u0642\u0636\u0627'}</div>
      </div>
      <div class="qr-box"><img alt="QR" src="/qr/\${user.sub_token}/vless" style="width:130px;height:130px">
      </div>
    </div>

    <div class="grid cols-3" style="gap:10px;margin-bottom:14px">
      <div class="card stat" style="padding:12px"><div class="stat-label">\u0645\u0635\u0631\u0641</div>
        <div class="stat-value" style="font-size:1.1rem">\${fmtBytes(user.used_bytes)}</div>
        <div class="stat-hint">\u0627\u0632 \${user.labels.quota}</div></div>
      <div class="card stat" style="padding:12px"><div class="stat-label">\u0622\u062E\u0631\u06CC\u0646 \u0627\u062A\u0635\u0627\u0644</div>
        <div class="stat-value" style="font-size:1.1rem">\${user.last_seen_at ? fmtRelative(user.last_seen_at) : '\u2014'}</div>
        <div class="stat-hint mono">\${escapeHtml(user.last_ip || '')}</div></div>
      <div class="card stat" style="padding:12px"><div class="stat-label">\u062A\u0639\u062F\u0627\u062F \u0627\u062A\u0635\u0627\u0644</div>
        <div class="stat-value" style="font-size:1.1rem">\${fmtNumber(user.total_conns)}</div>
        <div class="stat-hint">\u06A9\u0644 \u0627\u062A\u0635\u0627\u0644\u200C\u0647\u0627</div></div>
    </div>

    \${chart(series || [])}

    <h3 style="margin-top:16px">\u06A9\u0627\u0646\u0641\u06CC\u06AF\u200C\u0647\u0627</h3>
    \${linkBlock('VLESS', links.vless)}
    \${linkBlock('Trojan', links.trojan)}
    \${
      ss
        ? \`<div class="card" style="margin-top:8px;padding:12px">
            <div class="row between"><b class="tiny">Shadowsocks (\${escapeHtml(ss.method)})</b>
              <button class="btn sm" data-copy-value="\${escapeHtml(ss.uri)}">\u06A9\u067E\u06CC URI</button></div>
            <dl class="kv" style="margin-top:8px">
              <dt>\u0633\u0631\u0648\u0631</dt><dd class="mono">\${escapeHtml(ss.server)}</dd>
              <dt>\u067E\u0648\u0631\u062A</dt><dd class="mono">\${ss.port}</dd>
              <dt>\u0631\u0645\u0632</dt><dd class="mono">\${escapeHtml(ss.password)}</dd>
              <dt>\u0645\u0633\u06CC\u0631 WS</dt><dd class="mono">\${escapeHtml(ss.path)}</dd>
              <dt>Host/SNI</dt><dd class="mono">\${escapeHtml(ss.host)}</dd>
            </dl>
            <p class="tiny muted">\u0628\u0631\u0627\u06CC Shadowsocks \u0627\u0632 \u067E\u0631\u0648\u0641\u0627\u06CC\u0644 Clash \u06CC\u0627 sing-box \u0627\u0633\u062A\u0641\u0627\u062F\u0647 \u06A9\u0646\u06CC\u062F\u061B URI \u0633\u0627\u062F\u0647 \u062A\u0631\u0646\u0633\u067E\u0648\u0631\u062A WS \u0631\u0627 \u067E\u0634\u062A\u06CC\u0628\u0627\u0646\u06CC \u0646\u0645\u06CC\u200C\u06A9\u0646\u062F.</p>
          </div>\`
        : ''
    }

    <h3 style="margin-top:18px">\u0644\u06CC\u0646\u06A9 \u0627\u0634\u062A\u0631\u0627\u06A9 (Subscription)</h3>
    <div class="grid cols-2" style="gap:8px">
      \${linkBlock('Base64', subLinks.base64)}
      \${linkBlock('Clash', subLinks.clash)}
      \${linkBlock('sing-box', subLinks.singbox)}
      \${linkBlock('V2Ray JSON', subLinks.v2ray)}
    </div>

    <h3 style="margin-top:18px">\u0634\u0646\u0627\u0633\u0647\u200C\u0647\u0627</h3>
    <div class="grid cols-2" style="gap:8px">
      \${linkBlock('UUID', user.uuid)}
      \${linkBlock('\u0631\u0645\u0632 Trojan', user.trojan_password)}
    </div>

    <h3 style="margin-top:18px">\u0622\u062E\u0631\u06CC\u0646 \u0627\u062A\u0635\u0627\u0644\u200C\u0647\u0627</h3>
    \${
      (logs.logs || []).length
        ? \`<div class="table-wrap"><table style="min-width:0"><thead><tr>
            <th>\u0632\u0645\u0627\u0646</th><th>\u067E\u0631\u0648\u062A\u06A9\u0644</th><th>\u0645\u0642\u0635\u062F</th><th>\u062D\u062C\u0645</th><th>\u0645\u062F\u062A</th></tr></thead>
            <tbody>\${(logs.logs || [])
              .slice(0, 8)
              .map(
                (l) => \`<tr>
                  <td class="tiny">\${fmtDate(l.started_at)}</td>
                  <td><span class="badge proto">\${escapeHtml(l.proto || '')}</span></td>
                  <td class="mono tiny">\${escapeHtml(l.host || '')}:\${l.port || ''}</td>
                  <td class="tiny">\u2191\${fmtBytes(l.up_bytes)} \u2193\${fmtBytes(l.down_bytes)}</td>
                  <td class="tiny">\${l.duration || 0}s</td>
                </tr>\`,
              )
              .join('')}</tbody></table></div>\`
        : '<p class="tiny muted">\u0627\u062A\u0635\u0627\u0644\u06CC \u062B\u0628\u062A \u0646\u0634\u062F\u0647 \u0627\u0633\u062A.</p>'
    }
  \`;

  const m = modal({
    title: '\u062C\u0632\u0626\u06CC\u0627\u062A \u06A9\u0627\u0631\u0628\u0631',
    body,
    wide: true,
    footer: \`<button class="btn ghost" data-close>\u0628\u0633\u062A\u0646</button>
      <button class="btn" data-rotate>\u{1F504} \u062A\u0648\u06A9\u0646 \u062C\u062F\u06CC\u062F</button>
      <button class="btn" data-reset>\u0631\u06CC\u0633\u062A \u0645\u0635\u0631\u0641</button>
      <button class="btn" data-edit>\u0648\u06CC\u0631\u0627\u06CC\u0634</button>
      <button class="btn primary" data-copy-sub>\u06A9\u067E\u06CC \u0644\u06CC\u0646\u06A9 \u0627\u0634\u062A\u0631\u0627\u06A9</button>\`,
  });

  bindCopyButtons(m.overlay);
  on(m.overlay, '[data-copy-value]', 'click', (e, btn) => copy(btn.dataset.copyValue));
  qs('[data-edit]', m.overlay).addEventListener('click', () => {
    m.close();
    openUserModal(id);
  });
  qs('[data-reset]', m.overlay).addEventListener('click', async () => {
    if (!(await confirmDialog('\u0645\u0635\u0631\u0641 \u0627\u06CC\u0646 \u06A9\u0627\u0631\u0628\u0631 \u0635\u0641\u0631 \u0634\u0648\u062F\u061F'))) return;
    await api(\`/api/users/\${id}/reset\`, { method: 'POST' });
    toast('\u0645\u0635\u0631\u0641 \u0631\u06CC\u0633\u062A \u0634\u062F', 'success');
    m.close();
    const view = qs('#view');
    if (view && location.hash.includes('users')) load(view);
  });
  qs('[data-copy-sub]', m.overlay).addEventListener('click', () => copy(subLinks.base64 || ''));
  qs('[data-rotate]', m.overlay).addEventListener('click', async () => {
    if (!(await confirmDialog('\u062A\u0648\u06A9\u0646 \u0627\u0634\u062A\u0631\u0627\u06A9 \u0639\u0648\u0636 \u0634\u0648\u062F\u061F \u0644\u06CC\u0646\u06A9\u200C\u0647\u0627\u06CC \u0642\u0628\u0644\u06CC \u0627\u0632 \u06A9\u0627\u0631 \u0645\u06CC\u200C\u0627\u0641\u062A\u0646\u062F.'))) return;
    const res = await api(\`/api/users/\${id}/token\`, { method: 'POST' });
    toast('\u062A\u0648\u06A9\u0646 \u062C\u062F\u06CC\u062F \u0633\u0627\u062E\u062A\u0647 \u0634\u062F', 'success');
    m.close();
    openUserDetail(id).catch((e) => toast(e.message, 'error'));
    void res;
  });
  return m;
}
`, "/index.html": `<!doctype html>
<html lang="fa" dir="rtl" data-theme="dark">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <meta name="color-scheme" content="dark light" />
    <title>\u0633\u0631\u0648\u06CC\u0633 \u0627\u0645\u0646 \u0627\u062A\u0635\u0627\u0644</title>
    <meta name="description" content="\u067E\u0646\u0644 \u0648 \u0633\u0631\u0648\u0631 \u06A9\u0627\u0646\u0641\u06CC\u06AF\u200C\u0647\u0627\u06CC \u0627\u0645\u0646 \u0631\u0648\u06CC Cloudflare Workers" />
    <link rel="stylesheet" href="/assets/style.css" />
    <link
      rel="icon"
      href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 64 64'%3E%3Crect width='64' height='64' rx='16' fill='%236d8cff'/%3E%3Cpath d='M20 34l8 8 16-18' stroke='white' stroke-width='6' fill='none' stroke-linecap='round' stroke-linejoin='round'/%3E%3C/svg%3E"
    />
    <style>
      .hero {
        max-width: 980px;
        margin: 0 auto;
        padding: 70px 22px 30px;
        text-align: center;
      }
      .hero h1 {
        font-size: clamp(1.8rem, 4vw, 2.7rem);
        margin-bottom: 14px;
        background: linear-gradient(135deg, #fff, #9db1ff);
        -webkit-background-clip: text;
        background-clip: text;
        color: transparent;
      }
      [data-theme="light"] .hero h1 {
        background: linear-gradient(135deg, #1b2a5e, #6d8cff);
        -webkit-background-clip: text;
        background-clip: text;
      }
      .hero p.lead {
        color: var(--muted);
        max-width: 620px;
        margin: 0 auto 26px;
        font-size: 1rem;
      }
      .features {
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(230px, 1fr));
        gap: 14px;
        max-width: 980px;
        margin: 30px auto 60px;
        padding: 0 22px;
      }
      .feature {
        background: var(--card);
        border: 1px solid var(--border);
        border-radius: 16px;
        padding: 18px;
      }
      .feature .ico {
        font-size: 1.4rem;
        margin-bottom: 8px;
      }
      .feature b {
        display: block;
        margin-bottom: 6px;
      }
      .feature span {
        color: var(--muted);
        font-size: 0.8rem;
      }
      .status-pill {
        display: inline-flex;
        align-items: center;
        gap: 8px;
        padding: 6px 14px;
        border-radius: 999px;
        border: 1px solid var(--border-strong);
        background: var(--accent-soft);
        font-size: 0.78rem;
        margin-bottom: 18px;
      }
      .dot {
        width: 8px;
        height: 8px;
        border-radius: 50%;
        background: #2fbf87;
        box-shadow: 0 0 0 4px rgba(47, 191, 135, 0.16);
      }
      .cta {
        display: flex;
        gap: 10px;
        justify-content: center;
        flex-wrap: wrap;
      }
      footer {
        text-align: center;
        color: var(--muted-2);
        font-size: 0.75rem;
        padding: 20px;
        border-top: 1px solid var(--border);
        max-width: 980px;
        margin: 0 auto;
      }
    </style>
  </head>
  <body>
    <section class="hero">
      <div class="status-pill"><span class="dot"></span><span id="status-text">\u062F\u0631 \u062D\u0627\u0644 \u0628\u0631\u0631\u0633\u06CC \u0648\u0636\u0639\u06CC\u062A\u2026</span></div>
      <h1 id="hero-title">\u0627\u062A\u0635\u0627\u0644 \u0627\u0645\u0646\u060C \u0633\u0631\u06CC\u0639 \u0648 \u0628\u062F\u0648\u0646 \u0633\u0631\u0648\u0631</h1>
      <p class="lead" id="hero-desc">
        \u06A9\u0627\u0646\u0641\u06CC\u06AF\u200C\u0647\u0627\u06CC VLESS\u060C Trojan \u0648 Shadowsocks \u0631\u0648\u06CC \u0634\u0628\u06A9\u0647 Cloudflare \u2014 \u0628\u0627 \u067E\u0646\u0644 \u0645\u062F\u06CC\u0631\u06CC\u062A \u06A9\u0627\u0645\u0644\u060C
        \u0645\u062D\u062F\u0648\u062F\u06CC\u062A \u062D\u062C\u0645\u060C \u062A\u0627\u0631\u06CC\u062E \u0627\u0646\u0642\u0636\u0627 \u0648 \u0644\u06CC\u0646\u06A9 \u0627\u0634\u062A\u0631\u0627\u06A9 \u062E\u0648\u062F\u06A9\u0627\u0631.
      </p>
      <div class="cta">
        <a class="btn primary" href="/panel">\u0648\u0631\u0648\u062F \u0628\u0647 \u067E\u0646\u0644 \u0645\u062F\u06CC\u0631\u06CC\u062A</a>
        <a class="btn" href="/health" target="_blank" rel="noopener">\u0648\u0636\u0639\u06CC\u062A \u0633\u0631\u0648\u06CC\u0633</a>
      </div>
    </section>

    <div class="features">
      <div class="feature">
        <div class="ico">\u26A1</div>
        <b>\u0628\u062F\u0648\u0646 \u0646\u06CC\u0627\u0632 \u0628\u0647 \u0633\u0631\u0648\u0631</b>
        <span>\u0631\u0648\u06CC Cloudflare Workers \u0627\u062C\u0631\u0627 \u0645\u06CC\u200C\u0634\u0648\u062F\u061B \u0646\u0635\u0628\u060C \u0646\u06AF\u0647\u062F\u0627\u0631\u06CC \u0648 \u0622\u06CC\u200C\u067E\u06CC \u0633\u0631\u0648\u0631 \u0644\u0627\u0632\u0645 \u0646\u06CC\u0633\u062A.</span>
      </div>
      <div class="feature">
        <div class="ico">\u{1F9E9}</div>
        <b>\u0633\u0647 \u067E\u0631\u0648\u062A\u06A9\u0644 \u062F\u0631 \u06CC\u06A9 \u062F\u0627\u0645\u0646\u0647</b>
        <span>VLESS\u060C Trojan \u0648 Shadowsocks \u0647\u0645\u06AF\u06CC \u0631\u0648\u06CC \u06CC\u06A9 \u0645\u0633\u06CC\u0631 WebSocket \u0628\u0627 \u062A\u0634\u062E\u06CC\u0635 \u062E\u0648\u062F\u06A9\u0627\u0631.</span>
      </div>
      <div class="feature">
        <div class="ico">\u{1F4CA}</div>
        <b>\u0645\u062F\u06CC\u0631\u06CC\u062A \u06A9\u0627\u0645\u0644 \u06A9\u0627\u0631\u0628\u0631\u0627\u0646</b>
        <span>\u062D\u062C\u0645\u060C \u0627\u0646\u0642\u0636\u0627\u060C \u0627\u062A\u0635\u0627\u0644 \u0647\u0645\u0632\u0645\u0627\u0646\u060C \u0634\u0645\u0627\u0631\u0634 \u062A\u0631\u0627\u0641\u06CC\u06A9 \u0648 \u0644\u0627\u06AF \u0627\u062A\u0635\u0627\u0644\u200C\u0647\u0627.</span>
      </div>
      <div class="feature">
        <div class="ico">\u{1F517}</div>
        <b>\u0644\u06CC\u0646\u06A9 \u0627\u0634\u062A\u0631\u0627\u06A9 \u0647\u0648\u0634\u0645\u0646\u062F</b>
        <span>Base64\u060C Clash \u0648 sing-box \u0628\u0627 \u0647\u062F\u0631\u0647\u0627\u06CC \u0627\u0633\u062A\u0627\u0646\u062F\u0627\u0631\u062F Subscription-Userinfo.</span>
      </div>
    </div>

    <footer>
      <span id="foot-note">Powered by Cloudflare Workers \xB7 D1 \xB7 KV</span>
    </footer>

    <script>
      (async () => {
        try {
          const res = await fetch('/api/public/info');
          const data = await res.json();
          if (data.ok) {
            document.title = data.title || document.title;
            if (data.title) document.getElementById('hero-title').textContent = data.title;
            if (data.description) document.getElementById('hero-desc').textContent = data.description;
            document.getElementById('status-text').textContent = data.maintenance
              ? '\u0633\u0631\u0648\u06CC\u0633 \u062F\u0631 \u062D\u0627\u0644 \u062A\u0639\u0645\u06CC\u0631\u0627\u062A \u0627\u0633\u062A'
              : \`\u0633\u0631\u0648\u06CC\u0633 \u0641\u0639\u0627\u0644 \u0627\u0633\u062A \xB7 \${data.users ?? 0} \u06A9\u0627\u0631\u0628\u0631\`;
            if (data.landing_message) {
              const p = document.createElement('p');
              p.className = 'lead';
              p.textContent = data.landing_message;
              document.querySelector('.hero').insertBefore(p, document.querySelector('.cta'));
            }
            if (data.maintenance) {
              document.querySelector('.dot').style.background = '#f0b429';
            }
          }
        } catch (e) {
          document.getElementById('status-text').textContent = '\u0627\u062A\u0635\u0627\u0644 \u0628\u0647 \u0633\u0631\u0648\u06CC\u0633 \u0628\u0631\u0642\u0631\u0627\u0631 \u0646\u0634\u062F';
        }
      })();
    <\/script>
  </body>
</html>
`, "/panel.html": `<!doctype html>
<html lang="fa" dir="rtl" data-theme="dark">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <meta name="robots" content="noindex, nofollow" />
    <meta name="color-scheme" content="dark light" />
    <title>\u067E\u0646\u0644 \u0645\u062F\u06CC\u0631\u06CC\u062A VPN</title>
    <link rel="stylesheet" href="/assets/style.css" />
    <link
      rel="icon"
      href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 64 64'%3E%3Crect width='64' height='64' rx='16' fill='%236d8cff'/%3E%3Cpath d='M20 34l8 8 16-18' stroke='white' stroke-width='6' fill='none' stroke-linecap='round' stroke-linejoin='round'/%3E%3C/svg%3E"
    />
  </head>
  <body>
    <div id="app">
      <div class="loading" style="min-height: 100vh">
        <div class="spinner"></div>
      </div>
    </div>
    <button
      class="btn icon ghost"
      id="theme-toggle"
      title="\u062A\u063A\u06CC\u06CC\u0631 \u062A\u0645"
      style="position: fixed; top: 14px; left: 14px; z-index: 50"
    >
      \u{1F319}
    </button>
    <script type="module" src="/assets/app.js"><\/script>
  </body>
</html>
`, "/robots.txt": "User-agent: *\nDisallow: /panel\nDisallow: /api/\nDisallow: /sub/\nDisallow: /qr/\n" };

// src/lib/static.js
var MIME = {
  html: "text/html; charset=utf-8",
  js: "text/javascript; charset=utf-8",
  mjs: "text/javascript; charset=utf-8",
  css: "text/css; charset=utf-8",
  json: "application/json; charset=utf-8",
  txt: "text/plain; charset=utf-8",
  svg: "image/svg+xml",
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  gif: "image/gif",
  webp: "image/webp",
  ico: "image/x-icon",
  woff2: "font/woff2",
  map: "application/json; charset=utf-8"
};
function mimeFor(path) {
  const dot = path.lastIndexOf(".");
  if (dot === -1) return "application/octet-stream";
  return MIME[path.slice(dot + 1).toLowerCase()] || "application/octet-stream";
}
__name(mimeFor, "mimeFor");
function normalize(path) {
  let p = String(path || "/");
  const q = p.indexOf("?");
  if (q !== -1) p = p.slice(0, q);
  const h = p.indexOf("#");
  if (h !== -1) p = p.slice(0, h);
  if (!p.startsWith("/")) p = `/${p}`;
  if (p === "/" || p === "") return "/index.html";
  return p;
}
__name(normalize, "normalize");
function serveEmbedded(pathname, { fallback = "index.html" } = {}) {
  if (!EMBEDDED_ASSETS) return null;
  let key = normalize(pathname);
  let body = EMBEDDED_ASSETS[key];
  if (body === void 0) {
    const fb = `/${String(fallback || "index.html").replace(/^\/+/, "")}`;
    key = fb;
    body = EMBEDDED_ASSETS[fb];
  }
  if (body === void 0) return null;
  const headers = {
    "content-type": mimeFor(key),
    "cache-control": key.endsWith(".html") ? "no-cache" : "public, max-age=600",
    "x-content-type-options": "nosniff"
  };
  return new Response(body, { headers });
}
__name(serveEmbedded, "serveEmbedded");
function hasEmbeddedAssets() {
  return Boolean(EMBEDDED_ASSETS);
}
__name(hasEmbeddedAssets, "hasEmbeddedAssets");

// src/lib/diag.js
async function probe(name, fn) {
  const started = Date.now();
  try {
    const detail = await fn();
    return { name, ok: true, ms: Date.now() - started, detail };
  } catch (err) {
    return {
      name,
      ok: false,
      ms: Date.now() - started,
      detail: `${err?.name || "Error"}: ${err?.message || String(err)}`
    };
  }
}
__name(probe, "probe");
async function runDiagnostics({ env, assetsBinding, connectFn }) {
  const checks = [];
  checks.push({
    name: "runtime",
    ok: true,
    detail: {
      userAgent: typeof navigator !== "undefined" ? "Cloudflare-Workers" : "workerd",
      sockets: typeof connectFn === "function" ? "available" : "MISSING (compatibility date too old?)",
      cryptoSubtle: Boolean(globalThis.crypto?.subtle)
    }
  });
  checks.push(await probe("env.DB binding", async () => {
    if (!hasDatabase(env)) throw new Error('binding "DB" is missing \u2014 add a D1 database named exactly DB');
    return { present: true, hasBatch: typeof env.DB.batch === "function" };
  }));
  checks.push(await probe("assets", async () => ({
    assetsBinding: Boolean(assetsBinding),
    embeddedInWorker: hasEmbeddedAssets()
  })));
  checks.push(await probe("raw query (SELECT 1)", async () => {
    const row = await env.DB.prepare("SELECT 1 AS ok").first();
    return row;
  }));
  checks.push(await probe("ensureSchema", async () => {
    await ensureSchema(env);
    return "schema ready";
  }));
  checks.push(await probe("tables", async () => {
    const { results } = await env.DB.prepare(
      "SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' AND name NOT LIKE '_cf_%' ORDER BY name"
    ).all();
    return (results || []).map((r) => r.name);
  }));
  checks.push(await probe("settings", async () => {
    const settings = await getSettings(env);
    return { keys: Object.keys(settings || {}).length, ws_path: settings?.ws_path };
  }));
  checks.push(await probe("admin accounts", async () => ({ count: await countAdmins(env) })));
  return {
    ok: checks.every((c) => c.ok),
    version: "1.0.0",
    now: Math.floor(Date.now() / 1e3),
    checks
  };
}
__name(runDiagnostics, "runDiagnostics");

// src/ui/crash.js
function escapeHtml2(value) {
  return String(value ?? "").replace(/[&<>"']/g, (ch) => {
    switch (ch) {
      case "&":
        return "&amp;";
      case "<":
        return "&lt;";
      case ">":
        return "&gt;";
      case '"':
        return "&quot;";
      default:
        return "&#39;";
    }
  });
}
__name(escapeHtml2, "escapeHtml");
function shortStack(error, limit = 6) {
  const stack = String(error?.stack || "");
  if (!stack) return "";
  return stack.split("\n").slice(1, limit + 1).map((line) => line.trim()).filter(Boolean).join("\n");
}
__name(shortStack, "shortStack");
var HINTS = [
  "\u0627\u06AF\u0631 \u062A\u0627\u0632\u0647 \u062F\u06CC\u067E\u0644\u0648\u06CC \u06A9\u0631\u062F\u0647\u200C\u0627\u06CC\u062F \u0648 \u0647\u0646\u0648\u0632 \u0627\u062F\u0645\u06CC\u0646 \u0646\u0633\u0627\u062E\u062A\u0647\u200C\u0627\u06CC\u062F: \u0627\u06CC\u0646 \u0635\u0641\u062D\u0647 \u062E\u0648\u062F\u0634 \u0645\u0634\u06A9\u0644 \u0648\u0627\u0642\u0639\u06CC \u0631\u0627 \u067E\u0627\u06CC\u06CC\u0646 \u0646\u0634\u0627\u0646 \u0645\u06CC\u200C\u062F\u0647\u062F \u2014 \u0647\u0645\u0627\u0646 \u0645\u062A\u0646 \u0631\u0627 \u0628\u0631\u0627\u06CC \u067E\u0634\u062A\u06CC\u0628\u0627\u0646\u06CC \u0628\u0641\u0631\u0633\u062A\u06CC\u062F.",
  "\u0645\u0647\u0645\u200C\u062A\u0631\u06CC\u0646 \u062D\u062F\u0633: binding \u062F\u06CC\u062A\u0627\u0628\u06CC\u0633 \u062F\u0631\u0633\u062A \u0646\u06CC\u0633\u062A. \u062F\u0631 \u062F\u0627\u0634\u0628\u0648\u0631\u062F Cloudflare \u2192 Workers & Pages \u2192 Worker \u0634\u0645\u0627 \u2192 Settings \u2192 Bindings \u0628\u0627\u06CC\u062F \u06CC\u06A9 D1 \u0628\u0627 \u0646\u0627\u0645 \u0645\u062A\u063A\u06CC\u0631 \u062F\u0642\u06CC\u0642\u0627\u064B DB \u0648\u062C\u0648\u062F \u062F\u0627\u0634\u062A\u0647 \u0628\u0627\u0634\u062F.",
  "\u062D\u062F\u0633 \u062F\u0648\u0645: \u0646\u0633\u062E\u0647\u200C\u06CC \u06A9\u062F \u0642\u062F\u06CC\u0645\u06CC \u0627\u0633\u062A. \u062F\u0648\u0628\u0627\u0631\u0647 \u062F\u06CC\u067E\u0644\u0648\u06CC \u06A9\u0646\u06CC\u062F (npm run deploy \u06CC\u0627 \u062F\u06A9\u0645\u0647 Deploy) \u062A\u0627 \u0622\u062E\u0631\u06CC\u0646 \u0646\u0633\u062E\u0647 \u0631\u0648\u06CC Worker \u0628\u0646\u0634\u06CC\u0646\u062F.",
  "\u062D\u062F\u0633 \u0633\u0648\u0645: \u062F\u06CC\u062A\u0627\u0628\u06CC\u0633 \u067E\u0627\u06A9/\u062D\u0630\u0641 \u0634\u062F\u0647 \u0627\u0633\u062A. \u06CC\u06A9 \u062F\u06CC\u062A\u0627\u0628\u06CC\u0633 D1 \u0628\u0627 \u0646\u0627\u0645 vpn_panel \u0628\u0633\u0627\u0632\u06CC\u062F \u0648 \u0628\u0647 Worker \u0648\u0635\u0644 \u06A9\u0646\u06CC\u062F\u061B \u062C\u062F\u0648\u0644\u200C\u0647\u0627 \u062E\u0648\u062F\u06A9\u0627\u0631 \u0633\u0627\u062E\u062A\u0647 \u0645\u06CC\u200C\u0634\u0648\u0646\u062F."
];
function crashPage({ error, path, database, assets, verbose = true }) {
  const message = String(error?.message || error || "unknown error");
  const name = String(error?.name || "Error");
  const stack = verbose ? shortStack(error) : "";
  const rows = [
    ["\u0645\u0633\u06CC\u0631 \u062F\u0631\u062E\u0648\u0627\u0633\u062A", path || "/"],
    ["\u0646\u0648\u0639 \u062E\u0637\u0627", name],
    ["\u067E\u06CC\u0627\u0645", message],
    ["\u0627\u062A\u0635\u0627\u0644 \u062F\u06CC\u062A\u0627\u0628\u06CC\u0633 (DB)", database ? "\u2705 \u0648\u0635\u0644 \u0627\u0633\u062A" : "\u274C \u0648\u0635\u0644 \u0646\u06CC\u0633\u062A"],
    ["\u0641\u0627\u06CC\u0644\u200C\u0647\u0627\u06CC \u0627\u0633\u062A\u0627\u062A\u06CC\u06A9 (ASSETS)", assets ? "\u2705 \u0647\u0633\u062A" : "\u2014 (\u0646\u0633\u062E\u0647\u200C\u06CC \u062A\u06A9\u200C\u0641\u0627\u06CC\u0644\u06CC)"]
  ];
  return `<!doctype html>
<html lang="fa" dir="rtl">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>\u062E\u0637\u0627\u06CC \u0627\u062C\u0631\u0627\u06CC Worker</title>
<style>
  :root{color-scheme:dark}
  *{box-sizing:border-box}
  body{margin:0;font-family:system-ui,-apple-system,"Segoe UI",Tahoma,sans-serif;background:#0b1020;color:#e6e9f5;line-height:1.9}
  .wrap{max-width:820px;margin:0 auto;padding:28px 20px 64px}
  .card{background:#131a2f;border:1px solid #24304f;border-radius:16px;padding:22px;margin-bottom:18px}
  h1{font-size:22px;margin:0 0 6px}
  .sub{color:#93a0c0;font-size:14px;margin:0}
  .badge{display:inline-block;background:#3a1220;color:#ff9db1;border:1px solid #6b2233;border-radius:999px;padding:2px 12px;font-size:13px;margin-bottom:14px}
  table{width:100%;border-collapse:collapse;font-size:14px}
  th,td{text-align:right;padding:8px 6px;border-bottom:1px solid #202b45;vertical-align:top}
  th{color:#93a0c0;font-weight:600;width:42%}
  code,pre{font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;direction:ltr;text-align:left}
  pre{background:#0a0f1e;border:1px solid #1e2a45;border-radius:10px;padding:12px;overflow:auto;font-size:12.5px;line-height:1.6}
  ol{padding-inline-start:20px;margin:8px 0 0}
  li{margin-bottom:8px;font-size:14.5px}
  a{color:#7aa2ff}
  .muted{color:#7c89a8;font-size:13px}
</style>
</head>
<body>
<div class="wrap">
  <div class="card">
    <div class="badge">Error 1101 \xB7 Worker threw exception</div>
    <h1>\u06CC\u06A9 \u062E\u0637\u0627\u06CC \u067E\u06CC\u0634\u200C\u0628\u06CC\u0646\u06CC\u200C\u0646\u0634\u062F\u0647 \u0631\u062E \u062F\u0627\u062F</h1>
    <p class="sub">\u0627\u06CC\u0646 \u0635\u0641\u062D\u0647 \u0631\u0627 \u062E\u0648\u062F\u0650 \u067E\u0646\u0644 \u0633\u0627\u062E\u062A\u0647 \u062A\u0627 \u0628\u0647\u200C\u062C\u0627\u06CC \u067E\u06CC\u0627\u0645 \u0645\u0628\u0647\u0645 \u06A9\u0644\u0648\u062F\u0641\u0644\u0631\u060C \u0639\u0644\u062A \u0648\u0627\u0642\u0639\u06CC \u0631\u0627 \u0628\u0628\u06CC\u0646\u06CC\u062F.</p>
  </div>

  <div class="card">
    <table>
      ${rows.map(([k, v]) => `<tr><th>${escapeHtml2(k)}</th><td><code>${escapeHtml2(v)}</code></td></tr>`).join("")}
    </table>
    ${stack ? `<p class="muted" style="margin:14px 0 6px">\u0645\u0633\u06CC\u0631 \u062E\u0637\u0627 (stack):</p><pre>${escapeHtml2(stack)}</pre>` : ""}
  </div>

  <div class="card">
    <h1 style="font-size:17px">\u0686\u0647 \u06A9\u0627\u0631 \u06A9\u0646\u0645\u061F</h1>
    <ol>${HINTS.map((h) => `<li>${escapeHtml2(h)}</li>`).join("")}</ol>
    <p class="muted">\u0628\u0631\u0627\u06CC \u0644\u0627\u06AF \u06A9\u0627\u0645\u0644: \u062F\u0627\u0634\u0628\u0648\u0631\u062F Cloudflare \u2192 Workers &amp; Pages \u2192 Worker \u0634\u0645\u0627 \u2192 <b>Logs</b> \u2192 Live\u060C \u0628\u0639\u062F \u0635\u0641\u062D\u0647 \u0631\u0627 \u0631\u0641\u0631\u0634 \u06A9\u0646\u06CC\u062F. \u06CC\u0627 \u062F\u0631 \u062A\u0631\u0645\u06CC\u0646\u0627\u0644: <code>npx wrangler tail</code></p>
  </div>
</div>
</body>
</html>`;
}
__name(crashPage, "crashPage");
var CRASH_HEADERS = {
  "content-type": "text/html; charset=utf-8",
  "cache-control": "no-store",
  "x-content-type-options": "nosniff",
  "x-robots-tag": "noindex"
};

// src/lib/jalali.js
var BREAKS = [-61, 9, 38, 199, 426, 686, 756, 818, 1111, 1181, 1210, 1635, 2060, 2097, 2192, 2262, 2324, 2394, 2456, 3178];
var div = /* @__PURE__ */ __name((a, b) => Math.trunc(a / b), "div");
var mod = /* @__PURE__ */ __name((a, b) => a - Math.trunc(a / b) * b, "mod");
function g2d(gy, gm, gd) {
  let d = div((gy + div(gm - 8, 6) + 100100) * 1461, 4) + div(153 * mod(gm + 9, 12) + 2, 5) + gd - 34840408;
  d = d - div(div(gy + 100100 + div(gm - 8, 6), 100) * 3, 4) + 752;
  return d;
}
__name(g2d, "g2d");
function d2g(jdn) {
  let j = 4 * jdn + 139361631;
  j += div(div(4 * jdn + 183187720, 146097) * 3, 4) * 4 - 3908;
  const i = div(mod(j, 1461), 4) * 5 + 308;
  const gd = div(mod(i, 153), 5) + 1;
  const gm = mod(div(i, 153), 12) + 1;
  const gy = div(j, 1461) - 100100 + div(8 - gm, 6);
  return { gy, gm, gd };
}
__name(d2g, "d2g");
function jalCal(jy) {
  const bl = BREAKS.length;
  const gy = jy + 621;
  let leapJ = -14;
  let jp = BREAKS[0];
  if (jy < jp || jy >= BREAKS[bl - 1]) throw new RangeError(`invalid Jalali year ${jy}`);
  let jump = 0;
  for (let i = 1; i < bl; i += 1) {
    const jm = BREAKS[i];
    jump = jm - jp;
    if (jy < jm) break;
    leapJ = leapJ + div(jump, 33) * 8 + div(mod(jump, 33), 4);
    jp = jm;
  }
  let n = jy - jp;
  leapJ = leapJ + div(n, 33) * 8 + div(mod(n, 33) + 3, 4);
  if (mod(jump, 33) === 4 && jump - n === 4) leapJ += 1;
  const leapG = div(gy, 4) - div((div(gy, 100) + 1) * 3, 4) - 150;
  const march = 20 + leapJ - leapG;
  let leap = 0;
  if (jump - n < 6) n = n - jump + div(jump + 4, 33) * 33;
  leap = mod(mod(n + 1, 33) - 1, 4);
  if (leap === -1) leap = 4;
  return { leap, gy, march };
}
__name(jalCal, "jalCal");
var JALALI_MONTHS = [
  "\u0641\u0631\u0648\u0631\u062F\u06CC\u0646",
  "\u0627\u0631\u062F\u06CC\u0628\u0647\u0634\u062A",
  "\u062E\u0631\u062F\u0627\u062F",
  "\u062A\u06CC\u0631",
  "\u0645\u0631\u062F\u0627\u062F",
  "\u0634\u0647\u0631\u06CC\u0648\u0631",
  "\u0645\u0647\u0631",
  "\u0622\u0628\u0627\u0646",
  "\u0622\u0630\u0631",
  "\u062F\u06CC",
  "\u0628\u0647\u0645\u0646",
  "\u0627\u0633\u0641\u0646\u062F"
];
function toJalali(gy, gm, gd) {
  const jdn = g2d(gy, gm, gd);
  const gregorianYear = d2g(jdn).gy;
  let jy = gregorianYear - 621;
  const r = jalCal(jy);
  const firstFarvardin = g2d(gregorianYear, 3, r.march);
  let k = jdn - firstFarvardin;
  if (k >= 0) {
    if (k <= 185) return { jy, jm: 1 + div(k, 31), jd: mod(k, 31) + 1 };
    k -= 186;
  } else {
    jy -= 1;
    k += 179;
    if (r.leap === 1) k += 1;
  }
  return { jy, jm: 7 + div(k, 30), jd: mod(k, 30) + 1 };
}
__name(toJalali, "toJalali");
function formatJalali(unixSeconds, whenEmpty = "\u0646\u0627\u0645\u062D\u062F\u0648\u062F") {
  if (!unixSeconds) return whenEmpty;
  const date = new Date(Number(unixSeconds) * 1e3);
  if (Number.isNaN(date.getTime())) return whenEmpty;
  try {
    const { jm, jd, jy } = toJalali(date.getUTCFullYear(), date.getUTCMonth() + 1, date.getUTCDate());
    return `${jd} ${JALALI_MONTHS[jm - 1]} ${jy}`;
  } catch {
    return date.toISOString().slice(0, 10);
  }
}
__name(formatJalali, "formatJalali");

// src/ui/account.js
function jalali(unixSeconds) {
  return formatJalali(unixSeconds, "\u0646\u0627\u0645\u062D\u062F\u0648\u062F");
}
__name(jalali, "jalali");
function renderAccountPage({ user, settings, url }) {
  const status = userStatus(user);
  const cfg = buildUserConfig(settings, user, url);
  const origin = url.origin;
  const quota = Number(user.quota_bytes) || 0;
  const used = Number(user.used_bytes) || 0;
  const percent = quota > 0 ? Math.min(100, Math.round(used / quota * 100)) : 0;
  const remaining = quota > 0 ? Math.max(0, quota - used) : -1;
  const endpoint = buildEndpoint(settings, url);
  const statusText = {
    active: ["\u0641\u0639\u0627\u0644", "#2fbf87"],
    disabled: ["\u063A\u06CC\u0631\u0641\u0639\u0627\u0644 \u2014 \u0628\u0627 \u067E\u0634\u062A\u06CC\u0628\u0627\u0646\u06CC \u062A\u0645\u0627\u0633 \u0628\u06AF\u06CC\u0631\u06CC\u062F", "#f0b429"],
    expired: ["\u0645\u0646\u0642\u0636\u06CC \u0634\u062F\u0647", "#ef5f6b"],
    depleted: ["\u062D\u062C\u0645 \u062A\u0645\u0627\u0645 \u0634\u062F\u0647", "#ef5f6b"]
  }[status] || ["\u0646\u0627\u0645\u0634\u062E\u0635", "#93a0c2"];
  const linkRow = /* @__PURE__ */ __name((label, value) => value ? `<div class="link-row">
           <div class="link-label">${label}</div>
           <code>${escapeHtml(value)}</code>
           <button class="copy" data-copy="${escapeHtml(value)}">\u06A9\u067E\u06CC</button>
         </div>` : "", "linkRow");
  return `<!doctype html>
<html lang="fa" dir="rtl"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex,nofollow"><title>\u062D\u0633\u0627\u0628 \u0645\u0646 \u2014 ${escapeHtml(settings.panel_title || "VPN")}</title>
<link rel="stylesheet" href="/assets/style.css">
<style>
  .page{max-width:860px;margin:0 auto;padding:26px 18px 60px}
  .head{display:flex;align-items:center;justify-content:space-between;gap:12px;margin-bottom:16px;flex-wrap:wrap}
  .pill{display:inline-flex;align-items:center;gap:7px;padding:5px 12px;border-radius:999px;font-size:.78rem;
    background:rgba(255,255,255,.05);border:1px solid var(--border)}
  .grid2{display:grid;grid-template-columns:1fr 240px;gap:16px}
  .link-row{display:flex;gap:8px;align-items:center;background:rgba(0,0,0,.25);border:1px solid var(--border);
    border-radius:10px;padding:8px 10px;margin-bottom:8px;flex-wrap:wrap}
  .link-label{font-size:.75rem;color:var(--muted);min-width:64px;font-weight:700}
  .link-row code{flex:1;font-size:.72rem;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;direction:ltr;text-align:left}
  .copy{border:1px solid var(--border-strong);background:transparent;color:var(--text);border-radius:8px;
    padding:4px 9px;font-size:.72rem;cursor:pointer;font-family:inherit}
  .copy:hover{background:var(--accent-soft)}
  .qr{background:#fff;padding:8px;border-radius:12px;line-height:0;display:inline-block;margin:4px 0}
  .qr img{width:150px;height:150px}
  .big{font-size:1.35rem;font-weight:800;direction:ltr;text-align:right}
  .bar{height:8px;border-radius:999px;background:rgba(120,135,175,.25);overflow:hidden;margin-top:8px}
  .bar i{display:block;height:100%;background:linear-gradient(90deg,var(--accent),var(--accent-2))}
  @media(max-width:720px){.grid2{grid-template-columns:1fr}}
</style></head>
<body><div class="page">
  <div class="head">
    <div>
      <h1 style="margin:0">${escapeHtml(user.name)}</h1>
      <div class="tiny muted">${escapeHtml(settings.panel_title || "")} \xB7 ${escapeHtml(endpoint.host)}</div>
    </div>
    <span class="pill" style="color:${statusText[1]}">\u25CF ${statusText[0]}</span>
  </div>

  <div class="grid2">
    <div class="card">
      <div class="card-head"><h2 style="margin:0">\u0645\u0635\u0631\u0641 \u0645\u0646</h2></div>
      <div class="big">${humanBytes(used)} <span class="tiny muted">\u0627\u0632 ${quota > 0 ? humanBytes(quota) : "\u0646\u0627\u0645\u062D\u062F\u0648\u062F"}</span></div>
      ${quota > 0 ? `<div class="bar"><i style="width:${percent}%"></i></div>` : ""}
      <dl class="kv" style="margin-top:12px">
        <dt>\u0628\u0627\u0642\u06CC\u0645\u0627\u0646\u062F\u0647</dt><dd>${remaining >= 0 ? humanBytes(remaining) : "\u0646\u0627\u0645\u062D\u062F\u0648\u062F"}</dd>
        <dt>\u062A\u0627\u0631\u06CC\u062E \u0627\u0646\u0642\u0636\u0627</dt><dd>${jalali(Number(user.expires_at) || 0)}</dd>
        <dt>\u0622\u062E\u0631\u06CC\u0646 \u0627\u062A\u0635\u0627\u0644</dt><dd>${user.last_seen_at ? jalali(Number(user.last_seen_at)) : "\u2014"}</dd>
      </dl>
    </div>

    <div class="card center">
      <div class="card-head" style="justify-content:center"><h2 style="margin:0">\u0627\u0633\u06A9\u0646 \u06A9\u0646\u06CC\u062F</h2></div>
      <div class="qr"><img alt="QR" src="/qr/${encodeURIComponent(user.sub_token)}/vless"></div>
      <div class="tiny muted">VLESS</div>
      <div class="qr" style="margin-top:10px"><img alt="QR" src="/qr/${encodeURIComponent(user.sub_token)}/sub"></div>
      <div class="tiny muted">\u0644\u06CC\u0646\u06A9 \u0627\u0634\u062A\u0631\u0627\u06A9</div>
    </div>
  </div>

  <div class="card" style="margin-top:16px">
    <div class="card-head"><h2 style="margin:0">\u06A9\u0627\u0646\u0641\u06CC\u06AF\u200C\u0647\u0627</h2>
      <span class="tiny muted">\u062F\u0631 \u06A9\u0644\u0627\u06CC\u0646\u062A Import \u06A9\u0646\u06CC\u062F</span></div>
    ${linkRow("VLESS", cfg.links.vless)}
    ${linkRow("Trojan", cfg.links.trojan)}
    ${linkRow("\u0627\u0634\u062A\u0631\u0627\u06A9", `${origin}/sub/${user.sub_token}`)}
    ${linkRow("Clash", `${origin}/sub/${user.sub_token}?target=clash`)}
    ${linkRow("sing-box", `${origin}/sub/${user.sub_token}?target=singbox`)}
    ${cfg.links.ss ? `<div class="tiny muted" style="margin-top:10px">
             Shadowsocks: ${escapeHtml(cfg.links.ss.method)} \xB7 \u0633\u0631\u0648\u0631 ${escapeHtml(cfg.links.ss.server)}:${cfg.links.ss.port}
             \xB7 \u0631\u0645\u0632 <code>${escapeHtml(cfg.links.ss.password)}</code> \xB7 \u0645\u0633\u06CC\u0631 <code>${escapeHtml(cfg.links.ss.path)}</code>
             (\u0628\u0627 \u067E\u0644\u0627\u06AF\u06CC\u0646 v2ray-plugin)
           </div>` : ""}
  </div>

  <p class="tiny muted center" style="margin-top:18px">
    \u0627\u06CC\u0646 \u0635\u0641\u062D\u0647 \u062E\u0635\u0648\u0635\u06CC \u0627\u0633\u062A\u061B \u0644\u0637\u0641\u0627\u064B \u0644\u06CC\u0646\u06A9 \u0622\u0646 \u0631\u0627 \u0628\u0627 \u06A9\u0633\u06CC \u0628\u0647 \u0627\u0634\u062A\u0631\u0627\u06A9 \u0646\u06AF\u0630\u0627\u0631\u06CC\u062F.
    \u0628\u0631\u0648\u0632\u0631\u0633\u0627\u0646\u06CC: ${jalali(nowSec())}
  </p>
</div>
<script>
  document.querySelectorAll('.copy').forEach(function (btn) {
    btn.addEventListener('click', function () {
      var text = btn.getAttribute('data-copy');
      if (navigator.clipboard) navigator.clipboard.writeText(text);
      btn.textContent = '\u06A9\u067E\u06CC \u0634\u062F';
      setTimeout(function () { btn.textContent = '\u06A9\u067E\u06CC'; }, 1500);
    });
  });
<\/script>
</body></html>`;
}
__name(renderAccountPage, "renderAccountPage");

// src/index.js
var VERSION = "1.0.0";
var BUILD_ID = "2026-12-01 15:05Z";
var HTML_HEADERS = {
  "content-type": "text/html; charset=utf-8",
  "x-content-type-options": "nosniff",
  "x-frame-options": "SAMEORIGIN",
  "referrer-policy": "same-origin",
  "permissions-policy": "geolocation=(), microphone=(), camera=()",
  "strict-transport-security": "max-age=31536000; includeSubDomains",
  "content-security-policy": "default-src 'self'; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; script-src 'self' 'unsafe-inline'; connect-src 'self'; frame-ancestors 'self'; base-uri 'self'; form-action 'self'"
};
async function serveAsset(env, request, { fallback = "index.html" } = {}) {
  const hasBinding = Boolean(env.ASSETS) && typeof env.ASSETS.fetch === "function";
  try {
    return await serveAssetFrom(env, request, { fallback, hasBinding });
  } catch (err) {
    console.error("asset layer failed", err?.message || err);
    const embedded = serveEmbedded(new URL(request.url).pathname, { fallback });
    if (embedded) return embedded;
    return new Response(setupPage({ reason: "assets" }), { headers: HTML_HEADERS });
  }
}
__name(serveAsset, "serveAsset");
async function serveAssetFrom(env, request, { fallback, hasBinding }) {
  if (!hasBinding) {
    const embedded = serveEmbedded(new URL(request.url).pathname, { fallback });
    if (embedded) return embedded;
    return new Response(setupPage({ reason: "assets" }), { headers: HTML_HEADERS });
  }
  const response = await env.ASSETS.fetch(request);
  if (response.status === 404) {
    const url = new URL(request.url);
    url.pathname = fallback.startsWith("/") ? fallback : `/${fallback}`;
    return env.ASSETS.fetch(new Request(url.toString(), request));
  }
  return response;
}
__name(serveAssetFrom, "serveAssetFrom");
var index_default = {
  /**
   * Nothing may escape this handler: an escaping exception is what Cloudflare
   * turns into the opaque `Error 1101 — Worker threw exception`. Instead we log
   * it and render a page that names the real failure.
   */
  async fetch(request, env, ctx) {
    let path = "/";
    try {
      path = new URL(request.url).pathname;
      return await handleRequest(request, env, ctx);
    } catch (err) {
      console.error(`unhandled error on ${path}`, err?.stack || err?.message || err);
      const verbose = await countAdmins(env).then((n) => n === 0).catch(() => true);
      return new Response(
        crashPage({
          error: err,
          path,
          database: hasDatabase(env),
          assets: Boolean(env?.ASSETS),
          verbose
        }),
        { status: 500, headers: CRASH_HEADERS }
      );
    }
  },
  /** Cron trigger: keeps the database tidy and resets monthly quotas. */
  async scheduled(event, env, ctx) {
    ctx.waitUntil(
      (async () => {
        try {
          await ensureSchema(env);
          await cleanup(env);
          const reset = await monthlyReset(env);
          if (reset.reset) console.log("monthly traffic reset done");
        } catch (err) {
          console.error("scheduled task failed", err?.message);
        }
      })()
    );
  }
};
async function handleRequest(request, env, ctx) {
  const url = new URL(request.url);
  const path = url.pathname;
  if (path === "/health" || path === "/api/health") {
    return json({
      ok: true,
      version: VERSION,
      build: BUILD_ID,
      database: hasDatabase(env),
      now: Math.floor(Date.now() / 1e3)
    });
  }
  if (path === "/__diag") {
    return handleDiag(env, url);
  }
  if (path === "/__boom") {
    if (!await diagAllowed(env, url)) return diagDenied();
    throw new Error("\u0627\u06CC\u0646 \u06CC\u06A9 \u062E\u0637\u0627\u06CC \u0622\u0632\u0645\u0627\u06CC\u0634\u06CC \u0627\u0633\u062A (/__boom) \u2014 \u067E\u0633 \u0635\u0641\u062D\u0647\u200C\u06CC \u062E\u0637\u0627 \u062F\u0631\u0633\u062A \u06A9\u0627\u0631 \u0645\u06CC\u200C\u06A9\u0646\u062F.");
  }
  if (!hasDatabase(env)) {
    if (path.startsWith("/api/")) return json({ ok: false, error: "database_not_configured" }, { status: 503 });
    return new Response(setupPage({ reason: "database" }), { status: 503, headers: HTML_HEADERS });
  }
  try {
    await ensureSchema(env);
  } catch (err) {
    console.error("schema bootstrap failed", err?.stack || err?.message);
    if (path.startsWith("/api/")) return json({ ok: false, error: "database_unavailable" }, { status: 503 });
    return new Response(setupPage({ reason: "error", message: String(err?.message || err) }), {
      status: 500,
      headers: HTML_HEADERS
    });
  }
  let settings;
  try {
    settings = await getSettings(env);
  } catch (err) {
    console.error("settings load failed", err?.message);
    settings = { ws_path: "/ws", protocols: "vless,trojan,ss" };
  }
  if (parseProxyPath(path, settings.ws_path)) {
    return handleProxyRequest({ request, env, ctx, settings, connectFn: connect, url });
  }
  if (path.startsWith("/api/")) {
    return handleApi(request, env, ctx, settings);
  }
  if (path.startsWith("/sub/")) {
    const token = path.slice(5).split("/")[0];
    if (!token) return new Response("not found", { status: 404 });
    return handleSubscription(request, env, { token, url });
  }
  if (path.startsWith("/s/")) {
    const token = path.slice(3).split("/")[0];
    const user = token ? await getUserBySubToken(env, token) : null;
    if (!user) {
      return new Response(notFoundPage(), { status: 404, headers: HTML_HEADERS });
    }
    const headers = new Headers(HTML_HEADERS);
    headers.set("cache-control", "no-store");
    headers.set("x-robots-tag", "noindex");
    return new Response(renderAccountPage({ user, settings, url }), { headers });
  }
  if (path.startsWith("/qr/")) {
    const res = await apiQr({ request, env, settings, params: {} });
    if (res instanceof Response) {
      const headers = new Headers(res.headers);
      headers.set("cache-control", "no-store");
      headers.set("x-robots-tag", "noindex");
      return new Response(res.body, { status: res.status, headers });
    }
    return res;
  }
  if (path === "/" || path === "") {
    const fresh = await isFreshInstall(env);
    if (fresh) return Response.redirect(`${url.origin}/panel`, 302);
    if (!Number(settings.landing_enabled)) {
      return Response.redirect(`${url.origin}/panel`, 302);
    }
    return serveAsset(env, request, { fallback: "index.html" });
  }
  if (path === "/panel" || path === "/panel/" || path === "/dashboard") {
    const req = new Request(`${url.origin}/panel.html`, request);
    const res = await serveAsset(env, req, { fallback: "panel.html" });
    const headers = new Headers(res.headers);
    headers.set("cache-control", "no-store");
    for (const [key, value] of Object.entries(HTML_HEADERS)) {
      if (!headers.has(key)) headers.set(key, value);
    }
    return new Response(res.body, { status: res.status, headers });
  }
  const asset = await serveAsset(env, request, { fallback: "index.html" });
  if (asset.status === 404) {
    return new Response(notFoundPage(), { status: 404, headers: HTML_HEADERS });
  }
  return asset;
}
__name(handleRequest, "handleRequest");
async function diagAllowed(env, url) {
  const expected = env?.DIAG_TOKEN;
  if (expected) return url.searchParams.get("token") === expected;
  return await countAdmins(env).catch(() => 0) === 0;
}
__name(diagAllowed, "diagAllowed");
function diagDenied() {
  return json(
    {
      ok: false,
      error: "diag_disabled",
      hint: "\u0627\u06CC\u0646 \u0635\u0641\u062D\u0647 \u0641\u0642\u0637 \u0642\u0628\u0644 \u0627\u0632 \u0633\u0627\u062E\u062A \u0627\u062F\u0645\u06CC\u0646 \u0628\u0627\u0632 \u0627\u0633\u062A. \u0628\u0631\u0627\u06CC \u062F\u0633\u062A\u0631\u0633\u06CC \u0628\u0639\u062F \u0627\u0632 \u0622\u0646\u060C \u0645\u062A\u063A\u06CC\u0631 DIAG_TOKEN \u0631\u0627 \u0633\u062A \u06A9\u0646\u06CC\u062F \u0648 ?token=... \u0631\u0627 \u0627\u0636\u0627\u0641\u0647 \u06A9\u0646\u06CC\u062F."
    },
    { status: 403 }
  );
}
__name(diagDenied, "diagDenied");
async function handleDiag(env, url) {
  if (!await diagAllowed(env, url)) return diagDenied();
  const report = await runDiagnostics({ env, assetsBinding: Boolean(env?.ASSETS), connectFn: connect });
  return json(report, { status: report.ok ? 200 : 500 });
}
__name(handleDiag, "handleDiag");
var freshInstallCache = { value: false, at: 0 };
async function isFreshInstall(env) {
  if (Date.now() - freshInstallCache.at < 3e4) return freshInstallCache.value;
  const value = await countAdmins(env).catch(() => 1) === 0;
  freshInstallCache = { value, at: Date.now() };
  return value;
}
__name(isFreshInstall, "isFreshInstall");
function notFoundPage() {
  return `<!doctype html><html lang="fa" dir="rtl"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>\u06F4\u06F0\u06F4</title>
<style>body{font-family:system-ui;background:#0b1020;color:#e6e9f5;display:grid;place-items:center;height:100vh;margin:0}
a{color:#7aa2ff}</style></head>
<body><div style="text-align:center"><h1>\u06F4\u06F0\u06F4</h1><p>\u0635\u0641\u062D\u0647\u200C\u0627\u06CC \u06A9\u0647 \u062F\u0646\u0628\u0627\u0644\u0634 \u0628\u0648\u062F\u06CC\u062F \u067E\u06CC\u062F\u0627 \u0646\u0634\u062F.</p>
<a href="/panel">\u0648\u0631\u0648\u062F \u0628\u0647 \u067E\u0646\u0644</a></div></body></html>`;
}
__name(notFoundPage, "notFoundPage");
export {
  index_default as default
};
//# sourceMappingURL=index.js.map
