#!/usr/bin/env node
/**
 * One-shot deployment helper.
 *
 *   1. installs nothing — expects `wrangler` to be available (npm install first)
 *   2. creates the D1 database if it does not exist yet
 *   3. writes its id into wrangler.toml
 *   4. optionally pushes the admin bootstrap password as a secret
 *
 * Usage:  node scripts/setup.mjs [--db-name vpn_panel] [--password secret]
 */
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const argValue = (name, fallback) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 && args[i + 1] ? args[i + 1] : fallback;
};

const DB_NAME = argValue('db-name', 'vpn_panel');
const PASSWORD = argValue('password', '');
const WRANGLER = existsSync(join(root, 'node_modules/.bin/wrangler'))
  ? join(root, 'node_modules/.bin/wrangler')
  : 'wrangler';

function run(cmdArgs, { ignoreError = false } = {}) {
  try {
    return execFileSync(WRANGLER, cmdArgs, { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
  } catch (err) {
    if (ignoreError) return null;
    console.error(err.stdout || '', err.stderr || '', err.message);
    process.exit(1);
  }
}

console.log('▶ checking wrangler…');
const version = run(['--version'], { ignoreError: true });
if (!version) {
  console.error('wrangler not found. Run `npm install` first.');
  process.exit(1);
}
console.log(`  ${version.trim().split('\n')[0]}`);

const tomlPath = join(root, 'wrangler.toml');
let toml = readFileSync(tomlPath, 'utf8');
const currentId = /database_id\s*=\s*"([^"]+)"/.exec(toml)?.[1];
const configured = currentId && !/REPLACE_WITH/i.test(currentId) && !/^0{8}-0{4}-0{4}-0{4}-0{12}$/.test(currentId);

let databaseId = configured ? currentId : null;

if (!databaseId) {
  console.log(`▶ creating D1 database "${DB_NAME}"…`);
  const out = run(['d1', 'create', DB_NAME], { ignoreError: true }) || '';
  const match =
    /database_id\s*=\s*"([0-9a-f-]{36})"/i.exec(out) ||
    /"uuid"\s*:\s*"([0-9a-f-]{36})"/i.exec(out) ||
    /([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})/i.exec(out);
  if (match) {
    databaseId = match[1];
    console.log(`  created: ${databaseId}`);
  } else {
    console.log('  could not detect the created database id automatically.');
    console.log(out.trim().slice(0, 800));
    console.log('\nOpen the Cloudflare dashboard → D1 → ' + DB_NAME + ' and paste its id into wrangler.toml.');
  }
}

if (databaseId) {
  toml = toml.replace(/database_id\s*=\s*"[^"]*"/, `database_id = "${databaseId}"`);
  writeFileSync(tomlPath, toml);
  console.log('✔ wrangler.toml updated');
}

if (PASSWORD) {
  console.log('▶ storing ADMIN_PASSWORD secret…');
  try {
    execFileSync(WRANGLER, ['secret', 'put', 'ADMIN_PASSWORD'], {
      cwd: root,
      input: `${PASSWORD}\n`,
      stdio: ['pipe', 'inherit', 'inherit'],
    });
    console.log('✔ secret stored (admin / your password)');
  } catch {
    console.log('  failed to store the secret — you can do it later with `wrangler secret put ADMIN_PASSWORD`');
  }
}

console.log('\nNext step:  npm run deploy');
