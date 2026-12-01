# CF VPN Panel — پنل و سرور کانفیگ روی Cloudflare Workers

> یک Worker، همه‌چیز: **پنل مدیریت کامل + سرور واقعی VLESS / Trojan / Shadowsocks روی WebSocket + لینک اشتراک خودکار**.
> کافی است دیپلوی کنید؛ بقیه کارها (ساخت دیتابیس، جدول‌ها، حساب مدیر) خودکار انجام می‌شود.

📘 **[راهنمای دیپلوی قدم‌به‌قدم (DEPLOY.md)](DEPLOY.md)** · 🚀 **[دکمه Deploy سریع](#راه-۱--دکمه-deploy-بدون-ترمینال)**

<p align="center">
  <b>VLESS + WS + TLS</b> · <b>Trojan + WS + TLS</b> · <b>Shadowsocks AEAD روی WS</b> · <b>Clash / sing-box / v2rayN</b>
</p>

---

## فهرست

- [این پروژه واقعاً چه کاری می‌کند؟](#این-پروژه-واقعاً-چه-کاری-می‌کند)
- [چه چیزی ممکن است و چه چیزی نه (مهم)](#چه-چیزی-ممکن-است-و-چه-چیزی-نه-مهم)
- [امکانات](#امکانات)
- [نصب سریع](#نصب-سریع)
- [تنظیمات اولیه و امنیت](#تنظیمات-اولیه-و-امنیت)
- [اتصال کلاینت‌ها](#اتصال-کلاینت‌ها)
- [لینک اشتراک](#لینک-اشتراک)
- [پنل مدیریت](#پنل-مدیریت)
- [API](#api)
- [ساختار پروژه](#ساختار-پروژه)
- [توسعه و تست](#توسعه-و-تست)
- [عیب‌یابی](#عیب-یابی)
- [مسئولیت و قوانین](#مسئولیت-و-قوانین)

---

## این پروژه واقعاً چه کاری می‌کند؟

معمولاً «پنل VPN» به یک سرور مجازی نیاز دارد. این پروژه یک رویکرد متفاوت دارد:

* خودِ **Worker نقش سرور VPN را بازی می‌کند**. کلاینت (v2rayNG، Streisand، Hiddify، Clash…) با پروتکل استاندارد
  **VLESS/Trojan/Shadowsocks روی WebSocket** به دامنه Worker وصل می‌شود.
* Worker پس از احراز هویت (UUID یا رمز)، با API استاندارد `connect()` از `cloudflare:sockets`
  یک اتصال TCP خروجی به مقصد باز می‌کند و ترافیک را دوطرفه عبور می‌دهد.
* پنل مدیریت (یک SPA فارسی) کاربر می‌سازد، حجم و انقضا می‌دهد، مصرف را می‌شمارد و
  **لینک کانفیگ آماده + QR + لینک اشتراک** تولید می‌کند.

نتیجه: بدون VPS، بدون نصب Xray، بدون نگهداری سرور — فقط یک Worker روی شبکه Cloudflare Edge.

```
کلاینت ──TLS/WebSocket──> Cloudflare Edge ──> Worker شما ──connect()──> مقصد (سایت/سرویس)
                                   │
                                   └── D1: کاربران، حجم، لاگ‌ها
```

---

## چه چیزی ممکن است و چه چیزی نه (مهم)

صداقت مهندسی، بخشی از محصول است. لطفاً این جدول را قبل از خرید/دیپلوی بخوانید:

| قابلیت | روی Cloudflare Workers | توضیح |
|---|---|---|
| VLESS + WS + TLS | ✅ کامل | همان چیزی که این پنل می‌سازد |
| Trojan + WS + TLS | ✅ کامل | |
| Shadowsocks (AES-GCM) روی WS | ✅ کامل | از طریق Clash / sing-box / v2ray-plugin |
| **WireGuard / OpenVPN / IKEv2** | ❌ غیرممکن | Workers سوکت UDP ورودی ندارد؛ هیچ پنلی نمی‌تواند این را روی Workers واقعی کند |
| **UDP** (بازی، تماس صوتی، DNS-over-UDP) | ❌ | فقط TCP تونل می‌شود |
| TCP خام بدون TLS/WS | ❌ | Worker فقط HTTP(S) می‌گیرد |
| محدودیت پلن رایگان | ⚠️ ۱۰۰٬۰۰۰ درخواست در روز | هر اتصال WebSocket طولانی = ۱ درخواست |
| سرعت | ⚠️ وابسته به Edge | معمولاً خوب، اما برای استریم سنگین 4K مناسب نیست |

اگر WireGuard یا سرور مستقل می‌خواهید، این پروژه ابزار درستی برای شما نیست — و هیچ پروژه‌ای روی Workers هم نیست.

---

## امکانات

### سرور (پروکسی)

- سه پروتکل روی **یک دامنه و یک مسیر**: `/ws` با تشخیص خودکار، یا مسیرهای صریح `/ws/vless`، `/ws/trojan`، `/ws/ss/<token>`.
- احراز هویت بر اساس **UUID** (VLESS)، **SHA-224(رمز)** (Trojan) و **کلید AEAD** (Shadowsocks).
- شمارش دقیق **آپلود/دانلود** هر کاربر + قطع خودکار در پایان حجم، انقضا یا غیرفعال شدن.
- محدودیت **اتصال همزمان** (به‌صورت best-effort در سطح هر isolate).
- محافظت‌های امنیتی: بلاک آی‌پی‌های خصوصی/لوپ‌بک، بلاک پورت‌های حساس، لیست سفید مقاصد، پشتیبانی از Early Data.
- گزارش اتصال‌ها (مقصد، حجم، مدت، کشور، IP) با نگهداری قابل تنظیم.

### پنل

- داشبورد با آمار لحظه‌ای، نمودار ترافیک ۱۴ روزه، پرمصرف‌ترین‌ها، وضعیت سرور.
- مدیریت کاربران: جستجو، فیلتر (فعال/آنلاین/منقضی/حجم‌تمام)، مرتب‌سازی، صفحه‌بندی، عملیات گروهی،
  ویرایش UUID/رمزها، تمدید، ریست مصرف، حذف.
- برای هر کاربر: کانفیگ VLESS، Trojan، تنظیمات دستی Shadowsocks، QR Code، ۵ فرمت لینک اشتراک،
  صفحه شخصی و چرخش توکن (ابطال لینک‌های قبلی).
- تنظیمات کامل (دامنه، پورت، SNI، ALPN، fingerprint، پروتکل‌ها، امنیت، لاگ، صفحه عمومی، ریست ماهانه…).
- چند مدیر، تغییر رمز، **توکن API** برای اتومبیل‌سازی، پشتیبان‌گیری/بازیابی JSON.
- UI فارسی RTL، تم تاریک/روشن، تاریخ شمسی، ریسپانسیو (موبایل).

### زیرساخت

- اجرا روی **Workers + D1** (اختیاری KV)، بدون سرور و بدون دیمن.
- ساخت خودکار جدول‌ها در اولین درخواست (`CREATE TABLE IF NOT EXISTS`) — نیازی به migration دستی نیست.
- مهاجرت خودکار امن از طریق `schema.sql` تولیدشده (`npm run schema:build`).
- کرون روزانه برای پاک‌سازی لاگ و ریست ماهانه مصرف.
- تست‌های واحد (۳۹ تست) و تست انتها-به-انتها که **واقعاً** سه پروتکل را روی Worker عبور می‌دهد.

---

## نصب سریع

### راه ۱ — دکمه Deploy (بدون ترمینال)

[![Deploy to Cloudflare](https://deploy.workers.cloudflare.com/button)](https://deploy.workers.cloudflare.com/?url=https://github.com/morymahrad-hue/panel)

بزنید → اجازه GitHub و Cloudflare را بدهید → **Create and deploy**.
دیتابیس D1 به‌صورت خودکار ساخته و وصل می‌شود؛ جدول‌ها در اولین بازدید خودکار ساخته می‌شوند.
بعد از پایان، `https://<worker>.workers.dev/panel` را باز کنید و حساب مدیر را بسازید.

### راه ۱٫۵ — بدون گیت‌هاب: کپی/پیست (بدون ترمینال)

> 🧪 قبل از هر چیز، سلامت کل کد: `npm run verify` (۴۴ تست + پارس همه‌ی فایل‌ها + سازگاری با Workers)

اگر اتصال گیت‌هاب در Cloudflare منقضی شده (`Your GitHub authorization has expired`)،
کل Worker در **یک فایل** آماده است: [`dist/worker.js`](https://raw.githubusercontent.com/morymahrad-hue/panel/main/dist/worker.js)

1. فایل بالا را باز کنید → `Ctrl+A` → `Ctrl+C`
2. داشبورد → **Storage & Databases → D1** → یک دیتابیس با نام `vpn_panel` بسازید
3. داشبورد → **Workers & Pages → Create → Worker** → **Edit code** → کد نمونه را پاک کنید → `Ctrl+V` → **Deploy**
4. **Settings → Bindings → Add → D1 database** → variable name دقیقاً `DB` → همان دیتابیس
5. `https://<worker>.workers.dev/panel` را باز کنید

هیچ `npm` و هیچ اتصال گیت‌هابی لازم نیست. (بعد از تغییر کد: `npm run build:standalone`)
جزئیات در [DEPLOY.md](DEPLOY.md).

### راه ۲ — ترمینال (۳ دستور)

```bash
git clone https://github.com/morymahrad-hue/panel.git cf-vpn-panel
cd cf-vpn-panel && npm install
npx wrangler login      # یک بار، باز شدن مرورگر
npm run deploy          # ساخت خودکار D1 + انتشار
```

`npm run deploy` خودش دیتابیس `vpn_panel` را می‌سازد (با wrangler ۴ به بالا، از قابلیت
provisioning داخلی استفاده می‌کند) و اگر نسخه wrangler قدیمی باشد، دیتابیس را می‌سازد،
`database_id` را در `wrangler.toml` می‌نویسد و دوباره منتشر می‌کند.

اگر می‌خواهید مدیر از قبل ساخته شود:

```bash
npx wrangler secret put ADMIN_PASSWORD   # نام کاربری: admin
npm run deploy
```

### راه ۳ — انتشار خودکار با GitHub Actions

با هر `push` روی `main` منتشر می‌شود. دو Secret در ریپازیتوری بسازید:
`CLOUDFLARE_API_TOKEN` و `CLOUDFLARE_ACCOUNT_ID` (فایل `.github/workflows/deploy.yml` آماده است).

### راه ۴ — داشبورد Cloudflare (بدون نصب)

1. Workers & Pages → **Create** → **Worker** → نام دلخواه → Deploy.
2. D1 → **Create database** با نام `vpn_panel`.
3. در Worker → Settings → **Bindings** → Add → **D1 database**، variable name = `DB`.
4. کد را با `npm run deploy` منتشر کنید.

> 📘 راهنمای کامل و تصویری قدم‌به‌قدم: **[DEPLOY.md](DEPLOY.md)**

### بعد از دیپلوی (چک‌لیست)

1. `https://<آدرس>/panel` → ساخت حساب مدیر (فرم راه‌اندازی اولیه؛ فقط یک بار).
2. تنظیمات → «آدرس دامنه سرور» = دامنه واقعی Worker.
3. کاربران → **+ کاربر جدید** → 📋 → کپی لینک `vless://` یا اسکن QR.
4. Import در v2rayNG / Streisand / Hiddify / Clash → اتصال ✅
5. سلامت سرویس: `/health` باید `{"ok":true,"database":true}` بدهد.

## تنظیمات اولیه و امنیت

### متغیرها (Secrets)

| نام | توضیح |
|---|---|
| `ADMIN_USERNAME` | نام کاربری مدیر اولیه (پیش‌فرض `admin`) — فقط اگر می‌خواهید مدیر از قبل ساخته شود |
| `ADMIN_PASSWORD` | رمز مدیر اولیه؛ اگر تنظیم شود، فرم راه‌اندازی نمایش داده نمی‌شود |
| `PANEL_PASSWORD` | نام قدیمی/جایگزین `ADMIN_PASSWORD` |

```bash
npx wrangler secret put ADMIN_PASSWORD
```

اگر هیچ‌کدام تنظیم نشود، Worker اجازه می‌دهد **فقط یک بار** از طریق `/panel` حساب مدیر ساخته شود
(پس از ساخته شدن اولین مدیر، این مسیر قفل می‌شود).

### توصیه‌های امنیتی

- رمز قوی + ورود محدودشده (۸ تلاش در ۱۰ دقیقه برای هر IP).
- نشست‌ها JWT با `SameSite=Strict` و `HttpOnly`، محافظت CSRF با بررسی Origin.
- مسیر پنل را از دید عموم پنهان کنید (مرورگرها ایندکس نمی‌کنند؛ `noindex` ست شده است).
- گزینه «بلاک آی‌پی‌های داخلی» را **روشن** نگه دارید (جلوگیری از SSRF و سوءاستفاده).
- از پنل بکاپ JSON بگیرید و در جای امن نگه دارید (شامل UUID و رمزهاست).
- در صورت لو رفتن دسترسی، رمزها را از «ویرایش کاربر» تغییر دهید و لینک اشتراک جدید پخش کنید.

### دامنه اختصاصی (توصیه‌شده)

1. در داشبورد Cloudflare → Worker → Settings → **Domains & Routes** → Add custom domain.
2. مثلاً `vpn.example.com` را اضافه کنید (رکورد DNS خودکار ساخته می‌شود).
3. در پنل → تنظیمات → «آدرس دامنه سرور» = `vpn.example.com` و «SNI» = همان.

مزیت: دامنه شما در SNI دیده می‌شود، پایدارتر است و از `workers.dev` که ممکن است در برخی شبکه‌ها کند/فیلتر باشد فاصله می‌گیرد.

---

## اتصال کلاینت‌ها

پس از ساخت کاربر، از دکمه 📋 سه چیز در اختیار دارید: **لینک VLESS**، **لینک Trojan**، **QR Code** و **لینک اشتراک**.

| کلاینت | سیستم | روش |
|---|---|---|
| v2rayNG | Android | کپی لینک `vless://` → Import from clipboard (یا اسکن QR) |
| NekoBox / Hiddify | Android/iOS/Desktop | افزودن از لینک یا Subscription |
| Streisand | iOS | لینک `vless://` یا `trojan://` |
| Shadowrocket | iOS | لینک Base64 اشتراک |
| v2rayN | Windows | Import from clipboard / Subscription |
| Clash Verge / mihomo | همه | لینک `<sub>?target=clash` |
| sing-box / Hiddify | همه | لینک `<sub>?target=singbox` |
| v2ray-core دستی | همه | `<sub>?target=v2ray` (کانفیگ کامل JSON) |

**تنظیمات دستی** (اگر لازم شد):

- VLESS: `address` = دامنه، `port` = 443، `UUID` از پنل، `encryption` = none، `transport` = ws، `path` = `/ws`، `TLS` = on، `SNI` = دامنه، `Host` = دامنه، `ALPN` = `h2,http/1.1`، `fingerprint` = chrome.
- Trojan: مثل بالا با رمز Trojan و `path=/ws`.
- Shadowsocks: `method` = AES-256-GCM، رمز از پنل، **پلاگین v2ray-plugin** با `mode=websocket; tls; host=<دامنه>; path=/ws/<token>`.

> برای Shadowsocks هیچ URI استانداردی ترنسپورت WS را توصیف نمی‌کند، به همین دلیل این پروتکل از طریق
> پروفایل Clash یا sing-box (و بلوک تنظیمات دستی در پنل) ارائه می‌شود.

---

## لینک اشتراک

هر کاربر یک توکن مخفی دارد: `https://<domain>/sub/<token>`

| پارامتر | خروجی |
|---|---|
| `?target=base64` (پیش‌فرض) | لیست لینک‌ها به‌صورت Base64 (v2rayN/Shadowrocket) |
| `?target=plain` | لیست لینک‌ها به‌صورت متن |
| `?target=clash` | پروفایل کامل Clash/mihomo (VLESS + Trojan + SS) |
| `?target=singbox` | کانفیگ کامل sing-box |
| `?target=v2ray` | کانفیگ کامل v2ray-core با inboundهای socks/http |
| `?download=1` | همان خروجی به‌صورت فایل دانلودی |
| `/sub/<token>/info` | اطلاعات حجم و انقضا به‌صورت JSON |

بدون پارامتر، فرمت بر اساس **User-Agent** کلاینت انتخاب می‌شود (Clash → YAML، sing-box → JSON، بقیه → Base64).

### صفحه شخصی کاربر

هر کاربر یک صفحه اختصاصی هم دارد: `https://<domain>/s/<token>`
که حجم باقی‌مانده، تاریخ انقضا، QR Code و همه لینک‌ها را نشان می‌دهد — بدون نیاز به ورود به پنل.
توکن را می‌توانید از دکمه **🔄 توکن جدید** در پنجره جزئیات کاربر عوض کنید (لینک‌های قبلی باطل می‌شوند).

هدرهای استاندارد هم ارسال می‌شوند تا کلاینت حجم و انقضا را نشان دهد:

```
Subscription-Userinfo: upload=...; download=...; total=...; expire=...
profile-title: base64:...
profile-update-interval: 12
```

---

## پنل مدیریت

| بخش | کاربرد |
|---|---|
| **داشبورد** | آمار کلی، نمودار ۱۴ روزه، پرمصرف‌ترین کاربران، اطلاعات سرور و دکمه‌های کپی سریع |
| **کاربران** | ساخت/ویرایش/حذف، فیلتر و جستجو، عملیات گروهی، ریست مصرف، تمدید، تغییر حجم، مشاهده کانفیگ‌ها و QR |
| **اتصال‌ها** | لاگ اتصال‌ها (کاربر، پروتکل، مقصد، حجم، مدت، IP، کشور) با فیلتر و پاک‌سازی |
| **تنظیمات** | دامنه/پورت/مسیر/SNI/ALPN/fingerprint، پروتکل‌ها، امنیت، لاگ، فرمت اشتراک، صفحه عمومی، ریست ماهانه |
| **مدیران و توکن‌ها** | افزودن مدیر، تغییر رمز، ساخت/حذف توکن API |
| **پشتیبان‌گیری** | دانلود JSON کامل و بازیابی (با گزینه جایگزینی) |
| **راهنما** | آموزش اتصال، محدودیت‌های واقعی، نمونه API و عیب‌یابی |

نکته: نسخه کاربران در `sub_token` خلاصه می‌شود؛ اگر توکنی لو رفت از «ویرایش» نماد توکن را عوض کنید
(با تغییر UUID/رمزها هم می‌توانید دسترسی را قطع کنید).

---

## API

همه مسیرها JSON هستند. احراز هویت با کوکی نشست یا هدر `X-API-Token` (توکن را از پنل بسازید).

```bash
# ورود
curl -c cookies.txt -X POST https://<domain>/api/auth/login \
  -H 'content-type: application/json' \
  -d '{"username":"admin","password":"..."}'

# ساخت کاربر (حجم ۵۰ گیگ، ۳۰ روز)
curl -b cookies.txt -X POST https://<domain>/api/users \
  -H 'content-type: application/json' \
  -d '{"name":"ali","quota_gb":50,"expire_days":30}'

# لیست / جستجو / صفحه‌بندی
curl -b cookies.txt 'https://<domain>/api/users?page=1&perPage=20&status=active&search=ali'

# کانفیگ‌ها و لینک اشتراک یک کاربر
curl -b cookies.txt https://<domain>/api/users/1/links

# آمار کلی
curl -b cookies.txt https://<domain>/api/stats/overview

# با توکن API (بدون کوکی)
curl -H 'x-api-token: vp_xxx' https://<domain>/api/users
```

| متد | مسیر | توضیح |
|---|---|---|
| POST | `/api/auth/login` \| `/setup` \| `/logout` \| `/password` | احراز هویت |
| GET | `/api/auth/status` \| `/me` | وضعیت نشست |
| GET/POST | `/api/users` | لیست/ساخت |
| GET/PATCH/DELETE | `/api/users/:id` | جزئیات/ویرایش/حذف |
| POST | `/api/users/:id/reset` | ریست مصرف |
| GET | `/api/users/:id/links`, `/api/users/:id/logs` | کانفیگ‌ها، لاگ کاربر |
| POST | `/api/users/bulk` | عملیات گروهی (`enable`,`disable`,`delete`,`reset`,`extend`,`quota`) |
| GET | `/api/stats/overview` | آمار |
| GET/DELETE | `/api/logs` | لاگ اتصال‌ها |
| GET/PUT | `/api/settings` | تنظیمات |
| GET/POST | `/api/admins`, `/api/tokens` | مدیران و توکن‌ها |
| GET/POST | `/api/backup`, `/api/backup/restore` | پشتیبان |
| GET | `/health` | سلامت سرویس |

---

## ساختار پروژه

```
.
├── src/
│   ├── index.js              # روتر اصلی Worker (API / پنل / اشتراک / پروکسی / cron)
│   ├── api/                  # لایه JSON API
│   │   ├── index.js          # جدول مسیرها + احراز هویت + CSRF
│   │   ├── auth.js users.js system.js public.js sub.js helpers.js
│   ├── lib/
│   │   ├── crypto.js         # SHA-224 / MD5 / PBKDF2 / JWT / UUID (با WebCrypto)
│   │   ├── store.js          # لایه D1: کاربران، تنظیمات، آمار، لاگ، بکاپ
│   │   ├── schema.js         # تعریف جدول‌ها (منبع واحد) → schema.sql
│   │   ├── settings.js       # کاتالوگ تنظیمات + اعتبارسنجی
│   │   ├── links.js          # ساخت vless/trojan/ss + Clash + sing-box + اشتراک
│   │   ├── auth.js           # نشست JWT و توکن API
│   │   ├── qr.js             # تولید QR به‌صورت SVG
│   │   └── utils.js          # ابزارها: بایت، تاریخ، IP، کوکی، HTTP
│   ├── proxy/
│   │   ├── index.js          # دیسپچر WebSocket + تشخیص خودکار پروتکل
│   │   ├── vless.js          # پیاده‌سازی VLESS
│   │   ├── trojan.js         # پیاده‌سازی Trojan
│   │   ├── shadowsocks.js    # AEAD (AES-GCM) + HKDF-SHA1 + EVP_BytesToKey
│   │   ├── relay.js          # تونل دوطرفه، شمارش ترافیک، بافر استریم
│   │   └── guard.js          # احراز/سهمیه/محدودیت مقصد
│   ├── ui/setup.js           # صفحه راهنما وقتی D1 وصل نیست
│   └── vendor/qrcode.mjs     # انکودر QR (MIT، vendored)
├── public/                   # UI پنل و صفحه فرود (Workers Assets)
│   ├── index.html panel.html
│   └── assets/{core,app,dashboard,users,settings,logs,access,backup,help}.js + style.css
├── tests/{unit.test.mjs,e2e.mjs}
├── scripts/{gen-schema.mjs,setup.mjs}
├── schema.sql                # خروجی خودکار از src/lib/schema.js
├── wrangler.toml
└── .github/workflows/        # CI + انتشار خودکار
```

---

## توسعه و تست

```bash
npm run dev            # اجرای محلی (miniflare + D1 محلی) روی http://127.0.0.1:8787
npm test               # ۳۹ تست واحد (crypto, links, guard, parser, QR …)
npm run test:e2e       # تست انتها-به-انتها روی همان سرور dev
npm run schema:build   # بازتولید schema.sql از src/lib/schema.js
npm run deploy
```

`tests/e2e.mjs` واقعاً:

1. حساب مدیر می‌سازد، تنظیمات را می‌نویسد و یک کاربر ایجاد می‌کند.
2. لینک‌ها و فرمت‌های اشتراک (base64/clash/sing-box) و QR را بررسی می‌کند.
3. یک سرور TCP اکو محلی بالا می‌آورد و از طریق **VLESS**، **Trojan** و **Shadowsocks** داده واقعی عبور می‌دهد.
4. محافظت‌ها را تست می‌کند (پورت مسدود، UUID ناشناس، محدودیت مقصد).

---

## عیب‌یابی

| نشانه | علت / راه‌حل |
|---|---|
| صفحه سفید یا «D1 لازم است» | Binding دیتابیس نیست: `npm run setup` یا افزودن Binding با نام `DB` |
| `/health` جواب می‌دهد اما پنل نه | Assets منتشر نشده‌اند؛ با `npm run deploy` (نه ویرایش سریع) انتشار دهید |
| کلاینت وصل نمی‌شود | دامنه/SNI را در تنظیمات چک کنید، `path` باید `/ws` باشد، TLS روشن باشد |
| خطای ۴۰۳ `unknown account` | UUID/رمز با پنل نمی‌خواند؛ کانفیگ را دوباره کپی کنید |
| خطای ۴۰۳ `private address` | مقصد داخلی است؛ این محافظت عمدی است |
| خطای ۴۰۳ `traffic limit reached` | حجم کاربر تمام شده؛ از پنل حجم یا ریست بدهید |
| قطع بعد از چند دقیقه | حجم/انقضا اعمال می‌شود یا اتصال همزمان محدود شده است |
| سرعت پایین/قطعی در `workers.dev` | دامنه اختصاصی وصل کنید؛ `workers.dev` در برخی شبکه‌ها محدود است |
| «۱۰۰ هزار درخواست» | سقف پلن رایگان Workers؛ ارتقا یا کاهش کاربران همزمان |

---

## مسئولیت و قوانین

* استفاده از این پروژه باید با **قوانین Cloudflare** (Acceptable Use) و قوانین محلی کشور شما سازگار باشد.
* پروکسی کردن ترافیک به زیرساخت داخلی Cloudflare، حملات، اسپم، و دسترسی به محتوای غیرقانونی ممنوع است.
  این پنل به‌صورت پیش‌فرض آی‌پی‌های خصوصی و پورت‌های حساس را می‌بندد، اما مسئولیت نهایی با اپراتور (شما) است.
* مصرف پلن رایگان به سقف روزانه محدود است؛ برای استفاده سنگین، پلن Paid را در نظر بگیرید.
* پروژه بدون هیچ ضمانتی ارائه می‌شود (MIT). پیش از استفاده تجاری، سیاست‌ها را مرور کنید.

---

## لایسنس

MIT — استفاده، تغییر و انتشار آزاد است. QR encoder از `qrcode-generator` (© Kazuhiko Arase، MIT) استفاده می‌کند.
