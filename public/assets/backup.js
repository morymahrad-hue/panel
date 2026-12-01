/* =====================================================================
   Backup / restore view
   ===================================================================== */

import { api, state, qs, escapeHtml, toast, confirmDialog, setBusy, fmtDate, fmtBytes } from './core.js';

export async function render(view) {
  const { overview } = await api('/api/stats/overview');

  view.innerHTML = `
    <div class="topbar">
      <div class="topbar-title">
        <h1>پشتیبان‌گیری</h1>
        <span class="sub">خروجی و بازیابی کاربران و تنظیمات</span>
      </div>
    </div>

    <div class="grid cols-2">
      <div class="card">
        <div class="card-head"><h2>📥 دریافت پشتیبان</h2></div>
        <p class="muted tiny">
          یک فایل JSON شامل تمام کاربران و تنظیمات (به‌جز کلید امنیتی نشست) دانلود می‌شود.
        </p>
        <dl class="kv">
          <dt>تعداد کاربران</dt><dd>${overview.total_users}</dd>
          <dt>حجم کل مصرف</dt><dd>${fmtBytes(overview.total_used)}</dd>
          <dt>تاریخ</dt><dd>${fmtDate(Math.floor(Date.now() / 1000))}</dd>
        </dl>
        <a class="btn primary" style="margin-top:12px" href="/api/backup" download>دانلود پشتیبان</a>
      </div>

      <div class="card">
        <div class="card-head"><h2>📤 بازیابی از فایل</h2></div>
        <p class="muted tiny">
          فایل پشتیبان را انتخاب کنید. کاربران با UUID یکسان نادیده گرفته می‌شوند.
        </p>
        <label class="field"><span class="lbl">فایل JSON</span>
          <input type="file" id="backup-file" accept="application/json,.json"></label>
        <label class="switch" style="margin-bottom:12px">
          <input type="checkbox" id="wipe-first"><span class="tiny">حذف کاربران فعلی قبل از بازیابی</span></label>
        <button class="btn primary" id="restore-btn">بازیابی</button>
      </div>
    </div>

    <div class="card">
      <div class="card-head"><h2>🗂 راهنمای مهاجرت</h2></div>
      <ul class="help-list tiny">
        <li>پشتیبان شامل UUID، رمز Trojan، رمز Shadowsocks و لینک اشتراک هر کاربر است؛ آن را محرمانه نگه دارید.</li>
        <li>برای انتقال به Worker دیگر: ابتدا پشتیبان بگیرید، سپس روی نصب جدید فایل را بازیابی کنید.</li>
        <li>تنظیمات دامنه در فایل پشتیبان هست؛ اگر دامنه عوض شده باشد آن را در تنظیمات اصلاح کنید.</li>
      </ul>
    </div>
  `;

  qs('#restore-btn', view).addEventListener('click', async (e) => {
    const fileInput = qs('#backup-file', view);
    const wipe = qs('#wipe-first', view).checked;
    const file = fileInput.files?.[0];
    if (!file) return toast('فایلی انتخاب نشده', 'error');
    if (wipe && !(await confirmDialog('تمام کاربران فعلی حذف و فایل جایگزین شود؟'))) return;

    const btn = e.currentTarget;
    setBusy(btn, true, 'در حال بازیابی…');
    try {
      const text = await file.text();
      const backup = JSON.parse(text);
      const res = await api('/api/backup/restore', { method: 'POST', body: { backup, wipe } });
      toast(`${res.created} کاربر بازیابی شد`, 'success');
    } catch (err) {
      toast(err.message, 'error');
    } finally {
      setBusy(btn, false);
    }
  });
}
