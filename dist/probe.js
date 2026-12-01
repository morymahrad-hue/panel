/**
 * CF VPN Panel — PROBE / فایل آزمایشی
 *
 * یک Worker فوق‌العاده کوچک (~۳ کیلوبایت) برای پیدا کردن علت خطا.
 * هیچ وابستگی، هیچ import و هیچ بایندی اجباری ندارد.
 *
 * طرز استفاده:
 *   1. داشبورد Cloudflare → Workers & Pages → Worker خودتان → Edit code
 *   2. کل کد را پاک کنید (Ctrl+A و Delete) و این فایل را پیست کنید → Deploy
 *   3. آدرس Worker را باز کنید؛ یک گزارش متنی ساده می‌بینید
 *
 * نتیجه را بخوانید:
 *   • اگر این صفحه باز شد ⇒ داشبورد، پیست کردن و اجرای Worker سالم است؛
 *     پس مشکل در فایل بزرگ پنل است (احتمالاً پیست ناقص شده) یا کد قدیمی مانده.
 *   • اگر همین هم Error 1101 داد ⇒ مشکل از حساب/دیپلوی است، نه از کد پنل.
 *   • بعد از این تست، کد اصلی (dist/worker.js) را دوباره پیست کنید.
 */

export default {
  async fetch(request, env) {
    const lines = [];
    const add = (k, v) => lines.push(`${k.padEnd(26)} : ${v}`);

    add('✅ worker', 'this probe file is running');
    add('time', new Date().toISOString());
    add('url', new URL(request.url).pathname);
    add('colocation', request.cf?.colo || 'unknown');
    add('user-agent', typeof navigator !== 'undefined' ? navigator.userAgent : 'n/a');
    add('env bindings', Object.keys(env || {}).join(', ') || '(هیچ بایندی نیست)');

    /* --- API های مهم runtime --- */
    add('crypto.subtle', typeof globalThis.crypto?.subtle === 'object' ? 'ok' : 'MISSING');
    add('atob / btoa', `${typeof atob} / ${typeof btoa}`);
    add('TextEncoder', typeof TextEncoder);
    add('TransformStream', typeof TransformStream);
    add('WebSocketPair', typeof WebSocketPair);
    add('crypto.randomUUID', typeof globalThis.crypto?.randomUUID);

    /* --- دیتابیس --- */
    const database = env?.DB || env?.D1;
    if (!database) {
      add('❌ D1 binding', 'پیدا نشد — در Settings → Bindings یک D1 با نام دقیقاً DB اضافه کنید');
    } else {
      add('✅ D1 binding', `found (${typeof database.prepare === 'function' ? 'prepare ok' : 'بدون prepare'})`);
      try {
        const row = await database.prepare('SELECT 1 AS ok').first();
        add('✅ D1 query', `SELECT 1 → ${JSON.stringify(row)}`);
      } catch (err) {
        add('❌ D1 query', `${err?.name}: ${err?.message}`);
      }
      try {
        const { results } = await database
          .prepare("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE '_cf_%' ORDER BY name")
          .all();
        add('tables', (results || []).map((r) => r.name).join(', ') || '(خالی — جدولی ساخته نشده)');
      } catch (err) {
        add('❌ tables', `${err?.name}: ${err?.message}`);
      }
    }

    /* --- لایه‌ی فایل‌های استاتیک --- */
    add('ASSETS binding', env?.ASSETS ? 'ok' : 'نیست (برای فایل تک‌نفره طبیعی است)');

    const body = [
      'CF VPN Panel — PROBE',
      '====================',
      '',
      ...lines,
      '',
      '--- نتیجه‌گیری ---',
      'اگر این صفحه را می‌بینید، پیست کردن کد و اجرای Worker سالم است.',
      'قدم بعدی: فایل dist/worker.js (نسخه‌ی مینی‌فای‌شده) را دوباره پیست کنید.',
      '',
      'If you can read this, pasting code into this Worker works fine.',
    ].join('\n');

    return new Response(body, {
      headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store' },
    });
  },
};
