/**
 * Settings catalogue: defaults, types and validation.
 *
 * Every setting the panel exposes is declared here once. The API layer uses
 * this catalogue for validation, the UI uses `/api/system/settings-schema`
 * to render the settings page, and the proxy/links code uses the defaults.
 */

export const DEFAULT_SETTINGS = {
  /* identity ------------------------------------------------------- */
  panel_title: 'CF VPN Panel',
  panel_desc: 'پنل مدیریت کانفیگ‌های امن روی Cloudflare Workers',
  timezone: 'Asia/Tehran',
  theme: 'dark',

  /* server / connection -------------------------------------------- */
  server_host: '', // empty -> host of the incoming request
  server_port: 443,
  sni: '', // empty -> server_host
  ws_path: '/ws', // proxy endpoint used by every protocol
  early_data: 0, // 0 disables; clients may still send early data on their own
  alpn: 'h2,http/1.1',
  fingerprint: 'chrome', // uTLS fingerprint for clients
  protocols: 'vless,trojan,ss',
  ss_method: 'aes-256-gcm',
  preferred_ips: '', // newline separated CDN IPs (optional)
  use_preferred_ip: false,
  remark_template: '{name}',

  /* defaults for new users ----------------------------------------- */
  default_quota_gb: 0,
  default_expire_days: 0,
  default_max_conns: 0,

  /* security ------------------------------------------------------- */
  block_private_ips: 1,
  blocked_ports: '25,135,137,138,139,445,465,587',
  allowed_hosts: '', // empty = allow every destination
  user_limit: 0, // 0 = unlimited
  login_max_attempts: 8,
  session_hours: 12,

  /* logging -------------------------------------------------------- */
  track_connections: 1,
  log_retention_days: 7,
  usage_flush_seconds: 45,

  /* public site ---------------------------------------------------- */
  landing_enabled: 1,
  landing_message: '',
  public_stats: 1,
  maintenance: 0,

  /* subscription --------------------------------------------------- */
  sub_format_default: 'base64',
  sub_custom_domain: '',

  /* housekeeping --------------------------------------------------- */
  monthly_reset_day: 0, // 1-28, 0 = disabled
};

/**
 * type:    string | int | bool | enum
 * group:   used by the panel UI to group fields into cards
 * secret:  never returned by the public API
 */
export const SETTINGS_SCHEMA = {
  panel_title: { type: 'string', group: 'ui', max: 64, label: 'عنوان پنل' },
  panel_desc: { type: 'string', group: 'ui', max: 160, label: 'توضیح کوتاه' },
  timezone: { type: 'string', group: 'ui', max: 64, label: 'منطقه زمانی' },
  theme: { type: 'enum', group: 'ui', values: ['dark', 'light'], label: 'تم پیش‌فرض' },

  server_host: { type: 'string', group: 'server', max: 190, label: 'آدرس دامنه سرور' },
  server_port: { type: 'int', group: 'server', min: 1, max: 65535, label: 'پورت اتصال' },
  sni: { type: 'string', group: 'server', max: 190, label: 'SNI' },
  ws_path: { type: 'string', group: 'server', max: 120, label: 'مسیر WebSocket' },
  early_data: { type: 'int', group: 'server', min: 0, max: 4096, label: 'Early Data' },
  alpn: { type: 'string', group: 'server', max: 60, label: 'ALPN' },
  fingerprint: {
    type: 'enum',
    group: 'server',
    values: ['chrome', 'firefox', 'safari', 'ios', 'android', 'edge', 'random', 'randomized'],
    label: 'Fingerprint',
  },
  protocols: { type: 'string', group: 'server', max: 60, label: 'پروتکل‌های فعال' },
  ss_method: {
    type: 'enum',
    group: 'server',
    values: ['aes-128-gcm', 'aes-256-gcm'],
    label: 'متد Shadowsocks',
  },
  preferred_ips: { type: 'text', group: 'server', max: 4000, label: 'آی‌پی‌های پیشنهادی' },
  use_preferred_ip: { type: 'bool', group: 'server', label: 'استفاده از آی‌پی پیشنهادی در کانفیگ' },
  remark_template: { type: 'string', group: 'server', max: 80, label: 'قالب نام کانفیگ' },

  default_quota_gb: { type: 'int', group: 'defaults', min: 0, max: 102400, label: 'حجم پیش‌فرض (GB)' },
  default_expire_days: { type: 'int', group: 'defaults', min: 0, max: 3650, label: 'اعتبار پیش‌فرض (روز)' },
  default_max_conns: { type: 'int', group: 'defaults', min: 0, max: 1000, label: 'حداکثر اتصال همزمان' },

  block_private_ips: { type: 'bool', group: 'security', label: 'بلاک آی‌پی‌های داخلی' },
  blocked_ports: { type: 'string', group: 'security', max: 400, label: 'پورت‌های مسدود' },
  allowed_hosts: { type: 'text', group: 'security', max: 2000, label: 'مقاصد مجاز (خالی = همه)' },
  user_limit: { type: 'int', group: 'security', min: 0, max: 100000, label: 'سقف تعداد کاربر' },
  login_max_attempts: { type: 'int', group: 'security', min: 3, max: 100, label: 'حداکثر تلاش ورود' },
  session_hours: { type: 'int', group: 'security', min: 1, max: 720, label: 'مدت نشست (ساعت)' },

  track_connections: { type: 'bool', group: 'logging', label: 'ثبت اتصال‌ها' },
  log_retention_days: { type: 'int', group: 'logging', min: 1, max: 180, label: 'نگهداری لاگ (روز)' },
  usage_flush_seconds: { type: 'int', group: 'logging', min: 10, max: 300, label: 'بازه ذخیره مصرف' },

  landing_enabled: { type: 'bool', group: 'site', label: 'صفحه اصلی عمومی' },
  landing_message: { type: 'text', group: 'site', max: 1000, label: 'پیام صفحه اصلی' },
  public_stats: { type: 'bool', group: 'site', label: 'نمایش آمار عمومی' },
  maintenance: { type: 'bool', group: 'site', label: 'حالت تعمیرات' },

  sub_format_default: {
    type: 'enum',
    group: 'sub',
    values: ['base64', 'plain', 'clash', 'singbox'],
    label: 'فرمت پیش‌فرض اشتراک',
  },
  sub_custom_domain: { type: 'string', group: 'sub', max: 190, label: 'دامنه اختصاصی لینک اشتراک' },

  monthly_reset_day: { type: 'int', group: 'housekeeping', min: 0, max: 28, label: 'روز ریست ماهانه' },
};

/** Internal keys, never edited by hand and never exposed publicly. */
export const INTERNAL_SETTINGS = ['jwt_secret', 'install_id', 'setup_completed', 'schema_version'];

export function isSecretKey(key) {
  return INTERNAL_SETTINGS.includes(key);
}

export function coerceSetting(key, value) {
  const schema = SETTINGS_SCHEMA[key];
  if (!schema) return undefined;
  switch (schema.type) {
    case 'int': {
      const n = parseInt(value, 10);
      if (!Number.isFinite(n)) return undefined;
      return Math.min(schema.max ?? Number.MAX_SAFE_INTEGER, Math.max(schema.min ?? 0, n));
    }
    case 'bool':
      return value === true || value === 1 || value === '1' || value === 'true' || value === 'on' ? 1 : 0;
    case 'enum':
      return schema.values.includes(String(value)) ? String(value) : undefined;
    default: {
      const s = String(value ?? '');
      if (schema.max && s.length > schema.max) return s.slice(0, schema.max);
      return s;
    }
  }
}

/** Applies value coercion to a patch object, returns only valid keys. */
export function normalizeSettingsPatch(patch) {
  const out = {};
  if (!patch || typeof patch !== 'object') return out;
  for (const [key, raw] of Object.entries(patch)) {
    if (!SETTINGS_SCHEMA[key]) continue;
    const value = coerceSetting(key, raw);
    if (value !== undefined) out[key] = value;
  }
  return out;
}

export function enabledProtocols(settings) {
  return String(settings.protocols || '')
    .split(',')
    .map((p) => p.trim().toLowerCase())
    .filter((p) => ['vless', 'trojan', 'ss'].includes(p));
}

/** Parses a newline / comma separated list of hosts or IPs. */
export function parseList(value) {
  return String(value || '')
    .split(/[\s,،]+/)
    .map((s) => s.trim())
    .filter(Boolean);
}

export function parsePortList(value) {
  return parseList(value)
    .map((p) => parseInt(p, 10))
    .filter((p) => Number.isFinite(p) && p > 0 && p < 65536);
}
