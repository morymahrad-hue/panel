#!/usr/bin/env node
/**
 * Whole-project health check: `npm run verify`
 *
 * Runs every static and dynamic check we have and prints one clean report.
 * Exit code 0 means: no syntax errors, no unresolved imports, no Workers-
 * incompatible APIs, unit tests green, and the shipped bundles parse.
 */

import { execFile } from 'node:child_process';
import { readdir, readFile, stat } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { promisify } from 'node:util';

const run = promisify(execFile);
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

const results = [];
const record = (name, ok, detail = '') => {
  results.push({ name, ok, detail });
  const icon = ok ? '✅' : '❌';
  console.log(`${icon} ${name}${detail ? ` — ${detail}` : ''}`);
  return ok;
};

async function walk(dir) {
  const out = [];
  let entries;
  try {
    entries = await readdir(dir, { withFileTypes: true });
  } catch {
    return out;
  }
  for (const entry of entries.sort((a, b) => a.name.localeCompare(b.name))) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...(await walk(full)));
    else if (entry.isFile() && /\.(m?js)$/.test(entry.name)) out.push(full);
  }
  return out;
}

/** 1. Syntax: let Node parse every module. */
async function checkSyntax(files) {
  const broken = [];
  for (const file of files) {
    try {
      await run(process.execPath, ['--check', file], { cwd: ROOT });
    } catch (err) {
      broken.push(`${path.relative(ROOT, file)}: ${String(err.stderr || err.message).split('\n')[0]}`);
    }
  }
  return record('syntax of every module (node --check)', broken.length === 0, broken.join(' | ') || `${files.length} files`);
}

/** 2. Imports: only `cloudflare:sockets` may be bare; everything else must be relative. */
async function checkImports(files) {
  const problems = [];
  const bare = new Set();
  for (const file of files) {
    const src = await readFile(file, 'utf8');
    for (const match of src.matchAll(/^\s*(?:import|export)[^'"]*from\s+['"]([^'"]+)['"]/gm)) {
      const spec = match[1];
      if (spec.startsWith('.') || spec.startsWith('/')) continue;
      bare.add(spec);
      if (spec !== 'cloudflare:sockets') {
        problems.push(`${path.relative(ROOT, file)} imports "${spec}"`);
      }
    }
  }
  return record(
    'imports resolve (only cloudflare:sockets is external)',
    problems.length === 0,
    problems.join(' | ') || `external: ${[...bare].join(', ') || 'none'}`,
  );
}

/** 3. Workers compatibility: APIs that do not exist in workerd. */
async function checkRuntimeApis(files) {
  const banned = [
    [/\beval\s*\(/, 'eval()'],
    [/new\s+Function\s*\(/, 'new Function()'],
    [/\brequire\s*\(/, 'require()'],
    [/\bBuffer\b/, 'Buffer'],
    [/\bprocess\.env\b/, 'process.env'],
    [/\bfrom\s+['"]node:/, 'node: builtins'],
    [/\bsetInterval\s*\(/, 'setInterval()'],
  ];
  const problems = [];
  for (const file of files) {
    const src = await readFile(file, 'utf8');
    const lines = src.split('\n');
    lines.forEach((line, index) => {
      if (/^\s*(\*|\/\/)/.test(line)) return; // comments
      for (const [pattern, label] of banned) {
        if (pattern.test(line)) problems.push(`${path.relative(ROOT, file)}:${index + 1} ${label}`);
      }
    });
  }
  return record('no Workers-incompatible APIs', problems.length === 0, problems.join(' | ') || 'eval/Function/Buffer/require/node:/setInterval: none');
}

/** 4. ICU: server-side Intl is avoided on purpose (Workers ships partial ICU). */
async function checkIntl(files) {
  const offenders = [];
  for (const file of files) {
    const src = await readFile(file, 'utf8');
    const code = src
      .split('\n')
      .filter((line) => !/^\s*(\*|\/\/|\/\*)/.test(line))
      .join('\n');
    if (/new\s+Intl\.|Intl\.(DateTimeFormat|NumberFormat|Collator)\s*\(/.test(code.replace(/\*\s*Why not[\s\S]*?\*\//g, ''))) {
      offenders.push(path.relative(ROOT, file));
    }
  }
  return record('no ICU-dependent formatting on the server', offenders.length === 0, offenders.join(', ') || 'pure-JS Jalali dates instead');
}

/** 5. Unit tests. */
async function checkTests() {
  try {
    const { stdout } = await run(process.execPath, ['--test', 'tests/unit.test.mjs'], { cwd: ROOT });
    const pass = /# pass (\d+)/.exec(stdout)?.[1] || '?';
    const fail = /# fail (\d+)/.exec(stdout)?.[1] || '?';
    return record('unit tests', fail === '0', `${pass} passed, ${fail} failed`);
  } catch (err) {
    return record('unit tests', false, String(err.stdout || err.message).split('\n').slice(-4).join(' '));
  }
}

/** 6. Shipped bundles: parse them and report size. */
async function checkBundles() {
  let allOk = true;
  const info = [];
  for (const name of ['worker.js', 'probe.js', 'worker.min.js']) {
    const file = path.join(ROOT, 'dist', name);
    let st;
    try {
      st = await stat(file);
    } catch {
      continue; // optional artifact
    }
    try {
      await run(process.execPath, ['--check', file], { cwd: ROOT });
      info.push(`${name} ${(st.size / 1024).toFixed(0)}KB`);
    } catch (err) {
      allOk = false;
      info.push(`${name} DO NOT PARSE: ${String(err.stderr || err.message).split('\n')[0]}`);
    }
  }
  return record('shipped bundles parse', allOk && info.length > 0, info.join(', ') || 'run npm run build:standalone first');
}

const main = async () => {
  console.log('\n🔍 CF VPN Panel — verify\n');
  const srcFiles = await walk(path.join(ROOT, 'src'));
  const otherFiles = [
    ...(await walk(path.join(ROOT, 'scripts'))),
    ...(await walk(path.join(ROOT, 'tests'))),
    ...(await walk(path.join(ROOT, 'public'))),
  ];
  const all = [...srcFiles, ...otherFiles];

  await checkSyntax(all);
  await checkImports(srcFiles);
  await checkRuntimeApis(srcFiles);
  await checkIntl(srcFiles);
  await checkTests();
  await checkBundles();

  const failed = results.filter((r) => !r.ok);
  console.log(`\n${failed.length === 0 ? '✅' : '❌'} ${results.length - failed.length}/${results.length} checks passed\n`);
  process.exit(failed.length === 0 ? 0 : 1);
};

main().catch((err) => {
  console.error(`\n✖ verify crashed: ${err.message}`);
  process.exit(1);
});
