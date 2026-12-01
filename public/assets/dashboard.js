/* =====================================================================
   Dashboard view
   ===================================================================== */

import {
  api,
  state,
  qs,
  escapeHtml,
  fmtBytes,
  fmtNumber,
  fmtRelative,
  chart,
  copy,
  toast,
  emptyState,
  usageBar,
} from './core.js';
import { navigate } from './app.js';

export async function render(view) {
  const { overview, endpoint } = await api('/api/stats/overview');
  state.endpoint = endpoint;

  const today = (overview.today_up || 0) + (overview.today_down || 0);
  const protocols = (overview.protocols || [])
    .map((p) => `<span class="badge proto">${escapeHtml(p.proto)} · ${fmtNumber(p.count)}</span>`)
    .join(' ');

  view.innerHTML = `
    <div class="topbar">
      <div class="topbar-title">
        <h1>داشبورد</h1>
        <span class="sub">نمای کلی وضعیت سرور و کاربران</span>
      </div>
      <div class="topbar-actions">
        <button class="btn" id="refresh">↻ بروزرسانی</button>
        <button class="btn primary" id="quick-user">+ کاربر جدید</button>
      </div>
    </div>

    <div class="grid cols-4">
      <div class="card stat">
        <div class="stat-label">👥 کاربران</div>
        <div class="stat-value">${fmtNumber(overview.total_users)}</div>
        <div class="stat-hint">${fmtNumber(overview.enabled_users)} فعال · ${fmtNumber(overview.expired_users)} منقضی</div>
      </div>
      <div class="card stat">
        <div class="stat-label">🟢 آنلاین (۵ دقیقه اخیر)</div>
        <div class="stat-value">${fmtNumber(overview.online_users)}</div>
        <div class="stat-hint">${fmtNumber(overview.today_conns)} اتصال امروز</div>
      </div>
      <div class="card stat">
        <div class="stat-label">📶 مصرف امروز</div>
        <div class="stat-value">${fmtBytes(today)}</div>
        <div class="stat-hint">↑ ${fmtBytes(overview.today_up)} · ↓ ${fmtBytes(overview.today_down)}</div>
      </div>
      <div class="card stat">
        <div class="stat-label">🗄 مصرف کل</div>
        <div class="stat-value">${fmtBytes(overview.total_used)}</div>
        <div class="stat-hint">↑ ${fmtBytes(overview.total_up)} · ↓ ${fmtBytes(overview.total_down)}</div>
      </div>
    </div>

    <div class="split" style="margin-top:16px">
      <div class="card">
        <div class="card-head">
          <h2>ترافیک ۱۴ روز گذشته</h2>
          <span class="tiny muted">مجموع آپلود و دانلود</span>
        </div>
        ${chart(overview.series || [])}
      </div>

      <div class="card">
        <div class="card-head"><h2>سرور</h2></div>
        <dl class="kv">
          <dt>دامنه</dt><dd class="mono">${escapeHtml(endpoint.host)}</dd>
          <dt>پورت</dt><dd class="mono">${endpoint.port}</dd>
          <dt>مسیر WS</dt><dd class="mono">${escapeHtml(endpoint.path)}</dd>
          <dt>پروتکل‌ها</dt><dd>${escapeHtml((state.settings?.protocols || '').split(',').join(' · '))}</dd>
          <dt>SNI</dt><dd class="mono">${escapeHtml(endpoint.sni)}</dd>
        </dl>
        <div class="row" style="margin-top:12px">
          <button class="btn sm" data-copy-value="${escapeHtml(endpoint.ws_path_full)}">کپی آدرس WS</button>
          <button class="btn sm" data-copy-value="${escapeHtml(endpoint.origin)}">کپی دامنه</button>
        </div>
      </div>
    </div>

    <div class="grid cols-2" style="margin-top:16px">
      <div class="card">
        <div class="card-head">
          <h2>پرمصرف‌ترین کاربران</h2>
          <a class="tiny" href="#/users">همه کاربران ←</a>
        </div>
        ${
          (overview.top_users || []).length
            ? `<div class="table-wrap"><table style="min-width:0">
                <tbody>
                  ${overview.top_users
                    .map(
                      (u) => `<tr>
                        <td><a href="#/users" data-user="${u.id}">${escapeHtml(u.name)}</a></td>
                        <td>${usageBar(u.used_bytes, u.quota_bytes)}</td>
                        <td class="tiny muted">${fmtRelative(u.last_seen_at)}</td>
                      </tr>`,
                    )
                    .join('')}
                </tbody></table></div>`
            : emptyState('📉', 'هنوز مصرفی ثبت نشده')
        }
      </div>

      <div class="card">
        <div class="card-head"><h2>وضعیت سیستم</h2></div>
        <dl class="kv">
          <dt>نسخه</dt><dd class="mono">${escapeHtml(state.system?.version || '1.0.0')}</dd>
          <dt>دیتاسنتر</dt><dd class="mono">${escapeHtml(state.system?.runtime?.colo || '—')}</dd>
          <dt>کشور</dt><dd>${escapeHtml(state.system?.runtime?.country || '—')}</dd>
          <dt>پروتکل‌ها</dt><dd>${protocols || '—'}</dd>
          <dt>کاربران آنلاین</dt><dd>${fmtNumber(overview.online_users)} از ${fmtNumber(overview.total_users)}</dd>
        </dl>
        <p class="tiny muted" style="margin-top:10px">
          این سرور ترافیک را از طریق Cloudflare Workers عبور می‌دهد؛ پروتکل‌های UDP (مثل WireGuard) روی Workers پشتیبانی نمی‌شوند.
        </p>
      </div>
    </div>
  `;

  qs('#refresh', view).addEventListener('click', () => render(view));
  qs('#quick-user', view).addEventListener('click', () => {
    navigate('users');
    setTimeout(() => document.querySelector('[data-new-user]')?.click(), 400);
  });
  view.querySelectorAll('[data-copy-value]').forEach((btn) => {
    btn.addEventListener('click', () => copy(btn.dataset.copyValue));
  });
  view.querySelectorAll('[data-user]').forEach((link) => {
    link.addEventListener('click', async () => {
      const mod = await import('./users.js');
      mod.openUserModal(Number(link.dataset.user)).catch((e) => toast(e.message, 'error'));
    });
  });
}
