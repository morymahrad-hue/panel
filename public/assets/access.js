/* =====================================================================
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

  view.innerHTML = `
    <div class="topbar">
      <div class="topbar-title">
        <h1>مدیران و توکن‌ها</h1>
        <span class="sub">دسترسی‌های پنل و کلیدهای API برای اتوماسیون</span>
      </div>
      <div class="topbar-actions">
        <button class="btn" id="new-admin">+ مدیر جدید</button>
        <button class="btn primary" id="new-token">+ توکن API</button>
      </div>
    </div>

    <div class="card">
      <div class="card-head"><h2>👤 مدیران</h2></div>
      <div class="table-wrap">
        <table style="min-width:0">
          <thead><tr><th>نام کاربری</th><th>نقش</th><th>آخرین ورود</th><th>IP</th><th></th></tr></thead>
          <tbody>
            ${admins
              .map(
                (a) => `<tr>
                  <td><b>${escapeHtml(a.username)}</b></td>
                  <td><span class="badge proto">${escapeHtml(a.role || 'admin')}</span></td>
                  <td class="tiny">${a.last_login_at ? fmtRelative(a.last_login_at) : '—'}</td>
                  <td class="mono tiny">${escapeHtml(a.last_login_ip || '')}</td>
                  <td>
                    <button class="btn sm" data-pw="${a.id}">تغییر رمز</button>
                    <button class="btn sm danger" data-del-admin="${a.id}">حذف</button>
                  </td>
                </tr>`,
              )
              .join('')}
          </tbody>
        </table>
      </div>
    </div>

    <div class="card">
      <div class="card-head"><h2>🔑 توکن‌های API</h2>
        <span class="tiny muted">با هدر <code>X-API-Token</code> به همه APIها دسترسی می‌دهند</span></div>
      ${
        tokens.length
          ? `<div class="table-wrap"><table style="min-width:0">
              <thead><tr><th>نام</th><th>پیشوند</th><th>ساخته شده</th><th>آخرین استفاده</th><th></th></tr></thead>
              <tbody>${tokens
                .map(
                  (t) => `<tr>
                    <td>${escapeHtml(t.name)}</td>
                    <td class="mono tiny">${escapeHtml(t.prefix)}…</td>
                    <td class="tiny">${fmtDate(t.created_at)}</td>
                    <td class="tiny">${t.last_used_at ? fmtRelative(t.last_used_at) : '—'}</td>
                    <td><button class="btn sm danger" data-del-token="${t.id}">حذف</button></td>
                  </tr>`,
                )
                .join('')}</tbody></table></div>`
          : '<p class="tiny muted">توکنی ساخته نشده است.</p>'
      }
    </div>
  `;

  qs('#new-admin', view).addEventListener('click', () => openAdminModal());
  qs('#new-token', view).addEventListener('click', openTokenModal);

  on(view, '[data-pw]', 'click', (e, btn) => openPasswordModal(Number(btn.dataset.pw)));
  on(view, '[data-del-admin]', 'click', async (e, btn) => {
    if (!(await confirmDialog('این مدیر حذف شود؟'))) return;
    try {
      await api(`/api/admins/${btn.dataset.delAdmin}`, { method: 'DELETE' });
      toast('مدیر حذف شد', 'success');
      render(view);
    } catch (err) {
      toast(err.message, 'error');
    }
  });
  on(view, '[data-del-token]', 'click', async (e, btn) => {
    if (!(await confirmDialog('این توکن حذف شود؟'))) return;
    await api(`/api/tokens/${btn.dataset.delToken}`, { method: 'DELETE' });
    toast('توکن حذف شد', 'success');
    render(view);
  });
}

function openAdminModal() {
  const m = modal({
    title: 'مدیر جدید',
    body: `<label class="field"><span class="lbl">نام کاربری</span>
        <input id="adm-username" autocomplete="off" placeholder="operator"></label>
      <label class="field"><span class="lbl">رمز عبور</span>
        <input id="adm-password" type="password" autocomplete="new-password" minlength="8"></label>`,
    footer: `<button class="btn ghost" data-close>انصراف</button>
      <button class="btn primary" data-ok>ساخت مدیر</button>`,
  });
  qs('[data-ok]', m.overlay).addEventListener('click', async (e) => {
    const btn = e.currentTarget;
    setBusy(btn, true);
    try {
      await api('/api/admins', {
        method: 'POST',
        body: { username: qs('#adm-username', m.overlay).value, password: qs('#adm-password', m.overlay).value },
      });
      toast('مدیر ساخته شد', 'success');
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
    title: 'تغییر رمز مدیر',
    body: `<label class="field"><span class="lbl">رمز جدید</span>
      <input id="new-pw" type="password" minlength="8" autocomplete="new-password"></label>`,
    footer: `<button class="btn ghost" data-close>انصراف</button>
      <button class="btn primary" data-ok>ذخیره</button>`,
  });
  qs('[data-ok]', m.overlay).addEventListener('click', async () => {
    await api(`/api/admins/${id}/password`, { method: 'POST', body: { password: qs('#new-pw', m.overlay).value } });
    toast('رمز تغییر کرد', 'success');
    m.close();
  });
}

function openTokenModal() {
  const m = modal({
    title: 'توکن API جدید',
    body: `<label class="field"><span class="lbl">نام توکن</span>
      <input id="tok-name" placeholder="مثلاً bot-telegram"></label>
      <div id="tok-result"></div>`,
    footer: `<button class="btn ghost" data-close>بستن</button>
      <button class="btn primary" data-ok>ساخت</button>`,
  });
  qs('[data-ok]', m.overlay).addEventListener('click', async (e) => {
    const btn = e.currentTarget;
    setBusy(btn, true);
    try {
      const res = await api('/api/tokens', { method: 'POST', body: { name: qs('#tok-name', m.overlay).value } });
      qs('#tok-result', m.overlay).innerHTML = `
        <p class="tiny muted">توکن را همین حالا کپی کنید؛ دیگر نمایش داده نمی‌شود.</p>
        <div class="copy-field"><input id="tok-value" readonly class="mono" value="${escapeHtml(res.token)}">
        <button class="btn sm" data-copy="tok-value">کپی</button></div>`;
      bindCopyButtons(m.overlay);
      btn.textContent = 'ساخته شد';
      btn.disabled = true;
      copy(res.token, 'توکن کپی شد');
      render(qs('#view'));
    } catch (err) {
      toast(err.message, 'error');
      setBusy(btn, false);
    }
  });
}
