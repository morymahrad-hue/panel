/**
 * Connection link + subscription builders.
 *
 * Supported outputs:
 *   - vless://  (VLESS + WS + TLS)          → v2rayN, v2rayNG, Streisand, Hiddify, Shadowrocket…
 *   - trojan:// (Trojan + WS + TLS)         → same clients
 *   - base64 / plain subscription lists
 *   - Clash / mihomo YAML (all 3 protocols)
 *   - sing-box JSON        (all 3 protocols incl. Shadowsocks over WS)
 *   - full v2ray-core JSON client config
 *
 * Shadowsocks has no URI scheme able to describe a WebSocket transport, that is
 * why SS is delivered through the Clash / sing-box formats and through the
 * "manual settings" block in the panel.
 */

import { enabledProtocols, parseList } from './settings.js';
import { utf8ToBase64 } from './crypto.js';
import { humanBytes, nowSec, slugifyName } from './utils.js';

/** Normalises the configured WebSocket path. */
export function normalizePath(wsPath) {
  let p = String(wsPath || '/ws').trim();
  if (!p.startsWith('/')) p = `/${p}`;
  if (p.length > 1 && p.endsWith('/')) p = p.slice(0, -1);
  return p;
}

/**
 * Resolves the public connection parameters for the current deployment.
 * `url` is the incoming request URL — used when no custom domain is configured.
 */
export function buildEndpoint(settings, url) {
  const hostFromRequest = url ? url.hostname : 'localhost';
  const host = String(settings.server_host || '').trim() || hostFromRequest;
  const port = Number(settings.server_port) || 443;
  const sni = String(settings.sni || '').trim() || host;
  const path = normalizePath(settings.ws_path);
  const alpn = String(settings.alpn || 'h2,http/1.1')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  const security = 'tls';
  const fingerprint = String(settings.fingerprint || 'chrome');
  const earlyData = Math.max(0, Number(settings.early_data) || 0);
  const preferredIps = parseList(settings.preferred_ips).filter((ip) => ip !== host);
  const address = settings.use_preferred_ip && preferredIps.length ? preferredIps[0] : host;

  return {
    host, // domain that appears in Host header / SNI
    address, // ip or domain clients dial (CDN optimised when preferred IP is on)
    port,
    sni,
    path,
    alpn,
    security,
    fingerprint,
    earlyData,
    preferredIps,
    origin: url ? url.origin : `https://${host}`,
  };
}

/* ------------------------------------------------------------------ */
/*                              remarks                               */
/* ------------------------------------------------------------------ */

const PROTO_LABEL = { vless: 'VLESS', trojan: 'Trojan', ss: 'SS' };

export function buildRemark(template, user, { proto, endpoint, index = 0 } = {}) {
  const raw = String(template || '{name}')
    .replace(/\{name\}/g, user.name || 'user')
    .replace(/\{proto\}/g, PROTO_LABEL[proto] || proto || '')
    .replace(/\{host\}/g, endpoint?.host || '')
    .replace(/\{port\}/g, String(endpoint?.port || ''))
    .replace(/\{id\}/g, String(user.id || ''))
    .replace(/\{index\}/g, String(index + 1))
    .trim();
  // Flags / emoji-free remarks behave better inside every client.
  return raw.slice(0, 60) || `${user.name || 'user'} ${PROTO_LABEL[proto] || ''}`.trim();
}

function enc(value) {
  return encodeURIComponent(String(value ?? ''));
}

/* ------------------------------------------------------------------ */
/*                              URIs                                  */
/* ------------------------------------------------------------------ */

export function vlessUri(user, endpoint, remark) {
  const params = new URLSearchParams();
  params.set('encryption', 'none');
  params.set('security', endpoint.security);
  params.set('sni', endpoint.sni);
  params.set('fp', endpoint.fingerprint);
  if (endpoint.alpn.length) params.set('alpn', endpoint.alpn.join(','));
  params.set('type', 'ws');
  params.set('host', endpoint.host);
  params.set('path', endpoint.path);
  if (endpoint.earlyData > 0) params.set('ed', String(endpoint.earlyData));
  params.set('headerType', 'none');
  return `vless://${user.uuid}@${endpoint.address}:${endpoint.port}?${params.toString()}#${enc(remark)}`;
}

export function trojanUri(user, endpoint, remark) {
  const params = new URLSearchParams();
  params.set('security', endpoint.security);
  params.set('sni', endpoint.sni);
  params.set('fp', endpoint.fingerprint);
  if (endpoint.alpn.length) params.set('alpn', endpoint.alpn.join(','));
  params.set('type', 'ws');
  params.set('host', endpoint.host);
  params.set('path', endpoint.path);
  params.set('headerType', 'none');
  return `trojan://${enc(user.trojan_password)}@${endpoint.address}:${endpoint.port}?${params.toString()}#${enc(remark)}`;
}

/**
 * Shadowsocks URI (SIP002) is included for completeness — it only describes a
 * plain TCP endpoint, therefore clients that support the v2ray-plugin WS
 * variant read the Clash / sing-box output instead.
 */
export function ssUri(user, endpoint, remark, method = 'aes-256-gcm') {
  const userInfo = utf8ToBase64(`${method}:${user.ss_password}`).replace(/=+$/, '');
  return `ss://${userInfo}@${endpoint.host}:${endpoint.port}#${enc(remark)}`;
}

/* ------------------------------------------------------------------ */
/*                         per-user config                            */
/* ------------------------------------------------------------------ */

/**
 * Everything the UI and the subscription endpoint need for one user.
 * Returns `{ links: {vless, trojan, ss}, protocols, endpoint, remark }`.
 */
export function buildUserConfig(settings, user, url) {
  const endpoint = buildEndpoint(settings, url);
  const activeProtos = enabledProtocols(settings);
  const userProtos = String(user.protocols || '')
    .split(',')
    .map((p) => p.trim().toLowerCase())
    .filter(Boolean);
  const protocols = activeProtos.filter((p) => !userProtos.length || userProtos.includes(p));

  const links = {};
  if (protocols.includes('vless')) {
    links.vless = vlessUri(user, endpoint, buildRemark(settings.remark_template, user, { proto: 'vless', endpoint }));
  }
  if (protocols.includes('trojan')) {
    links.trojan = trojanUri(user, endpoint, buildRemark(settings.remark_template, user, { proto: 'trojan', endpoint }));
  }
  if (protocols.includes('ss')) {
    // Shadowsocks has no account identifier in its handshake, so the user's
    // token travels inside the WebSocket path.
    const ssPath = `${endpoint.path}/${user.sub_token}`;
    links.ss = {
      method: settings.ss_method || 'aes-256-gcm',
      server: endpoint.address,
      port: endpoint.port,
      password: user.ss_password,
      tls: true,
      sni: endpoint.sni,
      host: endpoint.host,
      path: ssPath,
      remark: buildRemark(settings.remark_template, user, { proto: 'ss', endpoint }),
      uri: ssUri(user, endpoint, buildRemark(settings.remark_template, user, { proto: 'ss', endpoint }), settings.ss_method),
    };
  }
  return {
    endpoint,
    protocols,
    links,
    subscription_format: settings.sub_format_default,
  };
}

/** Flat list of URIs usable inside a base64 subscription. */
export function uriList(settings, user, url) {
  const cfg = buildUserConfig(settings, user, url);
  const out = [];
  if (cfg.links.vless) out.push(cfg.links.vless);
  if (cfg.links.trojan) out.push(cfg.links.trojan);
  return out;
}

/* ------------------------------------------------------------------ */
/*                              Clash                                 */
/* ------------------------------------------------------------------ */

function yamlString(value) {
  return `"${String(value ?? '').replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`;
}

export function clashConfig(settings, user, url) {
  const cfg = buildUserConfig(settings, user, url);
  const { endpoint } = cfg;
  const proxies = [];
  const names = [];

  if (cfg.links.vless) {
    const name = buildRemark(settings.remark_template, user, { proto: 'vless', endpoint });
    names.push(name);
    proxies.push(
      [
        `  - name: ${yamlString(name)}`,
        `    type: vless`,
        `    server: ${endpoint.address}`,
        `    port: ${endpoint.port}`,
        `    uuid: ${user.uuid}`,
        `    udp: false`,
        `    tls: true`,
        `    skip-cert-verify: false`,
        `    servername: ${endpoint.sni}`,
        `    client-fingerprint: ${endpoint.fingerprint}`,
        `    network: ws`,
        `    ws-opts:`,
        `      path: ${yamlString(endpoint.path)}`,
        `      headers:`,
        `        Host: ${yamlString(endpoint.host)}`,
      ].join('\n'),
    );
  }

  if (cfg.links.trojan) {
    const name = buildRemark(settings.remark_template, user, { proto: 'trojan', endpoint });
    names.push(name);
    proxies.push(
      [
        `  - name: ${yamlString(name)}`,
        `    type: trojan`,
        `    server: ${endpoint.address}`,
        `    port: ${endpoint.port}`,
        `    password: ${yamlString(user.trojan_password)}`,
        `    udp: false`,
        `    sni: ${endpoint.sni}`,
        `    skip-cert-verify: false`,
        `    client-fingerprint: ${endpoint.fingerprint}`,
        `    network: ws`,
        `    ws-opts:`,
        `      path: ${yamlString(endpoint.path)}`,
        `      headers:`,
        `        Host: ${yamlString(endpoint.host)}`,
      ].join('\n'),
    );
  }

  if (cfg.links.ss) {
    const name = cfg.links.ss.remark;
    names.push(name);
    proxies.push(
      [
        `  - name: ${yamlString(name)}`,
        `    type: ss`,
        `    server: ${endpoint.address}`,
        `    port: ${endpoint.port}`,
        `    cipher: ${cfg.links.ss.method}`,
        `    password: ${yamlString(user.ss_password)}`,
        `    udp: false`,
        `    plugin: v2ray-plugin`,
        `    plugin-opts:`,
        `      mode: websocket`,
        `      tls: true`,
        `      host: ${yamlString(endpoint.host)}`,
        `      path: ${yamlString(cfg.links.ss.path)}`,
        `      skip-cert-verify: false`,
      ].join('\n'),
    );
  }

  const groupMembers = names.length ? names : ['DIRECT'];
  return `# ${settings.panel_title || 'CF VPN Panel'} — Clash / mihomo profile
mixed-port: 7890
allow-lan: false
mode: rule
log-level: info
ipv6: false
unified-delay: true
tcp-concurrent: true

proxies:
${proxies.join('\n') || '  []'}

proxy-groups:
  - name: "PROXY"
    type: select
    proxies:
${groupMembers.map((n) => `      - ${yamlString(n)}`).join('\n')}
  - name: "AUTO"
    type: url-test
    url: "https://www.gstatic.com/generate_204"
    interval: 300
    tolerance: 50
    proxies:
${groupMembers.map((n) => `      - ${yamlString(n)}`).join('\n')}

rules:
  - GEOIP,PRIVATE,DIRECT,no-resolve
  - MATCH,PROXY
`;
}

/* ------------------------------------------------------------------ */
/*                             sing-box                               */
/* ------------------------------------------------------------------ */

export function singboxConfig(settings, user, url) {
  const cfg = buildUserConfig(settings, user, url);
  const { endpoint } = cfg;
  const outbounds = [];
  const tags = [];

  if (cfg.links.vless) {
    const tag = buildRemark(settings.remark_template, user, { proto: 'vless', endpoint });
    tags.push(tag);
    outbounds.push({
      type: 'vless',
      tag,
      server: endpoint.address,
      server_port: endpoint.port,
      uuid: user.uuid,
      packet_encoding: 'xudp',
      tls: {
        enabled: true,
        server_name: endpoint.sni,
        insecure: false,
        alpn: endpoint.alpn,
        utls: { enabled: true, fingerprint: endpoint.fingerprint },
      },
      transport: {
        type: 'ws',
        path: endpoint.path,
        headers: { Host: endpoint.host },
        max_early_data: endpoint.earlyData,
        early_data_header_name: endpoint.earlyData > 0 ? 'Sec-WebSocket-Protocol' : undefined,
      },
    });
  }

  if (cfg.links.trojan) {
    const tag = buildRemark(settings.remark_template, user, { proto: 'trojan', endpoint });
    tags.push(tag);
    outbounds.push({
      type: 'trojan',
      tag,
      server: endpoint.address,
      server_port: endpoint.port,
      password: user.trojan_password,
      tls: {
        enabled: true,
        server_name: endpoint.sni,
        insecure: false,
        alpn: endpoint.alpn,
        utls: { enabled: true, fingerprint: endpoint.fingerprint },
      },
      transport: { type: 'ws', path: endpoint.path, headers: { Host: endpoint.host } },
    });
  }

  if (cfg.links.ss) {
    const tag = cfg.links.ss.remark;
    tags.push(tag);
    outbounds.push({
      type: 'shadowsocks',
      tag,
      server: endpoint.address,
      server_port: endpoint.port,
      method: cfg.links.ss.method,
      password: user.ss_password,
      plugin: 'v2ray-plugin',
      plugin_opts: `mode=websocket;tls;host=${endpoint.host};path=${cfg.links.ss.path}`,
    });
  }

  const config = {
    log: { level: 'info', timestamp: true },
    dns: {
      servers: [
        { tag: 'google', address: 'tls://8.8.8.8' },
        { tag: 'cloudflare', address: 'https://1.1.1.1/dns-query' },
      ],
      final: 'cloudflare',
      strategy: 'ipv4_only',
    },
    inbounds: [
      {
        type: 'mixed',
        tag: 'mixed-in',
        listen: '127.0.0.1',
        listen_port: 2080,
        sniff: true,
        sniff_override_destination: false,
      },
    ],
    outbounds: [
      ...outbounds,
      { type: 'selector', tag: 'PROXY', outbounds: tags.length ? tags : ['direct'], default: tags[0] },
      { type: 'direct', tag: 'direct' },
      { type: 'block', tag: 'block' },
    ],
    route: {
      rules: [
        { protocol: 'dns', outbound: 'dns-out' },
        { ip_is_private: true, outbound: 'direct' },
      ],
      final: 'PROXY',
      auto_detect_interface: true,
    },
    experimental: { cache_file: { enabled: true, path: 'cache.db' } },
  };

  // dns-out outbound is required by the first route rule.
  config.outbounds.splice(config.outbounds.length - 2, 0, { type: 'dns', tag: 'dns-out' });

  return JSON.stringify(config, null, 2);
}

/* ------------------------------------------------------------------ */
/*                        v2ray client config                         */
/* ------------------------------------------------------------------ */

export function v2rayClientConfig(settings, user, url) {
  const cfg = buildUserConfig(settings, user, url);
  const { endpoint } = cfg;
  const outbounds = [];

  if (cfg.links.vless) {
    outbounds.push({
      tag: 'proxy-vless',
      protocol: 'vless',
      settings: {
        vnext: [
          {
            address: endpoint.address,
            port: endpoint.port,
            users: [{ id: user.uuid, encryption: 'none', level: 0 }],
          },
        ],
      },
      streamSettings: {
        network: 'ws',
        security: 'tls',
        tlsSettings: { serverName: endpoint.sni, alpn: endpoint.alpn, fingerprint: endpoint.fingerprint },
        wsSettings: { path: endpoint.path, headers: { Host: endpoint.host } },
      },
      mux: { enabled: false },
    });
  }

  if (cfg.links.trojan) {
    outbounds.push({
      tag: 'proxy-trojan',
      protocol: 'trojan',
      settings: { servers: [{ address: endpoint.address, port: endpoint.port, password: user.trojan_password, level: 0 }] },
      streamSettings: {
        network: 'ws',
        security: 'tls',
        tlsSettings: { serverName: endpoint.sni, alpn: endpoint.alpn, fingerprint: endpoint.fingerprint },
        wsSettings: { path: endpoint.path, headers: { Host: endpoint.host } },
      },
    });
  }

  return JSON.stringify(
    {
      log: { loglevel: 'warning' },
      inbounds: [
        {
          tag: 'socks',
          port: 10808,
          listen: '127.0.0.1',
          protocol: 'socks',
          sniffing: { enabled: true, destOverride: ['http', 'tls'] },
          settings: { auth: 'noauth', udp: false },
        },
        {
          tag: 'http',
          port: 10809,
          listen: '127.0.0.1',
          protocol: 'http',
          settings: {},
        },
      ],
      outbounds: [...outbounds, { tag: 'direct', protocol: 'freedom' }, { tag: 'block', protocol: 'blackhole' }],
      routing: {
        domainStrategy: 'IPIfNonMatch',
        rules: [
          { type: 'field', ip: ['geoip:private'], outbound: 'direct' },
          { type: 'field', network: 'tcp,udp', outbound: outbounds[0]?.tag || 'direct' },
        ],
      },
    },
    null,
    2,
  );
}

/* ------------------------------------------------------------------ */
/*                          subscription                              */
/* ------------------------------------------------------------------ */

export const SUB_FORMATS = ['base64', 'plain', 'clash', 'singbox', 'v2ray', 'json'];

export function detectFormat(format, userAgent = '') {
  const f = String(format || '').toLowerCase();
  if (SUB_FORMATS.includes(f)) return f;
  const ua = String(userAgent).toLowerCase();
  if (/clash|mihomo|stash|meta/.test(ua)) return 'clash';
  if (/sing-box|singbox|sfa|sfi|sfm/.test(ua)) return 'singbox';
  if (/v2raytun|v2rayng|nekobox|hiddify|streisand|shadowrocket|kitsunebi|loon|quantumult/.test(ua)) return 'base64';
  return null; // caller falls back to settings default
}

export function subscriptionPayload(settings, user, url, format) {
  switch (format) {
    case 'clash':
      return {
        body: clashConfig(settings, user, url),
        contentType: 'text/yaml; charset=utf-8',
        filename: `${slugifyName(user.name)}.yaml`,
      };
    case 'singbox':
    case 'json':
      return {
        body: singboxConfig(settings, user, url),
        contentType: 'application/json; charset=utf-8',
        filename: `${slugifyName(user.name)}-singbox.json`,
      };
    case 'v2ray':
      return {
        body: v2rayClientConfig(settings, user, url),
        contentType: 'application/json; charset=utf-8',
        filename: `${slugifyName(user.name)}-v2ray.json`,
      };
    case 'plain':
      return {
        body: `${uriList(settings, user, url).join('\n')}\n`,
        contentType: 'text/plain; charset=utf-8',
        filename: `${slugifyName(user.name)}.txt`,
      };
    case 'base64':
    default:
      return {
        body: utf8ToBase64(`${uriList(settings, user, url).join('\n')}\n`),
        contentType: 'text/plain; charset=utf-8',
        filename: `${slugifyName(user.name)}.txt`,
      };
  }
}

export function subscriptionHeaders(user, settings) {
  const now = nowSec();
  const total = Number(user.quota_bytes) || 0;
  const used = Number(user.used_bytes) || 0;
  const expire = Number(user.expires_at) || 0;
  return {
    'profile-title': `base64:${utf8ToBase64(String(settings.panel_title || 'VPN'))}`,
    'profile-update-interval': '12',
    'subscription-userinfo': `upload=${Number(user.up_bytes) || 0}; download=${Number(user.down_bytes) || 0}; total=${total}; expire=${expire}`,
    'support-url': '',
    'profile-web-page-url': '',
    'content-disposition': `attachment; filename*=UTF-8''${encodeURIComponent(`${slugifyName(user.name)}`)}`,
    'cache-control': 'no-store',
    'x-traffic-used': `${used}`,
    'x-traffic-total': `${total}`,
    'x-traffic-left': `${total > 0 ? Math.max(0, total - used) : -1}`,
    'x-expire-at': `${expire}`,
    'x-days-left': `${expire > 0 ? Math.max(0, Math.floor((expire - now) / 86400)) : -1}`,
  };
}

/** Short human readable summary used by the panel UI. */
export function quotaSummary(user) {
  const total = Number(user.quota_bytes) || 0;
  const used = Number(user.used_bytes) || 0;
  return {
    used_label: humanBytes(used),
    total_label: total > 0 ? humanBytes(total) : '∞',
    percent: total > 0 ? Math.min(100, Math.round((used / total) * 100)) : 0,
  };
}
