/* =====================================================================
   Help / documentation view
   ===================================================================== */

import { state, escapeHtml, copy, api } from './core.js';

export async function render(view) {
  const endpoint = state.endpoint || {};
  const system = state.system || (await api('/api/system'));

  view.innerHTML = `
    <div class="topbar">
      <div class="topbar-title">
        <h1>راهنما</h1>
        <span class="sub">اتصال، کلاینت‌ها، API و محدودیت‌های واقعی Cloudflare Workers</span>
      </div>
    </div>

    <div class="card">
      <div class="card-head"><h2>⚡ اتصال سریع</h2></div>
      <ol class="help-list">
        <li>از بخش <a href="#/users">کاربران</a> یک کاربر بسازید (یا کاربر موجود را باز کنید).</li>
        <li>روی 📋 بزنید و لینک VLESS یا Trojan را کپی کنید — یا کد QR را با کلاینت موبایل اسکن کنید.</li>
        <li>در کلاینت، لینک را Import کنید و متصل شوید؛ نیازی به تنظیم دستی نیست.</li>
        <li>برای چند دستگاه، لینک <b>Subscription</b> کاربر را در کلاینت ثبت کنید تا کانفیگ‌ها خودکار بروزرسانی شوند.</li>
        <li>همین لینک‌ها برای خود کاربر هم در صفحه <code>/s/&lt;token&gt;</code> قابل مشاهده است.</li>
      </ol>
      <dl class="kv" style="margin-top:10px">
        <dt>دامنه</dt><dd class="mono">${escapeHtml(endpoint.host || '—')}</dd>
        <dt>پورت</dt><dd class="mono">${endpoint.port || 443}</dd>
        <dt>مسیر WebSocket</dt><dd class="mono">${escapeHtml(endpoint.path || '/ws')}</dd>
        <dt>SNI</dt><dd class="mono">${escapeHtml(endpoint.sni || '')}</dd>
        <dt>آدرس اشتراک</dt><dd class="mono">${escapeHtml(endpoint.sub_base || '')}&lt;token&gt;</dd>
      </dl>
    </div>

    <div class="grid cols-2">
      <div class="card">
        <div class="card-head"><h2>📱 کلاینت‌های پیشنهادی</h2></div>
        <details class="acc" open><summary>اندروید</summary>
          <ul class="help-list tiny">
            <li><b>v2rayNG</b> — لینک vless:// یا لینک اشتراک را اضافه کنید.</li>
            <li><b>NekoBox / Hiddify</b> — پشتیبانی کامل از VLESS/Trojan/Shadowsocks با WS.</li>
          </ul>
        </details>
        <details class="acc"><summary>ویندوز / مک / لینوکس</summary>
          <ul class="help-list tiny">
            <li><b>v2rayN</b> (ویندوز) — «Import from clipboard» یا Subscription.</li>
            <li><b>Clash Verge / mihomo</b> — از لینک <code>?target=clash</code> استفاده کنید.</li>
            <li><b>sing-box / Hiddify</b> — از لینک <code>?target=singbox</code> استفاده کنید.</li>
          </ul>
        </details>
        <details class="acc"><summary>iOS</summary>
          <ul class="help-list tiny">
            <li><b>Streisand</b> — لینک vless/trojan یا لینک اشتراک.</li>
            <li><b>Shadowrocket</b> — لینک Base64 را وارد کنید.</li>
          </ul>
        </details>
      </div>

      <div class="card">
        <div class="card-head"><h2>🧩 پروتکل‌ها</h2></div>
        <table style="min-width:0">
          <tbody>
            <tr><td><span class="badge proto">VLESS</span></td><td class="tiny">WS + TLS، سبک‌ترین و سریع‌ترین گزینه</td></tr>
            <tr><td><span class="badge proto">Trojan</span></td><td class="tiny">WS + TLS، سازگاری بالا با کلاینت‌ها</td></tr>
            <tr><td><span class="badge proto">SS</span></td><td class="tiny">AEAD (AES-GCM) روی WS — در Clash و sing-box</td></tr>
          </tbody>
        </table>
        <p class="tiny muted" style="margin-top:8px">
          هر سه پروتکل از یک دامنه و مسیر عبور می‌کنند و در سمت Worker تشخیص خودکار انجام می‌شود.
        </p>
      </div>
    </div>

    <div class="card danger-zone">
      <div class="card-head"><h2>⚠️ محدودیت‌های واقعی (مهم)</h2></div>
      <ul class="help-list">
        <li><b>WireGuard، OpenVPN و IKEv2 روی Cloudflare Workers ممکن نیست</b>؛ Workers سوکت UDP ورودی ندارد.
          این پنل به‌جای آن از VLESS/Trojan/Shadowsocks روی WebSocket استفاده می‌کند که واقعاً کار می‌کند.</li>
        <li><b>UDP مسدود است</b>: بازی‌های آنلاین، تماس صوتی و DNS-over-UDP از طریق این تونل کار نمی‌کنند
          (مرور وب، اپ‌ها و اکثر سرویس‌ها TCP هستند).</li>
        <li>در پلن رایگان Workers روزانه <b>۱۰۰٬۰۰۰ درخواست</b> دارید؛ هر اتصال WebSocket طولانی یک درخواست
          حساب می‌شود، اما تعداد کاربران همزمان بالا می‌تواند به سقف بخورد.</li>
        <li>پروکسی کردن ترافیک به مقاصد داخلی/خصوصی Cloudflare مسدود است و می‌تواند منجر به تعلیق حساب شود؛
          این پنل به‌صورت پیش‌فرض آی‌پی‌های خصوصی و پورت‌های حساس را می‌بندد.</li>
        <li>استفاده باید مطابق <b>قوانین Cloudflare</b> و قوانین محلی باشد؛ مسئولیت استفاده با شماست.</li>
        <li>حجم مصرف به‌صورت تقریبی و هر چند ثانیه یک‌بار ذخیره می‌شود (دقت آن به بازه
          «ذخیره مصرف» در تنظیمات بستگی دارد).</li>
      </ul>
    </div>

    <div class="card">
      <div class="card-head"><h2>🔌 API</h2>
        <span class="tiny muted">همه مسیرها JSON هستند و با کوکی یا <code>X-API-Token</code> کار می‌کنند</span></div>
      <pre class="mono tiny" style="background:rgba(0,0,0,.3);padding:12px;border-radius:10px;overflow:auto;direction:ltr;text-align:left">
# ورود و گرفتن کوکی
curl -c cookies.txt -X POST https://${escapeHtml(endpoint.host || 'your-domain')}/api/auth/login \\
  -H 'content-type: application/json' \\
  -d '{"username":"admin","password":"******"}'

# ساخت کاربر
curl -b cookies.txt -X POST https://${escapeHtml(endpoint.host || 'your-domain')}/api/users \\
  -H 'content-type: application/json' \\
  -d '{"name":"ali","quota_gb":50,"expire_days":30}'

# لیست کاربران / آمار
curl -b cookies.txt https://${escapeHtml(endpoint.host || 'your-domain')}/api/users?page=1&perPage=20
curl -b cookies.txt https://${escapeHtml(endpoint.host || 'your-domain')}/api/stats/overview

# لینک اشتراک کاربر
curl https://${escapeHtml(endpoint.host || 'your-domain')}/sub/&lt;token&gt;?target=clash</pre>
    </div>

    <div class="card">
      <div class="card-head"><h2>🩺 عیب‌یابی</h2></div>
      <details class="acc"><summary>کلاینت وصل نمی‌شود</summary>
        <ul class="help-list tiny">
          <li>در مرورگر <code>/health</code> را باز کنید؛ باید <code>{"ok":true}</code> ببینید.</li>
          <li>مطمئن شوید دامنه در تنظیمات با دامنه واقعی Worker یکی است (برای دامنه اختصاصی، آن را در «آدرس دامنه سرور» بنویسید).</li>
          <li>مسیر WebSocket باید با <code>${escapeHtml(endpoint.path || '/ws')}</code> یکسان باشد.</li>
          <li>در کلاینت TLS را روشن و SNI را برابر دامنه بگذارید؛ گواهی Cloudflare خودکار است.</li>
        </ul>
      </details>
      <details class="acc"><summary>خطای ۴۰۳ / قطع فوری</summary>
        <ul class="help-list tiny">
          <li><code>account disabled</code> / <code>expired</code> / <code>traffic limit reached</code>: وضعیت کاربر در پنل.</li>
          <li><code>private address</code>: مقصد در لیست سیاه است (مثلاً 127.0.0.1).</li>
          <li><code>destination not in allow list</code>: لیست مقاصد مجاز در تنظیمات محدود شده است.</li>
          <li><code>unknown account</code>: UUID/رمز با پنل نمی‌خواند — کانفیگ را دوباره از پنل کپی کنید.</li>
        </ul>
      </details>
      <details class="acc"><summary>اطلاعات نسخه</summary>
        <dl class="kv tiny">
          <dt>نسخه پنل</dt><dd class="mono">${escapeHtml(system.version || '1.0.0')}</dd>
          <dt>دیتاسنتر</dt><dd class="mono">${escapeHtml(system.runtime?.colo || '—')}</dd>
          <dt>پشتیبانی UDP</dt><dd>${system.capabilities?.udp ? 'بله' : 'خیر'}</dd>
          <dt>WireGuard</dt><dd>${system.capabilities?.wireguard ? 'بله' : 'خیر'}</dd>
        </dl>
      </details>
    </div>
  `;
}
