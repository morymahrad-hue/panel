/**
 * Self-diagnostics: `/__diag`
 *
 * Answers "why does my deployment not work?" without a terminal. Every check is
 * isolated, so one failure still lets the other checks report. Output is JSON:
 *
 *   { ok: true|false, version, checks: [{ name, ok, detail }] }
 */

import { countAdmins, ensureSchema, getSettings, hasDatabase } from './store.js';
import { hasEmbeddedAssets } from './static.js';

/** Wraps one probe so a throw becomes a report line instead of a crash. */
async function probe(name, fn) {
  const started = Date.now();
  try {
    const detail = await fn();
    return { name, ok: true, ms: Date.now() - started, detail };
  } catch (err) {
    return {
      name,
      ok: false,
      ms: Date.now() - started,
      detail: `${err?.name || 'Error'}: ${err?.message || String(err)}`,
    };
  }
}

/**
 * @param {object} opts
 * @param {any}    opts.env
 * @param {boolean} opts.assetsBinding  is `env.ASSETS` available?
 * @param {any}    opts.connectFn       imported `connect` from cloudflare:sockets
 */
export async function runDiagnostics({ env, assetsBinding, connectFn }) {
  const checks = [];

  checks.push({
    name: 'runtime',
    ok: true,
    detail: {
      userAgent: typeof navigator !== 'undefined' ? navigator.userAgent : 'workerd',
      sockets: typeof connectFn === 'function' ? 'available' : 'MISSING (compatibility date too old?)',
      cryptoSubtle: Boolean(globalThis.crypto?.subtle),
    },
  });

  checks.push(await probe('env.DB binding', async () => {
    if (!hasDatabase(env)) throw new Error('binding "DB" is missing — add a D1 database named exactly DB');
    return { present: true, hasBatch: typeof env.DB.batch === 'function' };
  }));

  checks.push(await probe('assets', async () => ({
    assetsBinding: Boolean(assetsBinding),
    embeddedInWorker: hasEmbeddedAssets(),
  })));

  checks.push(await probe('raw query (SELECT 1)', async () => {
    const row = await env.DB.prepare('SELECT 1 AS ok').first();
    return row;
  }));

  checks.push(await probe('ensureSchema', async () => {
    await ensureSchema(env);
    return 'schema ready';
  }));

  checks.push(await probe('tables', async () => {
    const { results } = await env.DB.prepare(
      "SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' AND name NOT LIKE '_cf_%' ORDER BY name",
    ).all();
    return (results || []).map((r) => r.name);
  }));

  checks.push(await probe('settings', async () => {
    const settings = await getSettings(env);
    return { keys: Object.keys(settings || {}).length, ws_path: settings?.ws_path };
  }));

  checks.push(await probe('admin accounts', async () => ({ count: await countAdmins(env) })));

  return {
    ok: checks.every((c) => c.ok),
    version: '1.0.0',
    now: Math.floor(Date.now() / 1000),
    checks,
  };
}
