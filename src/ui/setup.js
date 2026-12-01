/**
 * First-run / misconfiguration screen.
 *
 * Rendered when the Worker is deployed without its D1 binding (or without the
 * static assets). It has to look decent because it is the very first thing a
 * new user sees.
 */

import { escapeHtml } from '../lib/utils.js';

const STYLES = `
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
  const isDb = reason === 'database';
  return `<!doctype html>
<html lang="fa" dir="rtl"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>راه‌اندازی پنل</title><style>${STYLES}</style></head>
<body><div class="wrap">
  <div class="logo">VPN</div>
  <h1>${isDb ? 'فقط یک قدم مانده: اتصال دیتابیس' : 'پیکربندی ناقص است'}</h1>
  <p>${
    isDb
      ? 'Worker منتشر شده، اما دیتابیس D1 به آن وصل نیست. کاربران، حجم و تنظیمات داخل D1 ذخیره می‌شوند.'
      : 'یکی از منابع مورد نیاز Worker (دیتابیس یا فایل‌های استاتیک) در دسترس نیست.'
  }</p>
  <div class="badge">${isDb ? 'D1 binding missing' : escapeHtml(reason)}</div>
  ${message ? `<div class="card"><h2>جزئیات خطا</h2><pre>${escapeHtml(message)}</pre></div>` : ''}

  <div class="card">
    <h2>۱) ساخت دیتابیس</h2>
    <p class="muted">داشبورد Cloudflare → <b>Workers &amp; Pages</b> → <b>D1 SQL Database</b> → <b>Create</b> →
      نام: <code>vpn_panel</code> → Create. یا با CLI:</p>
    <pre>npx wrangler d1 create vpn_panel</pre>
  </div>

  <div class="card">
    <h2>۲) وصل کردن دیتابیس به Worker</h2>
    <p class="muted">ساده‌ترین راه از داشبورد: Worker → <b>Settings</b> → <b>Bindings</b> → <b>Add</b> →
      <b>D1 database</b> → نام متغیر را دقیقاً <code>DB</code> بگذارید و دیتابیس را انتخاب کنید → Save.</p>
    <p class="muted">یا در فایل پیکربندی:</p>
    <pre>[[d1_databases]]
binding = "DB"
database_name = "vpn_panel"
database_id = "xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx"</pre>
  </div>

  <div class="card">
    <h2>۳) انتشار دوباره</h2>
    <pre>npm run deploy</pre>
    <p class="muted">
      جدول‌ها خودکار ساخته می‌شوند (هیچ migration دستی لازم نیست). سپس
      <a href="/panel">صفحه پنل</a> را باز کنید تا حساب مدیر ساخته شود.
    </p>
  </div>

  <div class="card">
    <h2>💡 نکته</h2>
    <p class="muted">
      اگر با <code>npm run deploy</code> یا دکمه Deploy منتشر کرده‌اید و نسخه wrangler شما ۴ به بالا باشد،
      دیتابیس باید خودکار ساخته و وصل شود. اگر این صفحه را می‌بینید یعنی حساب Cloudflare اجازه ساخت
      خودکار نداده است؛ مراحل بالا را یک‌بار دستی انجام دهید.
    </p>
  </div>
</div></body></html>`;
}

export function setupPage({ reason = 'database', message = '' } = {}) {
  return shell({ reason, message });
}
