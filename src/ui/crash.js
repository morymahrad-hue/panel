/**
 * Human-readable crash page.
 *
 * Cloudflare answers `Error 1101 — Worker threw exception` whenever an
 * exception escapes the `fetch` handler: the visitor sees a useless Cloudflare
 * page and the owner has to dig through logs. Everything in this file turns
 * that dead end into a page that says *what* broke, so a first-time installer
 * can fix it without a terminal.
 */

function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, (ch) => {
    switch (ch) {
      case '&':
        return '&amp;';
      case '<':
        return '&lt;';
      case '>':
        return '&gt;';
      case '"':
        return '&quot;';
      default:
        return '&#39;';
    }
  });
}

/** First few stack frames, without absolute noise. */
function shortStack(error, limit = 6) {
  const stack = String(error?.stack || '');
  if (!stack) return '';
  return stack
    .split('\n')
    .slice(1, limit + 1)
    .map((line) => line.trim())
    .filter(Boolean)
    .join('\n');
}

const HINTS = [
  'اگر تازه دیپلوی کرده‌اید و هنوز ادمین نساخته‌اید: این صفحه خودش مشکل واقعی را پایین نشان می‌دهد — همان متن را برای پشتیبانی بفرستید.',
  'مهم‌ترین حدس: binding دیتابیس درست نیست. در داشبورد Cloudflare → Workers & Pages → Worker شما → Settings → Bindings باید یک D1 با نام متغیر دقیقاً DB وجود داشته باشد.',
  'حدس دوم: نسخه‌ی کد قدیمی است. دوباره دیپلوی کنید (npm run deploy یا دکمه Deploy) تا آخرین نسخه روی Worker بنشیند.',
  'حدس سوم: دیتابیس پاک/حذف شده است. یک دیتابیس D1 با نام vpn_panel بسازید و به Worker وصل کنید؛ جدول‌ها خودکار ساخته می‌شوند.',
];

/**
 * Build the crash response.
 * @param {object} opts
 * @param {unknown} opts.error            the thrown value
 * @param {string}  opts.path             request path
 * @param {boolean} opts.database         D1 binding present?
 * @param {boolean} opts.assets           ASSETS binding present?
 * @param {boolean} [opts.verbose]        include stack + message (no admin yet)
 */
export function crashPage({ error, path, database, assets, verbose = true }) {
  const message = String(error?.message || error || 'unknown error');
  const name = String(error?.name || 'Error');
  const stack = verbose ? shortStack(error) : '';
  const rows = [
    ['مسیر درخواست', path || '/'],
    ['نوع خطا', name],
    ['پیام', message],
    ['اتصال دیتابیس (DB)', database ? '✅ وصل است' : '❌ وصل نیست'],
    ['فایل‌های استاتیک (ASSETS)', assets ? '✅ هست' : '— (نسخه‌ی تک‌فایلی)'],
  ];

  return `<!doctype html>
<html lang="fa" dir="rtl">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>خطای اجرای Worker</title>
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
    <div class="badge">Error 1101 · Worker threw exception</div>
    <h1>یک خطای پیش‌بینی‌نشده رخ داد</h1>
    <p class="sub">این صفحه را خودِ پنل ساخته تا به‌جای پیام مبهم کلودفلر، علت واقعی را ببینید.</p>
  </div>

  <div class="card">
    <table>
      ${rows.map(([k, v]) => `<tr><th>${escapeHtml(k)}</th><td><code>${escapeHtml(v)}</code></td></tr>`).join('')}
    </table>
    ${stack ? `<p class="muted" style="margin:14px 0 6px">مسیر خطا (stack):</p><pre>${escapeHtml(stack)}</pre>` : ''}
  </div>

  <div class="card">
    <h1 style="font-size:17px">چه کار کنم؟</h1>
    <ol>${HINTS.map((h) => `<li>${escapeHtml(h)}</li>`).join('')}</ol>
    <p class="muted">برای لاگ کامل: داشبورد Cloudflare → Workers &amp; Pages → Worker شما → <b>Logs</b> → Live، بعد صفحه را رفرش کنید. یا در ترمینال: <code>npx wrangler tail</code></p>
  </div>
</div>
</body>
</html>`;
}

export const CRASH_HEADERS = {
  'content-type': 'text/html; charset=utf-8',
  'cache-control': 'no-store',
  'x-content-type-options': 'nosniff',
  'x-robots-tag': 'noindex',
};
