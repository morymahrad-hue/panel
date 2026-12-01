# 🚀 راهنمای دیپلوی — قدم به قدم

چهار راه دارید. **راه اول** ساده‌ترین است و هیچ ترمینالی لازم ندارد.
همه‌ی راه‌ها به یک نتیجه می‌رسند: یک آدرس `https://…workers.dev` که پنل روی `/panel` آن است.

> ⚠️ **اگر هنگام دیپلوی این خطا را دیدید:**
> `Your GitHub authorization has expired. Please reauthorize your GitHub connection…`
> یعنی اتصال گیت‌هاب در حساب Cloudflare شما منقضی شده — مشکل از کد نیست.
> **راه حل ۱۰ ثانیه‌ای:** برو به [github.com/settings/installations](https://github.com/settings/installations) →
> کنار **Cloudflare Workers and Pages** بزن **Configure** → اگر لازم شد **Reinstall** →
> مطمئن شو دسترسی به ریپازیتوری `panel` تیک خورده → بعد دکمه Deploy را دوباره بزن.
> اگر درست نشد، **راه ۴ (کپی/پیست، بدون گیت‌هاب)** را استفاده کن؛ هیچ اتصال گیت‌هابی لازم ندارد.

---

## راه ۱ — دکمه Deploy (بدون ترمینال) ✅ توصیه‌شده

### قدم ۱: دکمه را بزنید

[![Deploy to Cloudflare](https://deploy.workers.cloudflare.com/button)](https://deploy.workers.cloudflare.com/?url=https://github.com/morymahrad-hue/panel)

### قدم ۲: اجازه‌ها را تایید کنید

1. **GitHub** → `Authorize Cloudflare` (یک کپی از پروژه در حساب گیت‌هاب خودتان ساخته می‌شود).
2. **Cloudflare** → `Allow` (به Cloudflare اجازه می‌دهد Worker بسازد و دیتابیس D1 ایجاد کند).

### قدم ۳: Deploy

روی **Create and deploy** بزنید. حدود ۱ تا ۲ دقیقه طول می‌کشد.

در این فاصله Cloudflare:

- کد را نصب و بیلد می‌کند،
- یک دیتابیس **D1** با نام `vpn_panel` می‌سازد و به Worker وصل می‌کند،
- جدول‌های پنل را در اولین بازدید خودکار می‌سازد.

### قدم ۴: پنل را باز کنید

آدرسی که نشان داده می‌شود را باز کنید و `/panel` را به آخرش اضافه کنید:

```
https://<نام-دلخواه>.<زیردامنه>.workers.dev/panel
```

> باز کردن خودِ آدرس اصلی هم شما را به `/panel` می‌فرستد، تا وقتی که مدیر ساخته نشده باشد.

فرم **راه‌اندازی اولیه** می‌آید → نام کاربری و رمز مدیر را بسازید. تمام.

اگر به‌جای فرم، صفحه‌ی «اتصال دیتابیس لازم است» آمد → [بخش عیب‌یابی](#اگر-دیتابیس-خودکار-ساخته-نشد) را ببینید (۳۰ ثانیه کار دارد).

---

## راه ۱٫۵ — بدون گیت‌هاب: کپی/پیست یک فایل (بدون ترمینال) 🔑

اگر اتصال گیت‌هاب خراب است یا اصلاً نمی‌خواهید ریپازیتوری وصل کنید، کل Worker در **یک فایل** آماده است.
هیچ بیلد، هیچ `npm`، هیچ گیت‌هابی لازم نیست — فقط کپی و پیست در داشبورد Cloudflare.

### قدم ۱: فایل را باز کنید
👉 [**dist/worker.js**](https://raw.githubusercontent.com/morymahrad-hue/panel/main/dist/worker.js)

صفحه که باز شد: `Ctrl+A` (انتخاب همه) و بعد `Ctrl+C` (کپی).
> روی موبایل: دکمه‌ی گزینه‌ها → «Select all» → «Copy». برای این روش بهتر است از کامپیوتر استفاده کنید.

### قدم ۲: دیتابیس را بسازید
داشبورد Cloudflare → **Storage & Databases** → **D1 SQL Database** → **Create** →
اسم: `vpn_panel` → **Create**.

### قدم ۳: Worker را بسازید
داشبورد → **Workers & Pages** → **Create** → **Worker** → اسم دلخواه (مثلاً `vpn-panel`) → **Deploy**.

### قدم ۴: کد را جایگزین کنید
روی Worker تازه → **Edit code** → کل کد نمونه را پاک کنید (`Ctrl+A` و `Delete`) →
`Ctrl+V` (چیزی که کپی کرده بودید) → **Deploy** (بالا سمت راست).

### قدم ۵: دیتابیس را وصل کنید
همان Worker → **Settings** → **Bindings** → **Add** → **D1 database** →
**Variable name** را دقیقاً بنویسید `DB` → دیتابیس `vpn_panel` را انتخاب کنید → **Save/Deploy**.

### قدم ۶: پنل را باز کنید
آدرس Worker + `/panel` → ساخت ادمین → بقیه‌ی مراحل مثل [چک‌لیست بعد از دیپلوی](#بعد-از-دیپلوی--چک-لیست-۴-قدمی).

> **نکته:** اگر بعداً کد را تغییر دادید، فقط `npm run build:standalone` بزنید تا `dist/worker.js`
> دوباره ساخته شود و دوباره همان فایل را پیست کنید.
> تست‌شده: همین فایل تک‌نفره با ۲۸ تست e2e کامل (ورود، ساخت کانفیگ، `/ws`، اشتراک، QR) پاس می‌شود.

---

## راه ۲ — ترمینال (۳ دستور)

```bash
git clone https://github.com/morymahrad-hue/panel.git cf-vpn-panel
cd cf-vpn-panel
npm install
npx wrangler login        # مرورگر باز می‌شود → Allow
npm run deploy            # دیتابیس را می‌سازد + منتشر می‌کند
```

خروجی آخر آدرس پنل شماست. همین.

اگر بخواهید از همان ابتدا حساب مدیر هم ساخته شود:

```bash
npx wrangler secret put ADMIN_PASSWORD     # رمز دلخواه را وارد کنید (نام کاربری: admin)
npm run deploy
```

---

## راه ۳ — انتشار خودکار با GitHub Actions

مناسب وقتی می‌خواهید هر تغییر با `push` روی `main` خودکار منتشر شود.

1. یک **API Token** در Cloudflare بسازید: My Profile → API Tokens → Create Token → قالب
   **Edit Cloudflare Workers** → بسازید و کپی کنید.
2. `Account ID` را از صفحه Workers & Pages بردارید.
3. در گیت‌هاب: Settings → Secrets and variables → Actions → دو Secret بسازید:
   - `CLOUDFLARE_API_TOKEN`
   - `CLOUDFLARE_ACCOUNT_ID`
4. فایل `.github/workflows/deploy.yml` از قبل آماده است؛ با هر push روی `main` اجرا می‌شود.

---

## بعد از دیپلوی — چک‌لیست ۴ قدمی

| # | کار | کجا |
|---|---|---|
| ۱ | ساخت حساب مدیر | `/panel` → فرم راه‌اندازی اولیه |
| ۲ | تنظیم «آدرس دامنه سرور» روی دامنه واقعی | پنل → تنظیمات → اتصال و پروتکل‌ها |
| ۳ | ساخت کاربر | پنل → کاربران → ➕ کاربر جدید |
| ۴ | گرفتن کانفیگ و اتصال | روی 📋 بزنید → لینک `vless://` یا QR → Import در v2rayNG / Streisand / Hiddify |

بررسی سلامت سرویس: `https://<آدرس>/health` باید `{"ok":true,"database":true}` بدهد.

---

## دامنه اختصاصی (اختیاری اما توصیه‌شده)

1. دامنه‌تان باید در Cloudflare باشد (Nameserverها روی Cloudflare).
2. Workers & Pages → Worker شما → **Settings** → **Domains & Routes** → **Add** → **Custom domain**.
3. `vpn.example.com` را وارد و تایید کنید (رکورد DNS خودکار ساخته می‌شود).
4. در پنل → تنظیمات → «آدرس دامنه سرور» = `vpn.example.com` و «SNI» = همان → ذخیره.

مزیت: ظاهر عادی، پایدارتر، و در بعضی شبکه‌ها سریع‌تر از `workers.dev`.

---

## اگر دیتابیس خودکار ساخته نشد

خیلی ساده، یک‌بار دستی انجام دهید:

1. Cloudflare → **Workers & Pages** → **D1 SQL Database** → **Create database** → نام: `vpn_panel`.
2. Worker خود را باز کنید → **Settings** → **Bindings** → **Add** → **D1 database**:
   - Variable name: `DB`  ← **دقیقاً همین**
   - D1 database: `vpn_panel`
   → Save / Deploy.
3. صفحه را رفرش کنید. تمام؛ جدول‌ها خودکار ساخته می‌شوند.

> اگر با ترمینال کار می‌کنید: `npm run setup` همین کار را در ۵ ثانیه انجام می‌دهد.

---

## اگر ادیتور یا گیت‌هاب «خطا» نشان می‌دهد

اول یک نکته: کل کد به‌صورت خودکار چک می‌شود. روی کامپیوتر خودتان (اگر Node دارید):

```bash
npm run verify
```

خروجی سالم چنین است:

```
✅ syntax of every module (node --check) — 46 files
✅ imports resolve (only cloudflare:sockets is external)
✅ no Workers-incompatible APIs
✅ no ICU-dependent formatting on the server
✅ unit tests — 44 passed, 0 failed
✅ shipped bundles parse — worker.js 360KB, probe.js 4KB, worker.min.js 274KB
✅ 6/6 checks passed
```

### سه نوع «خطا» که واقعاً خطای کد نیست

| چه می‌بینید | معنی | کار |
|---|---|---|
| **✗ قرمز روی GitHub Actions** با نام *Deploy to Cloudflare* | فقط چون سکرت `CLOUDFLARE_API_TOKEN` ست نشده. کد سالم است. | حالا به‌جای ✗، پیام زرد «Deploy skipped» با راهنما می‌دهد |
| **خطای ادیتور داشبورد روی `export default`** | Worker شما از نوع *Service Worker* (قدیمی) است، نه *Module*. | یک Worker **تازه** بسازید (Create → Worker)؛ آن‌ها Module هستند |
| **قرمز شدن بخشی از فایل بعد از پیست** | پیست ناقص/بریده شده (فایل بزرگ + کپی ناتمام) | فایل را دوباره از **Raw** کپی کنید و مطمئن شوید تا آخر اسکرول شده |

### دو فایل آماده (هر کدام را خواستید)

| فایل | حجم | مناسب برای |
|---|---|---|
| [`dist/worker.js`](https://github.com/morymahrad-hue/panel/blob/main/dist/worker.js) | ۳۶۰KB | **پیشنهادی** — خوانا و مرتب، ادیتور داشبورد راحت بازش می‌کند |
| [`dist/worker.min.js`](https://github.com/morymahrad-hue/panel/blob/main/dist/worker.min.js) | ۲۷۴KB | همان کد در یک خط — برای اینترنت/پیست کندتر |

هر دو از یک منبع ساخته می‌شوند: `npm run build:standalone`.

---

## خطای `Error 1101 — Worker threw exception`

این خطا یعنی کد در لحظه‌ی اجرا یک استثنا پرت کرده و Cloudflare به‌جای پیام واقعی، صفحه‌ی 1101 را نشان می‌دهد.
از نسخه‌ی فعلی، پنل **هیچ خطایی را بیرون نمی‌دهد**: به‌جای 1101 یک صفحه‌ی فارسی می‌بینید که علت دقیق را می‌نویسد.

### قدم ۰ — فایل آزمایشی (۳۰ ثانیه، مهم‌ترین قدم)
فایل کوچک [`dist/probe.js`](https://github.com/morymahrad-hue/panel/blob/main/dist/probe.js) (۳.۸KB) را در همان Worker
پیست کنید (Edit code → `Ctrl+A` → `Delete` → `Ctrl+V` → Deploy) و آدرس Worker را باز کنید.

| نتیجه | معنی |
|---|---|
| متن ساده‌ی `CF VPN Panel — PROBE` با ✅ | داشبورد، پیست و اجرای Worker سالم است → مشکل در فایل اصلی است (احتمالاً پیست ناقص/قدیمی) → `dist/worker.js` جدید را دوباره پیست کنید |
| همان `Error 1101` | مشکل از حساب یا دیپلوی است، نه از کد → لاگ‌ها (Logs → Live) را نگاه کنید |

بعد از تست، دوباره `dist/worker.js` را پیست کنید.

### قدم ۱ — ببینید کدام مسیر خراب است
| آدرسی که باز می‌کنید | اگر درست باشد یعنی |
|---|---|
| `/health` | Worker بالا آمده و کد سالم است — و **شماره‌ی بیلد** را نشان می‌دهد: `{"ok":true,"build":"2026-12-01 14:44Z",…}` (اگر `build` نبود، کد قدیمی روی Worker است) |
| `/__diag` | گزارش کامل: اتصال DB، جدول‌ها، تنظیمات، تعداد ادمین |
| `/` | ریدایرکت به `/panel` |

اگر **`/health` هم 1101 می‌دهد** ⇒ مشکل در بیلد/دیپلوی است، نه دیتابیس: دوباره دیپلوی کنید.

### قدم ۲ — صفحه‌ی خطا را بخوانید
آدرس را دوباره باز کنید؛ اگر خطایی رخ دهد، صفحه‌ای فارسی با این جدول می‌آید:
مسیر، نوع خطا، پیام، «اتصال دیتابیس ✅/❌». همان **پیام** را بخوانید (یا اسکرین‌شات بگیرید).

### قدم ۳ — `/__diag`
`https://<worker>.workers.dev/__diag` یک گزارش JSON می‌دهد؛ هر بخش جدا تست می‌شود:

```json
{"ok":false,"checks":[
  {"name":"env.DB binding","ok":false,"detail":"binding \"DB\" is missing — add a D1 database named exactly DB"},
  ...
]}
```
> این صفحه فقط **قبل از ساخت ادمین** باز است (دقیقاً وقتی لازمش دارید). بعد از ساخت ادمین، اگر خواستید:
> در `wrangler.toml` زیر `[vars]` بنویسید `DIAG_TOKEN = "یک-رمز-دلخواه"` و `?token=یک-رمز-دلخواه` را به آدرس اضافه کنید.

### قدم ۴ — تست خود صفحه‌ی خطا
`/__boom` عمداً خطا می‌دهد. اگر صفحه‌ی فارسی خطا را دیدید، یعنی مکانیزم خطاگیری سالم است.

### رایج‌ترین علت‌ها
1. **binding دیتابیس**: در Settings → Bindings باید D1 با variable name دقیقاً `DB` باشد (حساس به حرف بزرگ/کوچک).
2. **دیتابیس ساخته نشده**: D1 با نام `vpn_panel` بسازید و وصل کنید؛ جدول‌ها خودکار ساخته می‌شوند.
3. **کد قدیمی روی Worker**: یک بار دیگر دیپلوی کنید.
4. **لاگ دقیق**: داشبورد → Worker → **Logs** → Live، یا `npx wrangler tail`.

---

## بروزرسانی نسخه

```bash
git pull
npm install
npm run deploy
```

یا اگر از دکمه/GitHub استفاده می‌کنید: در فایل‌های گیت‌هاب خودتان **Sync fork** بزنید.
پشتیبان کاربران همیشه از پنل → **پشتیبان‌گیری → دانلود** در دسترس است (قبل از هر بروزرسانی بگیرید).

---

## پاک کردن همه‌چیز

1. Workers & Pages → Worker → **Settings** → Delete.
2. D1 → دیتابیس `vpn_panel` → Delete.
3. (اختیاری) ریپازیتوری ساخته‌شده در گیت‌هاب → Settings → Delete repository.

---

## هزینه

- **Workers**: پلن رایگان روزانه ۱۰۰٬۰۰۰ درخواست (هر اتصال WebSocket یک درخواست حساب می‌شود).
- **D1**: پلن رایگان ۵ میلیون خواندن/روزنوشته در روز — برای صدها کاربر کافی است.
- **دامنه**: اگر از `workers.dev` استفاده کنید صفر تومان.

---

## مهم‌ترین محدودیت فنی (حتماً بخوانید)

WireGuard / OpenVPN روی Cloudflare Workers **غیرممکن** است (Workers سوکت UDP ورودی ندارد).
این پروژه به‌جای آن **VLESS / Trojan / Shadowsocks روی WebSocket** می‌سازد که واقعاً وصل می‌شود
و با v2rayNG، NekoBox، Hiddify، Streisand، Clash، sing-box و v2rayN کار می‌کند. UDP (بازی/تماس صوتی) هم
از تونل عبور نمی‌کند.
