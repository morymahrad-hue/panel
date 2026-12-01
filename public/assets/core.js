/* =====================================================================
   Core helpers shared by every panel view: API client, formatting,
   modals, toasts and small DOM utilities.
   ===================================================================== */

export const state = {
  admin: null,
  settings: null,
  schema: null,
  endpoint: null,
  system: null,
};

/* ----------------------------- API client ----------------------------- */

export async function api(path, { method = 'GET', body, raw = false } = {}) {
  const opts = {
    method,
    credentials: 'same-origin',
    headers: { accept: 'application/json' },
  };
  if (body !== undefined) {
    opts.headers['content-type'] = 'application/json';
    opts.body = JSON.stringify(body);
  }
  const res = await fetch(path, opts);
  if (raw) return res;
  let data = null;
  const text = await res.text();
  try {
    data = text ? JSON.parse(text) : {};
  } catch {
    data = { ok: false, error: text.slice(0, 200) };
  }
  if (!res.ok || data.ok === false) {
    if (res.status === 401) {
      window.dispatchEvent(new CustomEvent('auth:expired'));
    }
    const message = data.error || `HTTP ${res.status}`;
    const err = new Error(message);
    err.status = res.status;
    err.data = data;
    throw err;
  }
  return data;
}

/* ----------------------------- formatting ----------------------------- */

export function fmtBytes(bytes, digits = 1) {
  const n = Number(bytes) || 0;
  if (n <= 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB', 'TB', 'PB'];
  const i = Math.min(units.length - 1, Math.floor(Math.log(n) / Math.log(1024)));
  const value = n / 1024 ** i;
  return `${i === 0 ? value.toFixed(0) : value.toFixed(digits)} ${units[i]}`;
}

export function fmtNumber(n) {
  return new Intl.NumberFormat('fa-IR').format(Number(n) || 0);
}

const PERSIAN_FMT = (() => {
  try {
    return new Intl.DateTimeFormat('fa-IR-u-ca-persian', { dateStyle: 'short' });
  } catch {
    return null;
  }
})();

export function fmtDate(unixSeconds, { withTime = true } = {}) {
  const sec = Number(unixSeconds) || 0;
  if (!sec) return '—';
  const date = new Date(sec * 1000);
  let datePart;
  try {
    datePart = PERSIAN_FMT ? PERSIAN_FMT.format(date) : date.toLocaleDateString('fa-IR');
  } catch {
    datePart = date.toISOString().slice(0, 10);
  }
  if (!withTime) return datePart;
  const time = date.toLocaleTimeString('fa-IR', { hour: '2-digit', minute: '2-digit' });
  return `${datePart} ${time}`;
}

export function fmtRelative(unixSeconds) {
  const sec = Number(unixSeconds) || 0;
  if (!sec) return '—';
  const diff = Math.floor(Date.now() / 1000) - sec;
  if (diff < 0) {
    const ahead = -diff;
    if (ahead < 3600) return `${Math.round(ahead / 60)} دقیقه بعد`;
    if (ahead < 86400) return `${Math.round(ahead / 3600)} ساعت بعد`;
    return `${Math.round(ahead / 86400)} روز بعد`;
  }
  if (diff < 60) return 'همین حالا';
  if (diff < 3600) return `${Math.round(diff / 60)} دقیقه پیش`;
  if (diff < 86400) return `${Math.round(diff / 3600)} ساعت پیش`;
  if (diff < 2592000) return `${Math.round(diff / 86400)} روز پیش`;
  return fmtDate(sec, { withTime: false });
}

export function fmtDuration(seconds) {
  const s = Number(seconds) || 0;
  if (!s) return '—';
  if (s < 60) return `${s} ثانیه`;
  if (s < 3600) return `${Math.round(s / 60)} دقیقه`;
  if (s < 86400) return `${Math.floor(s / 3600)} ساعت`;
  return `${Math.floor(s / 86400)} روز`;
}

/** `<input type="datetime-local">` value for a unix timestamp. */
export function toDatetimeLocal(unixSeconds) {
  const sec = Number(unixSeconds) || 0;
  if (!sec) return '';
  const d = new Date(sec * 1000 - new Date(sec * 1000).getTimezoneOffset() * 60000);
  return d.toISOString().slice(0, 16);
}

export function fromDatetimeLocal(value) {
  if (!value) return null;
  const ts = Date.parse(value);
  return Number.isFinite(ts) ? Math.floor(ts / 1000) : null;
}

export function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/* ------------------------------- DOM ---------------------------------- */

export function qs(sel, root = document) {
  return root.querySelector(sel);
}

export function qsa(sel, root = document) {
  return Array.from(root.querySelectorAll(sel));
}

export function h(html) {
  const tpl = document.createElement('template');
  tpl.innerHTML = html.trim();
  return tpl.content.firstElementChild;
}

export function on(root, selector, event, handler) {
  root.addEventListener(event, (e) => {
    const target = e.target.closest(selector);
    if (target && root.contains(target)) handler(e, target);
  });
}

/* ------------------------------ toasts -------------------------------- */

function toastHost() {
  let host = qs('.toasts');
  if (!host) {
    host = document.createElement('div');
    host.className = 'toasts';
    document.body.appendChild(host);
  }
  return host;
}

export function toast(message, type = 'info', timeout = 3200) {
  const node = document.createElement('div');
  node.className = `toast ${type}`;
  node.textContent = message;
  toastHost().appendChild(node);
  setTimeout(() => {
    node.style.opacity = '0';
    node.style.transform = 'translateY(6px)';
    node.style.transition = 'all .25s ease';
    setTimeout(() => node.remove(), 260);
  }, timeout);
}

/* ------------------------------ modals -------------------------------- */

export function modal({ title = '', body = '', footer = '', wide = false, onClose = null }) {
  const overlay = h(`
    <div class="overlay">
      <div class="modal ${wide ? 'wide' : ''}" role="dialog" aria-modal="true">
        <div class="modal-head">
          <h3>${escapeHtml(title)}</h3>
          <button class="btn icon ghost" data-close aria-label="بستن">✕</button>
        </div>
        <div class="modal-body"></div>
        <div class="modal-foot">${footer}</div>
      </div>
    </div>
  `);
  const bodyEl = qs('.modal-body', overlay);
  if (typeof body === 'string') bodyEl.innerHTML = body;
  else bodyEl.appendChild(body);

  const close = () => {
    overlay.remove();
    document.removeEventListener('keydown', onKey);
    if (onClose) onClose();
  };
  const onKey = (e) => {
    if (e.key === 'Escape') close();
  };
  document.addEventListener('keydown', onKey);
  overlay.addEventListener('click', (e) => {
    if (e.target === overlay || e.target.hasAttribute('data-close')) close();
  });
  document.body.appendChild(overlay);
  return { overlay, body: bodyEl, close };
}

export function confirmDialog(message, { danger = true, okText = 'تایید', title = 'تایید عملیات' } = {}) {
  return new Promise((resolve) => {
    const m = modal({
      title,
      body: `<p>${escapeHtml(message)}</p>`,
      footer: `<button class="btn ghost" data-close>انصراف</button>
        <button class="btn ${danger ? 'danger' : 'primary'}" data-ok>${escapeHtml(okText)}</button>`,
      onClose: () => resolve(false),
    });
    qs('[data-ok]', m.overlay).addEventListener('click', () => {
      resolve(true);
      m.close();
    });
  });
}

/* --------------------------- clipboard -------------------------------- */

export async function copy(text, label = 'کپی شد') {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
    } else {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      ta.remove();
    }
    toast(label, 'success', 1800);
    return true;
  } catch {
    toast('کپی نشد، دستی انتخاب کنید', 'error');
    return false;
  }
}

/* ---------------------------- components ------------------------------ */

export function statusBadge(status, online = false) {
  const map = {
    active: ['فعال', 'active'],
    disabled: ['غیرفعال', 'disabled'],
    expired: ['منقضی', 'expired'],
    depleted: ['حجم تمام', 'depleted'],
  };
  const [label, cls] = map[status] || ['نامشخص', 'disabled'];
  const onlineTag = online ? '<span class="badge online">آنلاین</span> ' : '';
  return `${onlineTag}<span class="badge ${cls}">${label}</span>`;
}

export function usageBar(used, quota) {
  const total = Number(quota) || 0;
  const value = Number(used) || 0;
  if (!total) {
    return `<span class="tiny muted">${fmtBytes(value)} / ∞</span>`;
  }
  const percent = Math.min(100, Math.round((value / total) * 100));
  return `
    <div style="min-width:130px">
      <div class="tiny" style="direction:ltr;text-align:right">${fmtBytes(value)} / ${fmtBytes(total)}</div>
      <div class="bar ${percent > 85 ? 'warn' : ''}"><i style="width:${percent}%"></i></div>
    </div>`;
}

export function copyField(id, value, { mono = true } = {}) {
  return `
    <div class="copy-field">
      <input id="${id}" readonly value="${escapeHtml(value)}" ${mono ? 'class="mono"' : ''}>
      <button class="btn sm" data-copy="${id}">کپی</button>
    </div>`;
}

export function bindCopyButtons(root) {
  on(root, '[data-copy]', 'click', (e, btn) => {
    const input = root.querySelector(`#${btn.dataset.copy}`) || document.getElementById(btn.dataset.copy);
    if (input) copy(input.value || input.textContent);
  });
  on(root, '[data-copy-value]', 'click', (e, btn) => {
    copy(btn.dataset.copyValue, btn.dataset.copyLabel || 'کپی شد');
  });
}

export function chart(series, { labels = true } = {}) {
  const items = Array.isArray(series) ? series : [];
  if (!items.length) return '<div class="empty tiny">داده‌ای برای نمایش نیست</div>';
  const max = Math.max(...items.map((i) => Number(i.total) || 0), 1);
  return `
    <div class="chart">
      ${items
        .map((item) => {
          const value = Number(item.total) || 0;
          const height = Math.max(3, Math.round((value / max) * 100));
          const day = item.day ? item.day.slice(5) : '';
          return `<div class="bar-col" title="${escapeHtml(item.day || '')} — ${fmtBytes(value)}">
            <i style="height:${height}%"></i>
            ${labels ? `<span>${escapeHtml(day)}</span>` : ''}
          </div>`;
        })
        .join('')}
    </div>`;
}

export function emptyState(icon, title, subtitle = '') {
  return `<div class="empty"><div class="big">${icon}</div><div>${escapeHtml(title)}</div>
    ${subtitle ? `<div class="tiny muted">${escapeHtml(subtitle)}</div>` : ''}</div>`;
}

export function setBusy(button, busy, text = 'صبر کنید…') {
  if (!button) return;
  if (busy) {
    button.dataset.original = button.innerHTML;
    button.disabled = true;
    button.innerHTML = `<span class="spinner" style="width:14px;height:14px;border-width:2px"></span> ${text}`;
  } else {
    button.disabled = false;
    if (button.dataset.original) button.innerHTML = button.dataset.original;
  }
}

export function debounce(fn, delay = 320) {
  let timer = null;
  return (...args) => {
    clearTimeout(timer);
    timer = setTimeout(() => fn(...args), delay);
  };
}

export function applyTheme(theme) {
  document.documentElement.dataset.theme = theme === 'light' ? 'light' : 'dark';
  try {
    localStorage.setItem('cfvp_theme', theme);
  } catch {
    /* ignore */
  }
}

export function currentTheme() {
  try {
    return localStorage.getItem('cfvp_theme') || 'dark';
  } catch {
    return 'dark';
  }
}

export function initThemeToggle() {
  const btn = document.getElementById('theme-toggle');
  if (!btn) return;
  btn.addEventListener('click', () => {
    const next = document.documentElement.dataset.theme === 'light' ? 'dark' : 'light';
    applyTheme(next);
    btn.textContent = next === 'light' ? '☀️' : '🌙';
  });
  applyTheme(currentTheme());
  btn.textContent = document.documentElement.dataset.theme === 'light' ? '☀️' : '🌙';
}
