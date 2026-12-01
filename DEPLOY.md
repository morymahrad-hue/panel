# 🚀 راهنمای دیپلوی — قدم به قدم

سه راه دارید. **راه اول** ساده‌ترین است و هیچ ترمینالی لازم ندارد.
هر سه راه به یک نتیجه می‌رسند: یک آدرس `https://…workers.dev` که پنل روی `/panel` آن است.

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
