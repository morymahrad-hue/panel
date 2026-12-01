/* =====================================================================
   Settings view — rendered from the schema exposed by the Worker.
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
  { id: 'server', title: 'اتصال و پروتکل‌ها', icon: '🛰', desc: 'دامنه، پورت، مسیر WebSocket و پروتکل‌های فعال' },
  { id: 'defaults', title: 'پیش‌فرض کاربران جدید', icon: '👤', desc: 'حجم، اعتبار و محدودیت اتصال' },
  { id: 'security', title: 'امنیت', icon: '🛡', desc: 'محدودسازی مقاصد، ورود و نشست' },
  { id: 'logging', title: 'مصرف و لاگ', icon: '📈', desc: 'ثبت اتصال‌ها و ذخیره‌سازی حجم' },
  { id: 'sub', title: 'لینک اشتراک', icon: '🔗', desc: 'فرمت پیش‌فرض و دامنه اختصاصی' },
  { id: 'site', title: 'صفحه عمومی', icon: '🌐', desc: 'صفحه اصلی، آمار عمومی و حالت تعمیرات' },
  { id: 'ui', title: 'ظاهر پنل', icon: '🎨', desc: 'عنوان و منطقه زمانی' },
  { id: 'housekeeping', title: 'نگهداری', icon: '🧹', desc: 'ریست ماهانه حجم' },
];

const HINTS = {
  server_host: 'دامنه‌ای که کلاینت به آن وصل می‌شود (مثلاً vpn.example.com). خالی = دامنه فعلی Worker.',
  ws_path: 'مسیر WebSocket. کانفیگ‌ها به‌صورت خودکار ساخته می‌شوند.',
  sni: 'اگر خالی باشد از دامنه سرور استفاده می‌شود.',
  alpn: 'معمولاً h2,http/1.1 مناسب است.',
  early_data: 'مقدار ۰ برای بیشتر کلاینت‌ها پایدارتر است؛ در صورت پشتیبانی کلاینت می‌توانید ۲۰۴۸ بگذارید.',
  protocols: 'ترکیبی از vless,trojan,ss — با کاما جدا کنید.',
  preferred_ips: 'هر خط یک IP یا دامنه CDN. فقط وقتی گزینه زیر فعال باشد استفاده می‌شود.',
  use_preferred_ip: 'آدرس اتصال در کانفیگ‌ها با IP پیشنهادی جایگزین می‌شود (Host/SNI تغییر نمی‌کند).',
  remark_template: 'متغیرها: {name} {proto} {host} {port} {id}',
  blocked_ports: 'پورت‌هایی که هرگز باز نمی‌شوند؛ با کاما جدا کنید.',
  allowed_hosts: 'اگر پر شود فقط این دامنه‌ها مجازند؛ wildcard مثل *.example.com هم پشتیبانی می‌شود.',
  block_private_ips: 'جلوگیری از دسترسی به شبکه داخلی Cloudflare (توصیه می‌شود فعال بماند).',
  log_retention_days: 'لاگ‌های قدیمی‌تر در کرون روزانه پاک می‌شوند.',
  monthly_reset_day: 'روز ماه (۱ تا ۲۸) که مصرف همه کاربران صفر می‌شود. ۰ = غیرفعال.',
  sub_custom_domain: 'دامنه‌ای که در لینک اشتراک استفاده می‌شود؛ خالی = دامنه فعلی.',
  user_limit: '۰ یعنی بدون محدودیت.',
};

export async function render(view) {
  const [{ settings, endpoint }, schemaRes] = await Promise.all([api('/api/settings'), api('/api/settings/schema')]);
  state.settings = settings;
  state.schema = schemaRes.schema;
  const schema = schemaRes.schema;

  const groupHtml = (group) => {
    const fields = Object.entries(schema).filter(([, def]) => def.group === group.id);
    if (!fields.length) return '';
    return `
      <div class="card">
        <div class="card-head">
          <div>
            <h2>${group.icon} ${group.title}</h2>
            <div class="tiny muted">${group.desc}</div>
          </div>
        </div>
        <div class="grid cols-2" style="gap:12px">
          ${fields.map(([key, def]) => fieldHtml(key, def, settings[key])).join('')}
        </div>
      </div>`;
  };

  view.innerHTML = `
    <div class="topbar">
      <div class="topbar-title">
        <h1>تنظیمات</h1>
        <span class="sub">پیکربندی سرور، پروتکل‌ها، امنیت و ظاهر پنل</span>
      </div>
      <div class="topbar-actions">
        <button class="btn primary" id="save-settings">💾 ذخیره تنظیمات</button>
      </div>
    </div>

    <div class="card">
      <div class="card-head"><h2>🔎 پیش‌نمایش اتصال</h2>
        <span class="tiny muted">پس از ذخیره، کانفیگ‌ها با این مقادیر ساخته می‌شوند</span></div>
      <dl class="kv" id="endpoint-preview">
        <dt>دامنه</dt><dd class="mono">${escapeHtml(endpoint.host)}</dd>
        <dt>پورت / SNI</dt><dd class="mono">${endpoint.port} / ${escapeHtml(endpoint.sni)}</dd>
        <dt>WebSocket</dt><dd class="mono">${escapeHtml(endpoint.ws_path_full)}</dd>
      </dl>
    </div>

    <form id="settings-form">
      ${GROUPS.map(groupHtml).join('')}
    </form>

    <div class="card" style="margin-top:16px">
      <div class="card-head"><h2>🔑 تغییر رمز عبور پنل</h2></div>
      <div class="grid cols-2" style="gap:12px">
        <label class="field"><span class="lbl">رمز فعلی</span>
          <input id="pw-current" type="password" autocomplete="current-password"></label>
        <label class="field"><span class="lbl">رمز جدید</span>
          <input id="pw-new" type="password" autocomplete="new-password"></label>
      </div>
      <button class="btn" id="change-password">تغییر رمز</button>
    </div>

    <div class="card danger-zone" style="margin-top:16px">
      <div class="card-head"><h2>⚠️ ابزارهای نگهداری</h2></div>
      <div class="row">
        <button class="btn" id="cleanup-logs">پاکسازی لاگ‌های قدیمی</button>
        <button class="btn danger" id="reset-all-traffic">ریست مصرف همه کاربران</button>
      </div>
      <p class="tiny muted" style="margin-top:8px">
        ریست مصرف همه کاربران قابل بازگشت نیست؛ پیش از انجام از پنل پشتیبان بگیرید.
      </p>
    </div>
  `;

  qs('#save-settings', view).addEventListener('click', async (e) => {
    const btn = e.currentTarget;
    setBusy(btn, true, 'در حال ذخیره…');
    try {
      const payload = collect(new FormData(qs('#settings-form', view)));
      const res = await api('/api/settings', { method: 'PUT', body: payload });
      state.settings = res.settings;
      state.endpoint = res.endpoint;
      toast('تنظیمات ذخیره شد', 'success');
      render(view);
    } catch (err) {
      toast(err.message, 'error');
      setBusy(btn, false);
    }
  });

  qs('#change-password', view).addEventListener('click', async (e) => {
    const current = qs('#pw-current', view).value;
    const next = qs('#pw-new', view).value;
    if (!current || next.length < 8) return toast('رمز جدید حداقل ۸ کاراکتر باشد', 'error');
    const btn = e.currentTarget;
    setBusy(btn, true);
    try {
      await api('/api/auth/password', { method: 'POST', body: { current, password: next } });
      toast('رمز عبور تغییر کرد', 'success');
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
    toast('پاکسازی انجام شد', 'success');
  });

  qs('#reset-all-traffic', view).addEventListener('click', async () => {
    if (!(await confirmDialog('مصرف تمام کاربران صفر شود؟ این عمل بازگشت‌پذیر نیست.'))) return;
    await api('/api/maintenance', { method: 'POST', body: { action: 'reset-traffic' } });
    toast('مصرف همه کاربران ریست شد', 'success');
  });
}

function fieldHtml(key, def, value) {
  const label = escapeHtml(def.label || key);
  const hint = HINTS[key] ? `<div class="hint">${escapeHtml(HINTS[key])}</div>` : '';
  if (def.type === 'bool') {
    return `<label class="field"><span class="lbl">${label}</span>
      <label class="switch"><input type="checkbox" name="${key}" ${Number(value) ? 'checked' : ''}>
        <span class="tiny">${Number(value) ? 'فعال' : 'غیرفعال'}</span></label>${hint}</label>`;
  }
  if (def.type === 'enum') {
    return `<label class="field"><span class="lbl">${label}</span>
      <select name="${key}">
        ${def.values.map((v) => `<option value="${v}" ${String(value) === v ? 'selected' : ''}>${v}</option>`).join('')}
      </select>${hint}</label>`;
  }
  if (def.type === 'text') {
    return `<label class="field" style="grid-column:1/-1"><span class="lbl">${label}</span>
      <textarea name="${key}">${escapeHtml(value ?? '')}</textarea>${hint}</label>`;
  }
  if (def.type === 'int') {
    return `<label class="field"><span class="lbl">${label}</span>
      <input type="number" name="${key}" value="${escapeHtml(value ?? 0)}"
        min="${def.min ?? 0}" max="${def.max ?? ''}" step="1">${hint}</label>`;
  }
  return `<label class="field"><span class="lbl">${label}</span>
    <input name="${key}" value="${escapeHtml(value ?? '')}" maxlength="${def.max || 200}">${hint}</label>`;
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
