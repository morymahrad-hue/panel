/* =====================================================================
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
  { id: 'dashboard', label: 'داشبورد', icon: '📊', view: dashboard },
  { id: 'users', label: 'کاربران', icon: '👥', view: users },
  { id: 'logs', label: 'اتصال‌ها', icon: '🔌', view: logsView },
  { id: 'settings', label: 'تنظیمات', icon: '⚙️', view: settingsView },
  { id: 'access', label: 'مدیران و توکن‌ها', icon: '🔐', view: accessView },
  { id: 'backup', label: 'پشتیبان‌گیری', icon: '💾', view: backupView },
  { id: 'help', label: 'راهنما', icon: '📘', view: helpView },
];

const root = () => document.getElementById('app');

/* ------------------------------- boot -------------------------------- */

document.addEventListener('DOMContentLoaded', async () => {
  initThemeToggle();
  window.addEventListener('auth:expired', () => {
    toast('نشست منقضی شد، دوباره وارد شوید', 'error');
    renderLogin();
  });
  try {
    await boot();
  } catch (err) {
    root().innerHTML = `<div class="auth-wrap"><div class="auth-card">
      <h2>خطا در اتصال به پنل</h2>
      <p class="muted">${escapeHtml(err.message || '')}</p>
      <button class="btn primary" onclick="location.reload()">تلاش دوباره</button>
    </div></div>`;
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
  root().innerHTML = `
    <div class="auth-wrap">
      <div class="auth-card">
        <div class="brand-logo">VPN</div>
        <h2 style="margin-bottom:2px">${escapeHtml(title)}</h2>
        <p class="muted tiny" style="margin-bottom:18px">${escapeHtml(subtitle)}</p>
        ${inner}
      </div>
    </div>`;
}

function renderLogin() {
  authCard(
    `<form id="login-form">
      <label class="field"><span class="lbl">نام کاربری</span>
        <input name="username" autocomplete="username" required autofocus></label>
      <label class="field"><span class="lbl">رمز عبور</span>
        <input name="password" type="password" autocomplete="current-password" required></label>
      <button class="btn primary" style="width:100%;justify-content:center" type="submit">ورود به پنل</button>
      <p class="center tiny muted" style="margin-top:14px">
        <a href="/">بازگشت به صفحه اصلی</a>
      </p>
    </form>`,
    { title: 'ورود مدیریت', subtitle: 'برای مدیریت کاربران و کانفیگ‌ها وارد شوید' },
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
    `<form id="setup-form">
      <label class="field"><span class="lbl">عنوان پنل</span>
        <input name="panel_title" value="CF VPN Panel" maxlength="64"></label>
      <label class="field"><span class="lbl">نام کاربری مدیر</span>
        <input name="username" value="admin" autocomplete="username" required></label>
      <label class="field"><span class="lbl">رمز عبور (حداقل ۸ کاراکتر)</span>
        <input name="password" type="password" minlength="8" required autocomplete="new-password"></label>
      <label class="field"><span class="lbl">تکرار رمز عبور</span>
        <input name="password2" type="password" minlength="8" required autocomplete="new-password"></label>
      <button class="btn primary" style="width:100%;justify-content:center" type="submit">ساخت حساب مدیر</button>
      <p class="tiny muted" style="margin-top:12px">
        این فرم فقط یک‌بار نمایش داده می‌شود؛ اولین حسابی که ساخته شود مالک پنل خواهد بود.
      </p>
    </form>`,
    { title: 'راه‌اندازی اولیه', subtitle: 'یک حساب مدیر برای پنل بسازید' },
  );

  const form = qs('#setup-form');
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const data = Object.fromEntries(new FormData(form));
    if (data.password !== data.password2) return toast('رمزها یکسان نیستند', 'error');
    const btn = qs('button[type=submit]', form);
    btn.disabled = true;
    try {
      await api('/api/auth/setup', {
        method: 'POST',
        body: { username: data.username, password: data.password, panel_title: data.panel_title },
      });
      toast('حساب مدیر ساخته شد', 'success');
      await boot();
    } catch (err) {
      toast(err.message, 'error');
      btn.disabled = false;
    }
  });
}

/* ------------------------------- shell ------------------------------- */

function renderShell() {
  root().innerHTML = `
    <div class="app-shell">
      <aside class="sidebar">
        <div class="brand">
          <div class="brand-logo">VPN</div>
          <div>
            <div class="brand-title">${escapeHtml(state.settings?.panel_title || 'CF VPN Panel')}</div>
            <div class="brand-sub">Cloudflare Workers</div>
          </div>
        </div>
        ${NAV.map(
          (item) => `<a class="nav-item" data-nav="${item.id}" href="#/${item.id}">
            <span class="nav-icon">${item.icon}</span><span>${item.label}</span>
          </a>`,
        ).join('')}
        <div class="sidebar-footer">
          <div class="tiny muted" style="padding:0 8px">
            ${escapeHtml(state.admin?.username || '')}
          </div>
          <button class="btn ghost sm" id="logout-btn">خروج از حساب</button>
        </div>
      </aside>
      <main class="main">
        <div id="view"></div>
      </main>
    </div>`;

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
  location.hash = `#/${id}`;
}

async function route() {
  const view = qs('#view');
  if (!view) return;
  const id = (location.hash.replace(/^#\/?/, '') || 'dashboard').split('?')[0];
  const item = NAV.find((n) => n.id === id) || NAV[0];
  document.querySelectorAll('.nav-item').forEach((el) => {
    el.classList.toggle('active', el.dataset.nav === item.id);
  });
  view.innerHTML = '<div class="loading"><div class="spinner"></div></div>';
  try {
    await item.view.render(view);
  } catch (err) {
    view.innerHTML = `<div class="card"><h2>خطا</h2><p class="muted">${escapeHtml(err.message)}</p></div>`;
  }
}

export function reloadSettingsCache() {
  return api('/api/settings').then((res) => {
    state.settings = res.settings;
    state.endpoint = res.endpoint;
  });
}

export { h, api, state, toast };
