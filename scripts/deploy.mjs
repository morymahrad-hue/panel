#!/usr/bin/env node
/**
 * One-command deployment.
 *
 *   npm run deploy
 *
 * What it does:
 *   1. runs `wrangler deploy` (recent wrangler versions provision the D1
 *      database automatically because `database_id` is omitted in wrangler.toml)
 *   2. if the running wrangler is older and refuses to deploy without a
 *      database id, it creates `vpn_panel`, writes the id into wranguer.toml and
 *      retries once
 *   3. prints the panel URL and the next steps
 */
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const WRANGLER = existsSync(join(root, 'node_modules/.bin/wrangler'))
  ? join(root, 'node_modules/.bin/wrangler')
  : 'wrangler';
const DB_NAME = process.env.DB_NAME || 'vpn_panel';

function run(args, { quiet = false } = {}) {
  const result = spawnSync(WRANGLER, args, {
    cwd: root,
    encoding: 'utf8',
    env: { ...process.env, WRANGLER_SEND_METRICS: 'false' },
  });
  const output = `${result.stdout || ''}${result.stderr || ''}`;
  if (!quiet) process.stdout.write(output);
  return { status: result.status ?? 1, output, error: result.error };
}

console.log('▶ CF VPN Panel — deploy\n');

const version = run(['--version'], { quiet: true });
if (!version.output.trim()) {
  console.error('✘ wrangler پیدا نشد. اول `npm install` را اجرا کنید.');
  process.exit(1);
}
console.log(`  ${version.output.trim().split('\n')[0]}\n`);

console.log('▶ 1/1 انتشار Worker …\n');
let deploy = run(['deploy']);

const needsDatabase =
  deploy.status !== 0 &&
  /database_id|database id|D1 database|provision|binding .*DB/i.test(deploy.output) &&
  !/authentication|not logged in|Unauthorized|10000/i.test(deploy.output);

if (needsDatabase) {
  console.log(`\n⚠ این نسخه از wrangler نمی‌تواند دیتابیس را خودکار بسازد — ساخت «${DB_NAME}» …\n`);
  const created = run(['d1', 'create', DB_NAME]);
  const match =
    /([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})/i.exec(created.output) || null;
  if (!match) {
    console.error('\n✘ ساخت دیتابیس ناموفق بود. یک D1 با نام vpn_panel در داشبورد بسازید و');
    console.error('  شناسه‌اش را در wrangler.toml در مقدار database_id بگذارید، سپس دوباره اجرا کنید.');
    process.exit(1);
  }
  const id = match[1];
  const tomlPath = join(root, 'wrangler.toml');
  let toml = readFileSync(tomlPath, 'utf8');
  if (/database_id\s*=/.test(toml.replace(/^\s*#.*$/gm, ''))) {
    toml = toml.replace(/^(\s*(?!#).*database_id\s*=\s*)"[^"]*"/m, `$1"${id}"`);
  } else {
    toml = toml.replace(/(\[\[d1_databases\]\][\s\S]*?binding\s*=\s*"DB")/, `$1\ndatabase_id = "${id}"`);
  }
  writeFileSync(tomlPath, toml);
  console.log(`  ✔ دیتابیس ساخته شد: ${id}\n`);
  console.log('▶ انتشار دوباره …\n');
  deploy = run(['deploy']);
}

if (deploy.status !== 0) {
  console.error('\n✘ انتشار ناموفق بود. خروجی بالا را ببینید.');
  console.error('  اگر خطای ورود می‌دهد:  npx wrangler login');
  process.exit(deploy.status || 1);
}

const url = /https:\/\/[a-z0-9.-]+\.workers\.dev/i.exec(deploy.output)?.[0] || '';
const panelUrl = url ? `${url}/panel` : 'https://<your-worker>.workers.dev/panel';

console.log(`
✅ پروژه منتشر شد!

  پنل مدیریت:  ${panelUrl}
  وضعیت سرویس:  ${url ? `${url}/health` : '<worker-url>/health'}

قدم‌های بعدی:
  1) آدرس پنل را باز کنید و حساب مدیر را بسازید (فرم راه‌اندازی اولیه)
  2) تنظیمات → «آدرس دامنه سرور» را روی دامنه واقعی Worker بگذارید
  3) کاربران → کاربر جدید → روی 📋 بزنید و لینک/QR را در کلاینت وارد کنید
  4) (اختیاری و توصیه‌شده) یک دامنه اختصاصی به Worker وصل کنید
`);
