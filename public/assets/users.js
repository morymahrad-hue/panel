/* =====================================================================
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
  { id: 'all', label: 'همه' },
  { id: 'active', label: 'فعال' },
  { id: 'online', label: 'آنلاین' },
  { id: 'disabled', label: 'غیرفعال' },
  { id: 'expired', label: 'منقضی' },
  { id: 'depleted', label: 'حجم تمام' },
];

const SORTS = [
  { id: 'id', label: 'جدیدترین' },
  { id: 'created_asc', label: 'قدیمی‌ترین' },
  { id: 'used', label: 'پرمصرف‌ترین' },
  { id: 'name', label: 'نام (الفبا)' },
  { id: 'expiry', label: 'نزدیک‌ترین انقضا' },
  { id: 'last_seen', label: 'آخرین اتصال' },
];

export async function render(view) {
  view.innerHTML = `
    <div class="topbar">
      <div class="topbar-title">
        <h1>کاربران</h1>
        <span class="sub">مدیریت کاربران، حجم، انقضا و کانفیگ‌ها</span>
      </div>
      <div class="topbar-actions">
        <button class="btn" id="export-users">📤 خروجی JSON</button>
        <button class="btn primary" data-new-user>+ کاربر جدید</button>
      </div>
    </div>

    <div class="card">
      <div class="row between" style="margin-bottom:12px">
        <div class="chip-row" id="status-tabs">
          ${STATUS_TABS.map(
            (t) => `<button class="chip ${filters.status === t.id ? 'active' : ''}" data-status="${t.id}"
              style="${filters.status === t.id ? 'border-color:var(--accent);color:var(--text)' : ''}">${t.label}</button>`,
          ).join('')}
        </div>
        <div class="row">
          <input id="search-input" placeholder="جستجوی نام، UUID، IP…" style="width:220px"
            value="${escapeHtml(filters.search)}">
          <select id="sort-select" style="width:150px">
            ${SORTS.map((s) => `<option value="${s.id}" ${filters.sort === s.id ? 'selected' : ''}>${s.label}</option>`).join('')}
          </select>
        </div>
      </div>

      <div id="bulk-bar" class="row" style="display:none;margin-bottom:10px;padding:8px 10px;border:1px dashed var(--border-strong);border-radius:10px">
        <span class="tiny" id="bulk-count"></span>
        <button class="btn sm" data-bulk="enable">فعال‌سازی</button>
        <button class="btn sm" data-bulk="disable">غیرفعال‌سازی</button>
        <button class="btn sm" data-bulk="reset">ریست مصرف</button>
        <button class="btn sm" data-bulk="extend">تمدید ۳۰ روز</button>
        <button class="btn sm" data-bulk="quota">تعیین حجم</button>
        <button class="btn sm danger" data-bulk="delete">حذف</button>
      </div>

      <div id="users-table"></div>
      <div class="pagination" id="pagination"></div>
    </div>
  `;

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
  const data = await api(`/api/users?${params}`);
  cache = data;
  renderTable(view);
}

function renderTable(view) {
  const table = qs('#users-table', view);
  const users = cache.users || [];

  if (!users.length) {
    table.innerHTML = emptyState('👤', 'کاربری پیدا نشد', 'اولین کاربر را بسازید یا فیلترها را تغییر دهید');
    qs('#pagination', view).innerHTML = '';
    updateBulkBar(view);
    return;
  }

  table.innerHTML = `
    <div class="table-wrap">
      <table>
        <thead>
          <tr>
            <th style="width:28px"><input type="checkbox" id="select-all" style="width:16px;height:16px"></th>
            <th>کاربر</th>
            <th>وضعیت</th>
            <th>پروتکل</th>
            <th>مصرف</th>
            <th>انقضا</th>
            <th>آخرین اتصال</th>
            <th style="width:170px">عملیات</th>
          </tr>
        </thead>
        <tbody>
          ${users
            .map((u) => {
              const online = u.last_seen_at && Date.now() / 1000 - u.last_seen_at < 300;
              return `<tr data-row="${u.id}">
                <td><input type="checkbox" class="row-check" data-id="${u.id}"
                  ${selected.has(u.id) ? 'checked' : ''} style="width:16px;height:16px"></td>
                <td class="wrap">
                  <div style="font-weight:700">${escapeHtml(u.name)}</div>
                  <div class="tiny muted mono">${escapeHtml(u.uuid.slice(0, 18))}…</div>
                </td>
                <td>${statusBadge(u.status, online)}</td>
                <td>${(u.protocols || []).map((p) => `<span class="badge proto">${p}</span>`).join(' ')}</td>
                <td>${usageBar(u.used_bytes, u.quota_bytes)}</td>
                <td class="tiny">${u.expires_at ? `${fmtDate(u.expires_at, { withTime: false })}<br>
                  <span class="muted">${u.days_left} روز مانده</span>` : '<span class="muted">نامحدود</span>'}</td>
                <td class="tiny">${u.last_seen_at ? fmtRelative(u.last_seen_at) : '—'}
                  ${u.last_ip ? `<br><span class="mono muted">${escapeHtml(u.last_ip)}</span>` : ''}</td>
                <td>
                  <button class="btn sm" data-action="links" data-id="${u.id}" title="کانفیگ‌ها">📋</button>
                  <button class="btn sm" data-action="edit" data-id="${u.id}" title="ویرایش">✏️</button>
                  <button class="btn sm" data-action="toggle" data-id="${u.id}" title="فعال/غیرفعال">${
                    u.enabled ? '⏸' : '▶️'
                  }</button>
                  <button class="btn sm danger" data-action="delete" data-id="${u.id}" title="حذف">🗑</button>
                </td>
              </tr>`;
            })
            .join('')}
        </tbody>
      </table>
    </div>`;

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
    box.innerHTML = `<span class="tiny muted">${fmtNumber(cache.total)} کاربر</span>`;
    return;
  }
  box.innerHTML = `
    <button class="btn sm" ${filters.page <= 1 ? 'disabled' : ''} data-page="${filters.page - 1}">قبلی</button>
    <span class="tiny muted">صفحه ${fmtNumber(filters.page)} از ${fmtNumber(pages)} — ${fmtNumber(cache.total)} کاربر</span>
    <button class="btn sm" ${filters.page >= pages ? 'disabled' : ''} data-page="${filters.page + 1}">بعدی</button>`;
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
    qs('#bulk-count', bar).textContent = `${fmtNumber(selected.size)} کاربر انتخاب شده`;
  } else {
    bar.style.display = 'none';
  }
}

/* ---------------------------- actions -------------------------------- */

async function toggleUser(id, view) {
  const user = cache.users.find((u) => u.id === id);
  if (!user) return;
  await api(`/api/users/${id}`, { method: 'PATCH', body: { enabled: !user.enabled } });
  toast(user.enabled ? 'کاربر غیرفعال شد' : 'کاربر فعال شد', 'success');
  load(view);
}

async function removeUser(id, view) {
  const user = cache.users.find((u) => u.id === id);
  if (!(await confirmDialog(`کاربر «${user?.name || id}» و تمام سوابقش حذف شود؟`))) return;
  await api(`/api/users/${id}`, { method: 'DELETE' });
  selected.delete(id);
  toast('کاربر حذف شد', 'success');
  load(view);
}

async function bulkAction(action, view) {
  const ids = Array.from(selected);
  if (!ids.length) return;
  const body = { action, ids };
  if (action === 'delete') {
    if (!(await confirmDialog(`${ids.length} کاربر حذف شوند؟`))) return;
  }
  if (action === 'extend') {
    const days = prompt('چند روز تمدید شود؟', '30');
    if (!days) return;
    body.days = Number(days);
  }
  if (action === 'quota') {
    const quota = prompt('حجم جدید برای هر کاربر (مثلاً 50GB یا 0 برای نامحدود):', '50GB');
    if (quota === null) return;
    body.quota = quota;
  }
  const res = await api('/api/users/bulk', { method: 'POST', body });
  toast(`${fmtNumber(res.affected)} کاربر بروزرسانی شد`, 'success');
  selected.clear();
  load(view);
}

async function exportUsers() {
  const data = await api('/api/users?perPage=200&page=1');
  const blob = new Blob([JSON.stringify(data.users, null, 2)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `users-${new Date().toISOString().slice(0, 10)}.json`;
  a.click();
  URL.revokeObjectURL(a.href);
}

/* ------------------------- create / edit ----------------------------- */

export async function openUserModal(id = null) {
  let user = null;
  if (id) {
    const data = await api(`/api/users/${id}`);
    user = data.user;
  }
  const settings = state.settings || {};
  const protocols = user?.protocols || ['vless', 'trojan', 'ss'];

  const body = `
    <form id="user-form" class="grid" style="gap:0">
      <div class="grid cols-2" style="gap:12px">
        <label class="field"><span class="lbl">نام کاربر *</span>
          <input name="name" required maxlength="60" value="${escapeHtml(user?.name || '')}"
            placeholder="مثلاً علی رضایی"></label>
        <label class="field"><span class="lbl">پروتکل‌ها</span>
          <div class="chip-row" style="padding-top:4px">
            ${['vless', 'trojan', 'ss']
              .map(
                (p) => `<label class="switch"><input type="checkbox" name="proto_${p}" ${
                  protocols.includes(p) ? 'checked' : ''
                }><span class="tiny">${p.toUpperCase()}</span></label>`,
              )
              .join('')}
          </div>
        </label>
        <label class="field"><span class="lbl">حجم مجاز (GB، ۰ = نامحدود)</span>
          <input name="quota_gb" type="number" min="0" step="0.5"
            value="${user ? (user.quota_bytes / 1024 ** 3).toFixed(2) : settings.default_quota_gb || 0}"></label>
        <label class="field"><span class="lbl">تاریخ انقضا (خالی = نامحدود)</span>
          <input name="expires_at" type="datetime-local" value="${user?.expires_at ? toDatetimeLocal(user.expires_at) : ''}"></label>
        <label class="field"><span class="lbl">حداکثر اتصال همزمان (۰ = نامحدود)</span>
          <input name="max_conns" type="number" min="0" value="${user?.max_conns ?? settings.default_max_conns ?? 0}"></label>
        <label class="field"><span class="lbl">وضعیت</span>
          <label class="switch" style="padding-top:6px">
            <input type="checkbox" name="enabled" ${user ? (user.enabled ? 'checked' : '') : 'checked'}>
            <span class="tiny">حساب فعال باشد</span></label></label>
        <label class="field" style="grid-column:1/-1"><span class="lbl">یادداشت</span>
          <input name="note" maxlength="500" value="${escapeHtml(user?.note || '')}" placeholder="اختیاری"></label>
      </div>
      ${
        user
          ? `<details class="acc" style="margin-top:6px"><summary>شناسه‌ها و رمزها</summary>
              <label class="field"><span class="lbl">UUID</span>
                <input name="uuid" value="${escapeHtml(user.uuid)}" class="mono"></label>
              <label class="field"><span class="lbl">رمز Trojan</span>
                <input name="trojan_password" value="${escapeHtml(user.trojan_password)}" class="mono"></label>
              <label class="field"><span class="lbl">رمز Shadowsocks</span>
                <input name="ss_password" value="${escapeHtml(user.ss_password)}" class="mono"></label>
            </details>`
          : ''
      }
    </form>`;

  const m = modal({
    title: id ? `ویرایش ${user?.name || ''}` : 'کاربر جدید',
    body,
    footer: `<button class="btn ghost" data-close>انصراف</button>
      <button class="btn primary" data-save>${id ? 'ذخیره تغییرات' : 'ساخت کاربر'}</button>`,
  });

  qs('[data-save]', m.overlay).addEventListener('click', async (e) => {
    const form = qs('#user-form', m.overlay);
    if (!form.reportValidity()) return;
    const fd = new FormData(form);
    const payload = {
      name: fd.get('name'),
      protocols: ['vless', 'trojan', 'ss'].filter((p) => fd.get(`proto_${p}`)),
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
        await api(`/api/users/${id}`, { method: 'PATCH', body: payload });
        toast('کاربر بروزرسانی شد', 'success');
      } else {
        const res = await api('/api/users', { method: 'POST', body: payload });
        toast('کاربر ساخته شد', 'success');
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
  const { user, series } = await api(`/api/users/${id}`);
  const logs = await api(`/api/users/${id}/logs?page=1`).catch(() => ({ logs: [] }));
  const links = user.links || {};
  const endpoint = user.endpoint || {};
  const subLinks = user.sub_links || {};

  const linkBlock = (label, value) =>
    value
      ? `<label class="field"><span class="lbl">${label}</span>
          ${`<div class="copy-field">
            <input id="lnk-${label.replace(/\s/g, '')}" readonly value="${escapeHtml(value)}" class="mono">
            <button class="btn sm" data-copy="lnk-${label.replace(/\s/g, '')}">کپی</button>
          </div>`}</label>`
      : '';

  const ss = links.ss;
  const body = `
    <div class="row between" style="margin-bottom:12px">
      <div>
        <h2 style="margin:0">${escapeHtml(user.name)}</h2>
        <div class="tiny muted">${statusBadge(user.enabled ? user.status : 'disabled')}
          ${user.expires_at ? ` · انقضا: ${fmtDate(user.expires_at, { withTime: false })}` : ' · بدون انقضا'}</div>
      </div>
      <div class="qr-box"><img alt="QR" src="/qr/${user.sub_token}/vless" style="width:130px;height:130px">
      </div>
    </div>

    <div class="grid cols-3" style="gap:10px;margin-bottom:14px">
      <div class="card stat" style="padding:12px"><div class="stat-label">مصرف</div>
        <div class="stat-value" style="font-size:1.1rem">${fmtBytes(user.used_bytes)}</div>
        <div class="stat-hint">از ${user.labels.quota}</div></div>
      <div class="card stat" style="padding:12px"><div class="stat-label">آخرین اتصال</div>
        <div class="stat-value" style="font-size:1.1rem">${user.last_seen_at ? fmtRelative(user.last_seen_at) : '—'}</div>
        <div class="stat-hint mono">${escapeHtml(user.last_ip || '')}</div></div>
      <div class="card stat" style="padding:12px"><div class="stat-label">تعداد اتصال</div>
        <div class="stat-value" style="font-size:1.1rem">${fmtNumber(user.total_conns)}</div>
        <div class="stat-hint">کل اتصال‌ها</div></div>
    </div>

    ${chart(series || [])}

    <h3 style="margin-top:16px">کانفیگ‌ها</h3>
    ${linkBlock('VLESS', links.vless)}
    ${linkBlock('Trojan', links.trojan)}
    ${
      ss
        ? `<div class="card" style="margin-top:8px;padding:12px">
            <div class="row between"><b class="tiny">Shadowsocks (${escapeHtml(ss.method)})</b>
              <button class="btn sm" data-copy-value="${escapeHtml(ss.uri)}">کپی URI</button></div>
            <dl class="kv" style="margin-top:8px">
              <dt>سرور</dt><dd class="mono">${escapeHtml(ss.server)}</dd>
              <dt>پورت</dt><dd class="mono">${ss.port}</dd>
              <dt>رمز</dt><dd class="mono">${escapeHtml(ss.password)}</dd>
              <dt>مسیر WS</dt><dd class="mono">${escapeHtml(ss.path)}</dd>
              <dt>Host/SNI</dt><dd class="mono">${escapeHtml(ss.host)}</dd>
            </dl>
            <p class="tiny muted">برای Shadowsocks از پروفایل Clash یا sing-box استفاده کنید؛ URI ساده ترنسپورت WS را پشتیبانی نمی‌کند.</p>
          </div>`
        : ''
    }

    <h3 style="margin-top:18px">لینک اشتراک (Subscription)</h3>
    <div class="grid cols-2" style="gap:8px">
      ${linkBlock('Base64', subLinks.base64)}
      ${linkBlock('Clash', subLinks.clash)}
      ${linkBlock('sing-box', subLinks.singbox)}
      ${linkBlock('V2Ray JSON', subLinks.v2ray)}
    </div>

    <h3 style="margin-top:18px">شناسه‌ها</h3>
    <div class="grid cols-2" style="gap:8px">
      ${linkBlock('UUID', user.uuid)}
      ${linkBlock('رمز Trojan', user.trojan_password)}
    </div>

    <h3 style="margin-top:18px">آخرین اتصال‌ها</h3>
    ${
      (logs.logs || []).length
        ? `<div class="table-wrap"><table style="min-width:0"><thead><tr>
            <th>زمان</th><th>پروتکل</th><th>مقصد</th><th>حجم</th><th>مدت</th></tr></thead>
            <tbody>${(logs.logs || [])
              .slice(0, 8)
              .map(
                (l) => `<tr>
                  <td class="tiny">${fmtDate(l.started_at)}</td>
                  <td><span class="badge proto">${escapeHtml(l.proto || '')}</span></td>
                  <td class="mono tiny">${escapeHtml(l.host || '')}:${l.port || ''}</td>
                  <td class="tiny">↑${fmtBytes(l.up_bytes)} ↓${fmtBytes(l.down_bytes)}</td>
                  <td class="tiny">${l.duration || 0}s</td>
                </tr>`,
              )
              .join('')}</tbody></table></div>`
        : '<p class="tiny muted">اتصالی ثبت نشده است.</p>'
    }
  `;

  const m = modal({
    title: 'جزئیات کاربر',
    body,
    wide: true,
    footer: `<button class="btn ghost" data-close>بستن</button>
      <button class="btn" data-rotate>🔄 توکن جدید</button>
      <button class="btn" data-reset>ریست مصرف</button>
      <button class="btn" data-edit>ویرایش</button>
      <button class="btn primary" data-copy-sub>کپی لینک اشتراک</button>`,
  });

  bindCopyButtons(m.overlay);
  on(m.overlay, '[data-copy-value]', 'click', (e, btn) => copy(btn.dataset.copyValue));
  qs('[data-edit]', m.overlay).addEventListener('click', () => {
    m.close();
    openUserModal(id);
  });
  qs('[data-reset]', m.overlay).addEventListener('click', async () => {
    if (!(await confirmDialog('مصرف این کاربر صفر شود؟'))) return;
    await api(`/api/users/${id}/reset`, { method: 'POST' });
    toast('مصرف ریست شد', 'success');
    m.close();
    const view = qs('#view');
    if (view && location.hash.includes('users')) load(view);
  });
  qs('[data-copy-sub]', m.overlay).addEventListener('click', () => copy(subLinks.base64 || ''));
  qs('[data-rotate]', m.overlay).addEventListener('click', async () => {
    if (!(await confirmDialog('توکن اشتراک عوض شود؟ لینک‌های قبلی از کار می‌افتند.'))) return;
    const res = await api(`/api/users/${id}/token`, { method: 'POST' });
    toast('توکن جدید ساخته شد', 'success');
    m.close();
    openUserDetail(id).catch((e) => toast(e.message, 'error'));
    void res;
  });
  return m;
}
