/**
 * Public self-service page for a subscriber: `/s/<sub_token>`
 *
 * Gives a user their own config links, QR codes and remaining traffic without
 * needing panel access. Anyone holding the token can read it — exactly like the
 * subscription URL itself — so it never exposes anything beyond their own keys.
 */

import { buildUserConfig, buildEndpoint } from '../lib/links.js';
import { humanBytes, escapeHtml, nowSec } from '../lib/utils.js';
import { userStatus } from '../lib/store.js';

function jalali(unixSeconds) {
  if (!unixSeconds) return 'نامحدود';
  try {
    return new Intl.DateTimeFormat('fa-IR-u-ca-persian', { dateStyle: 'medium' }).format(new Date(unixSeconds * 1000));
  } catch {
    return new Date(unixSeconds * 1000).toISOString().slice(0, 10);
  }
}

export function renderAccountPage({ user, settings, url }) {
  const status = userStatus(user);
  const cfg = buildUserConfig(settings, user, url);
  const origin = url.origin;
  const quota = Number(user.quota_bytes) || 0;
  const used = Number(user.used_bytes) || 0;
  const percent = quota > 0 ? Math.min(100, Math.round((used / quota) * 100)) : 0;
  const remaining = quota > 0 ? Math.max(0, quota - used) : -1;
  const endpoint = buildEndpoint(settings, url);

  const statusText = {
    active: ['فعال', '#2fbf87'],
    disabled: ['غیرفعال — با پشتیبانی تماس بگیرید', '#f0b429'],
    expired: ['منقضی شده', '#ef5f6b'],
    depleted: ['حجم تمام شده', '#ef5f6b'],
  }[status] || ['نامشخص', '#93a0c2'];

  const linkRow = (label, value) =>
    value
      ? `<div class="link-row">
           <div class="link-label">${label}</div>
           <code>${escapeHtml(value)}</code>
           <button class="copy" data-copy="${escapeHtml(value)}">کپی</button>
         </div>`
      : '';

  return `<!doctype html>
<html lang="fa" dir="rtl"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex,nofollow"><title>حساب من — ${escapeHtml(settings.panel_title || 'VPN')}</title>
<link rel="stylesheet" href="/assets/style.css">
<style>
  .page{max-width:860px;margin:0 auto;padding:26px 18px 60px}
  .head{display:flex;align-items:center;justify-content:space-between;gap:12px;margin-bottom:16px;flex-wrap:wrap}
  .pill{display:inline-flex;align-items:center;gap:7px;padding:5px 12px;border-radius:999px;font-size:.78rem;
    background:rgba(255,255,255,.05);border:1px solid var(--border)}
  .grid2{display:grid;grid-template-columns:1fr 240px;gap:16px}
  .link-row{display:flex;gap:8px;align-items:center;background:rgba(0,0,0,.25);border:1px solid var(--border);
    border-radius:10px;padding:8px 10px;margin-bottom:8px;flex-wrap:wrap}
  .link-label{font-size:.75rem;color:var(--muted);min-width:64px;font-weight:700}
  .link-row code{flex:1;font-size:.72rem;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;direction:ltr;text-align:left}
  .copy{border:1px solid var(--border-strong);background:transparent;color:var(--text);border-radius:8px;
    padding:4px 9px;font-size:.72rem;cursor:pointer;font-family:inherit}
  .copy:hover{background:var(--accent-soft)}
  .qr{background:#fff;padding:8px;border-radius:12px;line-height:0;display:inline-block;margin:4px 0}
  .qr img{width:150px;height:150px}
  .big{font-size:1.35rem;font-weight:800;direction:ltr;text-align:right}
  .bar{height:8px;border-radius:999px;background:rgba(120,135,175,.25);overflow:hidden;margin-top:8px}
  .bar i{display:block;height:100%;background:linear-gradient(90deg,var(--accent),var(--accent-2))}
  @media(max-width:720px){.grid2{grid-template-columns:1fr}}
</style></head>
<body><div class="page">
  <div class="head">
    <div>
      <h1 style="margin:0">${escapeHtml(user.name)}</h1>
      <div class="tiny muted">${escapeHtml(settings.panel_title || '')} · ${escapeHtml(endpoint.host)}</div>
    </div>
    <span class="pill" style="color:${statusText[1]}">● ${statusText[0]}</span>
  </div>

  <div class="grid2">
    <div class="card">
      <div class="card-head"><h2 style="margin:0">مصرف من</h2></div>
      <div class="big">${humanBytes(used)} <span class="tiny muted">از ${quota > 0 ? humanBytes(quota) : 'نامحدود'}</span></div>
      ${quota > 0 ? `<div class="bar"><i style="width:${percent}%"></i></div>` : ''}
      <dl class="kv" style="margin-top:12px">
        <dt>باقیمانده</dt><dd>${remaining >= 0 ? humanBytes(remaining) : 'نامحدود'}</dd>
        <dt>تاریخ انقضا</dt><dd>${jalali(Number(user.expires_at) || 0)}</dd>
        <dt>آخرین اتصال</dt><dd>${user.last_seen_at ? jalali(Number(user.last_seen_at)) : '—'}</dd>
      </dl>
    </div>

    <div class="card center">
      <div class="card-head" style="justify-content:center"><h2 style="margin:0">اسکن کنید</h2></div>
      <div class="qr"><img alt="QR" src="/qr/${encodeURIComponent(user.sub_token)}/vless"></div>
      <div class="tiny muted">VLESS</div>
      <div class="qr" style="margin-top:10px"><img alt="QR" src="/qr/${encodeURIComponent(user.sub_token)}/sub"></div>
      <div class="tiny muted">لینک اشتراک</div>
    </div>
  </div>

  <div class="card" style="margin-top:16px">
    <div class="card-head"><h2 style="margin:0">کانفیگ‌ها</h2>
      <span class="tiny muted">در کلاینت Import کنید</span></div>
    ${linkRow('VLESS', cfg.links.vless)}
    ${linkRow('Trojan', cfg.links.trojan)}
    ${linkRow('اشتراک', `${origin}/sub/${user.sub_token}`)}
    ${linkRow('Clash', `${origin}/sub/${user.sub_token}?target=clash`)}
    ${linkRow('sing-box', `${origin}/sub/${user.sub_token}?target=singbox`)}
    ${
      cfg.links.ss
        ? `<div class="tiny muted" style="margin-top:10px">
             Shadowsocks: ${escapeHtml(cfg.links.ss.method)} · سرور ${escapeHtml(cfg.links.ss.server)}:${cfg.links.ss.port}
             · رمز <code>${escapeHtml(cfg.links.ss.password)}</code> · مسیر <code>${escapeHtml(cfg.links.ss.path)}</code>
             (با پلاگین v2ray-plugin)
           </div>`
        : ''
    }
  </div>

  <p class="tiny muted center" style="margin-top:18px">
    این صفحه خصوصی است؛ لطفاً لینک آن را با کسی به اشتراک نگذارید.
    بروزرسانی: ${jalali(nowSec())}
  </p>
</div>
<script>
  document.querySelectorAll('.copy').forEach(function (btn) {
    btn.addEventListener('click', function () {
      var text = btn.getAttribute('data-copy');
      if (navigator.clipboard) navigator.clipboard.writeText(text);
      btn.textContent = 'کپی شد';
      setTimeout(function () { btn.textContent = 'کپی'; }, 1500);
    });
  });
</script>
</body></html>`;
}
