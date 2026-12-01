/* =====================================================================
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
  view.innerHTML = `
    <div class="topbar">
      <div class="topbar-title">
        <h1>اتصال‌ها</h1>
        <span class="sub">سوابق اتصال کاربران، مقصد و حجم مصرفی</span>
      </div>
      <div class="topbar-actions">
        <select id="proto-filter" style="width:140px">
          <option value="">همه پروتکل‌ها</option>
          <option value="vless">VLESS</option>
          <option value="trojan">Trojan</option>
          <option value="ss">Shadowsocks</option>
        </select>
        <input id="log-search" placeholder="جستجوی مقصد یا IP" style="width:200px">
        <button class="btn danger" id="clear-logs">پاک کردن لاگ‌ها</button>
      </div>
    </div>
    <div class="card"><div id="logs-body"></div><div class="pagination" id="logs-pagination"></div></div>
  `;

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
    if (!(await confirmDialog('تمام سوابق اتصال حذف شوند؟'))) return;
    await api('/api/logs', { method: 'DELETE' });
    toast('لاگ‌ها پاک شد', 'success');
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
  const data = await api(`/api/logs?${params}`);

  if (!data.logs.length) {
    body.innerHTML = emptyState('🔌', 'اتصالی ثبت نشده', 'با اولین اتصال کاربران، سوابق اینجا نمایش داده می‌شود');
    qs('#logs-pagination', view).innerHTML = '';
    return;
  }

  body.innerHTML = `
    <div class="table-wrap">
      <table>
        <thead><tr>
          <th>زمان</th><th>کاربر</th><th>پروتکل</th><th>IP</th><th>مقصد</th>
          <th>آپلود</th><th>دانلود</th><th>مدت</th><th>وضعیت</th>
        </tr></thead>
        <tbody>
          ${data.logs
            .map(
              (l) => `<tr>
                <td class="tiny">${fmtDate(l.started_at)}</td>
                <td>${escapeHtml(l.username || '—')}</td>
                <td><span class="badge proto">${escapeHtml(l.proto || '')}</span></td>
                <td class="mono tiny">${escapeHtml(l.ip || '')} ${l.country ? `(${escapeHtml(l.country)})` : ''}</td>
                <td class="mono tiny">${escapeHtml(l.host || '')}:${l.port || ''}</td>
                <td class="tiny">${fmtBytes(l.up_bytes)}</td>
                <td class="tiny">${fmtBytes(l.down_bytes)}</td>
                <td class="tiny">${fmtDuration(l.duration)}</td>
                <td class="tiny">${statusLabel(l.status)}</td>
              </tr>`,
            )
            .join('')}
        </tbody>
      </table>
    </div>`;

  const box = qs('#logs-pagination', view);
  const pages = data.pages || 1;
  box.innerHTML =
    pages > 1
      ? `<button class="btn sm" ${state.page <= 1 ? 'disabled' : ''} data-page="${state.page - 1}">قبلی</button>
         <span class="tiny muted">صفحه ${fmtNumber(state.page)} از ${fmtNumber(pages)}</span>
         <button class="btn sm" ${state.page >= pages ? 'disabled' : ''} data-page="${state.page + 1}">بعدی</button>`
      : `<span class="tiny muted">${fmtNumber(data.total)} رکورد</span>`;
  on(box, '[data-page]', 'click', (e, btn) => {
    state.page = Number(btn.dataset.page);
    load(view);
  });
}

function statusLabel(status) {
  const map = {
    ok: '<span class="badge active">موفق</span>',
    open: '<span class="badge online">باز</span>',
    quota: '<span class="badge depleted">پایان حجم</span>',
    expired: '<span class="badge expired">منقضی</span>',
    disabled: '<span class="badge disabled">غیرفعال</span>',
    'ws-closed': '<span class="badge disabled">بسته شد</span>',
    rejected: '<span class="badge expired">رد شد</span>',
  };
  return map[status] || `<span class="tiny muted">${escapeHtml(status || '')}</span>`;
}
