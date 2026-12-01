/* CF VPN Panel — single-file build. Deploy: dashboard -> Worker -> Edit code -> paste -> Deploy. */
var es=Object.defineProperty;var l=(t,e)=>es(t,"name",{value:e,configurable:!0});import{connect as Qa}from"cloudflare:sockets";var Ye=[`CREATE TABLE IF NOT EXISTS admins (
    id            INTEGER PRIMARY KEY AUTOINCREMENT,
    username      TEXT    NOT NULL UNIQUE,
    password_hash TEXT    NOT NULL,
    role          TEXT    NOT NULL DEFAULT 'owner',
    created_at    INTEGER NOT NULL,
    last_login_at INTEGER,
    last_login_ip TEXT
  )`,`CREATE TABLE IF NOT EXISTS users (
    id              INTEGER PRIMARY KEY AUTOINCREMENT,
    name            TEXT    NOT NULL,
    uuid            TEXT    NOT NULL UNIQUE,
    trojan_password TEXT    NOT NULL,
    trojan_hash     TEXT    NOT NULL DEFAULT '',
    ss_password     TEXT    NOT NULL,
    sub_token       TEXT    NOT NULL UNIQUE,
    protocols       TEXT    NOT NULL DEFAULT 'vless,trojan,ss',
    quota_bytes     INTEGER NOT NULL DEFAULT 0,
    up_bytes        INTEGER NOT NULL DEFAULT 0,
    down_bytes      INTEGER NOT NULL DEFAULT 0,
    used_bytes      INTEGER NOT NULL DEFAULT 0,
    expires_at      INTEGER,
    enabled         INTEGER NOT NULL DEFAULT 1,
    max_conns       INTEGER NOT NULL DEFAULT 0,
    note            TEXT,
    created_at      INTEGER NOT NULL,
    updated_at      INTEGER NOT NULL,
    last_seen_at    INTEGER,
    last_ip         TEXT,
    total_conns     INTEGER NOT NULL DEFAULT 0
  )`,"CREATE INDEX IF NOT EXISTS idx_users_uuid    ON users (uuid)","CREATE INDEX IF NOT EXISTS idx_users_trojan  ON users (trojan_password)","CREATE INDEX IF NOT EXISTS idx_users_trojan_hash ON users (trojan_hash)","CREATE INDEX IF NOT EXISTS idx_users_ss      ON users (ss_password)","CREATE INDEX IF NOT EXISTS idx_users_token   ON users (sub_token)","CREATE INDEX IF NOT EXISTS idx_users_created ON users (created_at)",`CREATE TABLE IF NOT EXISTS settings (
    key   TEXT PRIMARY KEY,
    value TEXT NOT NULL
  )`,`CREATE TABLE IF NOT EXISTS conn_logs (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id    INTEGER,
    username   TEXT,
    proto      TEXT,
    ip         TEXT,
    country    TEXT,
    host       TEXT,
    port       INTEGER,
    up_bytes   INTEGER NOT NULL DEFAULT 0,
    down_bytes INTEGER NOT NULL DEFAULT 0,
    started_at INTEGER NOT NULL,
    ended_at   INTEGER,
    duration   INTEGER,
    ua         TEXT,
    status     TEXT
  )`,"CREATE INDEX IF NOT EXISTS idx_logs_started ON conn_logs (started_at)","CREATE INDEX IF NOT EXISTS idx_logs_user    ON conn_logs (user_id)",`CREATE TABLE IF NOT EXISTS usage_daily (
    day        TEXT    NOT NULL,
    user_id    INTEGER NOT NULL,
    up_bytes   INTEGER NOT NULL DEFAULT 0,
    down_bytes INTEGER NOT NULL DEFAULT 0,
    conns      INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY (day, user_id)
  )`,`CREATE TABLE IF NOT EXISTS login_attempts (
    ip    TEXT PRIMARY KEY,
    count INTEGER NOT NULL DEFAULT 0,
    ts    INTEGER NOT NULL
  )`,`CREATE TABLE IF NOT EXISTS api_tokens (
    id           INTEGER PRIMARY KEY AUTOINCREMENT,
    name         TEXT NOT NULL,
    token_hash   TEXT NOT NULL UNIQUE,
    prefix       TEXT NOT NULL,
    created_at   INTEGER NOT NULL,
    last_used_at INTEGER
  )`,`CREATE TABLE IF NOT EXISTS meta (
    key   TEXT PRIMARY KEY,
    value TEXT NOT NULL
  )`];var ut={panel_title:"CF VPN Panel",panel_desc:"\u067E\u0646\u0644 \u0645\u062F\u06CC\u0631\u06CC\u062A \u06A9\u0627\u0646\u0641\u06CC\u06AF\u200C\u0647\u0627\u06CC \u0627\u0645\u0646 \u0631\u0648\u06CC Cloudflare Workers",timezone:"Asia/Tehran",theme:"dark",server_host:"",server_port:443,sni:"",ws_path:"/ws",early_data:0,alpn:"h2,http/1.1",fingerprint:"chrome",protocols:"vless,trojan,ss",ss_method:"aes-256-gcm",preferred_ips:"",use_preferred_ip:!1,remark_template:"{name}",default_quota_gb:0,default_expire_days:0,default_max_conns:0,block_private_ips:1,blocked_ports:"25,135,137,138,139,445,465,587",allowed_hosts:"",user_limit:0,login_max_attempts:8,session_hours:12,track_connections:1,log_retention_days:7,usage_flush_seconds:45,landing_enabled:1,landing_message:"",public_stats:1,maintenance:0,sub_format_default:"base64",sub_custom_domain:"",monthly_reset_day:0},et={panel_title:{type:"string",group:"ui",max:64,label:"\u0639\u0646\u0648\u0627\u0646 \u067E\u0646\u0644"},panel_desc:{type:"string",group:"ui",max:160,label:"\u062A\u0648\u0636\u06CC\u062D \u06A9\u0648\u062A\u0627\u0647"},timezone:{type:"string",group:"ui",max:64,label:"\u0645\u0646\u0637\u0642\u0647 \u0632\u0645\u0627\u0646\u06CC"},theme:{type:"enum",group:"ui",values:["dark","light"],label:"\u062A\u0645 \u067E\u06CC\u0634\u200C\u0641\u0631\u0636"},server_host:{type:"string",group:"server",max:190,label:"\u0622\u062F\u0631\u0633 \u062F\u0627\u0645\u0646\u0647 \u0633\u0631\u0648\u0631"},server_port:{type:"int",group:"server",min:1,max:65535,label:"\u067E\u0648\u0631\u062A \u0627\u062A\u0635\u0627\u0644"},sni:{type:"string",group:"server",max:190,label:"SNI"},ws_path:{type:"string",group:"server",max:120,label:"\u0645\u0633\u06CC\u0631 WebSocket"},early_data:{type:"int",group:"server",min:0,max:4096,label:"Early Data"},alpn:{type:"string",group:"server",max:60,label:"ALPN"},fingerprint:{type:"enum",group:"server",values:["chrome","firefox","safari","ios","android","edge","random","randomized"],label:"Fingerprint"},protocols:{type:"string",group:"server",max:60,label:"\u067E\u0631\u0648\u062A\u06A9\u0644\u200C\u0647\u0627\u06CC \u0641\u0639\u0627\u0644"},ss_method:{type:"enum",group:"server",values:["aes-128-gcm","aes-256-gcm"],label:"\u0645\u062A\u062F Shadowsocks"},preferred_ips:{type:"text",group:"server",max:4e3,label:"\u0622\u06CC\u200C\u067E\u06CC\u200C\u0647\u0627\u06CC \u067E\u06CC\u0634\u0646\u0647\u0627\u062F\u06CC"},use_preferred_ip:{type:"bool",group:"server",label:"\u0627\u0633\u062A\u0641\u0627\u062F\u0647 \u0627\u0632 \u0622\u06CC\u200C\u067E\u06CC \u067E\u06CC\u0634\u0646\u0647\u0627\u062F\u06CC \u062F\u0631 \u06A9\u0627\u0646\u0641\u06CC\u06AF"},remark_template:{type:"string",group:"server",max:80,label:"\u0642\u0627\u0644\u0628 \u0646\u0627\u0645 \u06A9\u0627\u0646\u0641\u06CC\u06AF"},default_quota_gb:{type:"int",group:"defaults",min:0,max:102400,label:"\u062D\u062C\u0645 \u067E\u06CC\u0634\u200C\u0641\u0631\u0636 (GB)"},default_expire_days:{type:"int",group:"defaults",min:0,max:3650,label:"\u0627\u0639\u062A\u0628\u0627\u0631 \u067E\u06CC\u0634\u200C\u0641\u0631\u0636 (\u0631\u0648\u0632)"},default_max_conns:{type:"int",group:"defaults",min:0,max:1e3,label:"\u062D\u062F\u0627\u06A9\u062B\u0631 \u0627\u062A\u0635\u0627\u0644 \u0647\u0645\u0632\u0645\u0627\u0646"},block_private_ips:{type:"bool",group:"security",label:"\u0628\u0644\u0627\u06A9 \u0622\u06CC\u200C\u067E\u06CC\u200C\u0647\u0627\u06CC \u062F\u0627\u062E\u0644\u06CC"},blocked_ports:{type:"string",group:"security",max:400,label:"\u067E\u0648\u0631\u062A\u200C\u0647\u0627\u06CC \u0645\u0633\u062F\u0648\u062F"},allowed_hosts:{type:"text",group:"security",max:2e3,label:"\u0645\u0642\u0627\u0635\u062F \u0645\u062C\u0627\u0632 (\u062E\u0627\u0644\u06CC = \u0647\u0645\u0647)"},user_limit:{type:"int",group:"security",min:0,max:1e5,label:"\u0633\u0642\u0641 \u062A\u0639\u062F\u0627\u062F \u06A9\u0627\u0631\u0628\u0631"},login_max_attempts:{type:"int",group:"security",min:3,max:100,label:"\u062D\u062F\u0627\u06A9\u062B\u0631 \u062A\u0644\u0627\u0634 \u0648\u0631\u0648\u062F"},session_hours:{type:"int",group:"security",min:1,max:720,label:"\u0645\u062F\u062A \u0646\u0634\u0633\u062A (\u0633\u0627\u0639\u062A)"},track_connections:{type:"bool",group:"logging",label:"\u062B\u0628\u062A \u0627\u062A\u0635\u0627\u0644\u200C\u0647\u0627"},log_retention_days:{type:"int",group:"logging",min:1,max:180,label:"\u0646\u06AF\u0647\u062F\u0627\u0631\u06CC \u0644\u0627\u06AF (\u0631\u0648\u0632)"},usage_flush_seconds:{type:"int",group:"logging",min:10,max:300,label:"\u0628\u0627\u0632\u0647 \u0630\u062E\u06CC\u0631\u0647 \u0645\u0635\u0631\u0641"},landing_enabled:{type:"bool",group:"site",label:"\u0635\u0641\u062D\u0647 \u0627\u0635\u0644\u06CC \u0639\u0645\u0648\u0645\u06CC"},landing_message:{type:"text",group:"site",max:1e3,label:"\u067E\u06CC\u0627\u0645 \u0635\u0641\u062D\u0647 \u0627\u0635\u0644\u06CC"},public_stats:{type:"bool",group:"site",label:"\u0646\u0645\u0627\u06CC\u0634 \u0622\u0645\u0627\u0631 \u0639\u0645\u0648\u0645\u06CC"},maintenance:{type:"bool",group:"site",label:"\u062D\u0627\u0644\u062A \u062A\u0639\u0645\u06CC\u0631\u0627\u062A"},sub_format_default:{type:"enum",group:"sub",values:["base64","plain","clash","singbox"],label:"\u0641\u0631\u0645\u062A \u067E\u06CC\u0634\u200C\u0641\u0631\u0636 \u0627\u0634\u062A\u0631\u0627\u06A9"},sub_custom_domain:{type:"string",group:"sub",max:190,label:"\u062F\u0627\u0645\u0646\u0647 \u0627\u062E\u062A\u0635\u0627\u0635\u06CC \u0644\u06CC\u0646\u06A9 \u0627\u0634\u062A\u0631\u0627\u06A9"},monthly_reset_day:{type:"int",group:"housekeeping",min:0,max:28,label:"\u0631\u0648\u0632 \u0631\u06CC\u0633\u062A \u0645\u0627\u0647\u0627\u0646\u0647"}};function ns(t,e){let a=et[t];if(a)switch(a.type){case"int":{let n=parseInt(e,10);return Number.isFinite(n)?Math.min(a.max??Number.MAX_SAFE_INTEGER,Math.max(a.min??0,n)):void 0}case"bool":return e===!0||e===1||e==="1"||e==="true"||e==="on"?1:0;case"enum":return a.values.includes(String(e))?String(e):void 0;default:{let n=String(e??"");return a.max&&n.length>a.max?n.slice(0,a.max):n}}}l(ns,"coerceSetting");function Je(t){let e={};if(!t||typeof t!="object")return e;for(let[a,n]of Object.entries(t)){if(!et[a])continue;let s=ns(a,n);s!==void 0&&(e[a]=s)}return e}l(Je,"normalizeSettingsPatch");function Qe(t){return String(t.protocols||"").split(",").map(e=>e.trim().toLowerCase()).filter(e=>["vless","trojan","ss"].includes(e))}l(Qe,"enabledProtocols");function Ct(t){return String(t||"").split(/[\s,،]+/).map(e=>e.trim()).filter(Boolean)}l(Ct,"parseList");function Ze(t){return Ct(t).map(e=>parseInt(e,10)).filter(e=>Number.isFinite(e)&&e>0&&e<65536)}l(Ze,"parsePortList");var as=new TextEncoder,ss=new TextDecoder;function F(t){return as.encode(t)}l(F,"utf8");function rs(t){return ss.decode(t)}l(rs,"fromUtf8");function xt(t){let e=new Uint8Array(t);return crypto.getRandomValues(e),e}l(xt,"randomBytes");function wt(t){let e=t instanceof ArrayBuffer?new Uint8Array(t):t,a="";for(let n=0;n<e.length;n++)a+=e[n].toString(16).padStart(2,"0");return a}l(wt,"toHex");function Vt(...t){let e=0;for(let s of t)e+=s.length;let a=new Uint8Array(e),n=0;for(let s of t)a.set(s,n),n+=s.length;return a}l(Vt,"concatBytes");function nn(t,e){if(!t||!e||t.length!==e.length)return!1;let a=0;for(let n=0;n<t.length;n++)a|=t[n]^e[n];return a===0}l(nn,"bytesEqual");function Xt(t){let e="";for(let n=0;n<t.length;n+=32768)e+=String.fromCharCode.apply(null,t.subarray(n,n+32768));return btoa(e)}l(Xt,"bytesToBase64");function xe(t){let e=atob(t),a=new Uint8Array(e.length);for(let n=0;n<e.length;n++)a[n]=e.charCodeAt(n);return a}l(xe,"base64ToBytes");function an(t){return Xt(t).replace(/\+/g,"-").replace(/\//g,"_").replace(/=+$/,"")}l(an,"bytesToBase64Url");function Kt(t){let e=t.length%4===0?"":"=".repeat(4-t.length%4);return xe(t.replace(/-/g,"+").replace(/_/g,"/")+e)}l(Kt,"base64UrlToBytes");function tn(t){return an(F(t))}l(tn,"utf8ToBase64Url");function os(t){return rs(Kt(t))}l(os,"base64UrlToUtf8");function Yt(t){return Xt(F(t))}l(Yt,"utf8ToBase64");var is=new Uint32Array([1116352408,1899447441,3049323471,3921009573,961987163,1508970993,2453635748,2870763221,3624381080,310598401,607225278,1426881987,1925078388,2162078206,2614888103,3248222580,3835390401,4022224774,264347078,604807628,770255983,1249150122,1555081692,1996064986,2554220882,2821834349,2952996808,3210313671,3336571891,3584528711,113926993,338241895,666307205,773529912,1294757372,1396182291,1695183700,1986661051,2177026350,2456956037,2730485921,2820302411,3259730800,3345764771,3516065817,3600352804,4094571909,275423344,430227734,506948616,659060556,883997877,958139571,1322822218,1537002063,1747873779,1955562222,2024104815,2227730452,2361852424,2428436474,2756734187,3204031479,3329325298]),ls=new Uint32Array([3238371032,914150663,812702999,4144912697,4290775857,1750603025,1694076839,3204075428]);function Q(t,e){return t>>>e|t<<32-e}l(Q,"rotr");function cs(t,e,a){for(let d=0;d<16;d++)a[d]=e[d*4]<<24|e[d*4+1]<<16|e[d*4+2]<<8|e[d*4+3];for(let d=16;d<64;d++){let p=Q(a[d-15],7)^Q(a[d-15],18)^a[d-15]>>>3,x=Q(a[d-2],17)^Q(a[d-2],19)^a[d-2]>>>10;a[d]=a[d-16]+p+a[d-7]+x|0}let[n,s,o,i,r,c,u,b]=t;for(let d=0;d<64;d++){let p=Q(r,6)^Q(r,11)^Q(r,25),x=r&c^~r&u,k=b+p+x+is[d]+a[d]|0,T=Q(n,2)^Q(n,13)^Q(n,22),A=n&s^n&o^s&o,E=T+A|0;b=u,u=c,c=r,r=i+k|0,i=o,o=s,s=n,n=k+E|0}t[0]=t[0]+n|0,t[1]=t[1]+s|0,t[2]=t[2]+o|0,t[3]=t[3]+i|0,t[4]=t[4]+r|0,t[5]=t[5]+c|0,t[6]=t[6]+u|0,t[7]=t[7]+b|0}l(cs,"sha256Block");function ds(t){let e=t instanceof Uint8Array?t:F(t),a=e.length*8,n=new Uint8Array((e.length+9>>6)+1<<6);n.set(e),n[e.length]=128;let s=new DataView(n.buffer);s.setUint32(n.length-8,Math.floor(a/4294967296)),s.setUint32(n.length-4,a>>>0);let o=new Int32Array(ls),i=new Int32Array(64);for(let c=0;c<n.length;c+=64)cs(o,n.subarray(c,c+64),i);let r=new Uint8Array(28);for(let c=0;c<7;c++)r[c*4]=o[c]>>>24&255,r[c*4+1]=o[c]>>>16&255,r[c*4+2]=o[c]>>>8&255,r[c*4+3]=o[c]&255;return r}l(ds,"sha224");function Jt(t){return wt(ds(t))}l(Jt,"sha224Hex");var en=[7,12,17,22,7,12,17,22,7,12,17,22,7,12,17,22,5,9,14,20,5,9,14,20,5,9,14,20,5,9,14,20,4,11,16,23,4,11,16,23,4,11,16,23,4,11,16,23,6,10,15,21,6,10,15,21,6,10,15,21,6,10,15,21],sn=new Uint32Array(64);for(let t=0;t<64;t++)sn[t]=Math.floor(Math.abs(Math.sin(t+1))*4294967296)>>>0;function us(t){let e=t instanceof Uint8Array?t:F(t),a=e.length*8,n=new Uint8Array((e.length+9>>6)+1<<6);n.set(e),n[e.length]=128;let s=new DataView(n.buffer);s.setUint32(n.length-8,a>>>0,!0),s.setUint32(n.length-4,Math.floor(a/4294967296),!0);let o=1732584193,i=4023233417,r=2562383102,c=271733878,u=new Uint32Array(16);for(let p=0;p<n.length;p+=64){for(let E=0;E<16;E++)u[E]=n[p+E*4]|n[p+E*4+1]<<8|n[p+E*4+2]<<16|n[p+E*4+3]<<24;let x=o,k=i,T=r,A=c;for(let E=0;E<64;E++){let B,P;E<16?(B=k&T|~k&A,P=E):E<32?(B=A&k|~A&T,P=(5*E+1)%16):E<48?(B=k^T^A,P=(3*E+5)%16):(B=T^(k|~A),P=7*E%16),B=B+x+sn[E]+u[P]|0,x=A,A=T,T=k,k=k+(B<<en[E]|B>>>32-en[E])|0}o=o+x|0,i=i+k|0,r=r+T|0,c=c+A|0}let b=new Uint8Array(16),d=new DataView(b.buffer);return d.setUint32(0,o>>>0,!0),d.setUint32(4,i>>>0,!0),d.setUint32(8,r>>>0,!0),d.setUint32(12,c>>>0,!0),b}l(us,"md5");function we(t,e){let a=F(t),n=new Uint8Array(0),s=new Uint8Array(0),o=[],i=0;for(;i<e;)n=us(Vt(n,a)),o.push(n),i+=n.length;return Vt(s,...o).subarray(0,e)}l(we,"evpBytesToKey");async function rn(t,e){let a=await crypto.subtle.importKey("raw",t instanceof Uint8Array?t:F(t),{name:"HMAC",hash:"SHA-256"},!1,["sign"]),n=await crypto.subtle.sign("HMAC",a,e instanceof Uint8Array?e:F(e));return new Uint8Array(n)}l(rn,"hmacSha256");var on=1e5;async function ve(t,e=on){let a=xt(16),n=await ln(t,a,e,32);return`pbkdf2$sha256$${e}$${Xt(a)}$${Xt(n)}`}l(ve,"hashPassword");async function _e(t,e){try{let a=String(e).split("$");if(a.length!==5||a[0]!=="pbkdf2")return!1;let n=parseInt(a[2],10),s=xe(a[3]),o=xe(a[4]),i=await ln(t,s,n||on,o.length);return nn(i,o)}catch{return!1}}l(_e,"verifyPassword");async function ln(t,e,a,n){let s=await crypto.subtle.importKey("raw",F(t),"PBKDF2",!1,["deriveBits"]),o=await crypto.subtle.deriveBits({name:"PBKDF2",salt:e,iterations:a,hash:"SHA-256"},s,n*8);return new Uint8Array(o)}l(ln,"pbkdf2");async function cn(t,e,a=43200){let n={alg:"HS256",typ:"JWT"},s=Math.floor(Date.now()/1e3),o={...t,iat:s,exp:s+a},i=`${tn(JSON.stringify(n))}.${tn(JSON.stringify(o))}`,r=await rn(F(e),F(i));return`${i}.${an(r)}`}l(cn,"signJwt");async function dn(t,e){if(typeof t!="string")return null;let a=t.split(".");if(a.length!==3)return null;let n=`${a[0]}.${a[1]}`,s=await rn(F(e),F(n)),o;try{o=Kt(a[2])}catch{return null}if(!nn(s,o))return null;try{let i=JSON.parse(os(a[1]));return i.exp&&i.exp<Math.floor(Date.now()/1e3)?null:i}catch{return null}}l(dn,"verifyJwt");function Qt(t){let e=wt(t);return`${e.slice(0,8)}-${e.slice(8,12)}-${e.slice(12,16)}-${e.slice(16,20)}-${e.slice(20)}`}l(Qt,"uuidBytesToString");function ke(t=16){return wt(xt(t))}l(ke,"randomHex");function rt(t=18){let e="",a="abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789",n=xt(t);for(let s=0;s<n.length;s++)e+=a[n[s]%a.length];return e}l(rt,"randomToken");function Mt(t=20){let e="abcdefghijkmnopqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789",a=xt(t),n="";for(let s=0;s<t;s++)n+=e[a[s]%e.length];return n}l(Mt,"randomPassword");function W(t,e=2){let a=Number(t)||0;if(a<=0)return"0 B";let n=["B","KB","MB","GB","TB","PB"],s=Math.min(n.length-1,Math.floor(Math.log(a)/Math.log(1024))),o=a/1024**s;return`${s===0?o.toFixed(0):o.toFixed(e)} ${n[s]}`}l(W,"humanBytes");function Zt(t){if(t==null||t==="")return 0;if(typeof t=="number")return Math.max(0,Math.round(t));let e=String(t).trim().toLowerCase().replace(/\s+/g,""),a=/^([\d.]+)\s*(b|kb|mb|gb|tb|kib|mib|gib|tib)?$/.exec(e);if(!a)return 0;let n=parseFloat(a[1]);if(!Number.isFinite(n)||n<=0)return 0;let s={b:1,kb:1024,mb:1048576,gb:1073741824,tb:1024**4,kib:1024,mib:1048576,gib:1073741824,tib:1024**4}[a[2]||"b"];return Math.round(n*s)}l(Zt,"parseSize");function R(){return Math.floor(Date.now()/1e3)}l(R,"nowSec");function pt(t=Date.now()){return new Date(t).toISOString().slice(0,10)}l(pt,"dayKey");function te(t){if(t==null||t===""||t===0)return null;if(typeof t=="number")return t>1e12?Math.floor(t/1e3):Math.floor(t);let e=String(t).trim();if(/^\d+$/.test(e)){let n=parseInt(e,10);return n>1e12?Math.floor(n/1e3):n}let a=Date.parse(e.length<=10?`${e}T23:59:59Z`:e);return Number.isFinite(a)?Math.floor(a/1e3):null}l(te,"parseDateToSec");function G(t){return String(t??"").replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;").replace(/'/g,"&#39;")}l(G,"escapeHtml");function ft(t,e="user"){return String(t||"").trim().replace(/[\u200c\u200f\u200e]/g,"").replace(/[^\w\u0600-\u06FF\- ]+/g,"").replace(/\s+/g,"-").slice(0,40)||e}l(ft,"slugifyName");function un(t){if(!t)return"";let e=String(t).trim();return e.startsWith("::ffff:")&&e.includes(".")&&(e=e.slice(7)),e}l(un,"normalizeIp");function ps(t){let e=String(t).split(".");return e.length!==4?!1:e.every(a=>/^\d{1,3}$/.test(a)&&Number(a)<=255)}l(ps,"isIPv4");function fs(t){let e=String(t);return!e.includes(":")||e.includes("::")&&e.indexOf("::")!==e.lastIndexOf("::")?!1:/^[0-9a-fA-F:.]+$/.test(e)&&e.length<=45}l(fs,"isIPv6");var ms=[[/^0\./,"this-network"],[/^10\./,"private"],[/^100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\./,"cgnat"],[/^127\./,"loopback"],[/^169\.254\./,"link-local"],[/^172\.(1[6-9]|2\d|3[01])\./,"private"],[/^192\.0\.0\./,"ietf"],[/^192\.168\./,"private"],[/^198\.1[89]\./,"benchmark"],[/^2(2[4-9]|3\d)\./,"multicast"],[/^255\./,"broadcast"]],hs=[[/^::1$/,"loopback"],[/^::$/,"unspecified"],[/^f[cd]/i,"unique-local"],[/^fe[89ab]/i,"link-local"],[/^ff/i,"multicast"],[/^::ffff:/i,"mapped"],[/^100::/i,"discard"]];function pn(t){let e=un(String(t||"").toLowerCase());if(!e||e==="localhost"||e.endsWith(".localhost")||e.endsWith(".internal")||e.endsWith(".local"))return!0;if(ps(e)){for(let[a]of ms)if(a.test(e))return!0;return!1}if(fs(e)){for(let[a]of hs)if(a.test(e))return!0;return!1}return!1}l(pn,"isBlockedDestination");function Z(t,e={}){let a=new Headers(e.headers||{});return a.set("content-type","application/json; charset=utf-8"),a.set("cache-control","no-store"),new Response(JSON.stringify(t),{...e,headers:a})}l(Z,"json");function L(t={},e={}){return Z({ok:!0,...t},e)}l(L,"ok");function $(t,e=400,a={}){return Z({ok:!1,error:t,...a},{status:e})}l($,"fail");function ee(t){return un(t.headers.get("cf-connecting-ip")||t.headers.get("x-real-ip")||(t.headers.get("x-forwarded-for")||"").split(",")[0]||"")}l(ee,"getClientIp");function fn(t,e){let a=t.headers.get("cookie")||"";for(let n of a.split(";")){let s=n.indexOf("=");if(s!==-1&&n.slice(0,s).trim()===e)return decodeURIComponent(n.slice(s+1).trim())}return null}l(fn,"getCookie");function Ee(t,e,a={}){let n=[`${t}=${encodeURIComponent(e)}`];return n.push(`Path=${a.path||"/"}`),a.maxAge!==void 0&&n.push(`Max-Age=${a.maxAge}`),a.httpOnly!==!1&&n.push("HttpOnly"),n.push(`SameSite=${a.sameSite||"Lax"}`),a.secure!==!1&&n.push("Secure"),n.join("; ")}l(Ee,"setCookie");async function mn(t,e=256*1024){if(Number(t.headers.get("content-length")||0)>e)throw new Error("payload too large");let n=await t.text();if(n.length>e)throw new Error("payload too large");if(!n)return{};try{return JSON.parse(n)}catch{throw new Error("invalid JSON body")}}l(mn,"readJson");function hn(t,e){let a=t.headers.get("origin");if(!a){let n=t.headers.get("referer");if(!n)return!0;try{return new URL(n).host===e.host}catch{return!1}}try{return new URL(a).host===e.host}catch{return!1}}l(hn,"isSameOrigin");var Te=class extends Error{static{l(this,"StorageUnavailableError")}constructor(e="D1 database is not bound"){super(e),this.name="StorageUnavailableError",this.code="NO_DB"}},It=null,ne=null,Se=0,bs=15e3;function v(t){let e=t?.DB||t?.D1||globalThis.__DB__;if(!e||typeof e.prepare!="function")throw new Te;return e}l(v,"db");function _t(t){let e=t?.DB||t?.D1;return!!(e&&typeof e.prepare=="function")}l(_t,"hasDatabase");async function Bt(t){if(It)return It;let e=v(t);return It=(async()=>{let a=Ye.map(n=>e.prepare(n));try{await e.batch(a)}catch{for(let s of a)try{await s.run()}catch(o){if(!/already exists/i.test(String(o?.message)))throw o}}await gs(t),await ys(t)})().catch(a=>{throw It=null,a}),It}l(Bt,"ensureSchema");async function gs(t){await se(t,"jwt_secret")||await vt(t,"jwt_secret",ke(32)),await se(t,"install_id")||await vt(t,"install_id",rt(10)),await vt(t,"schema_version","1")}l(gs,"bootstrapSecrets");async function ys(t){let e=await v(t).prepare("SELECT COUNT(*) AS c FROM admins").first();if(Number(e?.c||0)>0)return;let a=t.ADMIN_PASSWORD||t.PANEL_PASSWORD;if(!a)return;let n=t.ADMIN_USERNAME||"admin";await Pt(t,{username:n,password:a,role:"owner"})}l(ys,"bootstrapAdmin");async function se(t,e){let a=await v(t).prepare("SELECT value FROM settings WHERE key = ?").bind(e).first();return a?a.value:null}l(se,"rawSetting");async function q(t,{fresh:e=!1}={}){let a=Date.now();if(!e&&ne&&a-Se<bs)return ne;let n=[];try{n=(await v(t).prepare("SELECT key, value FROM settings").all()).results||[]}catch(r){throw r}let s={...ut},o={};for(let r of n)if(et[r.key]){let c=et[r.key];s[r.key]=c.type==="int"?parseInt(r.value,10):c.type==="bool"?r.value==="1"?1:0:r.value,Number.isNaN(s[r.key])&&(s[r.key]=ut[r.key])}else o[r.key]=r.value;let i={...s,...o};return ne=i,Se=a,i}l(q,"getSettings");function gn(){ne=null,Se=0,ae=null,$e=0}l(gn,"invalidateSettingsCache");async function vt(t,e,a){await v(t).prepare("INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value").bind(e,String(a)).run(),gn()}l(vt,"setSetting");async function Ot(t,e){let a=Je(e),n=Object.entries(a).map(([s,o])=>v(t).prepare("INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value").bind(s,String(o)));return n.length&&await v(t).batch(n),gn(),q(t,{fresh:!0})}l(Ot,"saveSettings");async function Ne(t){let e=await se(t,"jwt_secret");return e||(e=ke(32),await vt(t,"jwt_secret",e)),e}l(Ne,"getJwtSecret");async function X(t){let e=await v(t).prepare("SELECT COUNT(*) AS c FROM admins").first();return Number(e?.c||0)}l(X,"countAdmins");async function Pt(t,{username:e,password:a,role:n="owner"}){let s=await ve(a);return(await v(t).prepare("INSERT INTO admins (username, password_hash, role, created_at) VALUES (?, ?, ?, ?)").bind(String(e).toLowerCase().slice(0,40),s,n,R()).run())?.meta?.last_row_id??null}l(Pt,"createAdmin");async function yn(t,e){return v(t).prepare("SELECT * FROM admins WHERE username = ?").bind(String(e).toLowerCase()).first()}l(yn,"getAdminByUsername");async function kt(t,e){return v(t).prepare("SELECT * FROM admins WHERE id = ?").bind(e).first()}l(kt,"getAdmin");async function xn(t){return(await v(t).prepare("SELECT id, username, role, created_at, last_login_at, last_login_ip FROM admins ORDER BY id").all()).results||[]}l(xn,"listAdmins");async function re(t,e,a){let n=await ve(a);await v(t).prepare("UPDATE admins SET password_hash = ? WHERE id = ?").bind(n,e).run()}l(re,"updateAdminPassword");async function wn(t,e){await v(t).prepare("DELETE FROM admins WHERE id = ?").bind(e).run()}l(wn,"deleteAdmin");async function vn(t,e,a){await v(t).prepare("UPDATE admins SET last_login_at = ?, last_login_ip = ? WHERE id = ?").bind(R(),a||null,e).run()}l(vn,"touchAdminLogin");async function _n(t,e,a=8,n=600){let s=await v(t).prepare("SELECT count, ts FROM login_attempts WHERE ip = ?").bind(e).first(),o=R();return!s||o-s.ts>n?{blocked:!1,remaining:a}:s.count>=a?{blocked:!0,retryAfter:Math.max(1,n-(o-s.ts)),remaining:0}:{blocked:!1,remaining:Math.max(0,a-s.count)}}l(_n,"checkLoginRate");async function kn(t,e,a=600){let n=R(),s=await v(t).prepare("SELECT count, ts FROM login_attempts WHERE ip = ?").bind(e).first();!s||n-s.ts>a?await v(t).prepare("INSERT INTO login_attempts (ip, count, ts) VALUES (?, 1, ?) ON CONFLICT(ip) DO UPDATE SET count = 1, ts = excluded.ts").bind(e,n).run():await v(t).prepare("UPDATE login_attempts SET count = count + 1, ts = ? WHERE ip = ?").bind(n,e).run()}l(kn,"registerLoginFailure");async function En(t,e){await v(t).prepare("DELETE FROM login_attempts WHERE ip = ?").bind(e).run()}l(En,"clearLoginFailures");var Et=`id, name, uuid, trojan_password, ss_password, sub_token, protocols,
  quota_bytes, up_bytes, down_bytes, used_bytes, expires_at, enabled, max_conns, note,
  created_at, updated_at, last_seen_at, last_ip, total_conns`;function mt(t,e=R()){return t?Number(t.enabled)?t.expires_at&&Number(t.expires_at)<=e?"expired":Number(t.quota_bytes)>0&&Number(t.used_bytes)>=Number(t.quota_bytes)?"depleted":"active":"disabled":"unknown"}l(mt,"userStatus");function Tn(t,e=R()){return t?Number(t.enabled)?t.expires_at&&Number(t.expires_at)<=e?"expired":Number(t.quota_bytes)>0&&Number(t.used_bytes)>=Number(t.quota_bytes)?"quota":null:"disabled":"not-found"}l(Tn,"rejectReason");async function Sn(t,e={}){let a=await q(t),n=R(),s=e.quota_bytes!==void 0?Math.max(0,parseInt(e.quota_bytes,10)||0):Math.max(0,Math.round((Number(a.default_quota_gb)||0)*1024**3)),o=null;e.expires_at!==void 0&&e.expires_at!==null&&e.expires_at!==""?o=te(e.expires_at):Number(a.default_expire_days)>0&&(o=n+Number(a.default_expire_days)*86400);let i=String(e.name||"").trim().slice(0,60)||`user-${rt(4).toLowerCase()}`,r=e.trojan_password||Mt(18),c={name:i,uuid:(e.uuid||"").trim().toLowerCase()||crypto.randomUUID(),trojan_hash:Jt(r),trojan_password:r,ss_password:e.ss_password||Mt(16),sub_token:rt(20),protocols:Array.isArray(e.protocols)?e.protocols.join(","):String(e.protocols||"vless,trojan,ss"),quota_bytes:s,expires_at:o,enabled:e.enabled===void 0||e.enabled?1:0,max_conns:e.max_conns!==void 0?Math.max(0,parseInt(e.max_conns,10)||0):Math.max(0,parseInt(a.default_max_conns,10)||0),note:String(e.note||"").slice(0,500),created_at:n,updated_at:n},u=await v(t).prepare(`INSERT INTO users (name, uuid, trojan_password, trojan_hash, ss_password, sub_token, protocols, quota_bytes,
        expires_at, enabled, max_conns, note, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`).bind(c.name,c.uuid,c.trojan_password,c.trojan_hash,c.ss_password,c.sub_token,c.protocols,c.quota_bytes,c.expires_at,c.enabled,c.max_conns,c.note,c.created_at,c.updated_at).run();return Y(t,u?.meta?.last_row_id)}l(Sn,"createUser");async function oe(t,e,a={}){let n=[],s=[];if(a.name!==void 0&&(n.push("name = ?"),s.push(String(a.name).slice(0,60))),a.uuid!==void 0&&(n.push("uuid = ?"),s.push(String(a.uuid).trim().toLowerCase())),a.sub_token!==void 0&&(n.push("sub_token = ?"),s.push(String(a.sub_token))),a.trojan_password!==void 0&&(n.push("trojan_password = ?","trojan_hash = ?"),s.push(String(a.trojan_password),Jt(String(a.trojan_password)))),a.ss_password!==void 0&&(n.push("ss_password = ?"),s.push(String(a.ss_password))),a.protocols!==void 0){let o=Array.isArray(a.protocols)?a.protocols:String(a.protocols).split(",");n.push("protocols = ?"),s.push(o.map(i=>String(i).trim()).filter(Boolean).join(","))}return a.quota_bytes!==void 0&&(n.push("quota_bytes = ?"),s.push(Math.max(0,parseInt(a.quota_bytes,10)||0))),a.expires_at!==void 0&&(n.push("expires_at = ?"),s.push(a.expires_at===null||a.expires_at===""?null:te(a.expires_at))),a.enabled!==void 0&&(n.push("enabled = ?"),s.push(a.enabled?1:0)),a.max_conns!==void 0&&(n.push("max_conns = ?"),s.push(Math.max(0,parseInt(a.max_conns,10)||0))),a.note!==void 0&&(n.push("note = ?"),s.push(String(a.note).slice(0,500))),n.length&&(n.push("updated_at = ?"),s.push(R()),s.push(e),await v(t).prepare(`UPDATE users SET ${n.join(", ")} WHERE id = ?`).bind(...s).run()),Y(t,e)}l(oe,"updateUser");async function Y(t,e){return v(t).prepare(`SELECT ${Et} FROM users WHERE id = ?`).bind(e).first()}l(Y,"getUser");async function ie(t,e){return v(t).prepare(`SELECT ${Et} FROM users WHERE uuid = ?`).bind(String(e).toLowerCase()).first()}l(ie,"getUserByUuid");async function $n(t,e){return v(t).prepare(`SELECT ${Et} FROM users WHERE trojan_hash = ?`).bind(String(e).toLowerCase()).first()}l($n,"getUserByTrojanHash");async function Nn(t,e=100){return(await v(t).prepare(`SELECT ${Et} FROM users WHERE enabled = 1 ORDER BY id DESC LIMIT ?`).bind(e).all()).results||[]}l(Nn,"listSsCandidates");async function tt(t,e){return v(t).prepare(`SELECT ${Et} FROM users WHERE sub_token = ?`).bind(String(e)).first()}l(tt,"getUserBySubToken");async function Ln(t,e){await v(t).prepare("DELETE FROM users WHERE id = ?").bind(e).run(),await v(t).prepare("DELETE FROM usage_daily WHERE user_id = ?").bind(e).run(),await v(t).prepare("DELETE FROM conn_logs WHERE user_id = ?").bind(e).run()}l(Ln,"deleteUser");async function An(t,e){let a=e.map(s=>parseInt(s,10)).filter(Number.isFinite);if(!a.length)return 0;let n=a.map(()=>"?").join(",");return await v(t).batch([v(t).prepare(`DELETE FROM users WHERE id IN (${n})`).bind(...a),v(t).prepare(`DELETE FROM usage_daily WHERE user_id IN (${n})`).bind(...a),v(t).prepare(`DELETE FROM conn_logs WHERE user_id IN (${n})`).bind(...a)]),a.length}l(An,"deleteUsers");async function Le(t,e){await v(t).prepare("UPDATE users SET up_bytes = 0, down_bytes = 0, used_bytes = 0, updated_at = ? WHERE id = ?").bind(R(),e).run()}l(Le,"resetUserTraffic");async function le(t,e,a){let n=e.map(r=>parseInt(r,10)).filter(Number.isFinite);if(!n.length)return 0;let s=[],o=[];if(a.enabled!==void 0&&(s.push("enabled = ?"),o.push(a.enabled?1:0)),a.quota_bytes!==void 0&&(s.push("quota_bytes = ?"),o.push(Math.max(0,parseInt(a.quota_bytes,10)||0))),a.expires_at!==void 0&&(s.push("expires_at = ?"),o.push(a.expires_at===null?null:te(a.expires_at))),!s.length)return 0;s.push("updated_at = ?"),o.push(R());let i=n.map(()=>"?").join(",");return await v(t).prepare(`UPDATE users SET ${s.join(", ")} WHERE id IN (${i})`).bind(...o,...n).run(),n.length}l(le,"bulkUpdate");var bn={created:"created_at DESC",created_asc:"created_at ASC",used:"used_bytes DESC",used_asc:"used_bytes ASC",name:"name COLLATE NOCASE ASC",expiry:"expires_at IS NULL, expires_at ASC",last_seen:"last_seen_at IS NULL, last_seen_at DESC",id:"id DESC"};async function Rn(t,{search:e="",status:a="all",page:n=1,perPage:s=20,sort:o="id"}={}){let i=R(),r=[],c=[];if(e){r.push("(name LIKE ? OR uuid LIKE ? OR note LIKE ? OR last_ip LIKE ? OR trojan_password LIKE ?)");let T=`%${e}%`;c.push(T,T,T,T,T)}switch(a){case"active":r.push("enabled = 1 AND (expires_at IS NULL OR expires_at > ?) AND (quota_bytes = 0 OR used_bytes < quota_bytes)"),c.push(i);break;case"disabled":r.push("enabled = 0");break;case"expired":r.push("expires_at IS NOT NULL AND expires_at <= ?"),c.push(i);break;case"depleted":r.push("quota_bytes > 0 AND used_bytes >= quota_bytes");break;case"online":r.push("last_seen_at IS NOT NULL AND last_seen_at > ?"),c.push(i-300);break;default:break}let u=r.length?`WHERE ${r.join(" AND ")}`:"",b=bn[o]||bn.id,d=Math.min(200,Math.max(1,s)),p=(Math.max(1,n)-1)*d,[x,k]=await Promise.all([v(t).prepare(`SELECT ${Et} FROM users ${u} ORDER BY ${b} LIMIT ? OFFSET ?`).bind(...c,d,p).all(),v(t).prepare(`SELECT COUNT(*) AS c FROM users ${u}`).bind(...c).first()]);return{users:x.results||[],total:Number(k?.c||0),page:Math.max(1,n),perPage:d,pages:Math.max(1,Math.ceil(Number(k?.c||0)/d))}}l(Rn,"listUsers");async function Ae(t){let e=await v(t).prepare("SELECT COUNT(*) AS c FROM users").first();return Number(e?.c||0)}l(Ae,"countUsers");async function Un(t,e,{up:a=0,down:n=0,ip:s=null,country:o=null,conns:i=0}={}){if(!e)return;let r=R(),c=pt(),u=Math.max(0,Math.round(a)),b=Math.max(0,Math.round(n)),d=[v(t).prepare(`UPDATE users
            SET up_bytes = up_bytes + ?, down_bytes = down_bytes + ?, used_bytes = used_bytes + ?,
                last_seen_at = ?, last_ip = COALESCE(?, last_ip), total_conns = total_conns + ?
          WHERE id = ?`).bind(u,b,u+b,r,s||null,i,e),v(t).prepare(`INSERT INTO usage_daily (day, user_id, up_bytes, down_bytes, conns)
         VALUES (?, ?, ?, ?, ?)
         ON CONFLICT(day, user_id) DO UPDATE SET
           up_bytes = up_bytes + excluded.up_bytes,
           down_bytes = down_bytes + excluded.down_bytes,
           conns = conns + excluded.conns`).bind(c,e,u,b,i)];try{await v(t).batch(d)}catch(p){console.error("addUsage failed",p?.message)}}l(Un,"addUsage");async function Dn(t,e){return await v(t).prepare("SELECT used_bytes, quota_bytes, enabled, expires_at FROM users WHERE id = ?").bind(e).first()||null}l(Dn,"fetchQuotaState");async function Cn(t,e){return(await v(t).prepare(`INSERT INTO conn_logs (user_id, username, proto, ip, country, host, port, started_at, ua, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`).bind(e.user_id||null,e.username||null,e.proto||null,e.ip||null,e.country||null,e.host||null,e.port||null,e.started_at||R(),e.ua?String(e.ua).slice(0,200):null,e.status||"open").run())?.meta?.last_row_id??null}l(Cn,"logConnectionStart");async function Mn(t,e,{up:a=0,down:n=0,duration:s=0,status:o="ok"}={}){e&&await v(t).prepare("UPDATE conn_logs SET up_bytes = ?, down_bytes = ?, duration = ?, ended_at = ?, status = ? WHERE id = ?").bind(Math.round(a),Math.round(n),Math.round(s),R(),o,e).run()}l(Mn,"logConnectionEnd");async function ce(t,{page:e=1,perPage:a=25,userId:n=null,proto:s=null,search:o=""}={}){let i=[],r=[];if(n&&(i.push("user_id = ?"),r.push(n)),s&&(i.push("proto = ?"),r.push(s)),o){i.push("(host LIKE ? OR ip LIKE ? OR username LIKE ?)");let x=`%${o}%`;r.push(x,x,x)}let c=i.length?`WHERE ${i.join(" AND ")}`:"",u=Math.min(200,Math.max(1,a)),b=(Math.max(1,e)-1)*u,[d,p]=await Promise.all([v(t).prepare(`SELECT * FROM conn_logs ${c} ORDER BY id DESC LIMIT ? OFFSET ?`).bind(...r,u,b).all(),v(t).prepare(`SELECT COUNT(*) AS c FROM conn_logs ${c}`).bind(...r).first()]);return{logs:d.results||[],total:Number(p?.c||0),page:Math.max(1,e),perPage:u,pages:Math.max(1,Math.ceil(Number(p?.c||0)/u))}}l(ce,"listLogs");async function In(t){await v(t).prepare("DELETE FROM conn_logs").run()}l(In,"clearLogs");async function de(t){let e=R(),a=pt(),[n,s,o,i,r,c]=await Promise.all([v(t).prepare(`SELECT COUNT(*) AS total,
                SUM(CASE WHEN enabled = 1 THEN 1 ELSE 0 END) AS enabled,
                SUM(CASE WHEN expires_at IS NOT NULL AND expires_at <= ? THEN 1 ELSE 0 END) AS expired,
                SUM(CASE WHEN quota_bytes > 0 AND used_bytes >= quota_bytes THEN 1 ELSE 0 END) AS depleted,
                SUM(up_bytes) AS up, SUM(down_bytes) AS down, SUM(used_bytes) AS used
           FROM users`).bind(e).first(),v(t).prepare("SELECT SUM(up_bytes) AS up, SUM(down_bytes) AS down, SUM(conns) AS conns FROM usage_daily WHERE day = ?").bind(a).first(),v(t).prepare("SELECT COUNT(*) AS c FROM users WHERE last_seen_at IS NOT NULL AND last_seen_at > ?").bind(e-300).first(),v(t).prepare(`SELECT day, SUM(up_bytes + down_bytes) AS total, SUM(conns) AS conns
           FROM usage_daily WHERE day >= ? GROUP BY day ORDER BY day ASC`).bind(pt(Date.now()-13*864e5)).all(),v(t).prepare(`SELECT id, name, used_bytes, quota_bytes, last_seen_at FROM users
          WHERE used_bytes > 0 ORDER BY used_bytes DESC LIMIT 5`).all(),v(t).prepare(`SELECT proto, COUNT(*) AS c FROM conn_logs
          WHERE started_at > ? GROUP BY proto ORDER BY c DESC`).bind(e-7*86400).all()]),u=s;return{total_users:Number(n?.total||0),enabled_users:Number(n?.enabled||0),expired_users:Number(n?.expired||0),depleted_users:Number(n?.depleted||0),online_users:Number(o?.c||0),total_up:Number(n?.up||0),total_down:Number(n?.down||0),total_used:Number(n?.used||0),today_up:Number(u?.up||0),today_down:Number(u?.down||0),today_conns:Number(u?.conns||0),series:(i.results||[]).map(d=>({day:d.day,total:Number(d.total||0),conns:Number(d.conns||0)})),top_users:(r.results||[]).map(d=>({id:d.id,name:d.name,used_bytes:Number(d.used_bytes||0),quota_bytes:Number(d.quota_bytes||0),last_seen_at:d.last_seen_at})),protocols:(c.results||[]).map(d=>({proto:d.proto||"other",count:Number(d.c||0)}))}}l(de,"overview");async function Bn(t,e,a=30){let n=pt(Date.now()-(a-1)*864e5);return(await v(t).prepare(`SELECT day, SUM(up_bytes) AS up, SUM(down_bytes) AS down, SUM(conns) AS conns
         FROM usage_daily WHERE user_id = ? AND day >= ? GROUP BY day ORDER BY day ASC`).bind(e,n).all()).results||[]}l(Bn,"dailySeries");async function On(t,e){let a=`vp_${rt(32)}`,n=wt(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(a)));return await v(t).prepare("INSERT INTO api_tokens (name, token_hash, prefix, created_at) VALUES (?, ?, ?, ?)").bind(String(e||"token").slice(0,60),n,a.slice(0,10),R()).run(),a}l(On,"createApiToken");async function Re(t,e){if(!e||!e.startsWith("vp_"))return null;let a=wt(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(e))),n=await v(t).prepare("SELECT * FROM api_tokens WHERE token_hash = ?").bind(a).first();return n?(await v(t).prepare("UPDATE api_tokens SET last_used_at = ? WHERE id = ?").bind(R(),n.id).run(),n):null}l(Re,"verifyApiToken");async function Pn(t){return(await v(t).prepare("SELECT id, name, prefix, created_at, last_used_at FROM api_tokens ORDER BY id DESC").all()).results||[]}l(Pn,"listApiTokens");async function jn(t,e){await v(t).prepare("DELETE FROM api_tokens WHERE id = ?").bind(e).run()}l(jn,"deleteApiToken");async function ue(t){let e=await q(t),a=Math.max(1,Number(e.log_retention_days)||7),n=R()-a*86400,s=pt(Date.now()-120*864e5);await v(t).batch([v(t).prepare("DELETE FROM conn_logs WHERE started_at < ?").bind(n),v(t).prepare("DELETE FROM usage_daily WHERE day < ?").bind(s),v(t).prepare("DELETE FROM login_attempts WHERE ts < ?").bind(R()-86400)])}l(ue,"cleanup");async function pe(t,{force:e=!1}={}){let a=await q(t),n=Number(a.monthly_reset_day)||0,o=new Date().getUTCDate();if(!e&&(!n||o!==n))return{reset:!1};let r=(await v(t).prepare("SELECT value FROM meta WHERE key = 'last_reset'").first())?.value||"",c=pt();return!e&&r===`${c}`?{reset:!1}:(await v(t).batch([v(t).prepare("UPDATE users SET up_bytes = 0, down_bytes = 0, used_bytes = 0"),v(t).prepare("INSERT INTO meta (key, value) VALUES ('last_reset', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value").bind(c)]),{reset:!0})}l(pe,"monthlyReset");async function Hn(t){let[e,a]=await Promise.all([v(t).prepare("SELECT * FROM users ORDER BY id").all(),v(t).prepare("SELECT key, value FROM settings").all()]),n={};for(let s of a.results||[])s.key!=="jwt_secret"&&(n[s.key]=s.value);return{version:1,generated_at:new Date().toISOString(),users:e.results||[],settings:n}}l(Hn,"exportBackup");async function qn(t,e,{wipe:a=!1}={}){if(!e||!Array.isArray(e.users))throw new Error("invalid backup file");a&&await v(t).batch([v(t).prepare("DELETE FROM users"),v(t).prepare("DELETE FROM usage_daily")]);let n=0;for(let s of e.users.slice(0,5e3))try{await v(t).prepare(`INSERT INTO users (name, uuid, trojan_password, trojan_hash, ss_password, sub_token, protocols, quota_bytes,
             up_bytes, down_bytes, used_bytes, expires_at, enabled, max_conns, note, created_at, updated_at,
             last_seen_at, last_ip, total_conns)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
           ON CONFLICT(uuid) DO NOTHING`).bind(s.name||"imported",s.uuid||crypto.randomUUID(),s.trojan_password||Mt(18),Jt(s.trojan_password||"x"),s.ss_password||Mt(16),s.sub_token||rt(20),s.protocols||"vless,trojan,ss",Number(s.quota_bytes)||0,Number(s.up_bytes)||0,Number(s.down_bytes)||0,Number(s.used_bytes)||0,s.expires_at??null,s.enabled===void 0||Number(s.enabled)?1:0,Number(s.max_conns)||0,s.note||"",Number(s.created_at)||R(),R(),s.last_seen_at??null,s.last_ip??null,Number(s.total_conns)||0).run(),n++}catch(o){console.error("import user failed",o?.message)}return e.settings&&typeof e.settings=="object"&&await Ot(t,e.settings),{created:n}}l(qn,"importBackup");var ae=null,$e=0;async function Fn(t,{fresh:e=!1}={}){let a=Date.now();if(!e&&ae&&a-$e<2e4)return ae;let n=await q(t),s=await Ae(t),o={title:n.panel_title,description:n.panel_desc,landing_enabled:!!n.landing_enabled,landing_message:n.landing_message,public_stats:!!n.public_stats,maintenance:!!n.maintenance,users:s,protocols:String(n.protocols||"").split(",").filter(Boolean),install_id:await se(t,"install_id")||""};return ae=o,$e=a,o}l(Fn,"getPublicInfo");var Ue="cfvp_session";async function De(t,e,a={}){let n=await Ne(t),s=Math.min(720,Math.max(1,Number(a.session_hours)||12)),o=await cn({sub:e.id,usr:e.username,role:e.role||"owner"},n,s*3600);return{token:o,maxAge:s*3600,cookie:Ee(Ue,o,{maxAge:s*3600,sameSite:"Strict"})}}l(De,"createSession");function Wn(){return Ee(Ue,"",{maxAge:0,sameSite:"Strict"})}l(Wn,"clearSessionCookie");function xs(t){let e=t.headers.get("authorization")||"";return e.toLowerCase().startsWith("bearer ")?e.slice(7).trim():null}l(xs,"bearerToken");async function Ce(t,e){let a=t.headers.get("x-api-token")||t.headers.get("x-api-key");if(a){let c=await Re(e,a);if(c)return{admin:{id:0,username:`token:${c.name}`,role:"api"},via:"token"}}let n=xs(t);if(n&&n.startsWith("vp_")){let c=await Re(e,n);if(c)return{admin:{id:0,username:`token:${c.name}`,role:"api"},via:"token"}}let s=fn(t,Ue)||n;if(!s)return null;let o;try{o=await Ne(e)}catch{return null}let i=await dn(s,o);if(!i||!i.sub)return null;let r=await kt(e,i.sub);return r?{admin:{id:r.id,username:r.username,role:r.role||"owner"},via:"session"}:null}l(Ce,"authenticate");var fe=8;async function Gn({env:t,principal:e}){let a=await X(t);return L({needs_setup:a===0,authenticated:!!e?.admin,admin:e?.admin||null})}l(Gn,"apiAuthStatus");async function zn({env:t,body:e={}}){if(await X(t)>0)return $("setup already completed",409);let n=String(e.username||"admin").trim().toLowerCase(),s=String(e.password||"");if(!/^[a-z0-9._-]{3,32}$/.test(n))return $("\u0646\u0627\u0645 \u06A9\u0627\u0631\u0628\u0631\u06CC \u0628\u0627\u06CC\u062F \u06F3 \u062A\u0627 \u06F3\u06F2 \u06A9\u0627\u0631\u0627\u06A9\u062A\u0631 \u0648 \u0634\u0627\u0645\u0644 \u062D\u0631\u0648\u0641 \u06A9\u0648\u0686\u06A9/\u0639\u062F\u062F \u0628\u0627\u0634\u062F",422);if(s.length<fe)return $(`\u0631\u0645\u0632 \u0639\u0628\u0648\u0631 \u0628\u0627\u06CC\u062F \u062D\u062F\u0627\u0642\u0644 ${fe} \u06A9\u0627\u0631\u0627\u06A9\u062A\u0631 \u0628\u0627\u0634\u062F`,422);let o=await Pt(t,{username:n,password:s,role:"owner"});e.panel_title&&await vt(t,"panel_title",String(e.panel_title).slice(0,64)),await Ot(t,{setup_completed:1});let i=await kt(t,o),r=await De(t,i,{});return L({admin:{id:o,username:n,role:"owner"}},{headers:{"set-cookie":r.cookie}})}l(zn,"apiSetup");async function Vn({request:t,env:e,body:a={}}){let n=ee(t),s=String(a.username||"").trim().toLowerCase(),o=String(a.password||"");if(!s||!o)return $("\u0646\u0627\u0645 \u06A9\u0627\u0631\u0628\u0631\u06CC \u0648 \u0631\u0645\u0632 \u0639\u0628\u0648\u0631 \u0627\u0644\u0632\u0627\u0645\u06CC \u0627\u0633\u062A",422);let i=await _n(e,n).catch(()=>({blocked:!1}));if(i.blocked)return $("\u062A\u0644\u0627\u0634\u200C\u0647\u0627\u06CC \u0646\u0627\u0645\u0648\u0641\u0642 \u0632\u06CC\u0627\u062F \u0627\u0633\u062A. \u0686\u0646\u062F \u062F\u0642\u06CC\u0642\u0647 \u062F\u06CC\u06AF\u0631 \u062F\u0648\u0628\u0627\u0631\u0647 \u062A\u0644\u0627\u0634 \u06A9\u0646\u06CC\u062F.",429,{retry_after:i.retryAfter});let r=await yn(e,s);if(!(r?await _e(o,r.password_hash):!1))return await kn(e,n).catch(()=>{}),$("\u0646\u0627\u0645 \u06A9\u0627\u0631\u0628\u0631\u06CC \u06CC\u0627 \u0631\u0645\u0632 \u0639\u0628\u0648\u0631 \u0627\u0634\u062A\u0628\u0627\u0647 \u0627\u0633\u062A",401);await En(e,n).catch(()=>{}),await vn(e,r.id,n).catch(()=>{});let u=await De(e,r,{});return L({admin:{id:r.id,username:r.username,role:r.role}},{headers:{"set-cookie":u.cookie}})}l(Vn,"apiLogin");async function Xn(){return L({},{headers:{"set-cookie":Wn()}})}l(Xn,"apiLogout");async function Kn({request:t,env:e,principal:a}){let n=a?.admin;if(!n)return $("unauthorized",401);let s=null;return n.id&&(s=await kt(e,n.id)),L({admin:{id:n.id,username:n.username,role:n.role,last_login_at:s?.last_login_at||null,last_login_ip:s?.last_login_ip||null,created_at:s?.created_at||null},via:a?.via||"session"})}l(Kn,"apiMe");async function Yn({env:t,principal:e,body:a={}}){if(!e?.admin?.id)return $("token authentication cannot change passwords",403);let n=String(a.current||""),s=String(a.password||a.next||"");if(s.length<fe)return $(`\u0631\u0645\u0632 \u0639\u0628\u0648\u0631 \u0628\u0627\u06CC\u062F \u062D\u062F\u0627\u0642\u0644 ${fe} \u06A9\u0627\u0631\u0627\u06A9\u062A\u0631 \u0628\u0627\u0634\u062F`,422);let o=await kt(t,e.admin.id);return o?await _e(n,o.password_hash)?(await re(t,o.id,s),L({changed:!0})):$("\u0631\u0645\u0632 \u0639\u0628\u0648\u0631 \u0641\u0639\u0644\u06CC \u0627\u0634\u062A\u0628\u0627\u0647 \u0627\u0633\u062A",401):$("admin not found",404)}l(Yn,"apiChangePassword");function Me(t){let e=String(t||"/ws").trim();return e.startsWith("/")||(e=`/${e}`),e.length>1&&e.endsWith("/")&&(e=e.slice(0,-1)),e}l(Me,"normalizePath");function ht(t,e){let a=e?e.hostname:"localhost",n=String(t.server_host||"").trim()||a,s=Number(t.server_port)||443,o=String(t.sni||"").trim()||n,i=Me(t.ws_path),r=String(t.alpn||"h2,http/1.1").split(",").map(x=>x.trim()).filter(Boolean),c="tls",u=String(t.fingerprint||"chrome"),b=Math.max(0,Number(t.early_data)||0),d=Ct(t.preferred_ips).filter(x=>x!==n),p=t.use_preferred_ip&&d.length?d[0]:n;return{host:n,address:p,port:s,sni:o,path:i,alpn:r,security:c,fingerprint:u,earlyData:b,preferredIps:d,origin:e?e.origin:`https://${n}`}}l(ht,"buildEndpoint");var Jn={vless:"VLESS",trojan:"Trojan",ss:"SS"};function ot(t,e,{proto:a,endpoint:n,index:s=0}={}){return String(t||"{name}").replace(/\{name\}/g,e.name||"user").replace(/\{proto\}/g,Jn[a]||a||"").replace(/\{host\}/g,n?.host||"").replace(/\{port\}/g,String(n?.port||"")).replace(/\{id\}/g,String(e.id||"")).replace(/\{index\}/g,String(s+1)).trim().slice(0,60)||`${e.name||"user"} ${Jn[a]||""}`.trim()}l(ot,"buildRemark");function me(t){return encodeURIComponent(String(t??""))}l(me,"enc");function ws(t,e,a){let n=new URLSearchParams;return n.set("encryption","none"),n.set("security",e.security),n.set("sni",e.sni),n.set("fp",e.fingerprint),e.alpn.length&&n.set("alpn",e.alpn.join(",")),n.set("type","ws"),n.set("host",e.host),n.set("path",e.path),e.earlyData>0&&n.set("ed",String(e.earlyData)),n.set("headerType","none"),`vless://${t.uuid}@${e.address}:${e.port}?${n.toString()}#${me(a)}`}l(ws,"vlessUri");function vs(t,e,a){let n=new URLSearchParams;return n.set("security",e.security),n.set("sni",e.sni),n.set("fp",e.fingerprint),e.alpn.length&&n.set("alpn",e.alpn.join(",")),n.set("type","ws"),n.set("host",e.host),n.set("path",e.path),n.set("headerType","none"),`trojan://${me(t.trojan_password)}@${e.address}:${e.port}?${n.toString()}#${me(a)}`}l(vs,"trojanUri");function _s(t,e,a,n="aes-256-gcm"){return`ss://${Yt(`${n}:${t.ss_password}`).replace(/=+$/,"")}@${e.host}:${e.port}#${me(a)}`}l(_s,"ssUri");function J(t,e,a){let n=ht(t,a),s=Qe(t),o=String(e.protocols||"").split(",").map(c=>c.trim().toLowerCase()).filter(Boolean),i=s.filter(c=>!o.length||o.includes(c)),r={};if(i.includes("vless")&&(r.vless=ws(e,n,ot(t.remark_template,e,{proto:"vless",endpoint:n}))),i.includes("trojan")&&(r.trojan=vs(e,n,ot(t.remark_template,e,{proto:"trojan",endpoint:n}))),i.includes("ss")){let c=`${n.path}/${e.sub_token}`;r.ss={method:t.ss_method||"aes-256-gcm",server:n.address,port:n.port,password:e.ss_password,tls:!0,sni:n.sni,host:n.host,path:c,remark:ot(t.remark_template,e,{proto:"ss",endpoint:n}),uri:_s(e,n,ot(t.remark_template,e,{proto:"ss",endpoint:n}),t.ss_method)}}return{endpoint:n,protocols:i,links:r,subscription_format:t.sub_format_default}}l(J,"buildUserConfig");function he(t,e,a){let n=J(t,e,a),s=[];return n.links.vless&&s.push(n.links.vless),n.links.trojan&&s.push(n.links.trojan),s}l(he,"uriList");function z(t){return`"${String(t??"").replace(/\\/g,"\\\\").replace(/"/g,'\\"')}"`}l(z,"yamlString");function ks(t,e,a){let n=J(t,e,a),{endpoint:s}=n,o=[],i=[];if(n.links.vless){let c=ot(t.remark_template,e,{proto:"vless",endpoint:s});i.push(c),o.push([`  - name: ${z(c)}`,"    type: vless",`    server: ${s.address}`,`    port: ${s.port}`,`    uuid: ${e.uuid}`,"    udp: false","    tls: true","    skip-cert-verify: false",`    servername: ${s.sni}`,`    client-fingerprint: ${s.fingerprint}`,"    network: ws","    ws-opts:",`      path: ${z(s.path)}`,"      headers:",`        Host: ${z(s.host)}`].join(`
`))}if(n.links.trojan){let c=ot(t.remark_template,e,{proto:"trojan",endpoint:s});i.push(c),o.push([`  - name: ${z(c)}`,"    type: trojan",`    server: ${s.address}`,`    port: ${s.port}`,`    password: ${z(e.trojan_password)}`,"    udp: false",`    sni: ${s.sni}`,"    skip-cert-verify: false",`    client-fingerprint: ${s.fingerprint}`,"    network: ws","    ws-opts:",`      path: ${z(s.path)}`,"      headers:",`        Host: ${z(s.host)}`].join(`
`))}if(n.links.ss){let c=n.links.ss.remark;i.push(c),o.push([`  - name: ${z(c)}`,"    type: ss",`    server: ${s.address}`,`    port: ${s.port}`,`    cipher: ${n.links.ss.method}`,`    password: ${z(e.ss_password)}`,"    udp: false","    plugin: v2ray-plugin","    plugin-opts:","      mode: websocket","      tls: true",`      host: ${z(s.host)}`,`      path: ${z(n.links.ss.path)}`,"      skip-cert-verify: false"].join(`
`))}let r=i.length?i:["DIRECT"];return`# ${t.panel_title||"CF VPN Panel"} \u2014 Clash / mihomo profile
mixed-port: 7890
allow-lan: false
mode: rule
log-level: info
ipv6: false
unified-delay: true
tcp-concurrent: true

proxies:
${o.join(`
`)||"  []"}

proxy-groups:
  - name: "PROXY"
    type: select
    proxies:
${r.map(c=>`      - ${z(c)}`).join(`
`)}
  - name: "AUTO"
    type: url-test
    url: "https://www.gstatic.com/generate_204"
    interval: 300
    tolerance: 50
    proxies:
${r.map(c=>`      - ${z(c)}`).join(`
`)}

rules:
  - GEOIP,PRIVATE,DIRECT,no-resolve
  - MATCH,PROXY
`}l(ks,"clashConfig");function Es(t,e,a){let n=J(t,e,a),{endpoint:s}=n,o=[],i=[];if(n.links.vless){let c=ot(t.remark_template,e,{proto:"vless",endpoint:s});i.push(c),o.push({type:"vless",tag:c,server:s.address,server_port:s.port,uuid:e.uuid,packet_encoding:"xudp",tls:{enabled:!0,server_name:s.sni,insecure:!1,alpn:s.alpn,utls:{enabled:!0,fingerprint:s.fingerprint}},transport:{type:"ws",path:s.path,headers:{Host:s.host},max_early_data:s.earlyData,early_data_header_name:s.earlyData>0?"Sec-WebSocket-Protocol":void 0}})}if(n.links.trojan){let c=ot(t.remark_template,e,{proto:"trojan",endpoint:s});i.push(c),o.push({type:"trojan",tag:c,server:s.address,server_port:s.port,password:e.trojan_password,tls:{enabled:!0,server_name:s.sni,insecure:!1,alpn:s.alpn,utls:{enabled:!0,fingerprint:s.fingerprint}},transport:{type:"ws",path:s.path,headers:{Host:s.host}}})}if(n.links.ss){let c=n.links.ss.remark;i.push(c),o.push({type:"shadowsocks",tag:c,server:s.address,server_port:s.port,method:n.links.ss.method,password:e.ss_password,plugin:"v2ray-plugin",plugin_opts:`mode=websocket;tls;host=${s.host};path=${n.links.ss.path}`})}let r={log:{level:"info",timestamp:!0},dns:{servers:[{tag:"google",address:"tls://8.8.8.8"},{tag:"cloudflare",address:"https://1.1.1.1/dns-query"}],final:"cloudflare",strategy:"ipv4_only"},inbounds:[{type:"mixed",tag:"mixed-in",listen:"127.0.0.1",listen_port:2080,sniff:!0,sniff_override_destination:!1}],outbounds:[...o,{type:"selector",tag:"PROXY",outbounds:i.length?i:["direct"],default:i[0]},{type:"direct",tag:"direct"},{type:"block",tag:"block"}],route:{rules:[{protocol:"dns",outbound:"dns-out"},{ip_is_private:!0,outbound:"direct"}],final:"PROXY",auto_detect_interface:!0},experimental:{cache_file:{enabled:!0,path:"cache.db"}}};return r.outbounds.splice(r.outbounds.length-2,0,{type:"dns",tag:"dns-out"}),JSON.stringify(r,null,2)}l(Es,"singboxConfig");function Ts(t,e,a){let n=J(t,e,a),{endpoint:s}=n,o=[];return n.links.vless&&o.push({tag:"proxy-vless",protocol:"vless",settings:{vnext:[{address:s.address,port:s.port,users:[{id:e.uuid,encryption:"none",level:0}]}]},streamSettings:{network:"ws",security:"tls",tlsSettings:{serverName:s.sni,alpn:s.alpn,fingerprint:s.fingerprint},wsSettings:{path:s.path,headers:{Host:s.host}}},mux:{enabled:!1}}),n.links.trojan&&o.push({tag:"proxy-trojan",protocol:"trojan",settings:{servers:[{address:s.address,port:s.port,password:e.trojan_password,level:0}]},streamSettings:{network:"ws",security:"tls",tlsSettings:{serverName:s.sni,alpn:s.alpn,fingerprint:s.fingerprint},wsSettings:{path:s.path,headers:{Host:s.host}}}}),JSON.stringify({log:{loglevel:"warning"},inbounds:[{tag:"socks",port:10808,listen:"127.0.0.1",protocol:"socks",sniffing:{enabled:!0,destOverride:["http","tls"]},settings:{auth:"noauth",udp:!1}},{tag:"http",port:10809,listen:"127.0.0.1",protocol:"http",settings:{}}],outbounds:[...o,{tag:"direct",protocol:"freedom"},{tag:"block",protocol:"blackhole"}],routing:{domainStrategy:"IPIfNonMatch",rules:[{type:"field",ip:["geoip:private"],outbound:"direct"},{type:"field",network:"tcp,udp",outbound:o[0]?.tag||"direct"}]}},null,2)}l(Ts,"v2rayClientConfig");var Ss=["base64","plain","clash","singbox","v2ray","json"];function Ie(t,e=""){let a=String(t||"").toLowerCase();if(Ss.includes(a))return a;let n=String(e).toLowerCase();return/clash|mihomo|stash|meta/.test(n)?"clash":/sing-box|singbox|sfa|sfi|sfm/.test(n)?"singbox":/v2raytun|v2rayng|nekobox|hiddify|streisand|shadowrocket|kitsunebi|loon|quantumult/.test(n)?"base64":null}l(Ie,"detectFormat");function Qn(t,e,a,n){switch(n){case"clash":return{body:ks(t,e,a),contentType:"text/yaml; charset=utf-8",filename:`${ft(e.name)}.yaml`};case"singbox":case"json":return{body:Es(t,e,a),contentType:"application/json; charset=utf-8",filename:`${ft(e.name)}-singbox.json`};case"v2ray":return{body:Ts(t,e,a),contentType:"application/json; charset=utf-8",filename:`${ft(e.name)}-v2ray.json`};case"plain":return{body:`${he(t,e,a).join(`
`)}
`,contentType:"text/plain; charset=utf-8",filename:`${ft(e.name)}.txt`};default:return{body:Yt(`${he(t,e,a).join(`
`)}
`),contentType:"text/plain; charset=utf-8",filename:`${ft(e.name)}.txt`}}}l(Qn,"subscriptionPayload");function Be(t,e){let a=R(),n=Number(t.quota_bytes)||0,s=Number(t.used_bytes)||0,o=Number(t.expires_at)||0;return{"profile-title":`base64:${Yt(String(e.panel_title||"VPN"))}`,"profile-update-interval":"12","subscription-userinfo":`upload=${Number(t.up_bytes)||0}; download=${Number(t.down_bytes)||0}; total=${n}; expire=${o}`,"support-url":"","profile-web-page-url":"","content-disposition":`attachment; filename*=UTF-8''${encodeURIComponent(`${ft(t.name)}`)}`,"cache-control":"no-store","x-traffic-used":`${s}`,"x-traffic-total":`${n}`,"x-traffic-left":`${n>0?Math.max(0,n-s):-1}`,"x-expire-at":`${o}`,"x-days-left":`${o>0?Math.max(0,Math.floor((o-a)/86400)):-1}`}}l(Be,"subscriptionHeaders");function Tt(t){let e=Number(t.quota_bytes)||0,a=Number(t.used_bytes)||0;return{used_label:W(a),total_label:e>0?W(e):"\u221E",percent:e>0?Math.min(100,Math.round(a/e*100)):0}}l(Tt,"quotaSummary");function Zn(t,e){return e?.sub_custom_domain?`https://${String(e.sub_custom_domain).trim().replace(/^https?:\/\//,"").replace(/\/+$/,"")}`:new URL(t.url).origin}l(Zn,"baseOrigin");function bt(t,e,a,{withLinks:n=!1}={}){if(!t)return null;let s=mt(t),o=Number(t.quota_bytes)||0,i=Number(t.used_bytes)||0,r=Number(t.expires_at)||0,c=R(),u=Zn(a,e),b=`${u}/sub/${t.sub_token}`,d={id:t.id,name:t.name,uuid:t.uuid,trojan_password:t.trojan_password,ss_password:t.ss_password,sub_token:t.sub_token,sub_url:b,protocols:String(t.protocols||"").split(",").filter(Boolean),quota_bytes:o,used_bytes:i,up_bytes:Number(t.up_bytes)||0,down_bytes:Number(t.down_bytes)||0,remaining_bytes:o>0?Math.max(0,o-i):-1,expires_at:r,days_left:r?Math.max(0,Math.ceil((r-c)/86400)):-1,enabled:!!Number(t.enabled),max_conns:Number(t.max_conns)||0,note:t.note||"",status:s,created_at:Number(t.created_at)||0,updated_at:Number(t.updated_at)||0,last_seen_at:Number(t.last_seen_at)||0,last_ip:t.last_ip||"",total_conns:Number(t.total_conns)||0,labels:{used:W(i),quota:o>0?W(o):"\u0646\u0627\u0645\u062D\u062F\u0648\u062F",remaining:o>0?W(Math.max(0,o-i)):"\u0646\u0627\u0645\u062D\u062F\u0648\u062F",percent:o>0?Math.min(100,Math.round(i/o*100)):0}};if(n){let p=J(e,t,new URL(a.url));d.links=p.links,d.endpoint=p.endpoint,d.active_protocols=p.protocols,d.sub_links={base64:`${b}`,plain:`${b}?target=plain`,clash:`${b}?target=clash`,singbox:`${b}?target=singbox`,v2ray:`${b}?target=v2ray`},d.qr={vless:p.links.vless?`${u}/qr/${t.sub_token}/vless`:null,trojan:p.links.trojan?`${u}/qr/${t.sub_token}/trojan`:null,sub:`${u}/qr/${t.sub_token}/sub`}}return d}l(bt,"serializeUser");function St(t,e){let a=ht(t,new URL(e.url));return{...a,ws_path_full:`wss://${a.host}${a.path}`,sub_base:`${Zn(e,t)}/sub/`}}l(St,"serializeEndpoint");function ta(t){let e=Math.max(1,parseInt(t.get("page")||"1",10)||1),a=Math.min(200,Math.max(5,parseInt(t.get("perPage")||"20",10)||20)),n=String(t.get("search")||"").slice(0,80),s=String(t.get("status")||"all"),o=String(t.get("sort")||"id");return{page:e,perPage:a,search:n,status:s,sort:o}}l(ta,"pagination");var $t=l(function(t,e){let s=t,o=jt[e],i=null,r=0,c=null,u=[],b={},d=l(function(m,y){r=s*4+17,i=(function(f){let g=new Array(f);for(let h=0;h<f;h+=1){g[h]=new Array(f);for(let w=0;w<f;w+=1)g[h][w]=null}return g})(r),p(0,0),p(r-7,0),p(0,r-7),T(),k(),E(m,y),s>=7&&A(m),c==null&&(c=M(s,o,u)),B(c,y)},"makeImpl"),p=l(function(m,y){for(let f=-1;f<=7;f+=1)if(!(m+f<=-1||r<=m+f))for(let g=-1;g<=7;g+=1)y+g<=-1||r<=y+g||(0<=f&&f<=6&&(g==0||g==6)||0<=g&&g<=6&&(f==0||f==6)||2<=f&&f<=4&&2<=g&&g<=4?i[m+f][y+g]=!0:i[m+f][y+g]=!1)},"setupPositionProbePattern"),x=l(function(){let m=0,y=0;for(let f=0;f<8;f+=1){d(!0,f);let g=lt.getLostPoint(b);(f==0||m>g)&&(m=g,y=f)}return y},"getBestMaskPattern"),k=l(function(){for(let m=8;m<r-8;m+=1)i[m][6]==null&&(i[m][6]=m%2==0);for(let m=8;m<r-8;m+=1)i[6][m]==null&&(i[6][m]=m%2==0)},"setupTimingPattern"),T=l(function(){let m=lt.getPatternPosition(s);for(let y=0;y<m.length;y+=1)for(let f=0;f<m.length;f+=1){let g=m[y],h=m[f];if(i[g][h]==null)for(let w=-2;w<=2;w+=1)for(let _=-2;_<=2;_+=1)w==-2||w==2||_==-2||_==2||w==0&&_==0?i[g+w][h+_]=!0:i[g+w][h+_]=!1}},"setupPositionAdjustPattern"),A=l(function(m){let y=lt.getBCHTypeNumber(s);for(let f=0;f<18;f+=1){let g=!m&&(y>>f&1)==1;i[Math.floor(f/3)][f%3+r-8-3]=g}for(let f=0;f<18;f+=1){let g=!m&&(y>>f&1)==1;i[f%3+r-8-3][Math.floor(f/3)]=g}},"setupTypeNumber"),E=l(function(m,y){let f=o<<3|y,g=lt.getBCHTypeInfo(f);for(let h=0;h<15;h+=1){let w=!m&&(g>>h&1)==1;h<6?i[h][8]=w:h<8?i[h+1][8]=w:i[r-15+h][8]=w}for(let h=0;h<15;h+=1){let w=!m&&(g>>h&1)==1;h<8?i[8][r-h-1]=w:h<9?i[8][15-h-1+1]=w:i[8][15-h-1]=w}i[r-8][8]=!m},"setupTypeInfo"),B=l(function(m,y){let f=-1,g=r-1,h=7,w=0,_=lt.getMaskFunction(y);for(let U=r-1;U>0;U-=2)for(U==6&&(U-=1);;){for(let I=0;I<2;I+=1)if(i[g][U-I]==null){let O=!1;w<m.length&&(O=(m[w]>>>h&1)==1),_(g,U-I)&&(O=!O),i[g][U-I]=O,h-=1,h==-1&&(w+=1,h=7)}if(g+=f,g<0||r<=g){g-=f,f=-f;break}}},"mapData"),P=l(function(m,y){let f=0,g=0,h=0,w=new Array(y.length),_=new Array(y.length);for(let S=0;S<y.length;S+=1){let N=y[S].dataCount,D=y[S].totalCount-N;g=Math.max(g,N),h=Math.max(h,D),w[S]=new Array(N);for(let V=0;V<w[S].length;V+=1)w[S][V]=255&m.getBuffer()[V+f];f+=N;let st=lt.getErrorCorrectPolynomial(D),K=Ht(w[S],st.getLength()-1).mod(st);_[S]=new Array(st.getLength()-1);for(let V=0;V<_[S].length;V+=1){let zt=V+K.getLength()-_[S].length;_[S][V]=zt>=0?K.getAt(zt):0}}let U=0;for(let S=0;S<y.length;S+=1)U+=y[S].totalCount;let I=new Array(U),O=0;for(let S=0;S<g;S+=1)for(let N=0;N<y.length;N+=1)S<w[N].length&&(I[O]=w[N][S],O+=1);for(let S=0;S<h;S+=1)for(let N=0;N<y.length;N+=1)S<_[N].length&&(I[O]=_[N][S],O+=1);return I},"createBytes"),M=l(function(m,y,f){let g=ea.getRSBlocks(m,y),h=na();for(let _=0;_<f.length;_+=1){let U=f[_];h.put(U.getMode(),4),h.put(U.getLength(),lt.getLengthInBits(U.getMode(),m)),U.write(h)}let w=0;for(let _=0;_<g.length;_+=1)w+=g[_].dataCount;if(h.getLengthInBits()>w*8)throw"code length overflow. ("+h.getLengthInBits()+">"+w*8+")";for(h.getLengthInBits()+4<=w*8&&h.put(0,4);h.getLengthInBits()%8!=0;)h.putBit(!1);for(;!(h.getLengthInBits()>=w*8||(h.put(236,8),h.getLengthInBits()>=w*8));)h.put(17,8);return P(h,g)},"createData");b.addData=function(m,y){y=y||"Byte";let f=null;switch(y){case"Numeric":f=$s(m);break;case"Alphanumeric":f=Ns(m);break;case"Byte":f=Ls(m);break;case"Kanji":f=As(m);break;default:throw"mode:"+y}u.push(f),c=null},b.isDark=function(m,y){if(m<0||r<=m||y<0||r<=y)throw m+","+y;return i[m][y]},b.getModuleCount=function(){return r},b.make=function(){if(s<1){let m=1;for(;m<40;m++){let y=ea.getRSBlocks(m,o),f=na();for(let h=0;h<u.length;h++){let w=u[h];f.put(w.getMode(),4),f.put(w.getLength(),lt.getLengthInBits(w.getMode(),m)),w.write(f)}let g=0;for(let h=0;h<y.length;h++)g+=y[h].dataCount;if(f.getLengthInBits()<=g*8)break}s=m}d(!1,x())},b.createTableTag=function(m,y){m=m||2,y=typeof y>"u"?m*4:y;let f="";f+='<table style="',f+=" border-width: 0px; border-style: none;",f+=" border-collapse: collapse;",f+=" padding: 0px; margin: "+y+"px;",f+='">',f+="<tbody>";for(let g=0;g<b.getModuleCount();g+=1){f+="<tr>";for(let h=0;h<b.getModuleCount();h+=1)f+='<td style="',f+=" border-width: 0px; border-style: none;",f+=" border-collapse: collapse;",f+=" padding: 0px; margin: 0px;",f+=" width: "+m+"px;",f+=" height: "+m+"px;",f+=" background-color: ",f+=b.isDark(g,h)?"#000000":"#ffffff",f+=";",f+='"/>';f+="</tr>"}return f+="</tbody>",f+="</table>",f},b.createSvgTag=function(m,y,f,g){let h={};typeof arguments[0]=="object"&&(h=arguments[0],m=h.cellSize,y=h.margin,f=h.alt,g=h.title),m=m||2,y=typeof y>"u"?m*4:y,f=typeof f=="string"?{text:f}:f||{},f.text=f.text||null,f.id=f.text?f.id||"qrcode-description":null,g=typeof g=="string"?{text:g}:g||{},g.text=g.text||null,g.id=g.text?g.id||"qrcode-title":null;let w=b.getModuleCount()*m+y*2,_,U,I,O,S="",N;for(N="l"+m+",0 0,"+m+" -"+m+",0 0,-"+m+"z ",S+='<svg version="1.1" xmlns="http://www.w3.org/2000/svg"',S+=h.scalable?"":' width="'+w+'px" height="'+w+'px"',S+=' viewBox="0 0 '+w+" "+w+'" ',S+=' preserveAspectRatio="xMinYMin meet"',S+=g.text||f.text?' role="img" aria-labelledby="'+j([g.id,f.id].join(" ").trim())+'"':"",S+=">",S+=g.text?'<title id="'+j(g.id)+'">'+j(g.text)+"</title>":"",S+=f.text?'<description id="'+j(f.id)+'">'+j(f.text)+"</description>":"",S+='<rect width="100%" height="100%" fill="white" cx="0" cy="0"/>',S+='<path d="',I=0;I<b.getModuleCount();I+=1)for(O=I*m+y,_=0;_<b.getModuleCount();_+=1)b.isDark(I,_)&&(U=_*m+y,S+="M"+U+","+O+N);return S+='" stroke="transparent" fill="black"/>',S+="</svg>",S},b.createDataURL=function(m,y){m=m||2,y=typeof y>"u"?m*4:y;let f=b.getModuleCount()*m+y*2,g=y,h=f-y;return Cs(f,f,function(w,_){if(g<=w&&w<h&&g<=_&&_<h){let U=Math.floor((w-g)/m),I=Math.floor((_-g)/m);return b.isDark(I,U)?0:1}else return 1})},b.createImgTag=function(m,y,f){m=m||2,y=typeof y>"u"?m*4:y;let g=b.getModuleCount()*m+y*2,h="";return h+="<img",h+=' src="',h+=b.createDataURL(m,y),h+='"',h+=' width="',h+=g,h+='"',h+=' height="',h+=g,h+='"',f&&(h+=' alt="',h+=j(f),h+='"'),h+="/>",h};let j=l(function(m){let y="";for(let f=0;f<m.length;f+=1){let g=m.charAt(f);switch(g){case"<":y+="&lt;";break;case">":y+="&gt;";break;case"&":y+="&amp;";break;case'"':y+="&quot;";break;default:y+=g;break}}return y},"escapeXml"),at=l(function(m){m=typeof m>"u"?2:m;let f=b.getModuleCount()*1+m*2,g=m,h=f-m,w,_,U,I,O,S={"\u2588\u2588":"\u2588","\u2588 ":"\u2580"," \u2588":"\u2584","  ":" "},N={"\u2588\u2588":"\u2580","\u2588 ":"\u2580"," \u2588":" ","  ":" "},D="";for(w=0;w<f;w+=2){for(U=Math.floor((w-g)/1),I=Math.floor((w+1-g)/1),_=0;_<f;_+=1)O="\u2588",g<=_&&_<h&&g<=w&&w<h&&b.isDark(U,Math.floor((_-g)/1))&&(O=" "),g<=_&&_<h&&g<=w+1&&w+1<h&&b.isDark(I,Math.floor((_-g)/1))?O+=" ":O+="\u2588",D+=m<1&&w+1>=h?N[O]:S[O];D+=`
`}return f%2&&m>0?D.substring(0,D.length-f-1)+Array(f+1).join("\u2580"):D.substring(0,D.length-1)},"_createHalfASCII");return b.createASCII=function(m,y){if(m=m||1,m<2)return at(y);m-=1,y=typeof y>"u"?m*2:y;let f=b.getModuleCount()*m+y*2,g=y,h=f-y,w,_,U,I,O=Array(m+1).join("\u2588\u2588"),S=Array(m+1).join("  "),N="",D="";for(w=0;w<f;w+=1){for(U=Math.floor((w-g)/m),D="",_=0;_<f;_+=1)I=1,g<=_&&_<h&&g<=w&&w<h&&b.isDark(U,Math.floor((_-g)/m))&&(I=0),D+=I?O:S;for(U=0;U<m;U+=1)N+=D+`
`}return N.substring(0,N.length-1)},b.renderTo2dContext=function(m,y){y=y||2;let f=b.getModuleCount();for(let g=0;g<f;g++)for(let h=0;h<f;h++)m.fillStyle=b.isDark(g,h)?"black":"white",m.fillRect(h*y,g*y,y,y)},b},"qrcode");$t.stringToBytes=function(t){let e=[];for(let a=0;a<t.length;a+=1){let n=t.charCodeAt(a);e.push(n&255)}return e};$t.createStringToBytes=function(t,e){let a=(function(){let s=Us(t),o=l(function(){let c=s.read();if(c==-1)throw"eof";return c},"read"),i=0,r={};for(;;){let c=s.read();if(c==-1)break;let u=o(),b=o(),d=o(),p=String.fromCharCode(c<<8|u),x=b<<8|d;r[p]=x,i+=1}if(i!=e)throw i+" != "+e;return r})(),n=63;return function(s){let o=[];for(let i=0;i<s.length;i+=1){let r=s.charCodeAt(i);if(r<128)o.push(r);else{let c=a[s.charAt(i)];typeof c=="number"?(c&255)==c?o.push(c):(o.push(c>>>8),o.push(c&255)):o.push(n)}}return o}};var H={MODE_NUMBER:1,MODE_ALPHA_NUM:2,MODE_8BIT_BYTE:4,MODE_KANJI:8},jt={L:1,M:0,Q:3,H:2},it={PATTERN000:0,PATTERN001:1,PATTERN010:2,PATTERN011:3,PATTERN100:4,PATTERN101:5,PATTERN110:6,PATTERN111:7},lt=(function(){let t=[[],[6,18],[6,22],[6,26],[6,30],[6,34],[6,22,38],[6,24,42],[6,26,46],[6,28,50],[6,30,54],[6,32,58],[6,34,62],[6,26,46,66],[6,26,48,70],[6,26,50,74],[6,30,54,78],[6,30,56,82],[6,30,58,86],[6,34,62,90],[6,28,50,72,94],[6,26,50,74,98],[6,30,54,78,102],[6,28,54,80,106],[6,32,58,84,110],[6,30,58,86,114],[6,34,62,90,118],[6,26,50,74,98,122],[6,30,54,78,102,126],[6,26,52,78,104,130],[6,30,56,82,108,134],[6,34,60,86,112,138],[6,30,58,86,114,142],[6,34,62,90,118,146],[6,30,54,78,102,126,150],[6,24,50,76,102,128,154],[6,28,54,80,106,132,158],[6,32,58,84,110,136,162],[6,26,54,82,110,138,166],[6,30,58,86,114,142,170]],e=1335,a=7973,n=21522,s={},o=l(function(i){let r=0;for(;i!=0;)r+=1,i>>>=1;return r},"getBCHDigit");return s.getBCHTypeInfo=function(i){let r=i<<10;for(;o(r)-o(e)>=0;)r^=e<<o(r)-o(e);return(i<<10|r)^n},s.getBCHTypeNumber=function(i){let r=i<<12;for(;o(r)-o(a)>=0;)r^=a<<o(r)-o(a);return i<<12|r},s.getPatternPosition=function(i){return t[i-1]},s.getMaskFunction=function(i){switch(i){case it.PATTERN000:return function(r,c){return(r+c)%2==0};case it.PATTERN001:return function(r,c){return r%2==0};case it.PATTERN010:return function(r,c){return c%3==0};case it.PATTERN011:return function(r,c){return(r+c)%3==0};case it.PATTERN100:return function(r,c){return(Math.floor(r/2)+Math.floor(c/3))%2==0};case it.PATTERN101:return function(r,c){return r*c%2+r*c%3==0};case it.PATTERN110:return function(r,c){return(r*c%2+r*c%3)%2==0};case it.PATTERN111:return function(r,c){return(r*c%3+(r+c)%2)%2==0};default:throw"bad maskPattern:"+i}},s.getErrorCorrectPolynomial=function(i){let r=Ht([1],0);for(let c=0;c<i;c+=1)r=r.multiply(Ht([1,ct.gexp(c)],0));return r},s.getLengthInBits=function(i,r){if(1<=r&&r<10)switch(i){case H.MODE_NUMBER:return 10;case H.MODE_ALPHA_NUM:return 9;case H.MODE_8BIT_BYTE:return 8;case H.MODE_KANJI:return 8;default:throw"mode:"+i}else if(r<27)switch(i){case H.MODE_NUMBER:return 12;case H.MODE_ALPHA_NUM:return 11;case H.MODE_8BIT_BYTE:return 16;case H.MODE_KANJI:return 10;default:throw"mode:"+i}else if(r<41)switch(i){case H.MODE_NUMBER:return 14;case H.MODE_ALPHA_NUM:return 13;case H.MODE_8BIT_BYTE:return 16;case H.MODE_KANJI:return 12;default:throw"mode:"+i}else throw"type:"+r},s.getLostPoint=function(i){let r=i.getModuleCount(),c=0;for(let d=0;d<r;d+=1)for(let p=0;p<r;p+=1){let x=0,k=i.isDark(d,p);for(let T=-1;T<=1;T+=1)if(!(d+T<0||r<=d+T))for(let A=-1;A<=1;A+=1)p+A<0||r<=p+A||T==0&&A==0||k==i.isDark(d+T,p+A)&&(x+=1);x>5&&(c+=3+x-5)}for(let d=0;d<r-1;d+=1)for(let p=0;p<r-1;p+=1){let x=0;i.isDark(d,p)&&(x+=1),i.isDark(d+1,p)&&(x+=1),i.isDark(d,p+1)&&(x+=1),i.isDark(d+1,p+1)&&(x+=1),(x==0||x==4)&&(c+=3)}for(let d=0;d<r;d+=1)for(let p=0;p<r-6;p+=1)i.isDark(d,p)&&!i.isDark(d,p+1)&&i.isDark(d,p+2)&&i.isDark(d,p+3)&&i.isDark(d,p+4)&&!i.isDark(d,p+5)&&i.isDark(d,p+6)&&(c+=40);for(let d=0;d<r;d+=1)for(let p=0;p<r-6;p+=1)i.isDark(p,d)&&!i.isDark(p+1,d)&&i.isDark(p+2,d)&&i.isDark(p+3,d)&&i.isDark(p+4,d)&&!i.isDark(p+5,d)&&i.isDark(p+6,d)&&(c+=40);let u=0;for(let d=0;d<r;d+=1)for(let p=0;p<r;p+=1)i.isDark(p,d)&&(u+=1);let b=Math.abs(100*u/r/r-50)/5;return c+=b*10,c},s})(),ct=(function(){let t=new Array(256),e=new Array(256);for(let n=0;n<8;n+=1)t[n]=1<<n;for(let n=8;n<256;n+=1)t[n]=t[n-4]^t[n-5]^t[n-6]^t[n-8];for(let n=0;n<255;n+=1)e[t[n]]=n;let a={};return a.glog=function(n){if(n<1)throw"glog("+n+")";return e[n]},a.gexp=function(n){for(;n<0;)n+=255;for(;n>=256;)n-=255;return t[n]},a})(),Ht=l(function(t,e){if(typeof t.length>"u")throw t.length+"/"+e;let a=(function(){let s=0;for(;s<t.length&&t[s]==0;)s+=1;let o=new Array(t.length-s+e);for(let i=0;i<t.length-s;i+=1)o[i]=t[i+s];return o})(),n={};return n.getAt=function(s){return a[s]},n.getLength=function(){return a.length},n.multiply=function(s){let o=new Array(n.getLength()+s.getLength()-1);for(let i=0;i<n.getLength();i+=1)for(let r=0;r<s.getLength();r+=1)o[i+r]^=ct.gexp(ct.glog(n.getAt(i))+ct.glog(s.getAt(r)));return Ht(o,0)},n.mod=function(s){if(n.getLength()-s.getLength()<0)return n;let o=ct.glog(n.getAt(0))-ct.glog(s.getAt(0)),i=new Array(n.getLength());for(let r=0;r<n.getLength();r+=1)i[r]=n.getAt(r);for(let r=0;r<s.getLength();r+=1)i[r]^=ct.gexp(ct.glog(s.getAt(r))+o);return Ht(i,0).mod(s)},n},"qrPolynomial"),ea=(function(){let t=[[1,26,19],[1,26,16],[1,26,13],[1,26,9],[1,44,34],[1,44,28],[1,44,22],[1,44,16],[1,70,55],[1,70,44],[2,35,17],[2,35,13],[1,100,80],[2,50,32],[2,50,24],[4,25,9],[1,134,108],[2,67,43],[2,33,15,2,34,16],[2,33,11,2,34,12],[2,86,68],[4,43,27],[4,43,19],[4,43,15],[2,98,78],[4,49,31],[2,32,14,4,33,15],[4,39,13,1,40,14],[2,121,97],[2,60,38,2,61,39],[4,40,18,2,41,19],[4,40,14,2,41,15],[2,146,116],[3,58,36,2,59,37],[4,36,16,4,37,17],[4,36,12,4,37,13],[2,86,68,2,87,69],[4,69,43,1,70,44],[6,43,19,2,44,20],[6,43,15,2,44,16],[4,101,81],[1,80,50,4,81,51],[4,50,22,4,51,23],[3,36,12,8,37,13],[2,116,92,2,117,93],[6,58,36,2,59,37],[4,46,20,6,47,21],[7,42,14,4,43,15],[4,133,107],[8,59,37,1,60,38],[8,44,20,4,45,21],[12,33,11,4,34,12],[3,145,115,1,146,116],[4,64,40,5,65,41],[11,36,16,5,37,17],[11,36,12,5,37,13],[5,109,87,1,110,88],[5,65,41,5,66,42],[5,54,24,7,55,25],[11,36,12,7,37,13],[5,122,98,1,123,99],[7,73,45,3,74,46],[15,43,19,2,44,20],[3,45,15,13,46,16],[1,135,107,5,136,108],[10,74,46,1,75,47],[1,50,22,15,51,23],[2,42,14,17,43,15],[5,150,120,1,151,121],[9,69,43,4,70,44],[17,50,22,1,51,23],[2,42,14,19,43,15],[3,141,113,4,142,114],[3,70,44,11,71,45],[17,47,21,4,48,22],[9,39,13,16,40,14],[3,135,107,5,136,108],[3,67,41,13,68,42],[15,54,24,5,55,25],[15,43,15,10,44,16],[4,144,116,4,145,117],[17,68,42],[17,50,22,6,51,23],[19,46,16,6,47,17],[2,139,111,7,140,112],[17,74,46],[7,54,24,16,55,25],[34,37,13],[4,151,121,5,152,122],[4,75,47,14,76,48],[11,54,24,14,55,25],[16,45,15,14,46,16],[6,147,117,4,148,118],[6,73,45,14,74,46],[11,54,24,16,55,25],[30,46,16,2,47,17],[8,132,106,4,133,107],[8,75,47,13,76,48],[7,54,24,22,55,25],[22,45,15,13,46,16],[10,142,114,2,143,115],[19,74,46,4,75,47],[28,50,22,6,51,23],[33,46,16,4,47,17],[8,152,122,4,153,123],[22,73,45,3,74,46],[8,53,23,26,54,24],[12,45,15,28,46,16],[3,147,117,10,148,118],[3,73,45,23,74,46],[4,54,24,31,55,25],[11,45,15,31,46,16],[7,146,116,7,147,117],[21,73,45,7,74,46],[1,53,23,37,54,24],[19,45,15,26,46,16],[5,145,115,10,146,116],[19,75,47,10,76,48],[15,54,24,25,55,25],[23,45,15,25,46,16],[13,145,115,3,146,116],[2,74,46,29,75,47],[42,54,24,1,55,25],[23,45,15,28,46,16],[17,145,115],[10,74,46,23,75,47],[10,54,24,35,55,25],[19,45,15,35,46,16],[17,145,115,1,146,116],[14,74,46,21,75,47],[29,54,24,19,55,25],[11,45,15,46,46,16],[13,145,115,6,146,116],[14,74,46,23,75,47],[44,54,24,7,55,25],[59,46,16,1,47,17],[12,151,121,7,152,122],[12,75,47,26,76,48],[39,54,24,14,55,25],[22,45,15,41,46,16],[6,151,121,14,152,122],[6,75,47,34,76,48],[46,54,24,10,55,25],[2,45,15,64,46,16],[17,152,122,4,153,123],[29,74,46,14,75,47],[49,54,24,10,55,25],[24,45,15,46,46,16],[4,152,122,18,153,123],[13,74,46,32,75,47],[48,54,24,14,55,25],[42,45,15,32,46,16],[20,147,117,4,148,118],[40,75,47,7,76,48],[43,54,24,22,55,25],[10,45,15,67,46,16],[19,148,118,6,149,119],[18,75,47,31,76,48],[34,54,24,34,55,25],[20,45,15,61,46,16]],e=l(function(s,o){let i={};return i.totalCount=s,i.dataCount=o,i},"qrRSBlock"),a={},n=l(function(s,o){switch(o){case jt.L:return t[(s-1)*4+0];case jt.M:return t[(s-1)*4+1];case jt.Q:return t[(s-1)*4+2];case jt.H:return t[(s-1)*4+3];default:return}},"getRsBlockTable");return a.getRSBlocks=function(s,o){let i=n(s,o);if(typeof i>"u")throw"bad rs block @ typeNumber:"+s+"/errorCorrectionLevel:"+o;let r=i.length/3,c=[];for(let u=0;u<r;u+=1){let b=i[u*3+0],d=i[u*3+1],p=i[u*3+2];for(let x=0;x<b;x+=1)c.push(e(d,p))}return c},a})(),na=l(function(){let t=[],e=0,a={};return a.getBuffer=function(){return t},a.getAt=function(n){let s=Math.floor(n/8);return(t[s]>>>7-n%8&1)==1},a.put=function(n,s){for(let o=0;o<s;o+=1)a.putBit((n>>>s-o-1&1)==1)},a.getLengthInBits=function(){return e},a.putBit=function(n){let s=Math.floor(e/8);t.length<=s&&t.push(0),n&&(t[s]|=128>>>e%8),e+=1},a},"qrBitBuffer"),$s=l(function(t){let e=H.MODE_NUMBER,a=t,n={};n.getMode=function(){return e},n.getLength=function(i){return a.length},n.write=function(i){let r=a,c=0;for(;c+2<r.length;)i.put(s(r.substring(c,c+3)),10),c+=3;c<r.length&&(r.length-c==1?i.put(s(r.substring(c,c+1)),4):r.length-c==2&&i.put(s(r.substring(c,c+2)),7))};let s=l(function(i){let r=0;for(let c=0;c<i.length;c+=1)r=r*10+o(i.charAt(c));return r},"strToNum"),o=l(function(i){if("0"<=i&&i<="9")return i.charCodeAt(0)-48;throw"illegal char :"+i},"chatToNum");return n},"qrNumber"),Ns=l(function(t){let e=H.MODE_ALPHA_NUM,a=t,n={};n.getMode=function(){return e},n.getLength=function(o){return a.length},n.write=function(o){let i=a,r=0;for(;r+1<i.length;)o.put(s(i.charAt(r))*45+s(i.charAt(r+1)),11),r+=2;r<i.length&&o.put(s(i.charAt(r)),6)};let s=l(function(o){if("0"<=o&&o<="9")return o.charCodeAt(0)-48;if("A"<=o&&o<="Z")return o.charCodeAt(0)-65+10;switch(o){case" ":return 36;case"$":return 37;case"%":return 38;case"*":return 39;case"+":return 40;case"-":return 41;case".":return 42;case"/":return 43;case":":return 44;default:throw"illegal char :"+o}},"getCode");return n},"qrAlphaNum"),Ls=l(function(t){let e=H.MODE_8BIT_BYTE,a=t,n=$t.stringToBytes(t),s={};return s.getMode=function(){return e},s.getLength=function(o){return n.length},s.write=function(o){for(let i=0;i<n.length;i+=1)o.put(n[i],8)},s},"qr8BitByte"),As=l(function(t){let e=H.MODE_KANJI,a=t,n=$t.stringToBytes;(function(i,r){let c=n(i);if(c.length!=2||(c[0]<<8|c[1])!=r)throw"sjis not supported."})("\u53CB",38726);let s=n(t),o={};return o.getMode=function(){return e},o.getLength=function(i){return~~(s.length/2)},o.write=function(i){let r=s,c=0;for(;c+1<r.length;){let u=(255&r[c])<<8|255&r[c+1];if(33088<=u&&u<=40956)u-=33088;else if(57408<=u&&u<=60351)u-=49472;else throw"illegal char at "+(c+1)+"/"+u;u=(u>>>8&255)*192+(u&255),i.put(u,13),c+=2}if(c<r.length)throw"illegal char at "+(c+1)},o},"qrKanji"),aa=l(function(){let t=[],e={};return e.writeByte=function(a){t.push(a&255)},e.writeShort=function(a){e.writeByte(a),e.writeByte(a>>>8)},e.writeBytes=function(a,n,s){n=n||0,s=s||a.length;for(let o=0;o<s;o+=1)e.writeByte(a[o+n])},e.writeString=function(a){for(let n=0;n<a.length;n+=1)e.writeByte(a.charCodeAt(n))},e.toByteArray=function(){return t},e.toString=function(){let a="";a+="[";for(let n=0;n<t.length;n+=1)n>0&&(a+=","),a+=t[n];return a+="]",a},e},"byteArrayOutputStream"),Rs=l(function(){let t=0,e=0,a=0,n="",s={},o=l(function(r){n+=String.fromCharCode(i(r&63))},"writeEncoded"),i=l(function(r){if(r<0)throw"n:"+r;if(r<26)return 65+r;if(r<52)return 97+(r-26);if(r<62)return 48+(r-52);if(r==62)return 43;if(r==63)return 47;throw"n:"+r},"encode");return s.writeByte=function(r){for(t=t<<8|r&255,e+=8,a+=1;e>=6;)o(t>>>e-6),e-=6},s.flush=function(){if(e>0&&(o(t<<6-e),t=0,e=0),a%3!=0){let r=3-a%3;for(let c=0;c<r;c+=1)n+="="}},s.toString=function(){return n},s},"base64EncodeOutputStream"),Us=l(function(t){let e=t,a=0,n=0,s=0,o={};o.read=function(){for(;s<8;){if(a>=e.length){if(s==0)return-1;throw"unexpected end of file./"+s}let c=e.charAt(a);if(a+=1,c=="=")return s=0,-1;if(c.match(/^\s$/))continue;n=n<<6|i(c.charCodeAt(0)),s+=6}let r=n>>>s-8&255;return s-=8,r};let i=l(function(r){if(65<=r&&r<=90)return r-65;if(97<=r&&r<=122)return r-97+26;if(48<=r&&r<=57)return r-48+52;if(r==43)return 62;if(r==47)return 63;throw"c:"+r},"decode");return o},"base64DecodeInputStream"),Ds=l(function(t,e){let a=t,n=e,s=new Array(t*e),o={};o.setPixel=function(u,b,d){s[b*a+u]=d},o.write=function(u){u.writeString("GIF87a"),u.writeShort(a),u.writeShort(n),u.writeByte(128),u.writeByte(0),u.writeByte(0),u.writeByte(0),u.writeByte(0),u.writeByte(0),u.writeByte(255),u.writeByte(255),u.writeByte(255),u.writeString(","),u.writeShort(0),u.writeShort(0),u.writeShort(a),u.writeShort(n),u.writeByte(0);let b=2,d=r(b);u.writeByte(b);let p=0;for(;d.length-p>255;)u.writeByte(255),u.writeBytes(d,p,255),p+=255;u.writeByte(d.length-p),u.writeBytes(d,p,d.length-p),u.writeByte(0),u.writeString(";")};let i=l(function(u){let b=u,d=0,p=0,x={};return x.write=function(k,T){if(k>>>T)throw"length over";for(;d+T>=8;)b.writeByte(255&(k<<d|p)),T-=8-d,k>>>=8-d,p=0,d=0;p=k<<d|p,d=d+T},x.flush=function(){d>0&&b.writeByte(p)},x},"bitOutputStream"),r=l(function(u){let b=1<<u,d=(1<<u)+1,p=u+1,x=c();for(let B=0;B<b;B+=1)x.add(String.fromCharCode(B));x.add(String.fromCharCode(b)),x.add(String.fromCharCode(d));let k=aa(),T=i(k);T.write(b,p);let A=0,E=String.fromCharCode(s[A]);for(A+=1;A<s.length;){let B=String.fromCharCode(s[A]);A+=1,x.contains(E+B)?E=E+B:(T.write(x.indexOf(E),p),x.size()<4095&&(x.size()==1<<p&&(p+=1),x.add(E+B)),E=B)}return T.write(x.indexOf(E),p),T.write(d,p),T.flush(),k.toByteArray()},"getLZWRaster"),c=l(function(){let u={},b=0,d={};return d.add=function(p){if(d.contains(p))throw"dup key:"+p;u[p]=b,b+=1},d.size=function(){return b},d.indexOf=function(p){return u[p]},d.contains=function(p){return typeof u[p]<"u"},d},"lzwTable");return o},"gifImage"),Cs=l(function(t,e,a){let n=Ds(t,e);for(let r=0;r<e;r+=1)for(let c=0;c<t;c+=1)n.setPixel(c,r,a(c,r));let s=aa();n.write(s);let o=Rs(),i=s.toByteArray();for(let r=0;r<i.length;r+=1)o.writeByte(i[r]);return o.flush(),"data:image/gif;base64,"+o},"createDataURL"),Oe=$t,Gr=$t.stringToBytes;Oe.stringToBytes=l(function(e){let a=[];for(let n=0;n<e.length;n++){let s=e.charCodeAt(n);if(s>=55296&&s<=56319&&n+1<e.length){let o=e.charCodeAt(n+1);o>=56320&&o<=57343&&(s=(s-55296<<10)+(o-56320)+65536,n++)}s<128?a.push(s):s<2048?a.push(192|s>>6,128|s&63):s<65536?a.push(224|s>>12,128|s>>6&63,128|s&63):a.push(240|s>>18,128|s>>12&63,128|s>>6&63,128|s&63)}return a},"stringToBytesUtf8");function Ms(t,e={}){let a=e.ecc||"M",n=e.margin??2,s=e.scale??8,o=e.dark||"#000000",i=e.light||"#ffffff",r=Oe(0,a);r.addData(String(t||""),"Byte"),r.make();let c=r.getModuleCount(),u=(c+n*2)*s,b="";for(let d=0;d<c;d++)for(let p=0;p<c;p++){if(!r.isDark(d,p))continue;let x=(p+n)*s,k=(d+n)*s;b+=`M${x} ${k}h${s}v${s}h-${s}z`}return`<svg xmlns="http://www.w3.org/2000/svg" width="${u}" height="${u}" viewBox="0 0 ${u} ${u}" shape-rendering="crispEdges"><rect width="${u}" height="${u}" fill="${i}"/><path d="${b}" fill="${o}"/></svg>`}l(Ms,"qrSvg");function sa(t,e={}){return new Response(Ms(t,e),{headers:{"content-type":"image/svg+xml; charset=utf-8","cache-control":"no-store"}})}l(sa,"qrResponse");var Is=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;function ra(t,{creating:e=!1}={}){let a={};if(t.name!==void 0){if(a.name=String(t.name).trim(),!a.name&&!e)return{error:"\u0646\u0627\u0645 \u06A9\u0627\u0631\u0628\u0631 \u0646\u0645\u06CC\u200C\u062A\u0648\u0627\u0646\u062F \u062E\u0627\u0644\u06CC \u0628\u0627\u0634\u062F"};if(a.name.length>60)return{error:"\u0646\u0627\u0645 \u06A9\u0627\u0631\u0628\u0631 \u062D\u062F\u0627\u06A9\u062B\u0631 \u06F6\u06F0 \u06A9\u0627\u0631\u0627\u06A9\u062A\u0631 \u0627\u0633\u062A"}}if(t.uuid!==void 0&&t.uuid!==""){let n=String(t.uuid).trim().toLowerCase();if(!Is.test(n))return{error:"UUID \u0646\u0627\u0645\u0639\u062A\u0628\u0631 \u0627\u0633\u062A"};a.uuid=n}if(t.trojan_password!==void 0&&t.trojan_password!==""&&(a.trojan_password=String(t.trojan_password).slice(0,128)),t.ss_password!==void 0&&t.ss_password!==""&&(a.ss_password=String(t.ss_password).slice(0,128)),t.protocols!==void 0){let s=(Array.isArray(t.protocols)?t.protocols:String(t.protocols).split(",")).map(o=>String(o).trim().toLowerCase()).filter(o=>["vless","trojan","ss"].includes(o));if(!s.length)return{error:"\u062D\u062F\u0627\u0642\u0644 \u06CC\u06A9 \u067E\u0631\u0648\u062A\u06A9\u0644 \u0628\u0627\u06CC\u062F \u0627\u0646\u062A\u062E\u0627\u0628 \u0634\u0648\u062F"};a.protocols=s}if(t.quota_gb!==void 0){let n=parseFloat(t.quota_gb)||0;a.quota_bytes=Math.max(0,Math.round(n*1024**3))}else t.quota_bytes!==void 0?a.quota_bytes=typeof t.quota_bytes=="string"&&/[a-z]/i.test(t.quota_bytes)?Zt(t.quota_bytes):Math.max(0,parseInt(t.quota_bytes,10)||0):t.quota!==void 0&&(a.quota_bytes=Zt(t.quota));if(t.expires_at!==void 0&&(a.expires_at=t.expires_at===""||t.expires_at===0||t.expires_at==="never"?null:t.expires_at),t.expire_days!==void 0){let n=parseInt(t.expire_days,10)||0;a.expires_at=n>0?Math.floor(Date.now()/1e3)+n*86400:null}return t.enabled!==void 0&&(a.enabled=t.enabled?1:0),t.max_conns!==void 0&&(a.max_conns=Math.max(0,parseInt(t.max_conns,10)||0)),t.note!==void 0&&(a.note=String(t.note).slice(0,500)),{patch:a}}l(ra,"sanitizeUserPatch");async function oa({request:t,env:e,settings:a}){let n=new URL(t.url).searchParams,{page:s,perPage:o,search:i,status:r,sort:c}=ta(n),u=await Rn(e,{page:s,perPage:o,search:i,status:r,sort:c});return L({...u,users:u.users.map(b=>bt(b,a,t))})}l(oa,"apiListUsers");async function ia({request:t,env:e,settings:a,body:n}){let s=Number(a.user_limit)||0;if(s>0&&await Ae(e)>=s)return $(`\u0633\u0642\u0641 \u062A\u0639\u062F\u0627\u062F \u06A9\u0627\u0631\u0628\u0631\u0627\u0646 (${s}) \u067E\u0631 \u0634\u062F\u0647 \u0627\u0633\u062A`,409);let{patch:o,error:i}=ra(n,{creating:!0});if(i)return $(i,422);try{let r=await Sn(e,o);return L({user:bt(r,a,t,{withLinks:!0})})}catch(r){if(/UNIQUE/i.test(String(r?.message)))return $("\u06A9\u0627\u0631\u0628\u0631\u06CC \u0628\u0627 \u0627\u06CC\u0646 UUID \u06CC\u0627 \u062A\u0648\u06A9\u0646 \u0648\u062C\u0648\u062F \u062F\u0627\u0631\u062F",409);throw r}}l(ia,"apiCreateUser");async function la({request:t,env:e,settings:a,params:n}){let s=await Y(e,Number(n.id));if(!s)return $("\u06A9\u0627\u0631\u0628\u0631 \u067E\u06CC\u062F\u0627 \u0646\u0634\u062F",404);let o=await Bn(e,s.id,30);return L({user:bt(s,a,t,{withLinks:!0}),series:o})}l(la,"apiGetUser");async function Pe({request:t,env:e,settings:a,params:n,body:s}){let o=Number(n.id);if(!await Y(e,o))return $("\u06A9\u0627\u0631\u0628\u0631 \u067E\u06CC\u062F\u0627 \u0646\u0634\u062F",404);let{patch:r,error:c}=ra(s);if(c)return $(c,422);try{let u=await oe(e,o,r);return L({user:bt(u,a,t,{withLinks:!0})})}catch(u){if(/UNIQUE/i.test(String(u?.message)))return $("\u0645\u0642\u062F\u0627\u0631 \u062A\u06A9\u0631\u0627\u0631\u06CC \u0627\u0633\u062A",409);throw u}}l(Pe,"apiUpdateUser");async function ca({env:t,params:e}){let a=Number(e.id);return await Y(t,a)?(await Ln(t,a),L({deleted:a})):$("\u06A9\u0627\u0631\u0628\u0631 \u067E\u06CC\u062F\u0627 \u0646\u0634\u062F",404)}l(ca,"apiDeleteUser");async function da({env:t,params:e}){let a=Number(e.id);return await Y(t,a)?(await Le(t,a),L({reset:a})):$("\u06A9\u0627\u0631\u0628\u0631 \u067E\u06CC\u062F\u0627 \u0646\u0634\u062F",404)}l(da,"apiResetUser");async function ua({env:t,body:e}){let a=Array.isArray(e.ids)?e.ids.map(Number).filter(Boolean):[];if(!a.length)return $("\u0644\u06CC\u0633\u062A \u06A9\u0627\u0631\u0628\u0631\u0627\u0646 \u062E\u0627\u0644\u06CC \u0627\u0633\u062A",422);let n=String(e.action||"");switch(n){case"delete":return await An(t,a),L({affected:a.length,action:n});case"enable":return await le(t,a,{enabled:1}),L({affected:a.length,action:n});case"disable":return await le(t,a,{enabled:0}),L({affected:a.length,action:n});case"reset":{for(let s of a.slice(0,500))await Le(t,s);return L({affected:a.length,action:n})}case"extend":{let s=parseInt(e.days,10)||30,o=await Promise.all(a.map(i=>Y(t,i)));for(let i of o){if(!i)continue;let r=Math.max(Number(i.expires_at)||0,Math.floor(Date.now()/1e3));await oe(t,i.id,{expires_at:r+s*86400})}return L({affected:a.length,action:n,days:s})}case"quota":{let s=Zt(e.quota);return await le(t,a,{quota_bytes:s}),L({affected:a.length,action:n,quota_bytes:s})}default:return $("\u0639\u0645\u0644\u06CC\u0627\u062A \u0646\u0627\u0634\u0646\u0627\u062E\u062A\u0647 \u0627\u0633\u062A",422)}}l(ua,"apiBulkUsers");async function pa({request:t,env:e,settings:a,params:n}){let s=Number(n.id);if(!await Y(e,s))return $("\u06A9\u0627\u0631\u0628\u0631 \u067E\u06CC\u062F\u0627 \u0646\u0634\u062F",404);let i=await oe(e,s,{sub_token:rt(20)});return L({user:bt(i,a,t,{withLinks:!0})})}l(pa,"apiRotateToken");async function fa({request:t,env:e,settings:a,params:n}){let s=await Y(e,Number(n.id));if(!s)return $("\u06A9\u0627\u0631\u0628\u0631 \u067E\u06CC\u062F\u0627 \u0646\u0634\u062F",404);let o=J(a,s,new URL(t.url));return L({user:bt(s,a,t,{withLinks:!0}),links:o.links,endpoint:o.endpoint,active_protocols:o.protocols,uri_list:he(a,s,new URL(t.url)),quota:Tt(s)})}l(fa,"apiUserLinks");async function ma({request:t,env:e,params:a}){let n=new URL(t.url).searchParams,s=await ce(e,{page:Math.max(1,parseInt(n.get("page")||"1",10)||1),perPage:25,userId:Number(a.id)});return L(s)}l(ma,"apiUserLogs");function je({request:t,env:e,settings:a}){let n=new URL(t.url),s=n.pathname.split("/").filter(Boolean),o=s[1],i=(s[2]||"sub").toLowerCase();return tt(e,o).then(r=>{if(!r)return new Response("Not found",{status:404});let c=J(a,r,n),u;return i==="vless"?u=c.links.vless:i==="trojan"?u=c.links.trojan:u=`${n.origin}/sub/${o}`,u?sa(u,{scale:8,margin:2}):new Response("protocol disabled",{status:404})})}l(je,"apiQr");async function ha({request:t,env:e}){let a=await q(e,{fresh:!0}),n={};for(let s of Object.keys(et))n[s]=a[s]??ut[s];return L({settings:n,endpoint:St(a,t)})}l(ha,"apiGetSettings");async function He({env:t,body:e}){if(!e||typeof e!="object")return $("\u0628\u062F\u0646\u0647 \u062F\u0631\u062E\u0648\u0627\u0633\u062A \u0646\u0627\u0645\u0639\u062A\u0628\u0631 \u0627\u0633\u062A",422);let a=await Ot(t,e),n={};for(let s of Object.keys(et))n[s]=a[s]??ut[s];return L({settings:n,saved:!0})}l(He,"apiUpdateSettings");function ba(){return L({schema:et,defaults:ut})}l(ba,"apiSettingsSchema");async function ga({request:t,env:e}){let a=await q(e),n=await de(e);return L({overview:n,endpoint:St(a,t)})}l(ga,"apiOverview");async function ya({request:t,env:e}){let a=new URL(t.url).searchParams,n=await ce(e,{page:Math.max(1,parseInt(a.get("page")||"1",10)||1),perPage:Math.min(100,Math.max(5,parseInt(a.get("perPage")||"25",10)||25)),userId:a.get("user_id")?Number(a.get("user_id")):null,proto:a.get("proto")||null,search:String(a.get("search")||"").slice(0,80)});return L(n)}l(ya,"apiLogs");async function xa({env:t}){return await In(t),L({cleared:!0})}l(xa,"apiClearLogs");async function wa({request:t,env:e,ctx:a}){let n=await q(e),s=await X(e);return L({version:"1.0.0",runtime:{cf_ray:t.headers.get("cf-ray")||null,colo:t.cf?.colo||null,country:t.cf?.country||null,tz:t.cf?.timezone||null},capabilities:{protocols:["vless","trojan","ss"],transports:["ws","wss"],udp:!1,wireguard:!1,openvpn:!1,tcp_direct:!1},limits:{worker_subrequests:6,free_plan_requests_per_day:1e5},admins:s,settings_preview:{protocols:n.protocols,ws_path:n.ws_path,server_host:n.server_host},endpoint:St(n,t),now:R(),has_ctx:!!a})}l(wa,"apiSystem");async function va({env:t,body:e}){let a=String(e.action||"");if(a==="cleanup")return await ue(t),L({done:"cleanup"});if(a==="reset-traffic"){let n=await pe(t,{force:!0});return L(n)}return $("\u0639\u0645\u0644\u06CC\u0627\u062A \u0646\u0627\u0634\u0646\u0627\u062E\u062A\u0647 \u0627\u0633\u062A",422)}l(va,"apiMaintenance");async function _a({env:t}){let e=await Hn(t);return new Response(JSON.stringify(e,null,2),{headers:{"content-type":"application/json; charset=utf-8","content-disposition":`attachment; filename="cf-vpn-backup-${new Date().toISOString().slice(0,10)}.json"`,"cache-control":"no-store"}})}l(_a,"apiBackup");async function ka({env:t,body:e}){let a=e?.backup||e;if(!a?.users)return $("\u0641\u0627\u06CC\u0644 \u067E\u0634\u062A\u06CC\u0628\u0627\u0646 \u0646\u0627\u0645\u0639\u062A\u0628\u0631 \u0627\u0633\u062A",422);let n=await qn(t,a,{wipe:!!e.wipe});return L(n)}l(ka,"apiRestore");async function Ea({env:t}){return L({admins:await xn(t)})}l(Ea,"apiListAdmins");async function Ta({env:t,body:e}){let a=String(e.username||"").trim().toLowerCase(),n=String(e.password||"");if(!/^[a-z0-9._-]{3,32}$/.test(a))return $("\u0646\u0627\u0645 \u06A9\u0627\u0631\u0628\u0631\u06CC \u0646\u0627\u0645\u0639\u062A\u0628\u0631 \u0627\u0633\u062A",422);if(n.length<8)return $("\u0631\u0645\u0632 \u0639\u0628\u0648\u0631 \u062D\u062F\u0627\u0642\u0644 \u06F8 \u06A9\u0627\u0631\u0627\u06A9\u062A\u0631 \u0628\u0627\u0634\u062F",422);try{let s=await Pt(t,{username:a,password:n,role:e.role==="owner"?"owner":"admin"});return L({id:s})}catch(s){if(/UNIQUE/i.test(String(s?.message)))return $("\u0627\u06CC\u0646 \u0646\u0627\u0645 \u06A9\u0627\u0631\u0628\u0631\u06CC \u0648\u062C\u0648\u062F \u062F\u0627\u0631\u062F",409);throw s}}l(Ta,"apiCreateAdmin");async function Sa({env:t,params:e,principal:a}){let n=Number(e.id);return a?.admin?.id===n?$("\u062D\u0633\u0627\u0628 \u062E\u0648\u062F\u062A\u0627\u0646 \u0631\u0627 \u0646\u0645\u06CC\u200C\u062A\u0648\u0627\u0646\u06CC\u062F \u062D\u0630\u0641 \u06A9\u0646\u06CC\u062F",400):await X(t)<=1?$("\u062D\u062F\u0627\u0642\u0644 \u06CC\u06A9 \u0645\u062F\u06CC\u0631 \u0628\u0627\u06CC\u062F \u0628\u0627\u0642\u06CC \u0628\u0645\u0627\u0646\u062F",400):(await wn(t,n),L({deleted:n}))}l(Sa,"apiDeleteAdmin");async function $a({env:t,params:e,body:a}){let n=String(a.password||"");return n.length<8?$("\u0631\u0645\u0632 \u0639\u0628\u0648\u0631 \u062D\u062F\u0627\u0642\u0644 \u06F8 \u06A9\u0627\u0631\u0627\u06A9\u062A\u0631 \u0628\u0627\u0634\u062F",422):(await re(t,Number(e.id),n),L({updated:Number(e.id)}))}l($a,"apiResetAdminPassword");async function Na({env:t}){return L({tokens:await Pn(t)})}l(Na,"apiListTokens");async function La({env:t,body:e}){let a=String(e.name||"automation").slice(0,60),n=await On(t,a);return L({token:n,note:"\u0627\u06CC\u0646 \u062A\u0648\u06A9\u0646 \u0641\u0642\u0637 \u06CC\u06A9 \u0628\u0627\u0631 \u0646\u0645\u0627\u06CC\u0634 \u062F\u0627\u062F\u0647 \u0645\u06CC\u200C\u0634\u0648\u062F"})}l(La,"apiCreateToken");async function Aa({env:t,params:e}){return await jn(t,Number(e.id)),L({deleted:Number(e.id)})}l(Aa,"apiDeleteToken");async function Ra({request:t,env:e,settings:a}){let n=await Fn(e);return L({...n,endpoint:St(a,t),version:"1.0.0"})}l(Ra,"apiPublicInfo");async function Ua({env:t,settings:e}){if(!Number(e.public_stats))return $("stats are private",403);let a=await de(t);return L({users:a.total_users,active_users:a.enabled_users,total_traffic:W(a.total_used),today_traffic:W(a.today_up+a.today_down)})}l(Ua,"apiPublicStats");async function Da({env:t,settings:e,params:a}){let n=await tt(t,a.token);if(!n)return $("not found",404);let s=Tt(n),o=ht(e,new URL(`https://${e.server_host||"example.com"}`));return L({name:n.name,enabled:!!Number(n.enabled),used_bytes:Number(n.used_bytes),quota_bytes:Number(n.quota_bytes),remaining:s.total_label==="\u221E"?"\u221E":s.total_label,percent:s.percent,expires_at:Number(n.expires_at)||null,protocols:String(n.protocols||"").split(",").filter(Boolean),host:o.host,path:o.path})}l(Da,"apiPublicUser");var Bs=[{method:"GET",pattern:/^\/api\/auth\/status$/,handler:Gn,public:!0},{method:"POST",pattern:/^\/api\/auth\/setup$/,handler:zn,public:!0},{method:"POST",pattern:/^\/api\/auth\/login$/,handler:Vn,public:!0},{method:"POST",pattern:/^\/api\/auth\/logout$/,handler:Xn,public:!0},{method:"GET",pattern:/^\/api\/public\/info$/,handler:Ra,public:!0},{method:"GET",pattern:/^\/api\/public\/stats$/,handler:Ua,public:!0},{method:"GET",pattern:/^\/api\/public\/user\/(?<token>[\w-]{6,64})$/,handler:Da,public:!0},{method:"GET",pattern:/^\/api\/public\/version$/,handler:l(()=>Response.json({ok:!0,version:"1.0.0"}),"handler"),public:!0},{method:"GET",pattern:/^\/api\/auth\/me$/,handler:Kn},{method:"POST",pattern:/^\/api\/auth\/password$/,handler:Yn},{method:"GET",pattern:/^\/api\/users$/,handler:oa},{method:"POST",pattern:/^\/api\/users$/,handler:ia},{method:"POST",pattern:/^\/api\/users\/bulk$/,handler:ua},{method:"GET",pattern:/^\/api\/users\/(?<id>\d+)$/,handler:la},{method:"PATCH",pattern:/^\/api\/users\/(?<id>\d+)$/,handler:Pe},{method:"PUT",pattern:/^\/api\/users\/(?<id>\d+)$/,handler:Pe},{method:"DELETE",pattern:/^\/api\/users\/(?<id>\d+)$/,handler:ca},{method:"POST",pattern:/^\/api\/users\/(?<id>\d+)\/reset$/,handler:da},{method:"GET",pattern:/^\/api\/users\/(?<id>\d+)\/links$/,handler:fa},{method:"POST",pattern:/^\/api\/users\/(?<id>\d+)\/token$/,handler:pa},{method:"GET",pattern:/^\/api\/users\/(?<id>\d+)\/logs$/,handler:ma},{method:"GET",pattern:/^\/api\/system$/,handler:wa},{method:"GET",pattern:/^\/api\/stats\/overview$/,handler:ga},{method:"GET",pattern:/^\/api\/logs$/,handler:ya},{method:"DELETE",pattern:/^\/api\/logs$/,handler:xa},{method:"POST",pattern:/^\/api\/maintenance$/,handler:va},{method:"GET",pattern:/^\/api\/settings$/,handler:ha},{method:"PUT",pattern:/^\/api\/settings$/,handler:He},{method:"POST",pattern:/^\/api\/settings$/,handler:He},{method:"GET",pattern:/^\/api\/settings\/schema$/,handler:ba},{method:"GET",pattern:/^\/api\/backup$/,handler:_a},{method:"POST",pattern:/^\/api\/backup\/restore$/,handler:ka},{method:"GET",pattern:/^\/api\/admins$/,handler:Ea},{method:"POST",pattern:/^\/api\/admins$/,handler:Ta},{method:"DELETE",pattern:/^\/api\/admins\/(?<id>\d+)$/,handler:Sa},{method:"POST",pattern:/^\/api\/admins\/(?<id>\d+)\/password$/,handler:$a},{method:"GET",pattern:/^\/api\/tokens$/,handler:Na},{method:"POST",pattern:/^\/api\/tokens$/,handler:La},{method:"DELETE",pattern:/^\/api\/tokens\/(?<id>\d+)$/,handler:Aa}],Ca=new Set(["POST","PATCH","PUT","DELETE"]);async function Ma(t,e,a,n){let s=new URL(t.url),o=s.pathname.replace(/\/+$/,"")||"/api",i=t.method.toUpperCase(),r=null,c={},u=!1;for(let p of Bs){let x=p.pattern.exec(o);if(x&&(u=!0,p.method===i)){r=p,c=x.groups?{...x.groups}:{};break}}if(!r)return u?$("method not allowed",405):$("not found",404);if(Ca.has(i)&&!t.headers.get("x-api-token")&&!(t.headers.get("authorization")||"").toLowerCase().startsWith("bearer vp_")&&!hn(t,s))return $("cross-origin request blocked",403);let b=null;if(r.public)(t.headers.get("cookie")||t.headers.get("authorization"))&&(b=await Ce(t,e).catch(()=>null));else if(b=await Ce(t,e),!b)return $("unauthorized",401);let d={};if(Ca.has(i))try{d=await mn(t)}catch(p){return $(p.message||"invalid body",400)}try{return await r.handler({request:t,env:e,ctx:a,url:s,params:c,body:d,settings:n,principal:b})||$("empty response",500)}catch(p){return console.error(`API ${i} ${o} failed:`,p?.stack||p?.message||p),p?.code==="NO_DB"?$("database not configured",503):$("internal server error",500)}}l(Ma,"handleApi");var Os={disabled:"this subscription has been disabled",expired:"this subscription has expired",depleted:"traffic limit reached"};async function Ia(t,e,{token:a,url:n}){let s=await q(e);if(Number(s.maintenance))return new Response("server is under maintenance",{status:503,headers:{"content-type":"text/plain"}});let o=await tt(e,a);if(!o)return new Response("not found",{status:404,headers:{"content-type":"text/plain"}});if(n.pathname.endsWith("/info")){let p=Tt(o);return Z({ok:!0,name:o.name,status:mt(o),used_bytes:Number(o.used_bytes)||0,quota_bytes:Number(o.quota_bytes)||0,percent:p.percent,expires_at:Number(o.expires_at)||null,protocols:String(o.protocols||"").split(",").filter(Boolean),now:R()})}let i=mt(o);if(i!=="active")return new Response(Os[i]||"subscription unavailable",{status:403,headers:{"content-type":"text/plain; charset=utf-8","cache-control":"no-store",...Be(o,s)}});let r=n.searchParams.get("target")||n.searchParams.get("format"),u=Ie(r,t.headers.get("user-agent")||"")||Ie(s.sub_format_default,"")||"base64",b=Qn(s,o,n,u),d=new Headers(Be(o,s));return d.set("content-type",b.contentType),d.set("profile-update-interval","12"),n.searchParams.get("download")==="1"&&d.set("content-disposition",`attachment; filename="${b.filename}"`),new Response(b.body,{status:200,headers:d})}l(Ia,"handleSubscription");var Nt=new Map;function Oa(t){return Nt.get(t)||0}l(Oa,"activeSessionCount");function Ps(t){Nt.set(t,(Nt.get(t)||0)+1)}l(Ps,"incSessions");function js(t){let e=(Nt.get(t)||1)-1;e<=0?Nt.delete(t):Nt.set(t,e)}l(js,"decSessions");function Ba(t){return t instanceof ArrayBuffer?new Uint8Array(t):t instanceof Uint8Array?t:typeof t=="string"?new TextEncoder().encode(t):ArrayBuffer.isView(t)?new Uint8Array(t.buffer,t.byteOffset,t.byteLength):new Uint8Array(0)}l(Ba,"toBytes");function qt(t,e){try{if(t.readyState===1)return t.send(e),!0}catch{}return!1}l(qt,"sendBinary");function C(t,e=1e3,a=""){try{(t.readyState===0||t.readyState===1)&&t.close(e,a)}catch{}}l(C,"safeClose");var Lt=class{static{l(this,"ByteReader")}constructor(){this.chunks=[],this.length=0,this.waiters=[],this.sizeWaiters=[],this.ended=!1,this.error=null,this.onAvailable=null}push(e){let a=Ba(e);if(a.length&&(this.chunks.push(a),this.length+=a.length,this._drain(),this._checkSizeWaiters(),this.onAvailable))try{this.onAvailable()}catch{}}end(e){if(this.ended=!0,this.error=e||this.error,this._drain(),this._checkSizeWaiters(),this.onAvailable)try{this.onAvailable()}catch{}}_checkSizeWaiters(){if(!this.sizeWaiters.length)return;let e=[];for(let a of this.sizeWaiters)this.length>=a.n||this.ended?a.resolve(this.length>=a.n):e.push(a);this.sizeWaiters=e}waitFor(e,a=1e3){return this.length>=e?Promise.resolve(!0):this.ended?Promise.resolve(!1):new Promise(n=>{let s={n:e,resolve:l(i=>{clearTimeout(o),n(i)},"resolve")},o=setTimeout(()=>{let i=this.sizeWaiters.indexOf(s);i>=0&&this.sizeWaiters.splice(i,1),n(this.length>=e)},a);this.sizeWaiters.push(s)})}peek(e){let a=new Uint8Array(Math.min(e,this.length)),n=0;for(let s of this.chunks){if(n>=a.length)break;let o=Math.min(s.length,a.length-n);a.set(s.subarray(0,o),n),n+=o}return a}unshift(e){if(!e||!e.length)return;let a=Ba(e);this.chunks.unshift(a),this.length+=a.length}_drain(){for(;this.waiters.length;){let e=this.waiters[0];if(this.length>=e.n)this.waiters.shift(),e.resolve(this._take(e.n));else if(this.ended)this.waiters.shift(),e.reject(new Error(this.error||"stream ended"));else break}}_take(e){let a=new Uint8Array(e),n=0;for(;n<e;){let s=this.chunks[0],o=e-n;s.length<=o?(a.set(s,n),n+=s.length,this.chunks.shift()):(a.set(s.subarray(0,o),n),this.chunks[0]=s.subarray(o),n+=o)}return this.length-=e,a}read(e){return e===0?Promise.resolve(new Uint8Array(0)):this.length>=e?Promise.resolve(this._take(e)):this.ended?Promise.reject(new Error(this.error||"stream ended")):new Promise((a,n)=>{this.waiters.push({n:e,resolve:a,reject:n})})}takeAvailable(){return this.length?this._take(this.length):new Uint8Array(0)}};async function At({ws:t,target:e,connectFn:a,meta:n,inbound:s,initialPayload:o,encode:i}){let{env:r,settings:c,user:u,proto:b,ip:d,country:p,ua:x,request:k}=n,T=R(),A=0,E=0,B=0,P=0,M=!1,j=null,at=null,m=null,y=!1,f=!1;if(Ps(u.id),c.track_connections)try{at=await Cn(r,{user_id:u.id,username:u.name,proto:b,ip:d,country:p,host:e.host,port:e.port,started_at:T,ua:x,status:"open"})}catch(N){console.warn("log start failed",N?.message)}let g=l(async({final:N=!1}={})=>{let D=A-B,st=E-P;if(D<=0&&st<=0&&!N)return;B=A,P=E;let yt=f?0:1;f=!0;try{await Un(r,u.id,{up:D,down:st,ip:d,country:p,conns:yt})}catch(K){console.warn("usage flush failed",K?.message)}if(!N)try{let K=await Dn(r,u.id);if(K){let V=Number(K.quota_bytes)||0,zt=Number(K.used_bytes)||0;V>0&&zt>=V&&(y=!0,h("quota-exceeded")),Number(K.enabled)||h("disabled"),K.expires_at&&Number(K.expires_at)<=R()&&h("expired")}}catch{}},"flush"),h=l((N="closed")=>{if(!M){M=!0,m&&clearTimeout(m),m=null,js(u.id);try{j&&j.close()}catch{}C(t,1e3,""),(async()=>{await g({final:!0});try{at&&await Mn(r,at,{up:A,down:E,duration:R()-T,status:y?"quota":N})}catch(D){console.warn("log end failed",D?.message)}})()}},"close"),w=l(()=>{let N=Math.max(10,Number(c.usage_flush_seconds)||45)*1e3;m=setTimeout(async()=>{M||(await g(),M||w())},N)},"scheduleFlush");try{j=a({hostname:e.host,port:e.port})}catch(N){console.warn("connect failed",N?.message),h("connect-failed");return}let _=j.writable.getWriter(),U=Promise.resolve(),I=Promise.resolve(),O=l(N=>{U=U.then(async()=>{N&&N.length&&await _.write(N)}).catch(D=>{console.warn("socket write failed",D?.message),h("write-error")})},"writeToSocket"),S=l(()=>{if(M)return;let N=s?s.takeAvailable():new Uint8Array(0);N.length&&(A+=N.length,O(N)),s&&s.ended&&h("client-eof")},"pumpInbound");return s&&(s.onAvailable=S,S()),t.addEventListener("close",()=>h("ws-closed")),t.addEventListener("error",()=>h("ws-error")),(async()=>{let N;try{N=j.readable.getReader()}catch{h("read-init-failed");return}try{for(;;){let{value:D,done:st}=await N.read();if(st)break;if(!D||!D.byteLength)continue;E+=D.byteLength;let yt=i?await i(D):D;if(!(!yt||!yt.length)&&!qt(t,yt))break}}catch{}finally{try{N.releaseLock()}catch{}h("eof")}})(),w(),{writeToSocket:O,close:h,startedAt:T,socket:j}}l(At,"openTunnel");async function Rt(t){let e=(await t.read(1))[0];if(e===1){let a=await t.read(4);return`${a[0]}.${a[1]}.${a[2]}.${a[3]}`}if(e===2){let a=(await t.read(1))[0],n=await t.read(a);return new TextDecoder().decode(n)}if(e===3){let a=await t.read(16),n=[];for(let i=0;i<16;i+=2)n.push((a[i]<<8|a[i+1]).toString(16));let s={start:-1,len:0},o={start:-1,len:0};for(let i=0;i<8;i++)n[i]==="0"?(o.start===-1&&(o={start:i,len:0}),o.len++,o.len>s.len&&(s={...o})):o={start:-1,len:0};if(s.len>1){let i=n.slice(0,s.start).join(":"),r=n.slice(s.start+s.len).join(":");return`${i}::${r}`}return n.join(":")}throw new Error(`unsupported address type ${e}`)}l(Rt,"readAddress");async function be(t){let e=await t.read(2);return e[0]<<8|e[1]}l(be,"readPort");function Ut(t,e,a=R()){let n=Tn(t,a);if(n)return{ok:!1,reason:n};let s=Number(t.max_conns)||0;return s>0&&Oa(t.id)>=s?{ok:!1,reason:"connection-limit"}:{ok:!0,reason:null}}l(Ut,"authorizeUser");function Dt(t,e,a){let n=String(t||"").trim().toLowerCase().replace(/^\[|\]$/g,""),s=Number(e);if(!n)return{ok:!1,reason:"empty-host"};if(!Number.isFinite(s)||s<=0||s>65535)return{ok:!1,reason:"bad-port"};if(Ze(a.blocked_ports).includes(s))return{ok:!1,reason:"blocked-port"};if(Number(a.block_private_ips)&&pn(n))return{ok:!1,reason:"private-address"};let i=Ct(a.allowed_hosts);return i.length&&!i.some(c=>{let u=c.toLowerCase();return u.startsWith("*.")?n.endsWith(u.slice(1)):u.startsWith(".")?n===u.slice(1)||n.endsWith(u):n===u})?{ok:!1,reason:"host-not-allowed"}:{ok:!0,reason:null}}l(Dt,"checkTarget");var Hs={"not-found":"unknown account",disabled:"account disabled",expired:"subscription expired",quota:"traffic limit reached","connection-limit":"too many concurrent connections","private-address":"destination blocked (private address)","blocked-port":"destination blocked (port)","host-not-allowed":"destination not in allow list","bad-port":"invalid destination port","empty-host":"empty destination host","udp-unsupported":"UDP is not supported by this server"};function nt(t){return`403 ${Hs[t]||t||"forbidden"}`}l(nt,"rejectText");var qs="vless";function qe(t=0){return new Uint8Array([t,0])}l(qe,"vlessResponse");async function Pa({ws:t,reader:e,env:a,settings:n,connectFn:s,meta:o}){let i;try{i=await e.read(18)}catch{return C(t,1002,"invalid handshake")}if(i[0]!==0)return C(t,1002,"unsupported vless version");let c=Qt(i.subarray(1,17)),u=i[17];if(u)try{await e.read(u)}catch{return C(t,1002,"truncated options")}let b,d,p;try{let A=await e.read(3);b=A[0],d=A[1]<<8|A[2],p=await Rt(e)}catch{return C(t,1002,"truncated request")}if(b!==1)return qt(t,qe()),C(t,1003,"udponly-unsupported");let x=await ie(a,c);if(!x)return console.log("vless: unknown uuid",c),C(t,1008,"unknown-account");let k=Ut(x,n);if(!k.ok)return C(t,1008,nt(k.reason));let T=Dt(p,d,n);if(!T.ok)return console.warn(`vless: target rejected (${T.reason}) ${p}:${d} user=${x.name}`),qt(t,qe()),C(t,1008,nt(T.reason));qt(t,qe()),await At({ws:t,target:{host:p,port:d},connectFn:s,inbound:e,meta:{...o,user:x,proto:qs}})}l(Pa,"handleVless");var Fs="trojan",Ws=/^[0-9a-f]{56}$/;async function ja({ws:t,reader:e,env:a,settings:n,connectFn:s,meta:o}){let i;try{i=await e.read(56)}catch{return C(t,1002,"invalid handshake")}let r=new TextDecoder().decode(i).toLowerCase();if(!Ws.test(r))return C(t,1002,"invalid trojan auth");try{let k=await e.read(2);if(!(k[0]===13&&k[1]===10))return C(t,1002,"bad delimiter")}catch{return C(t,1002,"truncated")}let c,u,b;try{if(c=(await e.read(1))[0],c===3)return C(t,1003,"udp-unsupported");if(c!==1)return C(t,1002,"unsupported command");u=await Rt(e),b=await be(e);let k=await e.read(2);k[0]===13&&k[1]===10||e.unshift(k)}catch{return C(t,1002,"truncated request")}let d=await $n(a,r);if(!d)return console.log("trojan: unknown credential"),C(t,1008,"unknown-account");let p=Ut(d,n);if(!p.ok)return C(t,1008,nt(p.reason));let x=Dt(u,b,n);if(!x.ok)return console.warn(`trojan: target rejected (${x.reason}) ${u}:${b} user=${d.name}`),C(t,1008,nt(x.reason));await At({ws:t,target:{host:u,port:b},connectFn:s,inbound:e,meta:{...o,user:d,proto:Fs}})}l(ja,"handleTrojan");var Gs="ss",Ha={"aes-128-gcm":{keyLen:16,saltLen:16},"aes-256-gcm":{keyLen:32,saltLen:32}},ge=16383;async function qa(t,e,a,n){let s=await crypto.subtle.importKey("raw",t,"HKDF",!1,["deriveBits"]),o=await crypto.subtle.deriveBits({name:"HKDF",hash:"SHA-1",salt:e,info:F(a)},s,n*8);return new Uint8Array(o)}l(qa,"hkdfSha1");function Fa(t){let e=new Uint8Array(12),a=t;for(let n=0;n<6;n++)e[n]=a&255,a=Math.floor(a/256);return e}l(Fa,"nonceFor");var Ft=class{static{l(this,"AeadGcm")}constructor(e){this.counter=0,this.keyPromise=crypto.subtle.importKey("raw",e,"AES-GCM",!1,["encrypt","decrypt"])}async seal(e){let a=await this.keyPromise,n=Fa(this.counter++),s=await crypto.subtle.encrypt({name:"AES-GCM",iv:n,tagLength:128},a,e);return new Uint8Array(s)}async open(e){let a=await this.keyPromise,n=Fa(this.counter++),s=await crypto.subtle.decrypt({name:"AES-GCM",iv:n,tagLength:128},a,e);return new Uint8Array(s)}},Fe=class{static{l(this,"SsEncoder")}constructor(e,a){this.aead=e,this.salt=a,this.started=!1,this.queue=Promise.resolve()}encode(e){let a=l(async()=>{let s=[];this.started||(this.started=!0,s.push(this.salt));for(let o=0;o<e.length;o+=ge){let i=e.subarray(o,Math.min(o+ge,e.length)),r=new Uint8Array([i.length>>8&255,i.length&255]);s.push(await this.aead.seal(r)),s.push(await this.aead.seal(i))}return Vt(...s)},"run"),n=this.queue.then(a,a);return this.queue=n.catch(()=>{}),n}},We=class{static{l(this,"SsDecoder")}constructor(e,a,n,s){this.reader=e,this.aead=a,this.plain=n,this.firstLength=s}start(){(async()=>{let e=this.firstLength;try{for(;;){let a=await this.reader.read(e+16),n=await this.aead.open(a);this.plain.push(n);let s=await this.reader.read(18),o=await this.aead.open(s);if(e=o[0]<<8|o[1],!e||e>ge)throw new Error("invalid chunk length")}}catch{this.plain.end("ss-stream-ended")}})()}};async function Wa({ws:t,reader:e,env:a,settings:n,connectFn:s,meta:o,pathToken:i}){let r=Ha[n.ss_method]?n.ss_method:"aes-256-gcm",c=Ha[r],u,b;try{u=await e.read(c.saltLen),b=await e.read(18)}catch{return C(t,1002,"invalid ss handshake")}let d=null;i&&(d=await tt(a,i));let p=d?[d]:await Nn(a,100),x=null,k=null,T=0;for(let f of p){if(!f||!f.ss_password)continue;let g;try{let w=we(f.ss_password,c.keyLen);g=await qa(w,u,"ss-subkey",c.keyLen)}catch{continue}let h=new Ft(g);try{let w=await h.open(b),_=w[0]<<8|w[1];if(!_||_>ge)continue;x=f,k=new Ft(g),T=_;break}catch{}}if(!x)return console.log("ss: no account matched the supplied key"),C(t,1008,"unknown-account");let A=Ut(x,n);if(!A.ok)return C(t,1008,nt(A.reason));try{await k.open(b)}catch{return C(t,1002,"ss decrypt failed")}let E=new Lt;new We(e,k,E,T).start();let P,M;try{P=await Rt(E),M=await be(E)}catch{return C(t,1002,"ss bad target")}let j=Dt(P,M,n);if(!j.ok)return console.warn(`ss: target rejected (${j.reason}) ${P}:${M} user=${x.name}`),C(t,1008,nt(j.reason));let at=xt(c.saltLen),m=await qa(we(x.ss_password,c.keyLen),at,"ss-subkey",c.keyLen),y=new Fe(new Ft(m),at);await At({ws:t,target:{host:P,port:M},connectFn:s,inbound:E,encode:l(f=>y.encode(f),"encode"),meta:{...o,user:x,proto:Gs}})}l(Wa,"handleShadowsocks");var zs=["vless","trojan","ss"];function Ge(t,e){let a=Me(e),n=t.replace(/\/+$/,"")||"/",s=null;if(n===a)return{proto:null,token:null};if(n.startsWith(`${a}/`))s=n.slice(a.length+1);else if(n==="/vless"||n==="/trojan"||n==="/ss"||n==="/connect")s=n.slice(1);else if(/^\/(vless|trojan|ss)\//.test(n))s=n.slice(1);else return null;let o=s.split("/").filter(Boolean),i=o[0]||null;return i&&zs.includes(i)?{proto:i,token:o[1]||null}:i==="connect"?{proto:null,token:o[1]||null}:{proto:null,token:i}}l(Ge,"parseProxyPath");function Vs(t){return(t.headers.get("upgrade")||"").toLowerCase()==="websocket"}l(Vs,"isWebSocketRequest");function Xs(t){if(!t)return new Uint8Array(0);let e=t.split(",")[0].trim();if(!/^[A-Za-z0-9_-]{16,}$/.test(e))return new Uint8Array(0);try{let a=Kt(e);return a.length>=12?a:new Uint8Array(0)}catch{return new Uint8Array(0)}}l(Xs,"decodeEarlyData");async function Ks(t,e){await t.waitFor(18,1500);let a=t.peek(Math.min(t.length,18));if(!a.length)return"ss";if(a[0]===0&&a.length>=18){let s=Qt(a.subarray(1,17));if(await ie(e,s))return"vless";await t.waitFor(24,150);let o=t.peek(t.length),r=18+(o.length>17?o[17]:0);if(o.length>=r+4){let c=o[r],u=o[r+3];if((c===1||c===2)&&(u===1||u===2||u===3))return"vless"}}await t.waitFor(58,400);let n=t.peek(Math.min(t.length,58));if(n.length>=58){let s=new TextDecoder().decode(n.subarray(0,56));if(/^[0-9a-fA-F]{56}$/.test(s)&&n[56]===13&&n[57]===10)return"trojan"}return"ss"}l(Ks,"detectProtocol");async function Ga({request:t,env:e,ctx:a,settings:n,connectFn:s,url:o}){if(!Vs(t))return new Response("Expected a WebSocket upgrade request",{status:426,headers:{upgrade:"websocket"}});if(Number(n.maintenance))return new Response("503 service under maintenance",{status:503});let i=Ge(o.pathname,n.ws_path);if(!i)return new Response("Not found",{status:404});let{proto:r,token:c}=i===!0?{proto:null,token:null}:i,u=new WebSocketPair,[b,d]=Object.values(u);d.accept();let p=ee(t),x=t.cf?.country||null,k=t.headers.get("user-agent")||"",T=Xs(t.headers.get("sec-websocket-protocol")),A=l(async()=>{let E=new Lt;d.addEventListener("message",M=>{typeof M.data=="string"?E.push(new TextEncoder().encode(M.data)):E.push(M.data)}),d.addEventListener("close",()=>E.end("ws-closed")),d.addEventListener("error",()=>E.end("ws-error")),T.length&&E.push(T);let P={ws:d,reader:E,env:e,settings:n,connectFn:s,meta:{env:e,ctx:a,settings:n,ip:p,country:x,ua:k,request:t,url:o},pathToken:c,ctx:a};try{let M=r;!M&&c&&(M="ss"),M||(M=await Ks(E,e)),M==="vless"?await Pa(P):M==="trojan"?await ja(P):await Wa(P)}catch(M){console.error("proxy session error",M?.stack||M?.message||M);try{d.readyState===1&&d.close(1011,"internal error")}catch{}}},"run");return a?.waitUntil?a.waitUntil(A().catch(()=>{})):A().catch(()=>{}),new Response(null,{status:101,webSocket:b})}l(Ga,"handleProxyRequest");var Ys=`
  *{box-sizing:border-box}
  body{margin:0;min-height:100vh;font-family:"Vazirmatn","Segoe UI",system-ui,Tahoma,sans-serif;
    background:radial-gradient(1000px 500px at 80% -10%,rgba(109,140,255,.22),transparent 60%),#070a14;
    color:#e8ecf8;display:grid;place-items:center;padding:26px;line-height:1.8}
  .wrap{width:min(760px,100%)}
  .logo{width:52px;height:52px;border-radius:16px;background:linear-gradient(135deg,#6d8cff,#a06dff);
    display:grid;place-items:center;font-weight:800;color:#fff;margin-bottom:16px}
  h1{font-size:1.5rem;margin:0 0 6px}
  p{color:#93a0c2;margin:0 0 14px}
  .card{background:rgba(18,24,42,.78);border:1px solid rgba(122,145,200,.18);border-radius:18px;
    padding:22px;margin-bottom:14px;box-shadow:0 20px 50px -30px #000}
  h2{font-size:1rem;margin:0 0 10px}
  ol{padding-inline-start:20px;margin:0;color:#c3ccdf}
  li{margin-bottom:10px}
  code{font-family:ui-monospace,SFMono-Regular,Menlo,monospace;background:rgba(255,255,255,.07);
    padding:2px 6px;border-radius:6px;direction:ltr;display:inline-block;font-size:.85em;color:#dfe6ff}
  pre{background:#050810;border:1px solid rgba(122,145,200,.2);border-radius:12px;padding:14px;
    overflow:auto;direction:ltr;text-align:left;font-size:.8rem;color:#b9c6e6;margin:10px 0 0}
  .badge{display:inline-block;padding:3px 10px;border-radius:999px;font-size:.72rem;
    background:rgba(240,180,41,.14);color:#ffce5c;border:1px solid rgba(240,180,41,.3);margin-bottom:12px}
  a{color:#7aa2ff}
  .muted{color:#6c789a;font-size:.8rem}
`;function Js({reason:t,message:e}){let a=t==="database";return`<!doctype html>
<html lang="fa" dir="rtl"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>\u0631\u0627\u0647\u200C\u0627\u0646\u062F\u0627\u0632\u06CC \u067E\u0646\u0644</title><style>${Ys}</style></head>
<body><div class="wrap">
  <div class="logo">VPN</div>
  <h1>${a?"\u0641\u0642\u0637 \u06CC\u06A9 \u0642\u062F\u0645 \u0645\u0627\u0646\u062F\u0647: \u0627\u062A\u0635\u0627\u0644 \u062F\u06CC\u062A\u0627\u0628\u06CC\u0633":"\u067E\u06CC\u06A9\u0631\u0628\u0646\u062F\u06CC \u0646\u0627\u0642\u0635 \u0627\u0633\u062A"}</h1>
  <p>${a?"Worker \u0645\u0646\u062A\u0634\u0631 \u0634\u062F\u0647\u060C \u0627\u0645\u0627 \u062F\u06CC\u062A\u0627\u0628\u06CC\u0633 D1 \u0628\u0647 \u0622\u0646 \u0648\u0635\u0644 \u0646\u06CC\u0633\u062A. \u06A9\u0627\u0631\u0628\u0631\u0627\u0646\u060C \u062D\u062C\u0645 \u0648 \u062A\u0646\u0638\u06CC\u0645\u0627\u062A \u062F\u0627\u062E\u0644 D1 \u0630\u062E\u06CC\u0631\u0647 \u0645\u06CC\u200C\u0634\u0648\u0646\u062F.":"\u06CC\u06A9\u06CC \u0627\u0632 \u0645\u0646\u0627\u0628\u0639 \u0645\u0648\u0631\u062F \u0646\u06CC\u0627\u0632 Worker (\u062F\u06CC\u062A\u0627\u0628\u06CC\u0633 \u06CC\u0627 \u0641\u0627\u06CC\u0644\u200C\u0647\u0627\u06CC \u0627\u0633\u062A\u0627\u062A\u06CC\u06A9) \u062F\u0631 \u062F\u0633\u062A\u0631\u0633 \u0646\u06CC\u0633\u062A."}</p>
  <div class="badge">${a?"D1 binding missing":G(t)}</div>
  ${e?`<div class="card"><h2>\u062C\u0632\u0626\u06CC\u0627\u062A \u062E\u0637\u0627</h2><pre>${G(e)}</pre></div>`:""}

  <div class="card">
    <h2>\u06F1) \u0633\u0627\u062E\u062A \u062F\u06CC\u062A\u0627\u0628\u06CC\u0633</h2>
    <p class="muted">\u062F\u0627\u0634\u0628\u0648\u0631\u062F Cloudflare \u2192 <b>Workers &amp; Pages</b> \u2192 <b>D1 SQL Database</b> \u2192 <b>Create</b> \u2192
      \u0646\u0627\u0645: <code>vpn_panel</code> \u2192 Create. \u06CC\u0627 \u0628\u0627 CLI:</p>
    <pre>npx wrangler d1 create vpn_panel</pre>
  </div>

  <div class="card">
    <h2>\u06F2) \u0648\u0635\u0644 \u06A9\u0631\u062F\u0646 \u062F\u06CC\u062A\u0627\u0628\u06CC\u0633 \u0628\u0647 Worker</h2>
    <p class="muted">\u0633\u0627\u062F\u0647\u200C\u062A\u0631\u06CC\u0646 \u0631\u0627\u0647 \u0627\u0632 \u062F\u0627\u0634\u0628\u0648\u0631\u062F: Worker \u2192 <b>Settings</b> \u2192 <b>Bindings</b> \u2192 <b>Add</b> \u2192
      <b>D1 database</b> \u2192 \u0646\u0627\u0645 \u0645\u062A\u063A\u06CC\u0631 \u0631\u0627 \u062F\u0642\u06CC\u0642\u0627\u064B <code>DB</code> \u0628\u06AF\u0630\u0627\u0631\u06CC\u062F \u0648 \u062F\u06CC\u062A\u0627\u0628\u06CC\u0633 \u0631\u0627 \u0627\u0646\u062A\u062E\u0627\u0628 \u06A9\u0646\u06CC\u062F \u2192 Save.</p>
    <p class="muted">\u06CC\u0627 \u062F\u0631 \u0641\u0627\u06CC\u0644 \u067E\u06CC\u06A9\u0631\u0628\u0646\u062F\u06CC:</p>
    <pre>[[d1_databases]]
binding = "DB"
database_name = "vpn_panel"
database_id = "xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx"</pre>
  </div>

  <div class="card">
    <h2>\u06F3) \u0627\u0646\u062A\u0634\u0627\u0631 \u062F\u0648\u0628\u0627\u0631\u0647</h2>
    <pre>npm run deploy</pre>
    <p class="muted">
      \u062C\u062F\u0648\u0644\u200C\u0647\u0627 \u062E\u0648\u062F\u06A9\u0627\u0631 \u0633\u0627\u062E\u062A\u0647 \u0645\u06CC\u200C\u0634\u0648\u0646\u062F (\u0647\u06CC\u0686 migration \u062F\u0633\u062A\u06CC \u0644\u0627\u0632\u0645 \u0646\u06CC\u0633\u062A). \u0633\u067E\u0633
      <a href="/panel">\u0635\u0641\u062D\u0647 \u067E\u0646\u0644</a> \u0631\u0627 \u0628\u0627\u0632 \u06A9\u0646\u06CC\u062F \u062A\u0627 \u062D\u0633\u0627\u0628 \u0645\u062F\u06CC\u0631 \u0633\u0627\u062E\u062A\u0647 \u0634\u0648\u062F.
    </p>
  </div>

  <div class="card">
    <h2>\u{1F4A1} \u0646\u06A9\u062A\u0647</h2>
    <p class="muted">
      \u0627\u06AF\u0631 \u0628\u0627 <code>npm run deploy</code> \u06CC\u0627 \u062F\u06A9\u0645\u0647 Deploy \u0645\u0646\u062A\u0634\u0631 \u06A9\u0631\u062F\u0647\u200C\u0627\u06CC\u062F \u0648 \u0646\u0633\u062E\u0647 wrangler \u0634\u0645\u0627 \u06F4 \u0628\u0647 \u0628\u0627\u0644\u0627 \u0628\u0627\u0634\u062F\u060C
      \u062F\u06CC\u062A\u0627\u0628\u06CC\u0633 \u0628\u0627\u06CC\u062F \u062E\u0648\u062F\u06A9\u0627\u0631 \u0633\u0627\u062E\u062A\u0647 \u0648 \u0648\u0635\u0644 \u0634\u0648\u062F. \u0627\u06AF\u0631 \u0627\u06CC\u0646 \u0635\u0641\u062D\u0647 \u0631\u0627 \u0645\u06CC\u200C\u0628\u06CC\u0646\u06CC\u062F \u06CC\u0639\u0646\u06CC \u062D\u0633\u0627\u0628 Cloudflare \u0627\u062C\u0627\u0632\u0647 \u0633\u0627\u062E\u062A
      \u062E\u0648\u062F\u06A9\u0627\u0631 \u0646\u062F\u0627\u062F\u0647 \u0627\u0633\u062A\u061B \u0645\u0631\u0627\u062D\u0644 \u0628\u0627\u0644\u0627 \u0631\u0627 \u06CC\u06A9\u200C\u0628\u0627\u0631 \u062F\u0633\u062A\u06CC \u0627\u0646\u062C\u0627\u0645 \u062F\u0647\u06CC\u062F.
    </p>
  </div>
</div></body></html>`}l(Js,"shell");function Wt({reason:t="database",message:e=""}={}){return Js({reason:t,message:e})}l(Wt,"setupPage");var Gt={"/assets/access.js":`/* =====================================================================
   Admins + API tokens view
   ===================================================================== */

import {
  api,
  state,
  qs,
  on,
  escapeHtml,
  fmtDate,
  fmtRelative,
  modal,
  confirmDialog,
  toast,
  copy,
  setBusy,
  bindCopyButtons,
} from './core.js';

export async function render(view) {
  const [{ admins }, { tokens }] = await Promise.all([api('/api/admins'), api('/api/tokens')]);

  view.innerHTML = \`
    <div class="topbar">
      <div class="topbar-title">
        <h1>\u0645\u062F\u06CC\u0631\u0627\u0646 \u0648 \u062A\u0648\u06A9\u0646\u200C\u0647\u0627</h1>
        <span class="sub">\u062F\u0633\u062A\u0631\u0633\u06CC\u200C\u0647\u0627\u06CC \u067E\u0646\u0644 \u0648 \u06A9\u0644\u06CC\u062F\u0647\u0627\u06CC API \u0628\u0631\u0627\u06CC \u0627\u062A\u0648\u0645\u0627\u0633\u06CC\u0648\u0646</span>
      </div>
      <div class="topbar-actions">
        <button class="btn" id="new-admin">+ \u0645\u062F\u06CC\u0631 \u062C\u062F\u06CC\u062F</button>
        <button class="btn primary" id="new-token">+ \u062A\u0648\u06A9\u0646 API</button>
      </div>
    </div>

    <div class="card">
      <div class="card-head"><h2>\u{1F464} \u0645\u062F\u06CC\u0631\u0627\u0646</h2></div>
      <div class="table-wrap">
        <table style="min-width:0">
          <thead><tr><th>\u0646\u0627\u0645 \u06A9\u0627\u0631\u0628\u0631\u06CC</th><th>\u0646\u0642\u0634</th><th>\u0622\u062E\u0631\u06CC\u0646 \u0648\u0631\u0648\u062F</th><th>IP</th><th></th></tr></thead>
          <tbody>
            \${admins
              .map(
                (a) => \`<tr>
                  <td><b>\${escapeHtml(a.username)}</b></td>
                  <td><span class="badge proto">\${escapeHtml(a.role || 'admin')}</span></td>
                  <td class="tiny">\${a.last_login_at ? fmtRelative(a.last_login_at) : '\u2014'}</td>
                  <td class="mono tiny">\${escapeHtml(a.last_login_ip || '')}</td>
                  <td>
                    <button class="btn sm" data-pw="\${a.id}">\u062A\u063A\u06CC\u06CC\u0631 \u0631\u0645\u0632</button>
                    <button class="btn sm danger" data-del-admin="\${a.id}">\u062D\u0630\u0641</button>
                  </td>
                </tr>\`,
              )
              .join('')}
          </tbody>
        </table>
      </div>
    </div>

    <div class="card">
      <div class="card-head"><h2>\u{1F511} \u062A\u0648\u06A9\u0646\u200C\u0647\u0627\u06CC API</h2>
        <span class="tiny muted">\u0628\u0627 \u0647\u062F\u0631 <code>X-API-Token</code> \u0628\u0647 \u0647\u0645\u0647 API\u0647\u0627 \u062F\u0633\u062A\u0631\u0633\u06CC \u0645\u06CC\u200C\u062F\u0647\u0646\u062F</span></div>
      \${
        tokens.length
          ? \`<div class="table-wrap"><table style="min-width:0">
              <thead><tr><th>\u0646\u0627\u0645</th><th>\u067E\u06CC\u0634\u0648\u0646\u062F</th><th>\u0633\u0627\u062E\u062A\u0647 \u0634\u062F\u0647</th><th>\u0622\u062E\u0631\u06CC\u0646 \u0627\u0633\u062A\u0641\u0627\u062F\u0647</th><th></th></tr></thead>
              <tbody>\${tokens
                .map(
                  (t) => \`<tr>
                    <td>\${escapeHtml(t.name)}</td>
                    <td class="mono tiny">\${escapeHtml(t.prefix)}\u2026</td>
                    <td class="tiny">\${fmtDate(t.created_at)}</td>
                    <td class="tiny">\${t.last_used_at ? fmtRelative(t.last_used_at) : '\u2014'}</td>
                    <td><button class="btn sm danger" data-del-token="\${t.id}">\u062D\u0630\u0641</button></td>
                  </tr>\`,
                )
                .join('')}</tbody></table></div>\`
          : '<p class="tiny muted">\u062A\u0648\u06A9\u0646\u06CC \u0633\u0627\u062E\u062A\u0647 \u0646\u0634\u062F\u0647 \u0627\u0633\u062A.</p>'
      }
    </div>
  \`;

  qs('#new-admin', view).addEventListener('click', () => openAdminModal());
  qs('#new-token', view).addEventListener('click', openTokenModal);

  on(view, '[data-pw]', 'click', (e, btn) => openPasswordModal(Number(btn.dataset.pw)));
  on(view, '[data-del-admin]', 'click', async (e, btn) => {
    if (!(await confirmDialog('\u0627\u06CC\u0646 \u0645\u062F\u06CC\u0631 \u062D\u0630\u0641 \u0634\u0648\u062F\u061F'))) return;
    try {
      await api(\`/api/admins/\${btn.dataset.delAdmin}\`, { method: 'DELETE' });
      toast('\u0645\u062F\u06CC\u0631 \u062D\u0630\u0641 \u0634\u062F', 'success');
      render(view);
    } catch (err) {
      toast(err.message, 'error');
    }
  });
  on(view, '[data-del-token]', 'click', async (e, btn) => {
    if (!(await confirmDialog('\u0627\u06CC\u0646 \u062A\u0648\u06A9\u0646 \u062D\u0630\u0641 \u0634\u0648\u062F\u061F'))) return;
    await api(\`/api/tokens/\${btn.dataset.delToken}\`, { method: 'DELETE' });
    toast('\u062A\u0648\u06A9\u0646 \u062D\u0630\u0641 \u0634\u062F', 'success');
    render(view);
  });
}

function openAdminModal() {
  const m = modal({
    title: '\u0645\u062F\u06CC\u0631 \u062C\u062F\u06CC\u062F',
    body: \`<label class="field"><span class="lbl">\u0646\u0627\u0645 \u06A9\u0627\u0631\u0628\u0631\u06CC</span>
        <input id="adm-username" autocomplete="off" placeholder="operator"></label>
      <label class="field"><span class="lbl">\u0631\u0645\u0632 \u0639\u0628\u0648\u0631</span>
        <input id="adm-password" type="password" autocomplete="new-password" minlength="8"></label>\`,
    footer: \`<button class="btn ghost" data-close>\u0627\u0646\u0635\u0631\u0627\u0641</button>
      <button class="btn primary" data-ok>\u0633\u0627\u062E\u062A \u0645\u062F\u06CC\u0631</button>\`,
  });
  qs('[data-ok]', m.overlay).addEventListener('click', async (e) => {
    const btn = e.currentTarget;
    setBusy(btn, true);
    try {
      await api('/api/admins', {
        method: 'POST',
        body: { username: qs('#adm-username', m.overlay).value, password: qs('#adm-password', m.overlay).value },
      });
      toast('\u0645\u062F\u06CC\u0631 \u0633\u0627\u062E\u062A\u0647 \u0634\u062F', 'success');
      m.close();
      render(qs('#view'));
    } catch (err) {
      toast(err.message, 'error');
      setBusy(btn, false);
    }
  });
}

function openPasswordModal(id) {
  const m = modal({
    title: '\u062A\u063A\u06CC\u06CC\u0631 \u0631\u0645\u0632 \u0645\u062F\u06CC\u0631',
    body: \`<label class="field"><span class="lbl">\u0631\u0645\u0632 \u062C\u062F\u06CC\u062F</span>
      <input id="new-pw" type="password" minlength="8" autocomplete="new-password"></label>\`,
    footer: \`<button class="btn ghost" data-close>\u0627\u0646\u0635\u0631\u0627\u0641</button>
      <button class="btn primary" data-ok>\u0630\u062E\u06CC\u0631\u0647</button>\`,
  });
  qs('[data-ok]', m.overlay).addEventListener('click', async () => {
    await api(\`/api/admins/\${id}/password\`, { method: 'POST', body: { password: qs('#new-pw', m.overlay).value } });
    toast('\u0631\u0645\u0632 \u062A\u063A\u06CC\u06CC\u0631 \u06A9\u0631\u062F', 'success');
    m.close();
  });
}

function openTokenModal() {
  const m = modal({
    title: '\u062A\u0648\u06A9\u0646 API \u062C\u062F\u06CC\u062F',
    body: \`<label class="field"><span class="lbl">\u0646\u0627\u0645 \u062A\u0648\u06A9\u0646</span>
      <input id="tok-name" placeholder="\u0645\u062B\u0644\u0627\u064B bot-telegram"></label>
      <div id="tok-result"></div>\`,
    footer: \`<button class="btn ghost" data-close>\u0628\u0633\u062A\u0646</button>
      <button class="btn primary" data-ok>\u0633\u0627\u062E\u062A</button>\`,
  });
  qs('[data-ok]', m.overlay).addEventListener('click', async (e) => {
    const btn = e.currentTarget;
    setBusy(btn, true);
    try {
      const res = await api('/api/tokens', { method: 'POST', body: { name: qs('#tok-name', m.overlay).value } });
      qs('#tok-result', m.overlay).innerHTML = \`
        <p class="tiny muted">\u062A\u0648\u06A9\u0646 \u0631\u0627 \u0647\u0645\u06CC\u0646 \u062D\u0627\u0644\u0627 \u06A9\u067E\u06CC \u06A9\u0646\u06CC\u062F\u061B \u062F\u06CC\u06AF\u0631 \u0646\u0645\u0627\u06CC\u0634 \u062F\u0627\u062F\u0647 \u0646\u0645\u06CC\u200C\u0634\u0648\u062F.</p>
        <div class="copy-field"><input id="tok-value" readonly class="mono" value="\${escapeHtml(res.token)}">
        <button class="btn sm" data-copy="tok-value">\u06A9\u067E\u06CC</button></div>\`;
      bindCopyButtons(m.overlay);
      btn.textContent = '\u0633\u0627\u062E\u062A\u0647 \u0634\u062F';
      btn.disabled = true;
      copy(res.token, '\u062A\u0648\u06A9\u0646 \u06A9\u067E\u06CC \u0634\u062F');
      render(qs('#view'));
    } catch (err) {
      toast(err.message, 'error');
      setBusy(btn, false);
    }
  });
}
`,"/assets/app.js":`/* =====================================================================
   Panel bootstrap: authentication, shell layout and hash router.
   ===================================================================== */

import { api, state, h, qs, toast, applyTheme, currentTheme, initThemeToggle, escapeHtml } from './core.js';
import * as dashboard from './dashboard.js';
import * as users from './users.js';
import * as settingsView from './settings.js';
import * as logsView from './logs.js';
import * as accessView from './access.js';
import * as backupView from './backup.js';
import * as helpView from './help.js';

const NAV = [
  { id: 'dashboard', label: '\u062F\u0627\u0634\u0628\u0648\u0631\u062F', icon: '\u{1F4CA}', view: dashboard },
  { id: 'users', label: '\u06A9\u0627\u0631\u0628\u0631\u0627\u0646', icon: '\u{1F465}', view: users },
  { id: 'logs', label: '\u0627\u062A\u0635\u0627\u0644\u200C\u0647\u0627', icon: '\u{1F50C}', view: logsView },
  { id: 'settings', label: '\u062A\u0646\u0638\u06CC\u0645\u0627\u062A', icon: '\u2699\uFE0F', view: settingsView },
  { id: 'access', label: '\u0645\u062F\u06CC\u0631\u0627\u0646 \u0648 \u062A\u0648\u06A9\u0646\u200C\u0647\u0627', icon: '\u{1F510}', view: accessView },
  { id: 'backup', label: '\u067E\u0634\u062A\u06CC\u0628\u0627\u0646\u200C\u06AF\u06CC\u0631\u06CC', icon: '\u{1F4BE}', view: backupView },
  { id: 'help', label: '\u0631\u0627\u0647\u0646\u0645\u0627', icon: '\u{1F4D8}', view: helpView },
];

const root = () => document.getElementById('app');

/* ------------------------------- boot -------------------------------- */

document.addEventListener('DOMContentLoaded', async () => {
  initThemeToggle();
  window.addEventListener('auth:expired', () => {
    toast('\u0646\u0634\u0633\u062A \u0645\u0646\u0642\u0636\u06CC \u0634\u062F\u060C \u062F\u0648\u0628\u0627\u0631\u0647 \u0648\u0627\u0631\u062F \u0634\u0648\u06CC\u062F', 'error');
    renderLogin();
  });
  try {
    await boot();
  } catch (err) {
    root().innerHTML = \`<div class="auth-wrap"><div class="auth-card">
      <h2>\u062E\u0637\u0627 \u062F\u0631 \u0627\u062A\u0635\u0627\u0644 \u0628\u0647 \u067E\u0646\u0644</h2>
      <p class="muted">\${escapeHtml(err.message || '')}</p>
      <button class="btn primary" onclick="location.reload()">\u062A\u0644\u0627\u0634 \u062F\u0648\u0628\u0627\u0631\u0647</button>
    </div></div>\`;
  }
});

async function boot() {
  const status = await api('/api/auth/status');
  if (status.needs_setup) return renderSetup();
  if (!status.authenticated) return renderLogin();

  state.admin = status.admin;
  const [settingsRes, systemRes, schemaRes] = await Promise.all([
    api('/api/settings'),
    api('/api/system'),
    api('/api/settings/schema'),
  ]);
  state.settings = settingsRes.settings;
  state.endpoint = settingsRes.endpoint;
  state.system = systemRes;
  state.schema = schemaRes.schema;
  renderShell();
}

/* ------------------------------ login -------------------------------- */

function authCard(inner, { title, subtitle }) {
  root().innerHTML = \`
    <div class="auth-wrap">
      <div class="auth-card">
        <div class="brand-logo">VPN</div>
        <h2 style="margin-bottom:2px">\${escapeHtml(title)}</h2>
        <p class="muted tiny" style="margin-bottom:18px">\${escapeHtml(subtitle)}</p>
        \${inner}
      </div>
    </div>\`;
}

function renderLogin() {
  authCard(
    \`<form id="login-form">
      <label class="field"><span class="lbl">\u0646\u0627\u0645 \u06A9\u0627\u0631\u0628\u0631\u06CC</span>
        <input name="username" autocomplete="username" required autofocus></label>
      <label class="field"><span class="lbl">\u0631\u0645\u0632 \u0639\u0628\u0648\u0631</span>
        <input name="password" type="password" autocomplete="current-password" required></label>
      <button class="btn primary" style="width:100%;justify-content:center" type="submit">\u0648\u0631\u0648\u062F \u0628\u0647 \u067E\u0646\u0644</button>
      <p class="center tiny muted" style="margin-top:14px">
        <a href="/">\u0628\u0627\u0632\u06AF\u0634\u062A \u0628\u0647 \u0635\u0641\u062D\u0647 \u0627\u0635\u0644\u06CC</a>
      </p>
    </form>\`,
    { title: '\u0648\u0631\u0648\u062F \u0645\u062F\u06CC\u0631\u06CC\u062A', subtitle: '\u0628\u0631\u0627\u06CC \u0645\u062F\u06CC\u0631\u06CC\u062A \u06A9\u0627\u0631\u0628\u0631\u0627\u0646 \u0648 \u06A9\u0627\u0646\u0641\u06CC\u06AF\u200C\u0647\u0627 \u0648\u0627\u0631\u062F \u0634\u0648\u06CC\u062F' },
  );

  const form = qs('#login-form');
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = qs('button[type=submit]', form);
    btn.disabled = true;
    try {
      const data = Object.fromEntries(new FormData(form));
      await api('/api/auth/login', { method: 'POST', body: data });
      await boot();
    } catch (err) {
      toast(err.message, 'error');
      btn.disabled = false;
    }
  });
}

function renderSetup() {
  authCard(
    \`<form id="setup-form">
      <label class="field"><span class="lbl">\u0639\u0646\u0648\u0627\u0646 \u067E\u0646\u0644</span>
        <input name="panel_title" value="CF VPN Panel" maxlength="64"></label>
      <label class="field"><span class="lbl">\u0646\u0627\u0645 \u06A9\u0627\u0631\u0628\u0631\u06CC \u0645\u062F\u06CC\u0631</span>
        <input name="username" value="admin" autocomplete="username" required></label>
      <label class="field"><span class="lbl">\u0631\u0645\u0632 \u0639\u0628\u0648\u0631 (\u062D\u062F\u0627\u0642\u0644 \u06F8 \u06A9\u0627\u0631\u0627\u06A9\u062A\u0631)</span>
        <input name="password" type="password" minlength="8" required autocomplete="new-password"></label>
      <label class="field"><span class="lbl">\u062A\u06A9\u0631\u0627\u0631 \u0631\u0645\u0632 \u0639\u0628\u0648\u0631</span>
        <input name="password2" type="password" minlength="8" required autocomplete="new-password"></label>
      <button class="btn primary" style="width:100%;justify-content:center" type="submit">\u0633\u0627\u062E\u062A \u062D\u0633\u0627\u0628 \u0645\u062F\u06CC\u0631</button>
      <p class="tiny muted" style="margin-top:12px">
        \u0627\u06CC\u0646 \u0641\u0631\u0645 \u0641\u0642\u0637 \u06CC\u06A9\u200C\u0628\u0627\u0631 \u0646\u0645\u0627\u06CC\u0634 \u062F\u0627\u062F\u0647 \u0645\u06CC\u200C\u0634\u0648\u062F\u061B \u0627\u0648\u0644\u06CC\u0646 \u062D\u0633\u0627\u0628\u06CC \u06A9\u0647 \u0633\u0627\u062E\u062A\u0647 \u0634\u0648\u062F \u0645\u0627\u0644\u06A9 \u067E\u0646\u0644 \u062E\u0648\u0627\u0647\u062F \u0628\u0648\u062F.
      </p>
    </form>\`,
    { title: '\u0631\u0627\u0647\u200C\u0627\u0646\u062F\u0627\u0632\u06CC \u0627\u0648\u0644\u06CC\u0647', subtitle: '\u06CC\u06A9 \u062D\u0633\u0627\u0628 \u0645\u062F\u06CC\u0631 \u0628\u0631\u0627\u06CC \u067E\u0646\u0644 \u0628\u0633\u0627\u0632\u06CC\u062F' },
  );

  const form = qs('#setup-form');
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const data = Object.fromEntries(new FormData(form));
    if (data.password !== data.password2) return toast('\u0631\u0645\u0632\u0647\u0627 \u06CC\u06A9\u0633\u0627\u0646 \u0646\u06CC\u0633\u062A\u0646\u062F', 'error');
    const btn = qs('button[type=submit]', form);
    btn.disabled = true;
    try {
      await api('/api/auth/setup', {
        method: 'POST',
        body: { username: data.username, password: data.password, panel_title: data.panel_title },
      });
      toast('\u062D\u0633\u0627\u0628 \u0645\u062F\u06CC\u0631 \u0633\u0627\u062E\u062A\u0647 \u0634\u062F', 'success');
      await boot();
    } catch (err) {
      toast(err.message, 'error');
      btn.disabled = false;
    }
  });
}

/* ------------------------------- shell ------------------------------- */

function renderShell() {
  root().innerHTML = \`
    <div class="app-shell">
      <aside class="sidebar">
        <div class="brand">
          <div class="brand-logo">VPN</div>
          <div>
            <div class="brand-title">\${escapeHtml(state.settings?.panel_title || 'CF VPN Panel')}</div>
            <div class="brand-sub">Cloudflare Workers</div>
          </div>
        </div>
        \${NAV.map(
          (item) => \`<a class="nav-item" data-nav="\${item.id}" href="#/\${item.id}">
            <span class="nav-icon">\${item.icon}</span><span>\${item.label}</span>
          </a>\`,
        ).join('')}
        <div class="sidebar-footer">
          <div class="tiny muted" style="padding:0 8px">
            \${escapeHtml(state.admin?.username || '')}
          </div>
          <button class="btn ghost sm" id="logout-btn">\u062E\u0631\u0648\u062C \u0627\u0632 \u062D\u0633\u0627\u0628</button>
        </div>
      </aside>
      <main class="main">
        <div id="view"></div>
      </main>
    </div>\`;

  qs('#logout-btn').addEventListener('click', async () => {
    await api('/api/auth/logout', { method: 'POST' }).catch(() => {});
    renderLogin();
  });

  window.addEventListener('hashchange', route);
  applyTheme(currentTheme());
  if (!location.hash) location.hash = '#/dashboard';
  route();
}

export function navigate(id) {
  location.hash = \`#/\${id}\`;
}

async function route() {
  const view = qs('#view');
  if (!view) return;
  const id = (location.hash.replace(/^#\\/?/, '') || 'dashboard').split('?')[0];
  const item = NAV.find((n) => n.id === id) || NAV[0];
  document.querySelectorAll('.nav-item').forEach((el) => {
    el.classList.toggle('active', el.dataset.nav === item.id);
  });
  view.innerHTML = '<div class="loading"><div class="spinner"></div></div>';
  try {
    await item.view.render(view);
  } catch (err) {
    view.innerHTML = \`<div class="card"><h2>\u062E\u0637\u0627</h2><p class="muted">\${escapeHtml(err.message)}</p></div>\`;
  }
}

export function reloadSettingsCache() {
  return api('/api/settings').then((res) => {
    state.settings = res.settings;
    state.endpoint = res.endpoint;
  });
}

export { h, api, state, toast };
`,"/assets/backup.js":`/* =====================================================================
   Backup / restore view
   ===================================================================== */

import { api, state, qs, escapeHtml, toast, confirmDialog, setBusy, fmtDate, fmtBytes } from './core.js';

export async function render(view) {
  const { overview } = await api('/api/stats/overview');

  view.innerHTML = \`
    <div class="topbar">
      <div class="topbar-title">
        <h1>\u067E\u0634\u062A\u06CC\u0628\u0627\u0646\u200C\u06AF\u06CC\u0631\u06CC</h1>
        <span class="sub">\u062E\u0631\u0648\u062C\u06CC \u0648 \u0628\u0627\u0632\u06CC\u0627\u0628\u06CC \u06A9\u0627\u0631\u0628\u0631\u0627\u0646 \u0648 \u062A\u0646\u0638\u06CC\u0645\u0627\u062A</span>
      </div>
    </div>

    <div class="grid cols-2">
      <div class="card">
        <div class="card-head"><h2>\u{1F4E5} \u062F\u0631\u06CC\u0627\u0641\u062A \u067E\u0634\u062A\u06CC\u0628\u0627\u0646</h2></div>
        <p class="muted tiny">
          \u06CC\u06A9 \u0641\u0627\u06CC\u0644 JSON \u0634\u0627\u0645\u0644 \u062A\u0645\u0627\u0645 \u06A9\u0627\u0631\u0628\u0631\u0627\u0646 \u0648 \u062A\u0646\u0638\u06CC\u0645\u0627\u062A (\u0628\u0647\u200C\u062C\u0632 \u06A9\u0644\u06CC\u062F \u0627\u0645\u0646\u06CC\u062A\u06CC \u0646\u0634\u0633\u062A) \u062F\u0627\u0646\u0644\u0648\u062F \u0645\u06CC\u200C\u0634\u0648\u062F.
        </p>
        <dl class="kv">
          <dt>\u062A\u0639\u062F\u0627\u062F \u06A9\u0627\u0631\u0628\u0631\u0627\u0646</dt><dd>\${overview.total_users}</dd>
          <dt>\u062D\u062C\u0645 \u06A9\u0644 \u0645\u0635\u0631\u0641</dt><dd>\${fmtBytes(overview.total_used)}</dd>
          <dt>\u062A\u0627\u0631\u06CC\u062E</dt><dd>\${fmtDate(Math.floor(Date.now() / 1000))}</dd>
        </dl>
        <a class="btn primary" style="margin-top:12px" href="/api/backup" download>\u062F\u0627\u0646\u0644\u0648\u062F \u067E\u0634\u062A\u06CC\u0628\u0627\u0646</a>
      </div>

      <div class="card">
        <div class="card-head"><h2>\u{1F4E4} \u0628\u0627\u0632\u06CC\u0627\u0628\u06CC \u0627\u0632 \u0641\u0627\u06CC\u0644</h2></div>
        <p class="muted tiny">
          \u0641\u0627\u06CC\u0644 \u067E\u0634\u062A\u06CC\u0628\u0627\u0646 \u0631\u0627 \u0627\u0646\u062A\u062E\u0627\u0628 \u06A9\u0646\u06CC\u062F. \u06A9\u0627\u0631\u0628\u0631\u0627\u0646 \u0628\u0627 UUID \u06CC\u06A9\u0633\u0627\u0646 \u0646\u0627\u062F\u06CC\u062F\u0647 \u06AF\u0631\u0641\u062A\u0647 \u0645\u06CC\u200C\u0634\u0648\u0646\u062F.
        </p>
        <label class="field"><span class="lbl">\u0641\u0627\u06CC\u0644 JSON</span>
          <input type="file" id="backup-file" accept="application/json,.json"></label>
        <label class="switch" style="margin-bottom:12px">
          <input type="checkbox" id="wipe-first"><span class="tiny">\u062D\u0630\u0641 \u06A9\u0627\u0631\u0628\u0631\u0627\u0646 \u0641\u0639\u0644\u06CC \u0642\u0628\u0644 \u0627\u0632 \u0628\u0627\u0632\u06CC\u0627\u0628\u06CC</span></label>
        <button class="btn primary" id="restore-btn">\u0628\u0627\u0632\u06CC\u0627\u0628\u06CC</button>
      </div>
    </div>

    <div class="card">
      <div class="card-head"><h2>\u{1F5C2} \u0631\u0627\u0647\u0646\u0645\u0627\u06CC \u0645\u0647\u0627\u062C\u0631\u062A</h2></div>
      <ul class="help-list tiny">
        <li>\u067E\u0634\u062A\u06CC\u0628\u0627\u0646 \u0634\u0627\u0645\u0644 UUID\u060C \u0631\u0645\u0632 Trojan\u060C \u0631\u0645\u0632 Shadowsocks \u0648 \u0644\u06CC\u0646\u06A9 \u0627\u0634\u062A\u0631\u0627\u06A9 \u0647\u0631 \u06A9\u0627\u0631\u0628\u0631 \u0627\u0633\u062A\u061B \u0622\u0646 \u0631\u0627 \u0645\u062D\u0631\u0645\u0627\u0646\u0647 \u0646\u06AF\u0647 \u062F\u0627\u0631\u06CC\u062F.</li>
        <li>\u0628\u0631\u0627\u06CC \u0627\u0646\u062A\u0642\u0627\u0644 \u0628\u0647 Worker \u062F\u06CC\u06AF\u0631: \u0627\u0628\u062A\u062F\u0627 \u067E\u0634\u062A\u06CC\u0628\u0627\u0646 \u0628\u06AF\u06CC\u0631\u06CC\u062F\u060C \u0633\u067E\u0633 \u0631\u0648\u06CC \u0646\u0635\u0628 \u062C\u062F\u06CC\u062F \u0641\u0627\u06CC\u0644 \u0631\u0627 \u0628\u0627\u0632\u06CC\u0627\u0628\u06CC \u06A9\u0646\u06CC\u062F.</li>
        <li>\u062A\u0646\u0638\u06CC\u0645\u0627\u062A \u062F\u0627\u0645\u0646\u0647 \u062F\u0631 \u0641\u0627\u06CC\u0644 \u067E\u0634\u062A\u06CC\u0628\u0627\u0646 \u0647\u0633\u062A\u061B \u0627\u06AF\u0631 \u062F\u0627\u0645\u0646\u0647 \u0639\u0648\u0636 \u0634\u062F\u0647 \u0628\u0627\u0634\u062F \u0622\u0646 \u0631\u0627 \u062F\u0631 \u062A\u0646\u0638\u06CC\u0645\u0627\u062A \u0627\u0635\u0644\u0627\u062D \u06A9\u0646\u06CC\u062F.</li>
      </ul>
    </div>
  \`;

  qs('#restore-btn', view).addEventListener('click', async (e) => {
    const fileInput = qs('#backup-file', view);
    const wipe = qs('#wipe-first', view).checked;
    const file = fileInput.files?.[0];
    if (!file) return toast('\u0641\u0627\u06CC\u0644\u06CC \u0627\u0646\u062A\u062E\u0627\u0628 \u0646\u0634\u062F\u0647', 'error');
    if (wipe && !(await confirmDialog('\u062A\u0645\u0627\u0645 \u06A9\u0627\u0631\u0628\u0631\u0627\u0646 \u0641\u0639\u0644\u06CC \u062D\u0630\u0641 \u0648 \u0641\u0627\u06CC\u0644 \u062C\u0627\u06CC\u06AF\u0632\u06CC\u0646 \u0634\u0648\u062F\u061F'))) return;

    const btn = e.currentTarget;
    setBusy(btn, true, '\u062F\u0631 \u062D\u0627\u0644 \u0628\u0627\u0632\u06CC\u0627\u0628\u06CC\u2026');
    try {
      const text = await file.text();
      const backup = JSON.parse(text);
      const res = await api('/api/backup/restore', { method: 'POST', body: { backup, wipe } });
      toast(\`\${res.created} \u06A9\u0627\u0631\u0628\u0631 \u0628\u0627\u0632\u06CC\u0627\u0628\u06CC \u0634\u062F\`, 'success');
    } catch (err) {
      toast(err.message, 'error');
    } finally {
      setBusy(btn, false);
    }
  });
}
`,"/assets/core.js":`/* =====================================================================
   Core helpers shared by every panel view: API client, formatting,
   modals, toasts and small DOM utilities.
   ===================================================================== */

export const state = {
  admin: null,
  settings: null,
  schema: null,
  endpoint: null,
  system: null,
};

/* ----------------------------- API client ----------------------------- */

export async function api(path, { method = 'GET', body, raw = false } = {}) {
  const opts = {
    method,
    credentials: 'same-origin',
    headers: { accept: 'application/json' },
  };
  if (body !== undefined) {
    opts.headers['content-type'] = 'application/json';
    opts.body = JSON.stringify(body);
  }
  const res = await fetch(path, opts);
  if (raw) return res;
  let data = null;
  const text = await res.text();
  try {
    data = text ? JSON.parse(text) : {};
  } catch {
    data = { ok: false, error: text.slice(0, 200) };
  }
  if (!res.ok || data.ok === false) {
    if (res.status === 401) {
      window.dispatchEvent(new CustomEvent('auth:expired'));
    }
    const message = data.error || \`HTTP \${res.status}\`;
    const err = new Error(message);
    err.status = res.status;
    err.data = data;
    throw err;
  }
  return data;
}

/* ----------------------------- formatting ----------------------------- */

export function fmtBytes(bytes, digits = 1) {
  const n = Number(bytes) || 0;
  if (n <= 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB', 'TB', 'PB'];
  const i = Math.min(units.length - 1, Math.floor(Math.log(n) / Math.log(1024)));
  const value = n / 1024 ** i;
  return \`\${i === 0 ? value.toFixed(0) : value.toFixed(digits)} \${units[i]}\`;
}

export function fmtNumber(n) {
  return new Intl.NumberFormat('fa-IR').format(Number(n) || 0);
}

const PERSIAN_FMT = (() => {
  try {
    return new Intl.DateTimeFormat('fa-IR-u-ca-persian', { dateStyle: 'short' });
  } catch {
    return null;
  }
})();

export function fmtDate(unixSeconds, { withTime = true } = {}) {
  const sec = Number(unixSeconds) || 0;
  if (!sec) return '\u2014';
  const date = new Date(sec * 1000);
  let datePart;
  try {
    datePart = PERSIAN_FMT ? PERSIAN_FMT.format(date) : date.toLocaleDateString('fa-IR');
  } catch {
    datePart = date.toISOString().slice(0, 10);
  }
  if (!withTime) return datePart;
  const time = date.toLocaleTimeString('fa-IR', { hour: '2-digit', minute: '2-digit' });
  return \`\${datePart} \${time}\`;
}

export function fmtRelative(unixSeconds) {
  const sec = Number(unixSeconds) || 0;
  if (!sec) return '\u2014';
  const diff = Math.floor(Date.now() / 1000) - sec;
  if (diff < 0) {
    const ahead = -diff;
    if (ahead < 3600) return \`\${Math.round(ahead / 60)} \u062F\u0642\u06CC\u0642\u0647 \u0628\u0639\u062F\`;
    if (ahead < 86400) return \`\${Math.round(ahead / 3600)} \u0633\u0627\u0639\u062A \u0628\u0639\u062F\`;
    return \`\${Math.round(ahead / 86400)} \u0631\u0648\u0632 \u0628\u0639\u062F\`;
  }
  if (diff < 60) return '\u0647\u0645\u06CC\u0646 \u062D\u0627\u0644\u0627';
  if (diff < 3600) return \`\${Math.round(diff / 60)} \u062F\u0642\u06CC\u0642\u0647 \u067E\u06CC\u0634\`;
  if (diff < 86400) return \`\${Math.round(diff / 3600)} \u0633\u0627\u0639\u062A \u067E\u06CC\u0634\`;
  if (diff < 2592000) return \`\${Math.round(diff / 86400)} \u0631\u0648\u0632 \u067E\u06CC\u0634\`;
  return fmtDate(sec, { withTime: false });
}

export function fmtDuration(seconds) {
  const s = Number(seconds) || 0;
  if (!s) return '\u2014';
  if (s < 60) return \`\${s} \u062B\u0627\u0646\u06CC\u0647\`;
  if (s < 3600) return \`\${Math.round(s / 60)} \u062F\u0642\u06CC\u0642\u0647\`;
  if (s < 86400) return \`\${Math.floor(s / 3600)} \u0633\u0627\u0639\u062A\`;
  return \`\${Math.floor(s / 86400)} \u0631\u0648\u0632\`;
}

/** \`<input type="datetime-local">\` value for a unix timestamp. */
export function toDatetimeLocal(unixSeconds) {
  const sec = Number(unixSeconds) || 0;
  if (!sec) return '';
  const d = new Date(sec * 1000 - new Date(sec * 1000).getTimezoneOffset() * 60000);
  return d.toISOString().slice(0, 16);
}

export function fromDatetimeLocal(value) {
  if (!value) return null;
  const ts = Date.parse(value);
  return Number.isFinite(ts) ? Math.floor(ts / 1000) : null;
}

export function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/* ------------------------------- DOM ---------------------------------- */

export function qs(sel, root = document) {
  return root.querySelector(sel);
}

export function qsa(sel, root = document) {
  return Array.from(root.querySelectorAll(sel));
}

export function h(html) {
  const tpl = document.createElement('template');
  tpl.innerHTML = html.trim();
  return tpl.content.firstElementChild;
}

export function on(root, selector, event, handler) {
  root.addEventListener(event, (e) => {
    const target = e.target.closest(selector);
    if (target && root.contains(target)) handler(e, target);
  });
}

/* ------------------------------ toasts -------------------------------- */

function toastHost() {
  let host = qs('.toasts');
  if (!host) {
    host = document.createElement('div');
    host.className = 'toasts';
    document.body.appendChild(host);
  }
  return host;
}

export function toast(message, type = 'info', timeout = 3200) {
  const node = document.createElement('div');
  node.className = \`toast \${type}\`;
  node.textContent = message;
  toastHost().appendChild(node);
  setTimeout(() => {
    node.style.opacity = '0';
    node.style.transform = 'translateY(6px)';
    node.style.transition = 'all .25s ease';
    setTimeout(() => node.remove(), 260);
  }, timeout);
}

/* ------------------------------ modals -------------------------------- */

export function modal({ title = '', body = '', footer = '', wide = false, onClose = null }) {
  const overlay = h(\`
    <div class="overlay">
      <div class="modal \${wide ? 'wide' : ''}" role="dialog" aria-modal="true">
        <div class="modal-head">
          <h3>\${escapeHtml(title)}</h3>
          <button class="btn icon ghost" data-close aria-label="\u0628\u0633\u062A\u0646">\u2715</button>
        </div>
        <div class="modal-body"></div>
        <div class="modal-foot">\${footer}</div>
      </div>
    </div>
  \`);
  const bodyEl = qs('.modal-body', overlay);
  if (typeof body === 'string') bodyEl.innerHTML = body;
  else bodyEl.appendChild(body);

  const close = () => {
    overlay.remove();
    document.removeEventListener('keydown', onKey);
    if (onClose) onClose();
  };
  const onKey = (e) => {
    if (e.key === 'Escape') close();
  };
  document.addEventListener('keydown', onKey);
  overlay.addEventListener('click', (e) => {
    if (e.target === overlay || e.target.hasAttribute('data-close')) close();
  });
  document.body.appendChild(overlay);
  return { overlay, body: bodyEl, close };
}

export function confirmDialog(message, { danger = true, okText = '\u062A\u0627\u06CC\u06CC\u062F', title = '\u062A\u0627\u06CC\u06CC\u062F \u0639\u0645\u0644\u06CC\u0627\u062A' } = {}) {
  return new Promise((resolve) => {
    const m = modal({
      title,
      body: \`<p>\${escapeHtml(message)}</p>\`,
      footer: \`<button class="btn ghost" data-close>\u0627\u0646\u0635\u0631\u0627\u0641</button>
        <button class="btn \${danger ? 'danger' : 'primary'}" data-ok>\${escapeHtml(okText)}</button>\`,
      onClose: () => resolve(false),
    });
    qs('[data-ok]', m.overlay).addEventListener('click', () => {
      resolve(true);
      m.close();
    });
  });
}

/* --------------------------- clipboard -------------------------------- */

export async function copy(text, label = '\u06A9\u067E\u06CC \u0634\u062F') {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
    } else {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      ta.remove();
    }
    toast(label, 'success', 1800);
    return true;
  } catch {
    toast('\u06A9\u067E\u06CC \u0646\u0634\u062F\u060C \u062F\u0633\u062A\u06CC \u0627\u0646\u062A\u062E\u0627\u0628 \u06A9\u0646\u06CC\u062F', 'error');
    return false;
  }
}

/* ---------------------------- components ------------------------------ */

export function statusBadge(status, online = false) {
  const map = {
    active: ['\u0641\u0639\u0627\u0644', 'active'],
    disabled: ['\u063A\u06CC\u0631\u0641\u0639\u0627\u0644', 'disabled'],
    expired: ['\u0645\u0646\u0642\u0636\u06CC', 'expired'],
    depleted: ['\u062D\u062C\u0645 \u062A\u0645\u0627\u0645', 'depleted'],
  };
  const [label, cls] = map[status] || ['\u0646\u0627\u0645\u0634\u062E\u0635', 'disabled'];
  const onlineTag = online ? '<span class="badge online">\u0622\u0646\u0644\u0627\u06CC\u0646</span> ' : '';
  return \`\${onlineTag}<span class="badge \${cls}">\${label}</span>\`;
}

export function usageBar(used, quota) {
  const total = Number(quota) || 0;
  const value = Number(used) || 0;
  if (!total) {
    return \`<span class="tiny muted">\${fmtBytes(value)} / \u221E</span>\`;
  }
  const percent = Math.min(100, Math.round((value / total) * 100));
  return \`
    <div style="min-width:130px">
      <div class="tiny" style="direction:ltr;text-align:right">\${fmtBytes(value)} / \${fmtBytes(total)}</div>
      <div class="bar \${percent > 85 ? 'warn' : ''}"><i style="width:\${percent}%"></i></div>
    </div>\`;
}

export function copyField(id, value, { mono = true } = {}) {
  return \`
    <div class="copy-field">
      <input id="\${id}" readonly value="\${escapeHtml(value)}" \${mono ? 'class="mono"' : ''}>
      <button class="btn sm" data-copy="\${id}">\u06A9\u067E\u06CC</button>
    </div>\`;
}

export function bindCopyButtons(root) {
  on(root, '[data-copy]', 'click', (e, btn) => {
    const input = root.querySelector(\`#\${btn.dataset.copy}\`) || document.getElementById(btn.dataset.copy);
    if (input) copy(input.value || input.textContent);
  });
  on(root, '[data-copy-value]', 'click', (e, btn) => {
    copy(btn.dataset.copyValue, btn.dataset.copyLabel || '\u06A9\u067E\u06CC \u0634\u062F');
  });
}

export function chart(series, { labels = true } = {}) {
  const items = Array.isArray(series) ? series : [];
  if (!items.length) return '<div class="empty tiny">\u062F\u0627\u062F\u0647\u200C\u0627\u06CC \u0628\u0631\u0627\u06CC \u0646\u0645\u0627\u06CC\u0634 \u0646\u06CC\u0633\u062A</div>';
  const max = Math.max(...items.map((i) => Number(i.total) || 0), 1);
  return \`
    <div class="chart">
      \${items
        .map((item) => {
          const value = Number(item.total) || 0;
          const height = Math.max(3, Math.round((value / max) * 100));
          const day = item.day ? item.day.slice(5) : '';
          return \`<div class="bar-col" title="\${escapeHtml(item.day || '')} \u2014 \${fmtBytes(value)}">
            <i style="height:\${height}%"></i>
            \${labels ? \`<span>\${escapeHtml(day)}</span>\` : ''}
          </div>\`;
        })
        .join('')}
    </div>\`;
}

export function emptyState(icon, title, subtitle = '') {
  return \`<div class="empty"><div class="big">\${icon}</div><div>\${escapeHtml(title)}</div>
    \${subtitle ? \`<div class="tiny muted">\${escapeHtml(subtitle)}</div>\` : ''}</div>\`;
}

export function setBusy(button, busy, text = '\u0635\u0628\u0631 \u06A9\u0646\u06CC\u062F\u2026') {
  if (!button) return;
  if (busy) {
    button.dataset.original = button.innerHTML;
    button.disabled = true;
    button.innerHTML = \`<span class="spinner" style="width:14px;height:14px;border-width:2px"></span> \${text}\`;
  } else {
    button.disabled = false;
    if (button.dataset.original) button.innerHTML = button.dataset.original;
  }
}

export function debounce(fn, delay = 320) {
  let timer = null;
  return (...args) => {
    clearTimeout(timer);
    timer = setTimeout(() => fn(...args), delay);
  };
}

export function applyTheme(theme) {
  document.documentElement.dataset.theme = theme === 'light' ? 'light' : 'dark';
  try {
    localStorage.setItem('cfvp_theme', theme);
  } catch {
    /* ignore */
  }
}

export function currentTheme() {
  try {
    return localStorage.getItem('cfvp_theme') || 'dark';
  } catch {
    return 'dark';
  }
}

export function initThemeToggle() {
  const btn = document.getElementById('theme-toggle');
  if (!btn) return;
  btn.addEventListener('click', () => {
    const next = document.documentElement.dataset.theme === 'light' ? 'dark' : 'light';
    applyTheme(next);
    btn.textContent = next === 'light' ? '\u2600\uFE0F' : '\u{1F319}';
  });
  applyTheme(currentTheme());
  btn.textContent = document.documentElement.dataset.theme === 'light' ? '\u2600\uFE0F' : '\u{1F319}';
}
`,"/assets/dashboard.js":`/* =====================================================================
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
    .map((p) => \`<span class="badge proto">\${escapeHtml(p.proto)} \xB7 \${fmtNumber(p.count)}</span>\`)
    .join(' ');

  view.innerHTML = \`
    <div class="topbar">
      <div class="topbar-title">
        <h1>\u062F\u0627\u0634\u0628\u0648\u0631\u062F</h1>
        <span class="sub">\u0646\u0645\u0627\u06CC \u06A9\u0644\u06CC \u0648\u0636\u0639\u06CC\u062A \u0633\u0631\u0648\u0631 \u0648 \u06A9\u0627\u0631\u0628\u0631\u0627\u0646</span>
      </div>
      <div class="topbar-actions">
        <button class="btn" id="refresh">\u21BB \u0628\u0631\u0648\u0632\u0631\u0633\u0627\u0646\u06CC</button>
        <button class="btn primary" id="quick-user">+ \u06A9\u0627\u0631\u0628\u0631 \u062C\u062F\u06CC\u062F</button>
      </div>
    </div>

    <div class="grid cols-4">
      <div class="card stat">
        <div class="stat-label">\u{1F465} \u06A9\u0627\u0631\u0628\u0631\u0627\u0646</div>
        <div class="stat-value">\${fmtNumber(overview.total_users)}</div>
        <div class="stat-hint">\${fmtNumber(overview.enabled_users)} \u0641\u0639\u0627\u0644 \xB7 \${fmtNumber(overview.expired_users)} \u0645\u0646\u0642\u0636\u06CC</div>
      </div>
      <div class="card stat">
        <div class="stat-label">\u{1F7E2} \u0622\u0646\u0644\u0627\u06CC\u0646 (\u06F5 \u062F\u0642\u06CC\u0642\u0647 \u0627\u062E\u06CC\u0631)</div>
        <div class="stat-value">\${fmtNumber(overview.online_users)}</div>
        <div class="stat-hint">\${fmtNumber(overview.today_conns)} \u0627\u062A\u0635\u0627\u0644 \u0627\u0645\u0631\u0648\u0632</div>
      </div>
      <div class="card stat">
        <div class="stat-label">\u{1F4F6} \u0645\u0635\u0631\u0641 \u0627\u0645\u0631\u0648\u0632</div>
        <div class="stat-value">\${fmtBytes(today)}</div>
        <div class="stat-hint">\u2191 \${fmtBytes(overview.today_up)} \xB7 \u2193 \${fmtBytes(overview.today_down)}</div>
      </div>
      <div class="card stat">
        <div class="stat-label">\u{1F5C4} \u0645\u0635\u0631\u0641 \u06A9\u0644</div>
        <div class="stat-value">\${fmtBytes(overview.total_used)}</div>
        <div class="stat-hint">\u2191 \${fmtBytes(overview.total_up)} \xB7 \u2193 \${fmtBytes(overview.total_down)}</div>
      </div>
    </div>

    <div class="split" style="margin-top:16px">
      <div class="card">
        <div class="card-head">
          <h2>\u062A\u0631\u0627\u0641\u06CC\u06A9 \u06F1\u06F4 \u0631\u0648\u0632 \u06AF\u0630\u0634\u062A\u0647</h2>
          <span class="tiny muted">\u0645\u062C\u0645\u0648\u0639 \u0622\u067E\u0644\u0648\u062F \u0648 \u062F\u0627\u0646\u0644\u0648\u062F</span>
        </div>
        \${chart(overview.series || [])}
      </div>

      <div class="card">
        <div class="card-head"><h2>\u0633\u0631\u0648\u0631</h2></div>
        <dl class="kv">
          <dt>\u062F\u0627\u0645\u0646\u0647</dt><dd class="mono">\${escapeHtml(endpoint.host)}</dd>
          <dt>\u067E\u0648\u0631\u062A</dt><dd class="mono">\${endpoint.port}</dd>
          <dt>\u0645\u0633\u06CC\u0631 WS</dt><dd class="mono">\${escapeHtml(endpoint.path)}</dd>
          <dt>\u067E\u0631\u0648\u062A\u06A9\u0644\u200C\u0647\u0627</dt><dd>\${escapeHtml((state.settings?.protocols || '').split(',').join(' \xB7 '))}</dd>
          <dt>SNI</dt><dd class="mono">\${escapeHtml(endpoint.sni)}</dd>
        </dl>
        <div class="row" style="margin-top:12px">
          <button class="btn sm" data-copy-value="\${escapeHtml(endpoint.ws_path_full)}">\u06A9\u067E\u06CC \u0622\u062F\u0631\u0633 WS</button>
          <button class="btn sm" data-copy-value="\${escapeHtml(endpoint.origin)}">\u06A9\u067E\u06CC \u062F\u0627\u0645\u0646\u0647</button>
        </div>
      </div>
    </div>

    <div class="grid cols-2" style="margin-top:16px">
      <div class="card">
        <div class="card-head">
          <h2>\u067E\u0631\u0645\u0635\u0631\u0641\u200C\u062A\u0631\u06CC\u0646 \u06A9\u0627\u0631\u0628\u0631\u0627\u0646</h2>
          <a class="tiny" href="#/users">\u0647\u0645\u0647 \u06A9\u0627\u0631\u0628\u0631\u0627\u0646 \u2190</a>
        </div>
        \${
          (overview.top_users || []).length
            ? \`<div class="table-wrap"><table style="min-width:0">
                <tbody>
                  \${overview.top_users
                    .map(
                      (u) => \`<tr>
                        <td><a href="#/users" data-user="\${u.id}">\${escapeHtml(u.name)}</a></td>
                        <td>\${usageBar(u.used_bytes, u.quota_bytes)}</td>
                        <td class="tiny muted">\${fmtRelative(u.last_seen_at)}</td>
                      </tr>\`,
                    )
                    .join('')}
                </tbody></table></div>\`
            : emptyState('\u{1F4C9}', '\u0647\u0646\u0648\u0632 \u0645\u0635\u0631\u0641\u06CC \u062B\u0628\u062A \u0646\u0634\u062F\u0647')
        }
      </div>

      <div class="card">
        <div class="card-head"><h2>\u0648\u0636\u0639\u06CC\u062A \u0633\u06CC\u0633\u062A\u0645</h2></div>
        <dl class="kv">
          <dt>\u0646\u0633\u062E\u0647</dt><dd class="mono">\${escapeHtml(state.system?.version || '1.0.0')}</dd>
          <dt>\u062F\u06CC\u062A\u0627\u0633\u0646\u062A\u0631</dt><dd class="mono">\${escapeHtml(state.system?.runtime?.colo || '\u2014')}</dd>
          <dt>\u06A9\u0634\u0648\u0631</dt><dd>\${escapeHtml(state.system?.runtime?.country || '\u2014')}</dd>
          <dt>\u067E\u0631\u0648\u062A\u06A9\u0644\u200C\u0647\u0627</dt><dd>\${protocols || '\u2014'}</dd>
          <dt>\u06A9\u0627\u0631\u0628\u0631\u0627\u0646 \u0622\u0646\u0644\u0627\u06CC\u0646</dt><dd>\${fmtNumber(overview.online_users)} \u0627\u0632 \${fmtNumber(overview.total_users)}</dd>
        </dl>
        <p class="tiny muted" style="margin-top:10px">
          \u0627\u06CC\u0646 \u0633\u0631\u0648\u0631 \u062A\u0631\u0627\u0641\u06CC\u06A9 \u0631\u0627 \u0627\u0632 \u0637\u0631\u06CC\u0642 Cloudflare Workers \u0639\u0628\u0648\u0631 \u0645\u06CC\u200C\u062F\u0647\u062F\u061B \u067E\u0631\u0648\u062A\u06A9\u0644\u200C\u0647\u0627\u06CC UDP (\u0645\u062B\u0644 WireGuard) \u0631\u0648\u06CC Workers \u067E\u0634\u062A\u06CC\u0628\u0627\u0646\u06CC \u0646\u0645\u06CC\u200C\u0634\u0648\u0646\u062F.
        </p>
      </div>
    </div>
  \`;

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
`,"/assets/help.js":`/* =====================================================================
   Help / documentation view
   ===================================================================== */

import { state, escapeHtml, copy, api } from './core.js';

export async function render(view) {
  const endpoint = state.endpoint || {};
  const system = state.system || (await api('/api/system'));

  view.innerHTML = \`
    <div class="topbar">
      <div class="topbar-title">
        <h1>\u0631\u0627\u0647\u0646\u0645\u0627</h1>
        <span class="sub">\u0627\u062A\u0635\u0627\u0644\u060C \u06A9\u0644\u0627\u06CC\u0646\u062A\u200C\u0647\u0627\u060C API \u0648 \u0645\u062D\u062F\u0648\u062F\u06CC\u062A\u200C\u0647\u0627\u06CC \u0648\u0627\u0642\u0639\u06CC Cloudflare Workers</span>
      </div>
    </div>

    <div class="card">
      <div class="card-head"><h2>\u26A1 \u0627\u062A\u0635\u0627\u0644 \u0633\u0631\u06CC\u0639</h2></div>
      <ol class="help-list">
        <li>\u0627\u0632 \u0628\u062E\u0634 <a href="#/users">\u06A9\u0627\u0631\u0628\u0631\u0627\u0646</a> \u06CC\u06A9 \u06A9\u0627\u0631\u0628\u0631 \u0628\u0633\u0627\u0632\u06CC\u062F (\u06CC\u0627 \u06A9\u0627\u0631\u0628\u0631 \u0645\u0648\u062C\u0648\u062F \u0631\u0627 \u0628\u0627\u0632 \u06A9\u0646\u06CC\u062F).</li>
        <li>\u0631\u0648\u06CC \u{1F4CB} \u0628\u0632\u0646\u06CC\u062F \u0648 \u0644\u06CC\u0646\u06A9 VLESS \u06CC\u0627 Trojan \u0631\u0627 \u06A9\u067E\u06CC \u06A9\u0646\u06CC\u062F \u2014 \u06CC\u0627 \u06A9\u062F QR \u0631\u0627 \u0628\u0627 \u06A9\u0644\u0627\u06CC\u0646\u062A \u0645\u0648\u0628\u0627\u06CC\u0644 \u0627\u0633\u06A9\u0646 \u06A9\u0646\u06CC\u062F.</li>
        <li>\u062F\u0631 \u06A9\u0644\u0627\u06CC\u0646\u062A\u060C \u0644\u06CC\u0646\u06A9 \u0631\u0627 Import \u06A9\u0646\u06CC\u062F \u0648 \u0645\u062A\u0635\u0644 \u0634\u0648\u06CC\u062F\u061B \u0646\u06CC\u0627\u0632\u06CC \u0628\u0647 \u062A\u0646\u0638\u06CC\u0645 \u062F\u0633\u062A\u06CC \u0646\u06CC\u0633\u062A.</li>
        <li>\u0628\u0631\u0627\u06CC \u0686\u0646\u062F \u062F\u0633\u062A\u06AF\u0627\u0647\u060C \u0644\u06CC\u0646\u06A9 <b>Subscription</b> \u06A9\u0627\u0631\u0628\u0631 \u0631\u0627 \u062F\u0631 \u06A9\u0644\u0627\u06CC\u0646\u062A \u062B\u0628\u062A \u06A9\u0646\u06CC\u062F \u062A\u0627 \u06A9\u0627\u0646\u0641\u06CC\u06AF\u200C\u0647\u0627 \u062E\u0648\u062F\u06A9\u0627\u0631 \u0628\u0631\u0648\u0632\u0631\u0633\u0627\u0646\u06CC \u0634\u0648\u0646\u062F.</li>
        <li>\u0647\u0645\u06CC\u0646 \u0644\u06CC\u0646\u06A9\u200C\u0647\u0627 \u0628\u0631\u0627\u06CC \u062E\u0648\u062F \u06A9\u0627\u0631\u0628\u0631 \u0647\u0645 \u062F\u0631 \u0635\u0641\u062D\u0647 <code>/s/&lt;token&gt;</code> \u0642\u0627\u0628\u0644 \u0645\u0634\u0627\u0647\u062F\u0647 \u0627\u0633\u062A.</li>
      </ol>
      <dl class="kv" style="margin-top:10px">
        <dt>\u062F\u0627\u0645\u0646\u0647</dt><dd class="mono">\${escapeHtml(endpoint.host || '\u2014')}</dd>
        <dt>\u067E\u0648\u0631\u062A</dt><dd class="mono">\${endpoint.port || 443}</dd>
        <dt>\u0645\u0633\u06CC\u0631 WebSocket</dt><dd class="mono">\${escapeHtml(endpoint.path || '/ws')}</dd>
        <dt>SNI</dt><dd class="mono">\${escapeHtml(endpoint.sni || '')}</dd>
        <dt>\u0622\u062F\u0631\u0633 \u0627\u0634\u062A\u0631\u0627\u06A9</dt><dd class="mono">\${escapeHtml(endpoint.sub_base || '')}&lt;token&gt;</dd>
      </dl>
    </div>

    <div class="grid cols-2">
      <div class="card">
        <div class="card-head"><h2>\u{1F4F1} \u06A9\u0644\u0627\u06CC\u0646\u062A\u200C\u0647\u0627\u06CC \u067E\u06CC\u0634\u0646\u0647\u0627\u062F\u06CC</h2></div>
        <details class="acc" open><summary>\u0627\u0646\u062F\u0631\u0648\u06CC\u062F</summary>
          <ul class="help-list tiny">
            <li><b>v2rayNG</b> \u2014 \u0644\u06CC\u0646\u06A9 vless:// \u06CC\u0627 \u0644\u06CC\u0646\u06A9 \u0627\u0634\u062A\u0631\u0627\u06A9 \u0631\u0627 \u0627\u0636\u0627\u0641\u0647 \u06A9\u0646\u06CC\u062F.</li>
            <li><b>NekoBox / Hiddify</b> \u2014 \u067E\u0634\u062A\u06CC\u0628\u0627\u0646\u06CC \u06A9\u0627\u0645\u0644 \u0627\u0632 VLESS/Trojan/Shadowsocks \u0628\u0627 WS.</li>
          </ul>
        </details>
        <details class="acc"><summary>\u0648\u06CC\u0646\u062F\u0648\u0632 / \u0645\u06A9 / \u0644\u06CC\u0646\u0648\u06A9\u0633</summary>
          <ul class="help-list tiny">
            <li><b>v2rayN</b> (\u0648\u06CC\u0646\u062F\u0648\u0632) \u2014 \xABImport from clipboard\xBB \u06CC\u0627 Subscription.</li>
            <li><b>Clash Verge / mihomo</b> \u2014 \u0627\u0632 \u0644\u06CC\u0646\u06A9 <code>?target=clash</code> \u0627\u0633\u062A\u0641\u0627\u062F\u0647 \u06A9\u0646\u06CC\u062F.</li>
            <li><b>sing-box / Hiddify</b> \u2014 \u0627\u0632 \u0644\u06CC\u0646\u06A9 <code>?target=singbox</code> \u0627\u0633\u062A\u0641\u0627\u062F\u0647 \u06A9\u0646\u06CC\u062F.</li>
          </ul>
        </details>
        <details class="acc"><summary>iOS</summary>
          <ul class="help-list tiny">
            <li><b>Streisand</b> \u2014 \u0644\u06CC\u0646\u06A9 vless/trojan \u06CC\u0627 \u0644\u06CC\u0646\u06A9 \u0627\u0634\u062A\u0631\u0627\u06A9.</li>
            <li><b>Shadowrocket</b> \u2014 \u0644\u06CC\u0646\u06A9 Base64 \u0631\u0627 \u0648\u0627\u0631\u062F \u06A9\u0646\u06CC\u062F.</li>
          </ul>
        </details>
      </div>

      <div class="card">
        <div class="card-head"><h2>\u{1F9E9} \u067E\u0631\u0648\u062A\u06A9\u0644\u200C\u0647\u0627</h2></div>
        <table style="min-width:0">
          <tbody>
            <tr><td><span class="badge proto">VLESS</span></td><td class="tiny">WS + TLS\u060C \u0633\u0628\u06A9\u200C\u062A\u0631\u06CC\u0646 \u0648 \u0633\u0631\u06CC\u0639\u200C\u062A\u0631\u06CC\u0646 \u06AF\u0632\u06CC\u0646\u0647</td></tr>
            <tr><td><span class="badge proto">Trojan</span></td><td class="tiny">WS + TLS\u060C \u0633\u0627\u0632\u06AF\u0627\u0631\u06CC \u0628\u0627\u0644\u0627 \u0628\u0627 \u06A9\u0644\u0627\u06CC\u0646\u062A\u200C\u0647\u0627</td></tr>
            <tr><td><span class="badge proto">SS</span></td><td class="tiny">AEAD (AES-GCM) \u0631\u0648\u06CC WS \u2014 \u062F\u0631 Clash \u0648 sing-box</td></tr>
          </tbody>
        </table>
        <p class="tiny muted" style="margin-top:8px">
          \u0647\u0631 \u0633\u0647 \u067E\u0631\u0648\u062A\u06A9\u0644 \u0627\u0632 \u06CC\u06A9 \u062F\u0627\u0645\u0646\u0647 \u0648 \u0645\u0633\u06CC\u0631 \u0639\u0628\u0648\u0631 \u0645\u06CC\u200C\u06A9\u0646\u0646\u062F \u0648 \u062F\u0631 \u0633\u0645\u062A Worker \u062A\u0634\u062E\u06CC\u0635 \u062E\u0648\u062F\u06A9\u0627\u0631 \u0627\u0646\u062C\u0627\u0645 \u0645\u06CC\u200C\u0634\u0648\u062F.
        </p>
      </div>
    </div>

    <div class="card danger-zone">
      <div class="card-head"><h2>\u26A0\uFE0F \u0645\u062D\u062F\u0648\u062F\u06CC\u062A\u200C\u0647\u0627\u06CC \u0648\u0627\u0642\u0639\u06CC (\u0645\u0647\u0645)</h2></div>
      <ul class="help-list">
        <li><b>WireGuard\u060C OpenVPN \u0648 IKEv2 \u0631\u0648\u06CC Cloudflare Workers \u0645\u0645\u06A9\u0646 \u0646\u06CC\u0633\u062A</b>\u061B Workers \u0633\u0648\u06A9\u062A UDP \u0648\u0631\u0648\u062F\u06CC \u0646\u062F\u0627\u0631\u062F.
          \u0627\u06CC\u0646 \u067E\u0646\u0644 \u0628\u0647\u200C\u062C\u0627\u06CC \u0622\u0646 \u0627\u0632 VLESS/Trojan/Shadowsocks \u0631\u0648\u06CC WebSocket \u0627\u0633\u062A\u0641\u0627\u062F\u0647 \u0645\u06CC\u200C\u06A9\u0646\u062F \u06A9\u0647 \u0648\u0627\u0642\u0639\u0627\u064B \u06A9\u0627\u0631 \u0645\u06CC\u200C\u06A9\u0646\u062F.</li>
        <li><b>UDP \u0645\u0633\u062F\u0648\u062F \u0627\u0633\u062A</b>: \u0628\u0627\u0632\u06CC\u200C\u0647\u0627\u06CC \u0622\u0646\u0644\u0627\u06CC\u0646\u060C \u062A\u0645\u0627\u0633 \u0635\u0648\u062A\u06CC \u0648 DNS-over-UDP \u0627\u0632 \u0637\u0631\u06CC\u0642 \u0627\u06CC\u0646 \u062A\u0648\u0646\u0644 \u06A9\u0627\u0631 \u0646\u0645\u06CC\u200C\u06A9\u0646\u0646\u062F
          (\u0645\u0631\u0648\u0631 \u0648\u0628\u060C \u0627\u067E\u200C\u0647\u0627 \u0648 \u0627\u06A9\u062B\u0631 \u0633\u0631\u0648\u06CC\u0633\u200C\u0647\u0627 TCP \u0647\u0633\u062A\u0646\u062F).</li>
        <li>\u062F\u0631 \u067E\u0644\u0646 \u0631\u0627\u06CC\u06AF\u0627\u0646 Workers \u0631\u0648\u0632\u0627\u0646\u0647 <b>\u06F1\u06F0\u06F0\u066C\u06F0\u06F0\u06F0 \u062F\u0631\u062E\u0648\u0627\u0633\u062A</b> \u062F\u0627\u0631\u06CC\u062F\u061B \u0647\u0631 \u0627\u062A\u0635\u0627\u0644 WebSocket \u0637\u0648\u0644\u0627\u0646\u06CC \u06CC\u06A9 \u062F\u0631\u062E\u0648\u0627\u0633\u062A
          \u062D\u0633\u0627\u0628 \u0645\u06CC\u200C\u0634\u0648\u062F\u060C \u0627\u0645\u0627 \u062A\u0639\u062F\u0627\u062F \u06A9\u0627\u0631\u0628\u0631\u0627\u0646 \u0647\u0645\u0632\u0645\u0627\u0646 \u0628\u0627\u0644\u0627 \u0645\u06CC\u200C\u062A\u0648\u0627\u0646\u062F \u0628\u0647 \u0633\u0642\u0641 \u0628\u062E\u0648\u0631\u062F.</li>
        <li>\u067E\u0631\u0648\u06A9\u0633\u06CC \u06A9\u0631\u062F\u0646 \u062A\u0631\u0627\u0641\u06CC\u06A9 \u0628\u0647 \u0645\u0642\u0627\u0635\u062F \u062F\u0627\u062E\u0644\u06CC/\u062E\u0635\u0648\u0635\u06CC Cloudflare \u0645\u0633\u062F\u0648\u062F \u0627\u0633\u062A \u0648 \u0645\u06CC\u200C\u062A\u0648\u0627\u0646\u062F \u0645\u0646\u062C\u0631 \u0628\u0647 \u062A\u0639\u0644\u06CC\u0642 \u062D\u0633\u0627\u0628 \u0634\u0648\u062F\u061B
          \u0627\u06CC\u0646 \u067E\u0646\u0644 \u0628\u0647\u200C\u0635\u0648\u0631\u062A \u067E\u06CC\u0634\u200C\u0641\u0631\u0636 \u0622\u06CC\u200C\u067E\u06CC\u200C\u0647\u0627\u06CC \u062E\u0635\u0648\u0635\u06CC \u0648 \u067E\u0648\u0631\u062A\u200C\u0647\u0627\u06CC \u062D\u0633\u0627\u0633 \u0631\u0627 \u0645\u06CC\u200C\u0628\u0646\u062F\u062F.</li>
        <li>\u0627\u0633\u062A\u0641\u0627\u062F\u0647 \u0628\u0627\u06CC\u062F \u0645\u0637\u0627\u0628\u0642 <b>\u0642\u0648\u0627\u0646\u06CC\u0646 Cloudflare</b> \u0648 \u0642\u0648\u0627\u0646\u06CC\u0646 \u0645\u062D\u0644\u06CC \u0628\u0627\u0634\u062F\u061B \u0645\u0633\u0626\u0648\u0644\u06CC\u062A \u0627\u0633\u062A\u0641\u0627\u062F\u0647 \u0628\u0627 \u0634\u0645\u0627\u0633\u062A.</li>
        <li>\u062D\u062C\u0645 \u0645\u0635\u0631\u0641 \u0628\u0647\u200C\u0635\u0648\u0631\u062A \u062A\u0642\u0631\u06CC\u0628\u06CC \u0648 \u0647\u0631 \u0686\u0646\u062F \u062B\u0627\u0646\u06CC\u0647 \u06CC\u06A9\u200C\u0628\u0627\u0631 \u0630\u062E\u06CC\u0631\u0647 \u0645\u06CC\u200C\u0634\u0648\u062F (\u062F\u0642\u062A \u0622\u0646 \u0628\u0647 \u0628\u0627\u0632\u0647
          \xAB\u0630\u062E\u06CC\u0631\u0647 \u0645\u0635\u0631\u0641\xBB \u062F\u0631 \u062A\u0646\u0638\u06CC\u0645\u0627\u062A \u0628\u0633\u062A\u06AF\u06CC \u062F\u0627\u0631\u062F).</li>
      </ul>
    </div>

    <div class="card">
      <div class="card-head"><h2>\u{1F50C} API</h2>
        <span class="tiny muted">\u0647\u0645\u0647 \u0645\u0633\u06CC\u0631\u0647\u0627 JSON \u0647\u0633\u062A\u0646\u062F \u0648 \u0628\u0627 \u06A9\u0648\u06A9\u06CC \u06CC\u0627 <code>X-API-Token</code> \u06A9\u0627\u0631 \u0645\u06CC\u200C\u06A9\u0646\u0646\u062F</span></div>
      <pre class="mono tiny" style="background:rgba(0,0,0,.3);padding:12px;border-radius:10px;overflow:auto;direction:ltr;text-align:left">
# \u0648\u0631\u0648\u062F \u0648 \u06AF\u0631\u0641\u062A\u0646 \u06A9\u0648\u06A9\u06CC
curl -c cookies.txt -X POST https://\${escapeHtml(endpoint.host || 'your-domain')}/api/auth/login \\\\
  -H 'content-type: application/json' \\\\
  -d '{"username":"admin","password":"******"}'

# \u0633\u0627\u062E\u062A \u06A9\u0627\u0631\u0628\u0631
curl -b cookies.txt -X POST https://\${escapeHtml(endpoint.host || 'your-domain')}/api/users \\\\
  -H 'content-type: application/json' \\\\
  -d '{"name":"ali","quota_gb":50,"expire_days":30}'

# \u0644\u06CC\u0633\u062A \u06A9\u0627\u0631\u0628\u0631\u0627\u0646 / \u0622\u0645\u0627\u0631
curl -b cookies.txt https://\${escapeHtml(endpoint.host || 'your-domain')}/api/users?page=1&perPage=20
curl -b cookies.txt https://\${escapeHtml(endpoint.host || 'your-domain')}/api/stats/overview

# \u0644\u06CC\u0646\u06A9 \u0627\u0634\u062A\u0631\u0627\u06A9 \u06A9\u0627\u0631\u0628\u0631
curl https://\${escapeHtml(endpoint.host || 'your-domain')}/sub/&lt;token&gt;?target=clash</pre>
    </div>

    <div class="card">
      <div class="card-head"><h2>\u{1FA7A} \u0639\u06CC\u0628\u200C\u06CC\u0627\u0628\u06CC</h2></div>
      <details class="acc"><summary>\u06A9\u0644\u0627\u06CC\u0646\u062A \u0648\u0635\u0644 \u0646\u0645\u06CC\u200C\u0634\u0648\u062F</summary>
        <ul class="help-list tiny">
          <li>\u062F\u0631 \u0645\u0631\u0648\u0631\u06AF\u0631 <code>/health</code> \u0631\u0627 \u0628\u0627\u0632 \u06A9\u0646\u06CC\u062F\u061B \u0628\u0627\u06CC\u062F <code>{"ok":true}</code> \u0628\u0628\u06CC\u0646\u06CC\u062F.</li>
          <li>\u0645\u0637\u0645\u0626\u0646 \u0634\u0648\u06CC\u062F \u062F\u0627\u0645\u0646\u0647 \u062F\u0631 \u062A\u0646\u0638\u06CC\u0645\u0627\u062A \u0628\u0627 \u062F\u0627\u0645\u0646\u0647 \u0648\u0627\u0642\u0639\u06CC Worker \u06CC\u06A9\u06CC \u0627\u0633\u062A (\u0628\u0631\u0627\u06CC \u062F\u0627\u0645\u0646\u0647 \u0627\u062E\u062A\u0635\u0627\u0635\u06CC\u060C \u0622\u0646 \u0631\u0627 \u062F\u0631 \xAB\u0622\u062F\u0631\u0633 \u062F\u0627\u0645\u0646\u0647 \u0633\u0631\u0648\u0631\xBB \u0628\u0646\u0648\u06CC\u0633\u06CC\u062F).</li>
          <li>\u0645\u0633\u06CC\u0631 WebSocket \u0628\u0627\u06CC\u062F \u0628\u0627 <code>\${escapeHtml(endpoint.path || '/ws')}</code> \u06CC\u06A9\u0633\u0627\u0646 \u0628\u0627\u0634\u062F.</li>
          <li>\u062F\u0631 \u06A9\u0644\u0627\u06CC\u0646\u062A TLS \u0631\u0627 \u0631\u0648\u0634\u0646 \u0648 SNI \u0631\u0627 \u0628\u0631\u0627\u0628\u0631 \u062F\u0627\u0645\u0646\u0647 \u0628\u06AF\u0630\u0627\u0631\u06CC\u062F\u061B \u06AF\u0648\u0627\u0647\u06CC Cloudflare \u062E\u0648\u062F\u06A9\u0627\u0631 \u0627\u0633\u062A.</li>
        </ul>
      </details>
      <details class="acc"><summary>\u062E\u0637\u0627\u06CC \u06F4\u06F0\u06F3 / \u0642\u0637\u0639 \u0641\u0648\u0631\u06CC</summary>
        <ul class="help-list tiny">
          <li><code>account disabled</code> / <code>expired</code> / <code>traffic limit reached</code>: \u0648\u0636\u0639\u06CC\u062A \u06A9\u0627\u0631\u0628\u0631 \u062F\u0631 \u067E\u0646\u0644.</li>
          <li><code>private address</code>: \u0645\u0642\u0635\u062F \u062F\u0631 \u0644\u06CC\u0633\u062A \u0633\u06CC\u0627\u0647 \u0627\u0633\u062A (\u0645\u062B\u0644\u0627\u064B 127.0.0.1).</li>
          <li><code>destination not in allow list</code>: \u0644\u06CC\u0633\u062A \u0645\u0642\u0627\u0635\u062F \u0645\u062C\u0627\u0632 \u062F\u0631 \u062A\u0646\u0638\u06CC\u0645\u0627\u062A \u0645\u062D\u062F\u0648\u062F \u0634\u062F\u0647 \u0627\u0633\u062A.</li>
          <li><code>unknown account</code>: UUID/\u0631\u0645\u0632 \u0628\u0627 \u067E\u0646\u0644 \u0646\u0645\u06CC\u200C\u062E\u0648\u0627\u0646\u062F \u2014 \u06A9\u0627\u0646\u0641\u06CC\u06AF \u0631\u0627 \u062F\u0648\u0628\u0627\u0631\u0647 \u0627\u0632 \u067E\u0646\u0644 \u06A9\u067E\u06CC \u06A9\u0646\u06CC\u062F.</li>
        </ul>
      </details>
      <details class="acc"><summary>\u0627\u0637\u0644\u0627\u0639\u0627\u062A \u0646\u0633\u062E\u0647</summary>
        <dl class="kv tiny">
          <dt>\u0646\u0633\u062E\u0647 \u067E\u0646\u0644</dt><dd class="mono">\${escapeHtml(system.version || '1.0.0')}</dd>
          <dt>\u062F\u06CC\u062A\u0627\u0633\u0646\u062A\u0631</dt><dd class="mono">\${escapeHtml(system.runtime?.colo || '\u2014')}</dd>
          <dt>\u067E\u0634\u062A\u06CC\u0628\u0627\u0646\u06CC UDP</dt><dd>\${system.capabilities?.udp ? '\u0628\u0644\u0647' : '\u062E\u06CC\u0631'}</dd>
          <dt>WireGuard</dt><dd>\${system.capabilities?.wireguard ? '\u0628\u0644\u0647' : '\u062E\u06CC\u0631'}</dd>
        </dl>
      </details>
    </div>
  \`;
}
`,"/assets/logs.js":`/* =====================================================================
   Connection log view
   ===================================================================== */

import {
  api,
  qs,
  on,
  escapeHtml,
  fmtBytes,
  fmtDate,
  fmtDuration,
  fmtNumber,
  confirmDialog,
  toast,
  emptyState,
  debounce,
} from './core.js';

const state = { page: 1, proto: '', search: '', perPage: 25 };

export async function render(view) {
  view.innerHTML = \`
    <div class="topbar">
      <div class="topbar-title">
        <h1>\u0627\u062A\u0635\u0627\u0644\u200C\u0647\u0627</h1>
        <span class="sub">\u0633\u0648\u0627\u0628\u0642 \u0627\u062A\u0635\u0627\u0644 \u06A9\u0627\u0631\u0628\u0631\u0627\u0646\u060C \u0645\u0642\u0635\u062F \u0648 \u062D\u062C\u0645 \u0645\u0635\u0631\u0641\u06CC</span>
      </div>
      <div class="topbar-actions">
        <select id="proto-filter" style="width:140px">
          <option value="">\u0647\u0645\u0647 \u067E\u0631\u0648\u062A\u06A9\u0644\u200C\u0647\u0627</option>
          <option value="vless">VLESS</option>
          <option value="trojan">Trojan</option>
          <option value="ss">Shadowsocks</option>
        </select>
        <input id="log-search" placeholder="\u062C\u0633\u062A\u062C\u0648\u06CC \u0645\u0642\u0635\u062F \u06CC\u0627 IP" style="width:200px">
        <button class="btn danger" id="clear-logs">\u067E\u0627\u06A9 \u06A9\u0631\u062F\u0646 \u0644\u0627\u06AF\u200C\u0647\u0627</button>
      </div>
    </div>
    <div class="card"><div id="logs-body"></div><div class="pagination" id="logs-pagination"></div></div>
  \`;

  qs('#proto-filter', view).addEventListener('change', (e) => {
    state.proto = e.target.value;
    state.page = 1;
    load(view);
  });
  qs('#log-search', view).addEventListener(
    'input',
    debounce((e) => {
      state.search = e.target.value.trim();
      state.page = 1;
      load(view);
    }, 320),
  );
  qs('#clear-logs', view).addEventListener('click', async () => {
    if (!(await confirmDialog('\u062A\u0645\u0627\u0645 \u0633\u0648\u0627\u0628\u0642 \u0627\u062A\u0635\u0627\u0644 \u062D\u0630\u0641 \u0634\u0648\u0646\u062F\u061F'))) return;
    await api('/api/logs', { method: 'DELETE' });
    toast('\u0644\u0627\u06AF\u200C\u0647\u0627 \u067E\u0627\u06A9 \u0634\u062F', 'success');
    load(view);
  });

  await load(view);
}

async function load(view) {
  const body = qs('#logs-body', view);
  body.innerHTML = '<div class="loading"><div class="spinner"></div></div>';
  const params = new URLSearchParams({
    page: String(state.page),
    perPage: String(state.perPage),
    proto: state.proto,
    search: state.search,
  });
  const data = await api(\`/api/logs?\${params}\`);

  if (!data.logs.length) {
    body.innerHTML = emptyState('\u{1F50C}', '\u0627\u062A\u0635\u0627\u0644\u06CC \u062B\u0628\u062A \u0646\u0634\u062F\u0647', '\u0628\u0627 \u0627\u0648\u0644\u06CC\u0646 \u0627\u062A\u0635\u0627\u0644 \u06A9\u0627\u0631\u0628\u0631\u0627\u0646\u060C \u0633\u0648\u0627\u0628\u0642 \u0627\u06CC\u0646\u062C\u0627 \u0646\u0645\u0627\u06CC\u0634 \u062F\u0627\u062F\u0647 \u0645\u06CC\u200C\u0634\u0648\u062F');
    qs('#logs-pagination', view).innerHTML = '';
    return;
  }

  body.innerHTML = \`
    <div class="table-wrap">
      <table>
        <thead><tr>
          <th>\u0632\u0645\u0627\u0646</th><th>\u06A9\u0627\u0631\u0628\u0631</th><th>\u067E\u0631\u0648\u062A\u06A9\u0644</th><th>IP</th><th>\u0645\u0642\u0635\u062F</th>
          <th>\u0622\u067E\u0644\u0648\u062F</th><th>\u062F\u0627\u0646\u0644\u0648\u062F</th><th>\u0645\u062F\u062A</th><th>\u0648\u0636\u0639\u06CC\u062A</th>
        </tr></thead>
        <tbody>
          \${data.logs
            .map(
              (l) => \`<tr>
                <td class="tiny">\${fmtDate(l.started_at)}</td>
                <td>\${escapeHtml(l.username || '\u2014')}</td>
                <td><span class="badge proto">\${escapeHtml(l.proto || '')}</span></td>
                <td class="mono tiny">\${escapeHtml(l.ip || '')} \${l.country ? \`(\${escapeHtml(l.country)})\` : ''}</td>
                <td class="mono tiny">\${escapeHtml(l.host || '')}:\${l.port || ''}</td>
                <td class="tiny">\${fmtBytes(l.up_bytes)}</td>
                <td class="tiny">\${fmtBytes(l.down_bytes)}</td>
                <td class="tiny">\${fmtDuration(l.duration)}</td>
                <td class="tiny">\${statusLabel(l.status)}</td>
              </tr>\`,
            )
            .join('')}
        </tbody>
      </table>
    </div>\`;

  const box = qs('#logs-pagination', view);
  const pages = data.pages || 1;
  box.innerHTML =
    pages > 1
      ? \`<button class="btn sm" \${state.page <= 1 ? 'disabled' : ''} data-page="\${state.page - 1}">\u0642\u0628\u0644\u06CC</button>
         <span class="tiny muted">\u0635\u0641\u062D\u0647 \${fmtNumber(state.page)} \u0627\u0632 \${fmtNumber(pages)}</span>
         <button class="btn sm" \${state.page >= pages ? 'disabled' : ''} data-page="\${state.page + 1}">\u0628\u0639\u062F\u06CC</button>\`
      : \`<span class="tiny muted">\${fmtNumber(data.total)} \u0631\u06A9\u0648\u0631\u062F</span>\`;
  on(box, '[data-page]', 'click', (e, btn) => {
    state.page = Number(btn.dataset.page);
    load(view);
  });
}

function statusLabel(status) {
  const map = {
    ok: '<span class="badge active">\u0645\u0648\u0641\u0642</span>',
    open: '<span class="badge online">\u0628\u0627\u0632</span>',
    quota: '<span class="badge depleted">\u067E\u0627\u06CC\u0627\u0646 \u062D\u062C\u0645</span>',
    expired: '<span class="badge expired">\u0645\u0646\u0642\u0636\u06CC</span>',
    disabled: '<span class="badge disabled">\u063A\u06CC\u0631\u0641\u0639\u0627\u0644</span>',
    'ws-closed': '<span class="badge disabled">\u0628\u0633\u062A\u0647 \u0634\u062F</span>',
    rejected: '<span class="badge expired">\u0631\u062F \u0634\u062F</span>',
  };
  return map[status] || \`<span class="tiny muted">\${escapeHtml(status || '')}</span>\`;
}
`,"/assets/settings.js":`/* =====================================================================
   Settings view \u2014 rendered from the schema exposed by the Worker.
   ===================================================================== */

import {
  api,
  state,
  qs,
  qsa,
  escapeHtml,
  toast,
  modal,
  confirmDialog,
  setBusy,
  fmtBytes,
} from './core.js';

const GROUPS = [
  { id: 'server', title: '\u0627\u062A\u0635\u0627\u0644 \u0648 \u067E\u0631\u0648\u062A\u06A9\u0644\u200C\u0647\u0627', icon: '\u{1F6F0}', desc: '\u062F\u0627\u0645\u0646\u0647\u060C \u067E\u0648\u0631\u062A\u060C \u0645\u0633\u06CC\u0631 WebSocket \u0648 \u067E\u0631\u0648\u062A\u06A9\u0644\u200C\u0647\u0627\u06CC \u0641\u0639\u0627\u0644' },
  { id: 'defaults', title: '\u067E\u06CC\u0634\u200C\u0641\u0631\u0636 \u06A9\u0627\u0631\u0628\u0631\u0627\u0646 \u062C\u062F\u06CC\u062F', icon: '\u{1F464}', desc: '\u062D\u062C\u0645\u060C \u0627\u0639\u062A\u0628\u0627\u0631 \u0648 \u0645\u062D\u062F\u0648\u062F\u06CC\u062A \u0627\u062A\u0635\u0627\u0644' },
  { id: 'security', title: '\u0627\u0645\u0646\u06CC\u062A', icon: '\u{1F6E1}', desc: '\u0645\u062D\u062F\u0648\u062F\u0633\u0627\u0632\u06CC \u0645\u0642\u0627\u0635\u062F\u060C \u0648\u0631\u0648\u062F \u0648 \u0646\u0634\u0633\u062A' },
  { id: 'logging', title: '\u0645\u0635\u0631\u0641 \u0648 \u0644\u0627\u06AF', icon: '\u{1F4C8}', desc: '\u062B\u0628\u062A \u0627\u062A\u0635\u0627\u0644\u200C\u0647\u0627 \u0648 \u0630\u062E\u06CC\u0631\u0647\u200C\u0633\u0627\u0632\u06CC \u062D\u062C\u0645' },
  { id: 'sub', title: '\u0644\u06CC\u0646\u06A9 \u0627\u0634\u062A\u0631\u0627\u06A9', icon: '\u{1F517}', desc: '\u0641\u0631\u0645\u062A \u067E\u06CC\u0634\u200C\u0641\u0631\u0636 \u0648 \u062F\u0627\u0645\u0646\u0647 \u0627\u062E\u062A\u0635\u0627\u0635\u06CC' },
  { id: 'site', title: '\u0635\u0641\u062D\u0647 \u0639\u0645\u0648\u0645\u06CC', icon: '\u{1F310}', desc: '\u0635\u0641\u062D\u0647 \u0627\u0635\u0644\u06CC\u060C \u0622\u0645\u0627\u0631 \u0639\u0645\u0648\u0645\u06CC \u0648 \u062D\u0627\u0644\u062A \u062A\u0639\u0645\u06CC\u0631\u0627\u062A' },
  { id: 'ui', title: '\u0638\u0627\u0647\u0631 \u067E\u0646\u0644', icon: '\u{1F3A8}', desc: '\u0639\u0646\u0648\u0627\u0646 \u0648 \u0645\u0646\u0637\u0642\u0647 \u0632\u0645\u0627\u0646\u06CC' },
  { id: 'housekeeping', title: '\u0646\u06AF\u0647\u062F\u0627\u0631\u06CC', icon: '\u{1F9F9}', desc: '\u0631\u06CC\u0633\u062A \u0645\u0627\u0647\u0627\u0646\u0647 \u062D\u062C\u0645' },
];

const HINTS = {
  server_host: '\u062F\u0627\u0645\u0646\u0647\u200C\u0627\u06CC \u06A9\u0647 \u06A9\u0644\u0627\u06CC\u0646\u062A \u0628\u0647 \u0622\u0646 \u0648\u0635\u0644 \u0645\u06CC\u200C\u0634\u0648\u062F (\u0645\u062B\u0644\u0627\u064B vpn.example.com). \u062E\u0627\u0644\u06CC = \u062F\u0627\u0645\u0646\u0647 \u0641\u0639\u0644\u06CC Worker.',
  ws_path: '\u0645\u0633\u06CC\u0631 WebSocket. \u06A9\u0627\u0646\u0641\u06CC\u06AF\u200C\u0647\u0627 \u0628\u0647\u200C\u0635\u0648\u0631\u062A \u062E\u0648\u062F\u06A9\u0627\u0631 \u0633\u0627\u062E\u062A\u0647 \u0645\u06CC\u200C\u0634\u0648\u0646\u062F.',
  sni: '\u0627\u06AF\u0631 \u062E\u0627\u0644\u06CC \u0628\u0627\u0634\u062F \u0627\u0632 \u062F\u0627\u0645\u0646\u0647 \u0633\u0631\u0648\u0631 \u0627\u0633\u062A\u0641\u0627\u062F\u0647 \u0645\u06CC\u200C\u0634\u0648\u062F.',
  alpn: '\u0645\u0639\u0645\u0648\u0644\u0627\u064B h2,http/1.1 \u0645\u0646\u0627\u0633\u0628 \u0627\u0633\u062A.',
  early_data: '\u0645\u0642\u062F\u0627\u0631 \u06F0 \u0628\u0631\u0627\u06CC \u0628\u06CC\u0634\u062A\u0631 \u06A9\u0644\u0627\u06CC\u0646\u062A\u200C\u0647\u0627 \u067E\u0627\u06CC\u062F\u0627\u0631\u062A\u0631 \u0627\u0633\u062A\u061B \u062F\u0631 \u0635\u0648\u0631\u062A \u067E\u0634\u062A\u06CC\u0628\u0627\u0646\u06CC \u06A9\u0644\u0627\u06CC\u0646\u062A \u0645\u06CC\u200C\u062A\u0648\u0627\u0646\u06CC\u062F \u06F2\u06F0\u06F4\u06F8 \u0628\u06AF\u0630\u0627\u0631\u06CC\u062F.',
  protocols: '\u062A\u0631\u06A9\u06CC\u0628\u06CC \u0627\u0632 vless,trojan,ss \u2014 \u0628\u0627 \u06A9\u0627\u0645\u0627 \u062C\u062F\u0627 \u06A9\u0646\u06CC\u062F.',
  preferred_ips: '\u0647\u0631 \u062E\u0637 \u06CC\u06A9 IP \u06CC\u0627 \u062F\u0627\u0645\u0646\u0647 CDN. \u0641\u0642\u0637 \u0648\u0642\u062A\u06CC \u06AF\u0632\u06CC\u0646\u0647 \u0632\u06CC\u0631 \u0641\u0639\u0627\u0644 \u0628\u0627\u0634\u062F \u0627\u0633\u062A\u0641\u0627\u062F\u0647 \u0645\u06CC\u200C\u0634\u0648\u062F.',
  use_preferred_ip: '\u0622\u062F\u0631\u0633 \u0627\u062A\u0635\u0627\u0644 \u062F\u0631 \u06A9\u0627\u0646\u0641\u06CC\u06AF\u200C\u0647\u0627 \u0628\u0627 IP \u067E\u06CC\u0634\u0646\u0647\u0627\u062F\u06CC \u062C\u0627\u06CC\u06AF\u0632\u06CC\u0646 \u0645\u06CC\u200C\u0634\u0648\u062F (Host/SNI \u062A\u063A\u06CC\u06CC\u0631 \u0646\u0645\u06CC\u200C\u06A9\u0646\u062F).',
  remark_template: '\u0645\u062A\u063A\u06CC\u0631\u0647\u0627: {name} {proto} {host} {port} {id}',
  blocked_ports: '\u067E\u0648\u0631\u062A\u200C\u0647\u0627\u06CC\u06CC \u06A9\u0647 \u0647\u0631\u06AF\u0632 \u0628\u0627\u0632 \u0646\u0645\u06CC\u200C\u0634\u0648\u0646\u062F\u061B \u0628\u0627 \u06A9\u0627\u0645\u0627 \u062C\u062F\u0627 \u06A9\u0646\u06CC\u062F.',
  allowed_hosts: '\u0627\u06AF\u0631 \u067E\u0631 \u0634\u0648\u062F \u0641\u0642\u0637 \u0627\u06CC\u0646 \u062F\u0627\u0645\u0646\u0647\u200C\u0647\u0627 \u0645\u062C\u0627\u0632\u0646\u062F\u061B wildcard \u0645\u062B\u0644 *.example.com \u0647\u0645 \u067E\u0634\u062A\u06CC\u0628\u0627\u0646\u06CC \u0645\u06CC\u200C\u0634\u0648\u062F.',
  block_private_ips: '\u062C\u0644\u0648\u06AF\u06CC\u0631\u06CC \u0627\u0632 \u062F\u0633\u062A\u0631\u0633\u06CC \u0628\u0647 \u0634\u0628\u06A9\u0647 \u062F\u0627\u062E\u0644\u06CC Cloudflare (\u062A\u0648\u0635\u06CC\u0647 \u0645\u06CC\u200C\u0634\u0648\u062F \u0641\u0639\u0627\u0644 \u0628\u0645\u0627\u0646\u062F).',
  log_retention_days: '\u0644\u0627\u06AF\u200C\u0647\u0627\u06CC \u0642\u062F\u06CC\u0645\u06CC\u200C\u062A\u0631 \u062F\u0631 \u06A9\u0631\u0648\u0646 \u0631\u0648\u0632\u0627\u0646\u0647 \u067E\u0627\u06A9 \u0645\u06CC\u200C\u0634\u0648\u0646\u062F.',
  monthly_reset_day: '\u0631\u0648\u0632 \u0645\u0627\u0647 (\u06F1 \u062A\u0627 \u06F2\u06F8) \u06A9\u0647 \u0645\u0635\u0631\u0641 \u0647\u0645\u0647 \u06A9\u0627\u0631\u0628\u0631\u0627\u0646 \u0635\u0641\u0631 \u0645\u06CC\u200C\u0634\u0648\u062F. \u06F0 = \u063A\u06CC\u0631\u0641\u0639\u0627\u0644.',
  sub_custom_domain: '\u062F\u0627\u0645\u0646\u0647\u200C\u0627\u06CC \u06A9\u0647 \u062F\u0631 \u0644\u06CC\u0646\u06A9 \u0627\u0634\u062A\u0631\u0627\u06A9 \u0627\u0633\u062A\u0641\u0627\u062F\u0647 \u0645\u06CC\u200C\u0634\u0648\u062F\u061B \u062E\u0627\u0644\u06CC = \u062F\u0627\u0645\u0646\u0647 \u0641\u0639\u0644\u06CC.',
  user_limit: '\u06F0 \u06CC\u0639\u0646\u06CC \u0628\u062F\u0648\u0646 \u0645\u062D\u062F\u0648\u062F\u06CC\u062A.',
};

export async function render(view) {
  const [{ settings, endpoint }, schemaRes] = await Promise.all([api('/api/settings'), api('/api/settings/schema')]);
  state.settings = settings;
  state.schema = schemaRes.schema;
  const schema = schemaRes.schema;

  const groupHtml = (group) => {
    const fields = Object.entries(schema).filter(([, def]) => def.group === group.id);
    if (!fields.length) return '';
    return \`
      <div class="card">
        <div class="card-head">
          <div>
            <h2>\${group.icon} \${group.title}</h2>
            <div class="tiny muted">\${group.desc}</div>
          </div>
        </div>
        <div class="grid cols-2" style="gap:12px">
          \${fields.map(([key, def]) => fieldHtml(key, def, settings[key])).join('')}
        </div>
      </div>\`;
  };

  view.innerHTML = \`
    <div class="topbar">
      <div class="topbar-title">
        <h1>\u062A\u0646\u0638\u06CC\u0645\u0627\u062A</h1>
        <span class="sub">\u067E\u06CC\u06A9\u0631\u0628\u0646\u062F\u06CC \u0633\u0631\u0648\u0631\u060C \u067E\u0631\u0648\u062A\u06A9\u0644\u200C\u0647\u0627\u060C \u0627\u0645\u0646\u06CC\u062A \u0648 \u0638\u0627\u0647\u0631 \u067E\u0646\u0644</span>
      </div>
      <div class="topbar-actions">
        <button class="btn primary" id="save-settings">\u{1F4BE} \u0630\u062E\u06CC\u0631\u0647 \u062A\u0646\u0638\u06CC\u0645\u0627\u062A</button>
      </div>
    </div>

    <div class="card">
      <div class="card-head"><h2>\u{1F50E} \u067E\u06CC\u0634\u200C\u0646\u0645\u0627\u06CC\u0634 \u0627\u062A\u0635\u0627\u0644</h2>
        <span class="tiny muted">\u067E\u0633 \u0627\u0632 \u0630\u062E\u06CC\u0631\u0647\u060C \u06A9\u0627\u0646\u0641\u06CC\u06AF\u200C\u0647\u0627 \u0628\u0627 \u0627\u06CC\u0646 \u0645\u0642\u0627\u062F\u06CC\u0631 \u0633\u0627\u062E\u062A\u0647 \u0645\u06CC\u200C\u0634\u0648\u0646\u062F</span></div>
      <dl class="kv" id="endpoint-preview">
        <dt>\u062F\u0627\u0645\u0646\u0647</dt><dd class="mono">\${escapeHtml(endpoint.host)}</dd>
        <dt>\u067E\u0648\u0631\u062A / SNI</dt><dd class="mono">\${endpoint.port} / \${escapeHtml(endpoint.sni)}</dd>
        <dt>WebSocket</dt><dd class="mono">\${escapeHtml(endpoint.ws_path_full)}</dd>
      </dl>
    </div>

    <form id="settings-form">
      \${GROUPS.map(groupHtml).join('')}
    </form>

    <div class="card" style="margin-top:16px">
      <div class="card-head"><h2>\u{1F511} \u062A\u063A\u06CC\u06CC\u0631 \u0631\u0645\u0632 \u0639\u0628\u0648\u0631 \u067E\u0646\u0644</h2></div>
      <div class="grid cols-2" style="gap:12px">
        <label class="field"><span class="lbl">\u0631\u0645\u0632 \u0641\u0639\u0644\u06CC</span>
          <input id="pw-current" type="password" autocomplete="current-password"></label>
        <label class="field"><span class="lbl">\u0631\u0645\u0632 \u062C\u062F\u06CC\u062F</span>
          <input id="pw-new" type="password" autocomplete="new-password"></label>
      </div>
      <button class="btn" id="change-password">\u062A\u063A\u06CC\u06CC\u0631 \u0631\u0645\u0632</button>
    </div>

    <div class="card danger-zone" style="margin-top:16px">
      <div class="card-head"><h2>\u26A0\uFE0F \u0627\u0628\u0632\u0627\u0631\u0647\u0627\u06CC \u0646\u06AF\u0647\u062F\u0627\u0631\u06CC</h2></div>
      <div class="row">
        <button class="btn" id="cleanup-logs">\u067E\u0627\u06A9\u0633\u0627\u0632\u06CC \u0644\u0627\u06AF\u200C\u0647\u0627\u06CC \u0642\u062F\u06CC\u0645\u06CC</button>
        <button class="btn danger" id="reset-all-traffic">\u0631\u06CC\u0633\u062A \u0645\u0635\u0631\u0641 \u0647\u0645\u0647 \u06A9\u0627\u0631\u0628\u0631\u0627\u0646</button>
      </div>
      <p class="tiny muted" style="margin-top:8px">
        \u0631\u06CC\u0633\u062A \u0645\u0635\u0631\u0641 \u0647\u0645\u0647 \u06A9\u0627\u0631\u0628\u0631\u0627\u0646 \u0642\u0627\u0628\u0644 \u0628\u0627\u0632\u06AF\u0634\u062A \u0646\u06CC\u0633\u062A\u061B \u067E\u06CC\u0634 \u0627\u0632 \u0627\u0646\u062C\u0627\u0645 \u0627\u0632 \u067E\u0646\u0644 \u067E\u0634\u062A\u06CC\u0628\u0627\u0646 \u0628\u06AF\u06CC\u0631\u06CC\u062F.
      </p>
    </div>
  \`;

  qs('#save-settings', view).addEventListener('click', async (e) => {
    const btn = e.currentTarget;
    setBusy(btn, true, '\u062F\u0631 \u062D\u0627\u0644 \u0630\u062E\u06CC\u0631\u0647\u2026');
    try {
      const payload = collect(new FormData(qs('#settings-form', view)));
      const res = await api('/api/settings', { method: 'PUT', body: payload });
      state.settings = res.settings;
      state.endpoint = res.endpoint;
      toast('\u062A\u0646\u0638\u06CC\u0645\u0627\u062A \u0630\u062E\u06CC\u0631\u0647 \u0634\u062F', 'success');
      render(view);
    } catch (err) {
      toast(err.message, 'error');
      setBusy(btn, false);
    }
  });

  qs('#change-password', view).addEventListener('click', async (e) => {
    const current = qs('#pw-current', view).value;
    const next = qs('#pw-new', view).value;
    if (!current || next.length < 8) return toast('\u0631\u0645\u0632 \u062C\u062F\u06CC\u062F \u062D\u062F\u0627\u0642\u0644 \u06F8 \u06A9\u0627\u0631\u0627\u06A9\u062A\u0631 \u0628\u0627\u0634\u062F', 'error');
    const btn = e.currentTarget;
    setBusy(btn, true);
    try {
      await api('/api/auth/password', { method: 'POST', body: { current, password: next } });
      toast('\u0631\u0645\u0632 \u0639\u0628\u0648\u0631 \u062A\u063A\u06CC\u06CC\u0631 \u06A9\u0631\u062F', 'success');
      qs('#pw-current', view).value = '';
      qs('#pw-new', view).value = '';
    } catch (err) {
      toast(err.message, 'error');
    } finally {
      setBusy(btn, false);
    }
  });

  qs('#cleanup-logs', view).addEventListener('click', async () => {
    await api('/api/maintenance', { method: 'POST', body: { action: 'cleanup' } });
    toast('\u067E\u0627\u06A9\u0633\u0627\u0632\u06CC \u0627\u0646\u062C\u0627\u0645 \u0634\u062F', 'success');
  });

  qs('#reset-all-traffic', view).addEventListener('click', async () => {
    if (!(await confirmDialog('\u0645\u0635\u0631\u0641 \u062A\u0645\u0627\u0645 \u06A9\u0627\u0631\u0628\u0631\u0627\u0646 \u0635\u0641\u0631 \u0634\u0648\u062F\u061F \u0627\u06CC\u0646 \u0639\u0645\u0644 \u0628\u0627\u0632\u06AF\u0634\u062A\u200C\u067E\u0630\u06CC\u0631 \u0646\u06CC\u0633\u062A.'))) return;
    await api('/api/maintenance', { method: 'POST', body: { action: 'reset-traffic' } });
    toast('\u0645\u0635\u0631\u0641 \u0647\u0645\u0647 \u06A9\u0627\u0631\u0628\u0631\u0627\u0646 \u0631\u06CC\u0633\u062A \u0634\u062F', 'success');
  });
}

function fieldHtml(key, def, value) {
  const label = escapeHtml(def.label || key);
  const hint = HINTS[key] ? \`<div class="hint">\${escapeHtml(HINTS[key])}</div>\` : '';
  if (def.type === 'bool') {
    return \`<label class="field"><span class="lbl">\${label}</span>
      <label class="switch"><input type="checkbox" name="\${key}" \${Number(value) ? 'checked' : ''}>
        <span class="tiny">\${Number(value) ? '\u0641\u0639\u0627\u0644' : '\u063A\u06CC\u0631\u0641\u0639\u0627\u0644'}</span></label>\${hint}</label>\`;
  }
  if (def.type === 'enum') {
    return \`<label class="field"><span class="lbl">\${label}</span>
      <select name="\${key}">
        \${def.values.map((v) => \`<option value="\${v}" \${String(value) === v ? 'selected' : ''}>\${v}</option>\`).join('')}
      </select>\${hint}</label>\`;
  }
  if (def.type === 'text') {
    return \`<label class="field" style="grid-column:1/-1"><span class="lbl">\${label}</span>
      <textarea name="\${key}">\${escapeHtml(value ?? '')}</textarea>\${hint}</label>\`;
  }
  if (def.type === 'int') {
    return \`<label class="field"><span class="lbl">\${label}</span>
      <input type="number" name="\${key}" value="\${escapeHtml(value ?? 0)}"
        min="\${def.min ?? 0}" max="\${def.max ?? ''}" step="1">\${hint}</label>\`;
  }
  return \`<label class="field"><span class="lbl">\${label}</span>
    <input name="\${key}" value="\${escapeHtml(value ?? '')}" maxlength="\${def.max || 200}">\${hint}</label>\`;
}

function collect(formData) {
  const payload = {};
  for (const [key, def] of Object.entries(state.schema || {})) {
    if (def.type === 'bool') payload[key] = formData.get(key) === 'on' ? 1 : 0;
    else if (def.type === 'int') payload[key] = parseInt(formData.get(key) ?? '0', 10) || 0;
    else payload[key] = formData.get(key) ?? '';
  }
  return payload;
}

export function formatQuota(bytes) {
  return fmtBytes(bytes);
}

export const _internals = { GROUPS, HINTS };
`,"/assets/style.css":`/* =====================================================================
   CF VPN Panel \u2014 admin UI stylesheet
   RTL first, dark theme by default, light theme via [data-theme="light"]
   ===================================================================== */

:root {
  --bg: #070a14;
  --bg-soft: #0c1120;
  --panel: rgba(18, 24, 42, 0.72);
  --panel-solid: #111729;
  --card: rgba(22, 29, 51, 0.66);
  --border: rgba(122, 145, 200, 0.16);
  --border-strong: rgba(122, 145, 200, 0.3);
  --text: #e8ecf8;
  --muted: #93a0c2;
  --muted-2: #6c789a;
  --accent: #6d8cff;
  --accent-2: #a06dff;
  --accent-soft: rgba(109, 140, 255, 0.14);
  --success: #2fbf87;
  --warning: #f0b429;
  --danger: #ef5f6b;
  --info: #35b6d8;
  --radius: 16px;
  --radius-sm: 10px;
  --shadow: 0 18px 40px -24px rgba(0, 0, 0, 0.9);
  --font: "Vazirmatn", "IRANSansX", "Segoe UI", system-ui, -apple-system, "Noto Sans Arabic", Tahoma, sans-serif;
  --mono: "JetBrains Mono", "Fira Code", ui-monospace, SFMono-Regular, Menlo, monospace;
}

[data-theme="light"] {
  --bg: #f2f5fc;
  --bg-soft: #e9eefa;
  --panel: rgba(255, 255, 255, 0.86);
  --panel-solid: #ffffff;
  --card: rgba(255, 255, 255, 0.92);
  --border: rgba(24, 39, 75, 0.12);
  --border-strong: rgba(24, 39, 75, 0.22);
  --text: #101828;
  --muted: #5b6b8c;
  --muted-2: #8592ad;
  --accent: #3b5bfd;
  --accent-2: #7c3aed;
  --accent-soft: rgba(59, 91, 253, 0.1);
  --shadow: 0 16px 36px -28px rgba(13, 27, 62, 0.6);
}

* {
  box-sizing: border-box;
}

html,
body {
  margin: 0;
  padding: 0;
  min-height: 100%;
}

body {
  font-family: var(--font);
  background:
    radial-gradient(1200px 600px at 85% -10%, rgba(109, 140, 255, 0.18), transparent 60%),
    radial-gradient(900px 500px at 5% 0%, rgba(160, 109, 255, 0.14), transparent 55%),
    var(--bg);
  color: var(--text);
  font-size: 14.5px;
  line-height: 1.7;
  -webkit-font-smoothing: antialiased;
}

a {
  color: var(--accent);
  text-decoration: none;
}

a:hover {
  text-decoration: underline;
}

h1,
h2,
h3,
h4 {
  margin: 0 0 0.4rem;
  line-height: 1.4;
  font-weight: 700;
}

h1 {
  font-size: 1.5rem;
}

h2 {
  font-size: 1.15rem;
}

h3 {
  font-size: 1rem;
}

p {
  margin: 0 0 0.8rem;
}

small {
  color: var(--muted);
}

code,
.mono {
  font-family: var(--mono);
  font-size: 0.86em;
  direction: ltr;
  unicode-bidi: embed;
}

/* ---------------------------- layout ----------------------------- */

.app-shell {
  display: grid;
  grid-template-columns: 250px 1fr;
  min-height: 100vh;
}

.sidebar {
  position: sticky;
  top: 0;
  align-self: start;
  height: 100vh;
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 20px 14px;
  border-left: 1px solid var(--border);
  background: linear-gradient(180deg, rgba(13, 18, 33, 0.92), rgba(9, 13, 26, 0.96));
  backdrop-filter: blur(14px);
}

[data-theme="light"] .sidebar {
  background: linear-gradient(180deg, rgba(255, 255, 255, 0.94), rgba(240, 244, 253, 0.96));
}

.brand {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 4px 8px 16px;
}

.brand-logo {
  width: 38px;
  height: 38px;
  border-radius: 12px;
  background: linear-gradient(135deg, var(--accent), var(--accent-2));
  display: grid;
  place-items: center;
  color: #fff;
  font-weight: 800;
  box-shadow: 0 10px 24px -12px var(--accent);
}

.brand-title {
  font-weight: 800;
  font-size: 0.98rem;
}

.brand-sub {
  font-size: 0.72rem;
  color: var(--muted-2);
}

.nav-item {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 10px 12px;
  border-radius: 12px;
  color: var(--muted);
  cursor: pointer;
  border: 1px solid transparent;
  font-weight: 500;
  transition: all 0.16s ease;
  user-select: none;
}

.nav-item:hover {
  background: var(--accent-soft);
  color: var(--text);
  text-decoration: none;
}

.nav-item.active {
  background: linear-gradient(90deg, var(--accent-soft), transparent);
  border-color: var(--border-strong);
  color: var(--text);
  font-weight: 700;
}

.nav-item .nav-icon {
  width: 20px;
  text-align: center;
  opacity: 0.9;
}

.sidebar-footer {
  margin-top: auto;
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 10px 6px 0;
  border-top: 1px solid var(--border);
}

.main {
  padding: 22px 26px 60px;
  min-width: 0;
}

.topbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 14px;
  margin-bottom: 20px;
  flex-wrap: wrap;
}

.topbar-title {
  display: flex;
  flex-direction: column;
}

.topbar-title .sub {
  color: var(--muted);
  font-size: 0.82rem;
}

.topbar-actions {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

/* ---------------------------- cards ------------------------------ */

.card {
  background: var(--card);
  border: 1px solid var(--border);
  border-radius: var(--radius);
  padding: 18px;
  box-shadow: var(--shadow);
  backdrop-filter: blur(10px);
}

.card + .card {
  margin-top: 16px;
}

.card-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  margin-bottom: 14px;
  flex-wrap: wrap;
}

.card-head h2,
.card-head h3 {
  margin: 0;
}

.grid {
  display: grid;
  gap: 16px;
}

.grid.cols-2 {
  grid-template-columns: repeat(2, minmax(0, 1fr));
}

.grid.cols-3 {
  grid-template-columns: repeat(3, minmax(0, 1fr));
}

.grid.cols-4 {
  grid-template-columns: repeat(4, minmax(0, 1fr));
}

.stat {
  position: relative;
  overflow: hidden;
  padding: 16px 18px;
}

.stat::after {
  content: "";
  position: absolute;
  inset: auto -30% -60% auto;
  width: 160px;
  height: 160px;
  background: radial-gradient(circle, var(--accent-soft), transparent 70%);
  pointer-events: none;
}

.stat-label {
  color: var(--muted);
  font-size: 0.78rem;
  display: flex;
  align-items: center;
  gap: 6px;
}

.stat-value {
  font-size: 1.55rem;
  font-weight: 800;
  letter-spacing: -0.01em;
  margin-top: 4px;
  direction: ltr;
  text-align: right;
}

.stat-hint {
  font-size: 0.74rem;
  color: var(--muted-2);
  margin-top: 2px;
}

/* --------------------------- controls ---------------------------- */

.btn {
  appearance: none;
  border: 1px solid var(--border-strong);
  background: rgba(255, 255, 255, 0.04);
  color: var(--text);
  padding: 9px 14px;
  border-radius: 11px;
  font-family: inherit;
  font-size: 0.85rem;
  font-weight: 600;
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  gap: 7px;
  transition: all 0.15s ease;
  white-space: nowrap;
}

.btn:hover {
  background: var(--accent-soft);
  border-color: var(--accent);
}

.btn:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

.btn.primary {
  background: linear-gradient(135deg, var(--accent), var(--accent-2));
  border-color: transparent;
  color: #fff;
  box-shadow: 0 12px 24px -14px var(--accent);
}

.btn.primary:hover {
  filter: brightness(1.08);
}

.btn.ghost {
  background: transparent;
  border-color: var(--border);
  color: var(--muted);
}

.btn.danger {
  border-color: rgba(239, 95, 107, 0.5);
  color: #ff8b94;
  background: rgba(239, 95, 107, 0.08);
}

.btn.danger:hover {
  background: rgba(239, 95, 107, 0.18);
}

.btn.sm {
  padding: 6px 10px;
  font-size: 0.78rem;
  border-radius: 9px;
}

.btn.icon {
  padding: 7px 9px;
}

input,
select,
textarea {
  width: 100%;
  font-family: inherit;
  font-size: 0.87rem;
  color: var(--text);
  background: rgba(9, 13, 26, 0.55);
  border: 1px solid var(--border);
  border-radius: 10px;
  padding: 9px 12px;
  transition: border-color 0.15s ease, box-shadow 0.15s ease;
}

[data-theme="light"] input,
[data-theme="light"] select,
[data-theme="light"] textarea {
  background: #fff;
}

input:focus,
select:focus,
textarea:focus {
  outline: none;
  border-color: var(--accent);
  box-shadow: 0 0 0 3px var(--accent-soft);
}

textarea {
  min-height: 88px;
  resize: vertical;
  font-family: var(--mono);
  font-size: 0.8rem;
  direction: ltr;
  text-align: left;
}

label.field {
  display: block;
  margin-bottom: 12px;
}

label.field > span.lbl {
  display: block;
  font-size: 0.78rem;
  color: var(--muted);
  margin-bottom: 5px;
  font-weight: 600;
}

label.field .hint {
  font-size: 0.72rem;
  color: var(--muted-2);
  margin-top: 4px;
}

.row {
  display: flex;
  gap: 10px;
  align-items: center;
  flex-wrap: wrap;
}

.row.between {
  justify-content: space-between;
}

.switch {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  cursor: pointer;
  user-select: none;
}

.switch input {
  appearance: none;
  width: 42px;
  height: 24px;
  border-radius: 999px;
  background: rgba(120, 135, 175, 0.3);
  position: relative;
  cursor: pointer;
  transition: background 0.18s ease;
  border: none;
  padding: 0;
  flex: none;
}

.switch input::after {
  content: "";
  position: absolute;
  top: 3px;
  right: 3px;
  width: 18px;
  height: 18px;
  border-radius: 50%;
  background: #fff;
  transition: transform 0.18s ease;
}

.switch input:checked {
  background: linear-gradient(135deg, var(--accent), var(--accent-2));
}

.switch input:checked::after {
  transform: translateX(-18px);
}

/* ---------------------------- tables ----------------------------- */

.table-wrap {
  overflow-x: auto;
  border-radius: var(--radius-sm);
  border: 1px solid var(--border);
}

table {
  width: 100%;
  border-collapse: collapse;
  font-size: 0.83rem;
  min-width: 720px;
}

th,
td {
  padding: 10px 12px;
  text-align: right;
  border-bottom: 1px solid var(--border);
  white-space: nowrap;
}

th {
  background: rgba(255, 255, 255, 0.03);
  color: var(--muted);
  font-weight: 600;
  font-size: 0.75rem;
  position: sticky;
  top: 0;
  backdrop-filter: blur(6px);
  z-index: 1;
}

tbody tr:hover {
  background: var(--accent-soft);
}

tbody tr:last-child td {
  border-bottom: none;
}

td.wrap {
  white-space: normal;
  min-width: 160px;
}

/* --------------------------- badges ------------------------------ */

.badge {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 3px 9px;
  border-radius: 999px;
  font-size: 0.72rem;
  font-weight: 700;
  border: 1px solid transparent;
}

.badge.active {
  background: rgba(47, 191, 135, 0.12);
  color: #4ad9a1;
  border-color: rgba(47, 191, 135, 0.3);
}

.badge.disabled,
.badge.depleted {
  background: rgba(240, 180, 41, 0.12);
  color: #ffce5c;
  border-color: rgba(240, 180, 41, 0.3);
}

.badge.expired {
  background: rgba(239, 95, 107, 0.12);
  color: #ff8b94;
  border-color: rgba(239, 95, 107, 0.3);
}

.badge.online {
  background: rgba(53, 182, 216, 0.14);
  color: #57d2f0;
  border-color: rgba(53, 182, 216, 0.32);
}

.badge.proto {
  background: var(--accent-soft);
  color: var(--accent);
  border-color: var(--border-strong);
  text-transform: uppercase;
  font-size: 0.68rem;
  letter-spacing: 0.04em;
}

/* ---------------------------- progress --------------------------- */

.bar {
  height: 7px;
  border-radius: 999px;
  background: rgba(120, 135, 175, 0.22);
  overflow: hidden;
  min-width: 70px;
}

.bar > i {
  display: block;
  height: 100%;
  border-radius: 999px;
  background: linear-gradient(90deg, var(--accent), var(--accent-2));
}

.bar.warn > i {
  background: linear-gradient(90deg, #f0b429, #ef5f6b);
}

/* ----------------------------- modal ----------------------------- */

.overlay {
  position: fixed;
  inset: 0;
  background: rgba(4, 7, 15, 0.72);
  backdrop-filter: blur(4px);
  display: grid;
  place-items: center;
  padding: 20px;
  z-index: 60;
  animation: fade 0.15s ease;
}

.modal {
  width: min(760px, 100%);
  max-height: 88vh;
  overflow: auto;
  background: var(--panel-solid);
  border: 1px solid var(--border-strong);
  border-radius: 18px;
  padding: 20px;
  box-shadow: 0 30px 80px -30px rgba(0, 0, 0, 0.9);
  animation: pop 0.16s ease;
}

.modal.wide {
  width: min(980px, 100%);
}

.modal-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  margin-bottom: 14px;
}

.modal-foot {
  display: flex;
  justify-content: flex-start;
  gap: 8px;
  margin-top: 18px;
  padding-top: 14px;
  border-top: 1px solid var(--border);
  flex-wrap: wrap;
}

@keyframes fade {
  from {
    opacity: 0;
  }
}

@keyframes pop {
  from {
    opacity: 0;
    transform: translateY(8px) scale(0.99);
  }
}

/* ----------------------------- toasts ---------------------------- */

.toasts {
  position: fixed;
  bottom: 18px;
  left: 18px;
  display: flex;
  flex-direction: column;
  gap: 8px;
  z-index: 90;
}

.toast {
  padding: 10px 14px;
  border-radius: 12px;
  background: var(--panel-solid);
  border: 1px solid var(--border-strong);
  box-shadow: var(--shadow);
  font-size: 0.82rem;
  min-width: 220px;
  animation: pop 0.18s ease;
}

.toast.success {
  border-color: rgba(47, 191, 135, 0.5);
  color: #63e2b0;
}

.toast.error {
  border-color: rgba(239, 95, 107, 0.5);
  color: #ff98a0;
}

/* ------------------------- login / setup ------------------------- */

.auth-wrap {
  min-height: 100vh;
  display: grid;
  place-items: center;
  padding: 24px;
}

.auth-card {
  width: min(420px, 100%);
  background: var(--panel-solid);
  border: 1px solid var(--border-strong);
  border-radius: 20px;
  padding: 28px;
  box-shadow: 0 40px 90px -40px rgba(0, 0, 0, 0.9);
}

.auth-card .brand-logo {
  width: 52px;
  height: 52px;
  border-radius: 16px;
  margin-bottom: 14px;
  font-size: 1.1rem;
}

/* ------------------------- misc helpers -------------------------- */

.chip-row {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.chip {
  padding: 4px 10px;
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.05);
  border: 1px solid var(--border);
  font-size: 0.74rem;
  color: var(--muted);
  cursor: pointer;
  transition: all 0.15s ease;
  font-family: var(--mono);
}

.chip:hover {
  border-color: var(--accent);
  color: var(--text);
}

.kv {
  display: grid;
  grid-template-columns: 130px 1fr;
  gap: 8px 12px;
  font-size: 0.82rem;
}

.kv dt {
  color: var(--muted);
}

.kv dd {
  margin: 0;
  word-break: break-all;
}

.copy-field {
  display: flex;
  gap: 6px;
  align-items: stretch;
}

.copy-field input {
  font-family: var(--mono);
  font-size: 0.76rem;
  direction: ltr;
  text-align: left;
  background: rgba(0, 0, 0, 0.25);
}

.split {
  display: grid;
  grid-template-columns: 1fr 260px;
  gap: 16px;
}

.empty {
  text-align: center;
  padding: 34px 12px;
  color: var(--muted);
}

.empty .big {
  font-size: 2rem;
  margin-bottom: 6px;
  opacity: 0.7;
}

.tag-dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  display: inline-block;
}

.muted {
  color: var(--muted);
}

.tiny {
  font-size: 0.74rem;
}

.center {
  text-align: center;
}

.spacer {
  flex: 1;
}

.pagination {
  display: flex;
  align-items: center;
  gap: 8px;
  justify-content: center;
  margin-top: 14px;
  flex-wrap: wrap;
}

.qr-box {
  background: #fff;
  padding: 10px;
  border-radius: 14px;
  display: inline-grid;
  place-items: center;
  line-height: 0;
}

.qr-box svg {
  width: 168px;
  height: 168px;
}

.chart {
  display: flex;
  align-items: flex-end;
  gap: 6px;
  height: 130px;
  padding-top: 8px;
}

.chart .bar-col {
  flex: 1;
  display: flex;
  flex-direction: column;
  justify-content: flex-end;
  align-items: center;
  gap: 6px;
  height: 100%;
  min-width: 0;
}

.chart .bar-col i {
  display: block;
  width: 100%;
  border-radius: 6px 6px 2px 2px;
  background: linear-gradient(180deg, var(--accent), rgba(109, 140, 255, 0.25));
  min-height: 3px;
  transition: height 0.3s ease;
}

.chart .bar-col span {
  font-size: 0.62rem;
  color: var(--muted-2);
  white-space: nowrap;
}

.danger-zone {
  border-color: rgba(239, 95, 107, 0.4) !important;
}

.loading {
  display: grid;
  place-items: center;
  padding: 60px;
  color: var(--muted);
}

.spinner {
  width: 26px;
  height: 26px;
  border-radius: 50%;
  border: 3px solid var(--border);
  border-top-color: var(--accent);
  animation: spin 0.8s linear infinite;
}

@keyframes spin {
  to {
    transform: rotate(360deg);
  }
}

.help-list li {
  margin-bottom: 8px;
  color: var(--muted);
}

.help-list code {
  background: rgba(255, 255, 255, 0.06);
  padding: 1px 6px;
  border-radius: 6px;
  color: var(--text);
}

details.acc {
  border: 1px solid var(--border);
  border-radius: 12px;
  padding: 10px 14px;
  margin-bottom: 8px;
  background: rgba(255, 255, 255, 0.02);
}

details.acc > summary {
  cursor: pointer;
  font-weight: 600;
  font-size: 0.86rem;
}

details.acc[open] > summary {
  margin-bottom: 8px;
}

/* --------------------------- responsive -------------------------- */

@media (max-width: 1100px) {
  .grid.cols-4 {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
  .grid.cols-3 {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
  .split {
    grid-template-columns: 1fr;
  }
}

@media (max-width: 820px) {
  .app-shell {
    grid-template-columns: 1fr;
  }
  .sidebar {
    position: static;
    height: auto;
    flex-direction: row;
    overflow-x: auto;
    padding: 10px;
    border-left: none;
    border-bottom: 1px solid var(--border);
    align-items: center;
  }
  .sidebar .brand,
  .sidebar-footer {
    display: none;
  }
  .nav-item {
    white-space: nowrap;
    padding: 8px 12px;
  }
  .main {
    padding: 16px 14px 50px;
  }
  .grid.cols-2,
  .grid.cols-3,
  .grid.cols-4 {
    grid-template-columns: 1fr;
  }
  .kv {
    grid-template-columns: 100px 1fr;
  }
}
`,"/assets/users.js":`/* =====================================================================
   Users view: list, filters, bulk actions, create/edit modal, details.
   ===================================================================== */

import {
  api,
  state,
  qs,
  qsa,
  h,
  on,
  escapeHtml,
  fmtBytes,
  fmtDate,
  fmtRelative,
  fmtNumber,
  usageBar,
  statusBadge,
  modal,
  confirmDialog,
  toast,
  copy,
  setBusy,
  debounce,
  toDatetimeLocal,
  fromDatetimeLocal,
  emptyState,
  chart,
  bindCopyButtons,
} from './core.js';

const filters = {
  page: 1,
  perPage: 20,
  search: '',
  status: 'all',
  sort: 'id',
};

let selected = new Set();
let cache = { users: [], total: 0, pages: 1 };

const STATUS_TABS = [
  { id: 'all', label: '\u0647\u0645\u0647' },
  { id: 'active', label: '\u0641\u0639\u0627\u0644' },
  { id: 'online', label: '\u0622\u0646\u0644\u0627\u06CC\u0646' },
  { id: 'disabled', label: '\u063A\u06CC\u0631\u0641\u0639\u0627\u0644' },
  { id: 'expired', label: '\u0645\u0646\u0642\u0636\u06CC' },
  { id: 'depleted', label: '\u062D\u062C\u0645 \u062A\u0645\u0627\u0645' },
];

const SORTS = [
  { id: 'id', label: '\u062C\u062F\u06CC\u062F\u062A\u0631\u06CC\u0646' },
  { id: 'created_asc', label: '\u0642\u062F\u06CC\u0645\u06CC\u200C\u062A\u0631\u06CC\u0646' },
  { id: 'used', label: '\u067E\u0631\u0645\u0635\u0631\u0641\u200C\u062A\u0631\u06CC\u0646' },
  { id: 'name', label: '\u0646\u0627\u0645 (\u0627\u0644\u0641\u0628\u0627)' },
  { id: 'expiry', label: '\u0646\u0632\u062F\u06CC\u06A9\u200C\u062A\u0631\u06CC\u0646 \u0627\u0646\u0642\u0636\u0627' },
  { id: 'last_seen', label: '\u0622\u062E\u0631\u06CC\u0646 \u0627\u062A\u0635\u0627\u0644' },
];

export async function render(view) {
  view.innerHTML = \`
    <div class="topbar">
      <div class="topbar-title">
        <h1>\u06A9\u0627\u0631\u0628\u0631\u0627\u0646</h1>
        <span class="sub">\u0645\u062F\u06CC\u0631\u06CC\u062A \u06A9\u0627\u0631\u0628\u0631\u0627\u0646\u060C \u062D\u062C\u0645\u060C \u0627\u0646\u0642\u0636\u0627 \u0648 \u06A9\u0627\u0646\u0641\u06CC\u06AF\u200C\u0647\u0627</span>
      </div>
      <div class="topbar-actions">
        <button class="btn" id="export-users">\u{1F4E4} \u062E\u0631\u0648\u062C\u06CC JSON</button>
        <button class="btn primary" data-new-user>+ \u06A9\u0627\u0631\u0628\u0631 \u062C\u062F\u06CC\u062F</button>
      </div>
    </div>

    <div class="card">
      <div class="row between" style="margin-bottom:12px">
        <div class="chip-row" id="status-tabs">
          \${STATUS_TABS.map(
            (t) => \`<button class="chip \${filters.status === t.id ? 'active' : ''}" data-status="\${t.id}"
              style="\${filters.status === t.id ? 'border-color:var(--accent);color:var(--text)' : ''}">\${t.label}</button>\`,
          ).join('')}
        </div>
        <div class="row">
          <input id="search-input" placeholder="\u062C\u0633\u062A\u062C\u0648\u06CC \u0646\u0627\u0645\u060C UUID\u060C IP\u2026" style="width:220px"
            value="\${escapeHtml(filters.search)}">
          <select id="sort-select" style="width:150px">
            \${SORTS.map((s) => \`<option value="\${s.id}" \${filters.sort === s.id ? 'selected' : ''}>\${s.label}</option>\`).join('')}
          </select>
        </div>
      </div>

      <div id="bulk-bar" class="row" style="display:none;margin-bottom:10px;padding:8px 10px;border:1px dashed var(--border-strong);border-radius:10px">
        <span class="tiny" id="bulk-count"></span>
        <button class="btn sm" data-bulk="enable">\u0641\u0639\u0627\u0644\u200C\u0633\u0627\u0632\u06CC</button>
        <button class="btn sm" data-bulk="disable">\u063A\u06CC\u0631\u0641\u0639\u0627\u0644\u200C\u0633\u0627\u0632\u06CC</button>
        <button class="btn sm" data-bulk="reset">\u0631\u06CC\u0633\u062A \u0645\u0635\u0631\u0641</button>
        <button class="btn sm" data-bulk="extend">\u062A\u0645\u062F\u06CC\u062F \u06F3\u06F0 \u0631\u0648\u0632</button>
        <button class="btn sm" data-bulk="quota">\u062A\u0639\u06CC\u06CC\u0646 \u062D\u062C\u0645</button>
        <button class="btn sm danger" data-bulk="delete">\u062D\u0630\u0641</button>
      </div>

      <div id="users-table"></div>
      <div class="pagination" id="pagination"></div>
    </div>
  \`;

  qs('[data-new-user]', view).addEventListener('click', () => openUserModal());
  qs('#export-users', view).addEventListener('click', exportUsers);

  const reload = () => load(view);
  qs('#search-input', view).addEventListener(
    'input',
    debounce((e) => {
      filters.search = e.target.value.trim();
      filters.page = 1;
      reload();
    }, 300),
  );
  qs('#sort-select', view).addEventListener('change', (e) => {
    filters.sort = e.target.value;
    reload();
  });
  on(qs('#status-tabs', view), '[data-status]', 'click', (e, btn) => {
    filters.status = btn.dataset.status;
    filters.page = 1;
    qsa('[data-status]', view).forEach((b) => (b.style.borderColor = ''));
    btn.style.borderColor = 'var(--accent)';
    reload();
  });
  on(qs('#bulk-bar', view), '[data-bulk]', 'click', (e, btn) => bulkAction(btn.dataset.bulk, view));

  await load(view);
}

async function load(view) {
  const table = qs('#users-table', view);
  if (!table) return;
  table.innerHTML = '<div class="loading"><div class="spinner"></div></div>';
  const params = new URLSearchParams({
    page: String(filters.page),
    perPage: String(filters.perPage),
    search: filters.search,
    status: filters.status,
    sort: filters.sort,
  });
  const data = await api(\`/api/users?\${params}\`);
  cache = data;
  renderTable(view);
}

function renderTable(view) {
  const table = qs('#users-table', view);
  const users = cache.users || [];

  if (!users.length) {
    table.innerHTML = emptyState('\u{1F464}', '\u06A9\u0627\u0631\u0628\u0631\u06CC \u067E\u06CC\u062F\u0627 \u0646\u0634\u062F', '\u0627\u0648\u0644\u06CC\u0646 \u06A9\u0627\u0631\u0628\u0631 \u0631\u0627 \u0628\u0633\u0627\u0632\u06CC\u062F \u06CC\u0627 \u0641\u06CC\u0644\u062A\u0631\u0647\u0627 \u0631\u0627 \u062A\u063A\u06CC\u06CC\u0631 \u062F\u0647\u06CC\u062F');
    qs('#pagination', view).innerHTML = '';
    updateBulkBar(view);
    return;
  }

  table.innerHTML = \`
    <div class="table-wrap">
      <table>
        <thead>
          <tr>
            <th style="width:28px"><input type="checkbox" id="select-all" style="width:16px;height:16px"></th>
            <th>\u06A9\u0627\u0631\u0628\u0631</th>
            <th>\u0648\u0636\u0639\u06CC\u062A</th>
            <th>\u067E\u0631\u0648\u062A\u06A9\u0644</th>
            <th>\u0645\u0635\u0631\u0641</th>
            <th>\u0627\u0646\u0642\u0636\u0627</th>
            <th>\u0622\u062E\u0631\u06CC\u0646 \u0627\u062A\u0635\u0627\u0644</th>
            <th style="width:170px">\u0639\u0645\u0644\u06CC\u0627\u062A</th>
          </tr>
        </thead>
        <tbody>
          \${users
            .map((u) => {
              const online = u.last_seen_at && Date.now() / 1000 - u.last_seen_at < 300;
              return \`<tr data-row="\${u.id}">
                <td><input type="checkbox" class="row-check" data-id="\${u.id}"
                  \${selected.has(u.id) ? 'checked' : ''} style="width:16px;height:16px"></td>
                <td class="wrap">
                  <div style="font-weight:700">\${escapeHtml(u.name)}</div>
                  <div class="tiny muted mono">\${escapeHtml(u.uuid.slice(0, 18))}\u2026</div>
                </td>
                <td>\${statusBadge(u.status, online)}</td>
                <td>\${(u.protocols || []).map((p) => \`<span class="badge proto">\${p}</span>\`).join(' ')}</td>
                <td>\${usageBar(u.used_bytes, u.quota_bytes)}</td>
                <td class="tiny">\${u.expires_at ? \`\${fmtDate(u.expires_at, { withTime: false })}<br>
                  <span class="muted">\${u.days_left} \u0631\u0648\u0632 \u0645\u0627\u0646\u062F\u0647</span>\` : '<span class="muted">\u0646\u0627\u0645\u062D\u062F\u0648\u062F</span>'}</td>
                <td class="tiny">\${u.last_seen_at ? fmtRelative(u.last_seen_at) : '\u2014'}
                  \${u.last_ip ? \`<br><span class="mono muted">\${escapeHtml(u.last_ip)}</span>\` : ''}</td>
                <td>
                  <button class="btn sm" data-action="links" data-id="\${u.id}" title="\u06A9\u0627\u0646\u0641\u06CC\u06AF\u200C\u0647\u0627">\u{1F4CB}</button>
                  <button class="btn sm" data-action="edit" data-id="\${u.id}" title="\u0648\u06CC\u0631\u0627\u06CC\u0634">\u270F\uFE0F</button>
                  <button class="btn sm" data-action="toggle" data-id="\${u.id}" title="\u0641\u0639\u0627\u0644/\u063A\u06CC\u0631\u0641\u0639\u0627\u0644">\${
                    u.enabled ? '\u23F8' : '\u25B6\uFE0F'
                  }</button>
                  <button class="btn sm danger" data-action="delete" data-id="\${u.id}" title="\u062D\u0630\u0641">\u{1F5D1}</button>
                </td>
              </tr>\`;
            })
            .join('')}
        </tbody>
      </table>
    </div>\`;

  qs('#select-all', table)?.addEventListener('change', (e) => {
    qsa('.row-check', table).forEach((cb) => {
      cb.checked = e.target.checked;
      if (e.target.checked) selected.add(Number(cb.dataset.id));
      else selected.delete(Number(cb.dataset.id));
    });
    updateBulkBar(view);
  });
  on(table, '.row-check', 'change', (e, cb) => {
    if (cb.checked) selected.add(Number(cb.dataset.id));
    else selected.delete(Number(cb.dataset.id));
    updateBulkBar(view);
  });
  on(table, '[data-action]', 'click', (e, btn) => {
    const id = Number(btn.dataset.id);
    const action = btn.dataset.action;
    if (action === 'links') openUserDetail(id);
    if (action === 'edit') openUserModal(id);
    if (action === 'toggle') toggleUser(id, view);
    if (action === 'delete') removeUser(id, view);
  });
  on(table, '[data-row]', 'dblclick', (e, row) => openUserDetail(Number(row.dataset.row)));

  renderPagination(view);
  updateBulkBar(view);
}

function renderPagination(view) {
  const box = qs('#pagination', view);
  const pages = cache.pages || 1;
  if (pages <= 1) {
    box.innerHTML = \`<span class="tiny muted">\${fmtNumber(cache.total)} \u06A9\u0627\u0631\u0628\u0631</span>\`;
    return;
  }
  box.innerHTML = \`
    <button class="btn sm" \${filters.page <= 1 ? 'disabled' : ''} data-page="\${filters.page - 1}">\u0642\u0628\u0644\u06CC</button>
    <span class="tiny muted">\u0635\u0641\u062D\u0647 \${fmtNumber(filters.page)} \u0627\u0632 \${fmtNumber(pages)} \u2014 \${fmtNumber(cache.total)} \u06A9\u0627\u0631\u0628\u0631</span>
    <button class="btn sm" \${filters.page >= pages ? 'disabled' : ''} data-page="\${filters.page + 1}">\u0628\u0639\u062F\u06CC</button>\`;
  on(box, '[data-page]', 'click', (e, btn) => {
    filters.page = Number(btn.dataset.page);
    load(view);
  });
}

function updateBulkBar(view) {
  const bar = qs('#bulk-bar', view);
  if (!bar) return;
  if (selected.size) {
    bar.style.display = 'flex';
    qs('#bulk-count', bar).textContent = \`\${fmtNumber(selected.size)} \u06A9\u0627\u0631\u0628\u0631 \u0627\u0646\u062A\u062E\u0627\u0628 \u0634\u062F\u0647\`;
  } else {
    bar.style.display = 'none';
  }
}

/* ---------------------------- actions -------------------------------- */

async function toggleUser(id, view) {
  const user = cache.users.find((u) => u.id === id);
  if (!user) return;
  await api(\`/api/users/\${id}\`, { method: 'PATCH', body: { enabled: !user.enabled } });
  toast(user.enabled ? '\u06A9\u0627\u0631\u0628\u0631 \u063A\u06CC\u0631\u0641\u0639\u0627\u0644 \u0634\u062F' : '\u06A9\u0627\u0631\u0628\u0631 \u0641\u0639\u0627\u0644 \u0634\u062F', 'success');
  load(view);
}

async function removeUser(id, view) {
  const user = cache.users.find((u) => u.id === id);
  if (!(await confirmDialog(\`\u06A9\u0627\u0631\u0628\u0631 \xAB\${user?.name || id}\xBB \u0648 \u062A\u0645\u0627\u0645 \u0633\u0648\u0627\u0628\u0642\u0634 \u062D\u0630\u0641 \u0634\u0648\u062F\u061F\`))) return;
  await api(\`/api/users/\${id}\`, { method: 'DELETE' });
  selected.delete(id);
  toast('\u06A9\u0627\u0631\u0628\u0631 \u062D\u0630\u0641 \u0634\u062F', 'success');
  load(view);
}

async function bulkAction(action, view) {
  const ids = Array.from(selected);
  if (!ids.length) return;
  const body = { action, ids };
  if (action === 'delete') {
    if (!(await confirmDialog(\`\${ids.length} \u06A9\u0627\u0631\u0628\u0631 \u062D\u0630\u0641 \u0634\u0648\u0646\u062F\u061F\`))) return;
  }
  if (action === 'extend') {
    const days = prompt('\u0686\u0646\u062F \u0631\u0648\u0632 \u062A\u0645\u062F\u06CC\u062F \u0634\u0648\u062F\u061F', '30');
    if (!days) return;
    body.days = Number(days);
  }
  if (action === 'quota') {
    const quota = prompt('\u062D\u062C\u0645 \u062C\u062F\u06CC\u062F \u0628\u0631\u0627\u06CC \u0647\u0631 \u06A9\u0627\u0631\u0628\u0631 (\u0645\u062B\u0644\u0627\u064B 50GB \u06CC\u0627 0 \u0628\u0631\u0627\u06CC \u0646\u0627\u0645\u062D\u062F\u0648\u062F):', '50GB');
    if (quota === null) return;
    body.quota = quota;
  }
  const res = await api('/api/users/bulk', { method: 'POST', body });
  toast(\`\${fmtNumber(res.affected)} \u06A9\u0627\u0631\u0628\u0631 \u0628\u0631\u0648\u0632\u0631\u0633\u0627\u0646\u06CC \u0634\u062F\`, 'success');
  selected.clear();
  load(view);
}

async function exportUsers() {
  const data = await api('/api/users?perPage=200&page=1');
  const blob = new Blob([JSON.stringify(data.users, null, 2)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = \`users-\${new Date().toISOString().slice(0, 10)}.json\`;
  a.click();
  URL.revokeObjectURL(a.href);
}

/* ------------------------- create / edit ----------------------------- */

export async function openUserModal(id = null) {
  let user = null;
  if (id) {
    const data = await api(\`/api/users/\${id}\`);
    user = data.user;
  }
  const settings = state.settings || {};
  const protocols = user?.protocols || ['vless', 'trojan', 'ss'];

  const body = \`
    <form id="user-form" class="grid" style="gap:0">
      <div class="grid cols-2" style="gap:12px">
        <label class="field"><span class="lbl">\u0646\u0627\u0645 \u06A9\u0627\u0631\u0628\u0631 *</span>
          <input name="name" required maxlength="60" value="\${escapeHtml(user?.name || '')}"
            placeholder="\u0645\u062B\u0644\u0627\u064B \u0639\u0644\u06CC \u0631\u0636\u0627\u06CC\u06CC"></label>
        <label class="field"><span class="lbl">\u067E\u0631\u0648\u062A\u06A9\u0644\u200C\u0647\u0627</span>
          <div class="chip-row" style="padding-top:4px">
            \${['vless', 'trojan', 'ss']
              .map(
                (p) => \`<label class="switch"><input type="checkbox" name="proto_\${p}" \${
                  protocols.includes(p) ? 'checked' : ''
                }><span class="tiny">\${p.toUpperCase()}</span></label>\`,
              )
              .join('')}
          </div>
        </label>
        <label class="field"><span class="lbl">\u062D\u062C\u0645 \u0645\u062C\u0627\u0632 (GB\u060C \u06F0 = \u0646\u0627\u0645\u062D\u062F\u0648\u062F)</span>
          <input name="quota_gb" type="number" min="0" step="0.5"
            value="\${user ? (user.quota_bytes / 1024 ** 3).toFixed(2) : settings.default_quota_gb || 0}"></label>
        <label class="field"><span class="lbl">\u062A\u0627\u0631\u06CC\u062E \u0627\u0646\u0642\u0636\u0627 (\u062E\u0627\u0644\u06CC = \u0646\u0627\u0645\u062D\u062F\u0648\u062F)</span>
          <input name="expires_at" type="datetime-local" value="\${user?.expires_at ? toDatetimeLocal(user.expires_at) : ''}"></label>
        <label class="field"><span class="lbl">\u062D\u062F\u0627\u06A9\u062B\u0631 \u0627\u062A\u0635\u0627\u0644 \u0647\u0645\u0632\u0645\u0627\u0646 (\u06F0 = \u0646\u0627\u0645\u062D\u062F\u0648\u062F)</span>
          <input name="max_conns" type="number" min="0" value="\${user?.max_conns ?? settings.default_max_conns ?? 0}"></label>
        <label class="field"><span class="lbl">\u0648\u0636\u0639\u06CC\u062A</span>
          <label class="switch" style="padding-top:6px">
            <input type="checkbox" name="enabled" \${user ? (user.enabled ? 'checked' : '') : 'checked'}>
            <span class="tiny">\u062D\u0633\u0627\u0628 \u0641\u0639\u0627\u0644 \u0628\u0627\u0634\u062F</span></label></label>
        <label class="field" style="grid-column:1/-1"><span class="lbl">\u06CC\u0627\u062F\u062F\u0627\u0634\u062A</span>
          <input name="note" maxlength="500" value="\${escapeHtml(user?.note || '')}" placeholder="\u0627\u062E\u062A\u06CC\u0627\u0631\u06CC"></label>
      </div>
      \${
        user
          ? \`<details class="acc" style="margin-top:6px"><summary>\u0634\u0646\u0627\u0633\u0647\u200C\u0647\u0627 \u0648 \u0631\u0645\u0632\u0647\u0627</summary>
              <label class="field"><span class="lbl">UUID</span>
                <input name="uuid" value="\${escapeHtml(user.uuid)}" class="mono"></label>
              <label class="field"><span class="lbl">\u0631\u0645\u0632 Trojan</span>
                <input name="trojan_password" value="\${escapeHtml(user.trojan_password)}" class="mono"></label>
              <label class="field"><span class="lbl">\u0631\u0645\u0632 Shadowsocks</span>
                <input name="ss_password" value="\${escapeHtml(user.ss_password)}" class="mono"></label>
            </details>\`
          : ''
      }
    </form>\`;

  const m = modal({
    title: id ? \`\u0648\u06CC\u0631\u0627\u06CC\u0634 \${user?.name || ''}\` : '\u06A9\u0627\u0631\u0628\u0631 \u062C\u062F\u06CC\u062F',
    body,
    footer: \`<button class="btn ghost" data-close>\u0627\u0646\u0635\u0631\u0627\u0641</button>
      <button class="btn primary" data-save>\${id ? '\u0630\u062E\u06CC\u0631\u0647 \u062A\u063A\u06CC\u06CC\u0631\u0627\u062A' : '\u0633\u0627\u062E\u062A \u06A9\u0627\u0631\u0628\u0631'}</button>\`,
  });

  qs('[data-save]', m.overlay).addEventListener('click', async (e) => {
    const form = qs('#user-form', m.overlay);
    if (!form.reportValidity()) return;
    const fd = new FormData(form);
    const payload = {
      name: fd.get('name'),
      protocols: ['vless', 'trojan', 'ss'].filter((p) => fd.get(\`proto_\${p}\`)),
      quota_gb: Number(fd.get('quota_gb')) || 0,
      max_conns: Number(fd.get('max_conns')) || 0,
      enabled: fd.get('enabled') === 'on',
      note: fd.get('note') || '',
      expires_at: fromDatetimeLocal(fd.get('expires_at')),
    };
    if (fd.get('uuid')) payload.uuid = fd.get('uuid');
    if (fd.get('trojan_password')) payload.trojan_password = fd.get('trojan_password');
    if (fd.get('ss_password')) payload.ss_password = fd.get('ss_password');

    const btn = e.currentTarget;
    setBusy(btn, true);
    try {
      if (id) {
        await api(\`/api/users/\${id}\`, { method: 'PATCH', body: payload });
        toast('\u06A9\u0627\u0631\u0628\u0631 \u0628\u0631\u0648\u0632\u0631\u0633\u0627\u0646\u06CC \u0634\u062F', 'success');
      } else {
        const res = await api('/api/users', { method: 'POST', body: payload });
        toast('\u06A9\u0627\u0631\u0628\u0631 \u0633\u0627\u062E\u062A\u0647 \u0634\u062F', 'success');
        m.close();
        openUserDetail(res.user.id).catch(() => {});
        const view = qs('#view');
        if (view && location.hash.includes('users')) load(view);
        return;
      }
      m.close();
      const view = qs('#view');
      if (view) load(view);
    } catch (err) {
      toast(err.message, 'error');
    } finally {
      setBusy(btn, false);
    }
  });
}

/* ---------------------------- details -------------------------------- */

export async function openUserDetail(id) {
  const { user, series } = await api(\`/api/users/\${id}\`);
  const logs = await api(\`/api/users/\${id}/logs?page=1\`).catch(() => ({ logs: [] }));
  const links = user.links || {};
  const endpoint = user.endpoint || {};
  const subLinks = user.sub_links || {};

  const linkBlock = (label, value) =>
    value
      ? \`<label class="field"><span class="lbl">\${label}</span>
          \${\`<div class="copy-field">
            <input id="lnk-\${label.replace(/\\s/g, '')}" readonly value="\${escapeHtml(value)}" class="mono">
            <button class="btn sm" data-copy="lnk-\${label.replace(/\\s/g, '')}">\u06A9\u067E\u06CC</button>
          </div>\`}</label>\`
      : '';

  const ss = links.ss;
  const body = \`
    <div class="row between" style="margin-bottom:12px">
      <div>
        <h2 style="margin:0">\${escapeHtml(user.name)}</h2>
        <div class="tiny muted">\${statusBadge(user.enabled ? user.status : 'disabled')}
          \${user.expires_at ? \` \xB7 \u0627\u0646\u0642\u0636\u0627: \${fmtDate(user.expires_at, { withTime: false })}\` : ' \xB7 \u0628\u062F\u0648\u0646 \u0627\u0646\u0642\u0636\u0627'}</div>
      </div>
      <div class="qr-box"><img alt="QR" src="/qr/\${user.sub_token}/vless" style="width:130px;height:130px">
      </div>
    </div>

    <div class="grid cols-3" style="gap:10px;margin-bottom:14px">
      <div class="card stat" style="padding:12px"><div class="stat-label">\u0645\u0635\u0631\u0641</div>
        <div class="stat-value" style="font-size:1.1rem">\${fmtBytes(user.used_bytes)}</div>
        <div class="stat-hint">\u0627\u0632 \${user.labels.quota}</div></div>
      <div class="card stat" style="padding:12px"><div class="stat-label">\u0622\u062E\u0631\u06CC\u0646 \u0627\u062A\u0635\u0627\u0644</div>
        <div class="stat-value" style="font-size:1.1rem">\${user.last_seen_at ? fmtRelative(user.last_seen_at) : '\u2014'}</div>
        <div class="stat-hint mono">\${escapeHtml(user.last_ip || '')}</div></div>
      <div class="card stat" style="padding:12px"><div class="stat-label">\u062A\u0639\u062F\u0627\u062F \u0627\u062A\u0635\u0627\u0644</div>
        <div class="stat-value" style="font-size:1.1rem">\${fmtNumber(user.total_conns)}</div>
        <div class="stat-hint">\u06A9\u0644 \u0627\u062A\u0635\u0627\u0644\u200C\u0647\u0627</div></div>
    </div>

    \${chart(series || [])}

    <h3 style="margin-top:16px">\u06A9\u0627\u0646\u0641\u06CC\u06AF\u200C\u0647\u0627</h3>
    \${linkBlock('VLESS', links.vless)}
    \${linkBlock('Trojan', links.trojan)}
    \${
      ss
        ? \`<div class="card" style="margin-top:8px;padding:12px">
            <div class="row between"><b class="tiny">Shadowsocks (\${escapeHtml(ss.method)})</b>
              <button class="btn sm" data-copy-value="\${escapeHtml(ss.uri)}">\u06A9\u067E\u06CC URI</button></div>
            <dl class="kv" style="margin-top:8px">
              <dt>\u0633\u0631\u0648\u0631</dt><dd class="mono">\${escapeHtml(ss.server)}</dd>
              <dt>\u067E\u0648\u0631\u062A</dt><dd class="mono">\${ss.port}</dd>
              <dt>\u0631\u0645\u0632</dt><dd class="mono">\${escapeHtml(ss.password)}</dd>
              <dt>\u0645\u0633\u06CC\u0631 WS</dt><dd class="mono">\${escapeHtml(ss.path)}</dd>
              <dt>Host/SNI</dt><dd class="mono">\${escapeHtml(ss.host)}</dd>
            </dl>
            <p class="tiny muted">\u0628\u0631\u0627\u06CC Shadowsocks \u0627\u0632 \u067E\u0631\u0648\u0641\u0627\u06CC\u0644 Clash \u06CC\u0627 sing-box \u0627\u0633\u062A\u0641\u0627\u062F\u0647 \u06A9\u0646\u06CC\u062F\u061B URI \u0633\u0627\u062F\u0647 \u062A\u0631\u0646\u0633\u067E\u0648\u0631\u062A WS \u0631\u0627 \u067E\u0634\u062A\u06CC\u0628\u0627\u0646\u06CC \u0646\u0645\u06CC\u200C\u06A9\u0646\u062F.</p>
          </div>\`
        : ''
    }

    <h3 style="margin-top:18px">\u0644\u06CC\u0646\u06A9 \u0627\u0634\u062A\u0631\u0627\u06A9 (Subscription)</h3>
    <div class="grid cols-2" style="gap:8px">
      \${linkBlock('Base64', subLinks.base64)}
      \${linkBlock('Clash', subLinks.clash)}
      \${linkBlock('sing-box', subLinks.singbox)}
      \${linkBlock('V2Ray JSON', subLinks.v2ray)}
    </div>

    <h3 style="margin-top:18px">\u0634\u0646\u0627\u0633\u0647\u200C\u0647\u0627</h3>
    <div class="grid cols-2" style="gap:8px">
      \${linkBlock('UUID', user.uuid)}
      \${linkBlock('\u0631\u0645\u0632 Trojan', user.trojan_password)}
    </div>

    <h3 style="margin-top:18px">\u0622\u062E\u0631\u06CC\u0646 \u0627\u062A\u0635\u0627\u0644\u200C\u0647\u0627</h3>
    \${
      (logs.logs || []).length
        ? \`<div class="table-wrap"><table style="min-width:0"><thead><tr>
            <th>\u0632\u0645\u0627\u0646</th><th>\u067E\u0631\u0648\u062A\u06A9\u0644</th><th>\u0645\u0642\u0635\u062F</th><th>\u062D\u062C\u0645</th><th>\u0645\u062F\u062A</th></tr></thead>
            <tbody>\${(logs.logs || [])
              .slice(0, 8)
              .map(
                (l) => \`<tr>
                  <td class="tiny">\${fmtDate(l.started_at)}</td>
                  <td><span class="badge proto">\${escapeHtml(l.proto || '')}</span></td>
                  <td class="mono tiny">\${escapeHtml(l.host || '')}:\${l.port || ''}</td>
                  <td class="tiny">\u2191\${fmtBytes(l.up_bytes)} \u2193\${fmtBytes(l.down_bytes)}</td>
                  <td class="tiny">\${l.duration || 0}s</td>
                </tr>\`,
              )
              .join('')}</tbody></table></div>\`
        : '<p class="tiny muted">\u0627\u062A\u0635\u0627\u0644\u06CC \u062B\u0628\u062A \u0646\u0634\u062F\u0647 \u0627\u0633\u062A.</p>'
    }
  \`;

  const m = modal({
    title: '\u062C\u0632\u0626\u06CC\u0627\u062A \u06A9\u0627\u0631\u0628\u0631',
    body,
    wide: true,
    footer: \`<button class="btn ghost" data-close>\u0628\u0633\u062A\u0646</button>
      <button class="btn" data-rotate>\u{1F504} \u062A\u0648\u06A9\u0646 \u062C\u062F\u06CC\u062F</button>
      <button class="btn" data-reset>\u0631\u06CC\u0633\u062A \u0645\u0635\u0631\u0641</button>
      <button class="btn" data-edit>\u0648\u06CC\u0631\u0627\u06CC\u0634</button>
      <button class="btn primary" data-copy-sub>\u06A9\u067E\u06CC \u0644\u06CC\u0646\u06A9 \u0627\u0634\u062A\u0631\u0627\u06A9</button>\`,
  });

  bindCopyButtons(m.overlay);
  on(m.overlay, '[data-copy-value]', 'click', (e, btn) => copy(btn.dataset.copyValue));
  qs('[data-edit]', m.overlay).addEventListener('click', () => {
    m.close();
    openUserModal(id);
  });
  qs('[data-reset]', m.overlay).addEventListener('click', async () => {
    if (!(await confirmDialog('\u0645\u0635\u0631\u0641 \u0627\u06CC\u0646 \u06A9\u0627\u0631\u0628\u0631 \u0635\u0641\u0631 \u0634\u0648\u062F\u061F'))) return;
    await api(\`/api/users/\${id}/reset\`, { method: 'POST' });
    toast('\u0645\u0635\u0631\u0641 \u0631\u06CC\u0633\u062A \u0634\u062F', 'success');
    m.close();
    const view = qs('#view');
    if (view && location.hash.includes('users')) load(view);
  });
  qs('[data-copy-sub]', m.overlay).addEventListener('click', () => copy(subLinks.base64 || ''));
  qs('[data-rotate]', m.overlay).addEventListener('click', async () => {
    if (!(await confirmDialog('\u062A\u0648\u06A9\u0646 \u0627\u0634\u062A\u0631\u0627\u06A9 \u0639\u0648\u0636 \u0634\u0648\u062F\u061F \u0644\u06CC\u0646\u06A9\u200C\u0647\u0627\u06CC \u0642\u0628\u0644\u06CC \u0627\u0632 \u06A9\u0627\u0631 \u0645\u06CC\u200C\u0627\u0641\u062A\u0646\u062F.'))) return;
    const res = await api(\`/api/users/\${id}/token\`, { method: 'POST' });
    toast('\u062A\u0648\u06A9\u0646 \u062C\u062F\u06CC\u062F \u0633\u0627\u062E\u062A\u0647 \u0634\u062F', 'success');
    m.close();
    openUserDetail(id).catch((e) => toast(e.message, 'error'));
    void res;
  });
  return m;
}
`,"/index.html":`<!doctype html>
<html lang="fa" dir="rtl" data-theme="dark">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <meta name="color-scheme" content="dark light" />
    <title>\u0633\u0631\u0648\u06CC\u0633 \u0627\u0645\u0646 \u0627\u062A\u0635\u0627\u0644</title>
    <meta name="description" content="\u067E\u0646\u0644 \u0648 \u0633\u0631\u0648\u0631 \u06A9\u0627\u0646\u0641\u06CC\u06AF\u200C\u0647\u0627\u06CC \u0627\u0645\u0646 \u0631\u0648\u06CC Cloudflare Workers" />
    <link rel="stylesheet" href="/assets/style.css" />
    <link
      rel="icon"
      href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 64 64'%3E%3Crect width='64' height='64' rx='16' fill='%236d8cff'/%3E%3Cpath d='M20 34l8 8 16-18' stroke='white' stroke-width='6' fill='none' stroke-linecap='round' stroke-linejoin='round'/%3E%3C/svg%3E"
    />
    <style>
      .hero {
        max-width: 980px;
        margin: 0 auto;
        padding: 70px 22px 30px;
        text-align: center;
      }
      .hero h1 {
        font-size: clamp(1.8rem, 4vw, 2.7rem);
        margin-bottom: 14px;
        background: linear-gradient(135deg, #fff, #9db1ff);
        -webkit-background-clip: text;
        background-clip: text;
        color: transparent;
      }
      [data-theme="light"] .hero h1 {
        background: linear-gradient(135deg, #1b2a5e, #6d8cff);
        -webkit-background-clip: text;
        background-clip: text;
      }
      .hero p.lead {
        color: var(--muted);
        max-width: 620px;
        margin: 0 auto 26px;
        font-size: 1rem;
      }
      .features {
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(230px, 1fr));
        gap: 14px;
        max-width: 980px;
        margin: 30px auto 60px;
        padding: 0 22px;
      }
      .feature {
        background: var(--card);
        border: 1px solid var(--border);
        border-radius: 16px;
        padding: 18px;
      }
      .feature .ico {
        font-size: 1.4rem;
        margin-bottom: 8px;
      }
      .feature b {
        display: block;
        margin-bottom: 6px;
      }
      .feature span {
        color: var(--muted);
        font-size: 0.8rem;
      }
      .status-pill {
        display: inline-flex;
        align-items: center;
        gap: 8px;
        padding: 6px 14px;
        border-radius: 999px;
        border: 1px solid var(--border-strong);
        background: var(--accent-soft);
        font-size: 0.78rem;
        margin-bottom: 18px;
      }
      .dot {
        width: 8px;
        height: 8px;
        border-radius: 50%;
        background: #2fbf87;
        box-shadow: 0 0 0 4px rgba(47, 191, 135, 0.16);
      }
      .cta {
        display: flex;
        gap: 10px;
        justify-content: center;
        flex-wrap: wrap;
      }
      footer {
        text-align: center;
        color: var(--muted-2);
        font-size: 0.75rem;
        padding: 20px;
        border-top: 1px solid var(--border);
        max-width: 980px;
        margin: 0 auto;
      }
    </style>
  </head>
  <body>
    <section class="hero">
      <div class="status-pill"><span class="dot"></span><span id="status-text">\u062F\u0631 \u062D\u0627\u0644 \u0628\u0631\u0631\u0633\u06CC \u0648\u0636\u0639\u06CC\u062A\u2026</span></div>
      <h1 id="hero-title">\u0627\u062A\u0635\u0627\u0644 \u0627\u0645\u0646\u060C \u0633\u0631\u06CC\u0639 \u0648 \u0628\u062F\u0648\u0646 \u0633\u0631\u0648\u0631</h1>
      <p class="lead" id="hero-desc">
        \u06A9\u0627\u0646\u0641\u06CC\u06AF\u200C\u0647\u0627\u06CC VLESS\u060C Trojan \u0648 Shadowsocks \u0631\u0648\u06CC \u0634\u0628\u06A9\u0647 Cloudflare \u2014 \u0628\u0627 \u067E\u0646\u0644 \u0645\u062F\u06CC\u0631\u06CC\u062A \u06A9\u0627\u0645\u0644\u060C
        \u0645\u062D\u062F\u0648\u062F\u06CC\u062A \u062D\u062C\u0645\u060C \u062A\u0627\u0631\u06CC\u062E \u0627\u0646\u0642\u0636\u0627 \u0648 \u0644\u06CC\u0646\u06A9 \u0627\u0634\u062A\u0631\u0627\u06A9 \u062E\u0648\u062F\u06A9\u0627\u0631.
      </p>
      <div class="cta">
        <a class="btn primary" href="/panel">\u0648\u0631\u0648\u062F \u0628\u0647 \u067E\u0646\u0644 \u0645\u062F\u06CC\u0631\u06CC\u062A</a>
        <a class="btn" href="/health" target="_blank" rel="noopener">\u0648\u0636\u0639\u06CC\u062A \u0633\u0631\u0648\u06CC\u0633</a>
      </div>
    </section>

    <div class="features">
      <div class="feature">
        <div class="ico">\u26A1</div>
        <b>\u0628\u062F\u0648\u0646 \u0646\u06CC\u0627\u0632 \u0628\u0647 \u0633\u0631\u0648\u0631</b>
        <span>\u0631\u0648\u06CC Cloudflare Workers \u0627\u062C\u0631\u0627 \u0645\u06CC\u200C\u0634\u0648\u062F\u061B \u0646\u0635\u0628\u060C \u0646\u06AF\u0647\u062F\u0627\u0631\u06CC \u0648 \u0622\u06CC\u200C\u067E\u06CC \u0633\u0631\u0648\u0631 \u0644\u0627\u0632\u0645 \u0646\u06CC\u0633\u062A.</span>
      </div>
      <div class="feature">
        <div class="ico">\u{1F9E9}</div>
        <b>\u0633\u0647 \u067E\u0631\u0648\u062A\u06A9\u0644 \u062F\u0631 \u06CC\u06A9 \u062F\u0627\u0645\u0646\u0647</b>
        <span>VLESS\u060C Trojan \u0648 Shadowsocks \u0647\u0645\u06AF\u06CC \u0631\u0648\u06CC \u06CC\u06A9 \u0645\u0633\u06CC\u0631 WebSocket \u0628\u0627 \u062A\u0634\u062E\u06CC\u0635 \u062E\u0648\u062F\u06A9\u0627\u0631.</span>
      </div>
      <div class="feature">
        <div class="ico">\u{1F4CA}</div>
        <b>\u0645\u062F\u06CC\u0631\u06CC\u062A \u06A9\u0627\u0645\u0644 \u06A9\u0627\u0631\u0628\u0631\u0627\u0646</b>
        <span>\u062D\u062C\u0645\u060C \u0627\u0646\u0642\u0636\u0627\u060C \u0627\u062A\u0635\u0627\u0644 \u0647\u0645\u0632\u0645\u0627\u0646\u060C \u0634\u0645\u0627\u0631\u0634 \u062A\u0631\u0627\u0641\u06CC\u06A9 \u0648 \u0644\u0627\u06AF \u0627\u062A\u0635\u0627\u0644\u200C\u0647\u0627.</span>
      </div>
      <div class="feature">
        <div class="ico">\u{1F517}</div>
        <b>\u0644\u06CC\u0646\u06A9 \u0627\u0634\u062A\u0631\u0627\u06A9 \u0647\u0648\u0634\u0645\u0646\u062F</b>
        <span>Base64\u060C Clash \u0648 sing-box \u0628\u0627 \u0647\u062F\u0631\u0647\u0627\u06CC \u0627\u0633\u062A\u0627\u0646\u062F\u0627\u0631\u062F Subscription-Userinfo.</span>
      </div>
    </div>

    <footer>
      <span id="foot-note">Powered by Cloudflare Workers \xB7 D1 \xB7 KV</span>
    </footer>

    <script>
      (async () => {
        try {
          const res = await fetch('/api/public/info');
          const data = await res.json();
          if (data.ok) {
            document.title = data.title || document.title;
            if (data.title) document.getElementById('hero-title').textContent = data.title;
            if (data.description) document.getElementById('hero-desc').textContent = data.description;
            document.getElementById('status-text').textContent = data.maintenance
              ? '\u0633\u0631\u0648\u06CC\u0633 \u062F\u0631 \u062D\u0627\u0644 \u062A\u0639\u0645\u06CC\u0631\u0627\u062A \u0627\u0633\u062A'
              : \`\u0633\u0631\u0648\u06CC\u0633 \u0641\u0639\u0627\u0644 \u0627\u0633\u062A \xB7 \${data.users ?? 0} \u06A9\u0627\u0631\u0628\u0631\`;
            if (data.landing_message) {
              const p = document.createElement('p');
              p.className = 'lead';
              p.textContent = data.landing_message;
              document.querySelector('.hero').insertBefore(p, document.querySelector('.cta'));
            }
            if (data.maintenance) {
              document.querySelector('.dot').style.background = '#f0b429';
            }
          }
        } catch (e) {
          document.getElementById('status-text').textContent = '\u0627\u062A\u0635\u0627\u0644 \u0628\u0647 \u0633\u0631\u0648\u06CC\u0633 \u0628\u0631\u0642\u0631\u0627\u0631 \u0646\u0634\u062F';
        }
      })();
    <\/script>
  </body>
</html>
`,"/panel.html":`<!doctype html>
<html lang="fa" dir="rtl" data-theme="dark">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <meta name="robots" content="noindex, nofollow" />
    <meta name="color-scheme" content="dark light" />
    <title>\u067E\u0646\u0644 \u0645\u062F\u06CC\u0631\u06CC\u062A VPN</title>
    <link rel="stylesheet" href="/assets/style.css" />
    <link
      rel="icon"
      href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 64 64'%3E%3Crect width='64' height='64' rx='16' fill='%236d8cff'/%3E%3Cpath d='M20 34l8 8 16-18' stroke='white' stroke-width='6' fill='none' stroke-linecap='round' stroke-linejoin='round'/%3E%3C/svg%3E"
    />
  </head>
  <body>
    <div id="app">
      <div class="loading" style="min-height: 100vh">
        <div class="spinner"></div>
      </div>
    </div>
    <button
      class="btn icon ghost"
      id="theme-toggle"
      title="\u062A\u063A\u06CC\u06CC\u0631 \u062A\u0645"
      style="position: fixed; top: 14px; left: 14px; z-index: 50"
    >
      \u{1F319}
    </button>
    <script type="module" src="/assets/app.js"><\/script>
  </body>
</html>
`,"/robots.txt":`User-agent: *
Disallow: /panel
Disallow: /api/
Disallow: /sub/
Disallow: /qr/
`};var Qs={html:"text/html; charset=utf-8",js:"text/javascript; charset=utf-8",mjs:"text/javascript; charset=utf-8",css:"text/css; charset=utf-8",json:"application/json; charset=utf-8",txt:"text/plain; charset=utf-8",svg:"image/svg+xml",png:"image/png",jpg:"image/jpeg",jpeg:"image/jpeg",gif:"image/gif",webp:"image/webp",ico:"image/x-icon",woff2:"font/woff2",map:"application/json; charset=utf-8"};function Zs(t){let e=t.lastIndexOf(".");return e===-1?"application/octet-stream":Qs[t.slice(e+1).toLowerCase()]||"application/octet-stream"}l(Zs,"mimeFor");function tr(t){let e=String(t||"/"),a=e.indexOf("?");a!==-1&&(e=e.slice(0,a));let n=e.indexOf("#");return n!==-1&&(e=e.slice(0,n)),e.startsWith("/")||(e=`/${e}`),e==="/"||e===""?"/index.html":e}l(tr,"normalize");function ze(t,{fallback:e="index.html"}={}){if(!Gt)return null;let a=tr(t),n=Gt[a];if(n===void 0){let o=`/${String(e||"index.html").replace(/^\/+/,"")}`;a=o,n=Gt[o]}if(n===void 0)return null;let s={"content-type":Zs(a),"cache-control":a.endsWith(".html")?"no-cache":"public, max-age=600","x-content-type-options":"nosniff"};return new Response(n,{headers:s})}l(ze,"serveEmbedded");function za(){return!!Gt}l(za,"hasEmbeddedAssets");async function gt(t,e){let a=Date.now();try{let n=await e();return{name:t,ok:!0,ms:Date.now()-a,detail:n}}catch(n){return{name:t,ok:!1,ms:Date.now()-a,detail:`${n?.name||"Error"}: ${n?.message||String(n)}`}}}l(gt,"probe");async function Va({env:t,assetsBinding:e,connectFn:a}){let n=[];return n.push({name:"runtime",ok:!0,detail:{userAgent:typeof navigator<"u"?"Cloudflare-Workers":"workerd",sockets:typeof a=="function"?"available":"MISSING (compatibility date too old?)",cryptoSubtle:!!globalThis.crypto?.subtle}}),n.push(await gt("env.DB binding",async()=>{if(!_t(t))throw new Error('binding "DB" is missing \u2014 add a D1 database named exactly DB');return{present:!0,hasBatch:typeof t.DB.batch=="function"}})),n.push(await gt("assets",async()=>({assetsBinding:!!e,embeddedInWorker:za()}))),n.push(await gt("raw query (SELECT 1)",async()=>await t.DB.prepare("SELECT 1 AS ok").first())),n.push(await gt("ensureSchema",async()=>(await Bt(t),"schema ready"))),n.push(await gt("tables",async()=>{let{results:s}=await t.DB.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' AND name NOT LIKE '_cf_%' ORDER BY name").all();return(s||[]).map(o=>o.name)})),n.push(await gt("settings",async()=>{let s=await q(t);return{keys:Object.keys(s||{}).length,ws_path:s?.ws_path}})),n.push(await gt("admin accounts",async()=>({count:await X(t)}))),{ok:n.every(s=>s.ok),version:"1.0.0",now:Math.floor(Date.now()/1e3),checks:n}}l(Va,"runDiagnostics");function ye(t){return String(t??"").replace(/[&<>"']/g,e=>{switch(e){case"&":return"&amp;";case"<":return"&lt;";case">":return"&gt;";case'"':return"&quot;";default:return"&#39;"}})}l(ye,"escapeHtml");function er(t,e=6){let a=String(t?.stack||"");return a?a.split(`
`).slice(1,e+1).map(n=>n.trim()).filter(Boolean).join(`
`):""}l(er,"shortStack");var nr=["\u0627\u06AF\u0631 \u062A\u0627\u0632\u0647 \u062F\u06CC\u067E\u0644\u0648\u06CC \u06A9\u0631\u062F\u0647\u200C\u0627\u06CC\u062F \u0648 \u0647\u0646\u0648\u0632 \u0627\u062F\u0645\u06CC\u0646 \u0646\u0633\u0627\u062E\u062A\u0647\u200C\u0627\u06CC\u062F: \u0627\u06CC\u0646 \u0635\u0641\u062D\u0647 \u062E\u0648\u062F\u0634 \u0645\u0634\u06A9\u0644 \u0648\u0627\u0642\u0639\u06CC \u0631\u0627 \u067E\u0627\u06CC\u06CC\u0646 \u0646\u0634\u0627\u0646 \u0645\u06CC\u200C\u062F\u0647\u062F \u2014 \u0647\u0645\u0627\u0646 \u0645\u062A\u0646 \u0631\u0627 \u0628\u0631\u0627\u06CC \u067E\u0634\u062A\u06CC\u0628\u0627\u0646\u06CC \u0628\u0641\u0631\u0633\u062A\u06CC\u062F.","\u0645\u0647\u0645\u200C\u062A\u0631\u06CC\u0646 \u062D\u062F\u0633: binding \u062F\u06CC\u062A\u0627\u0628\u06CC\u0633 \u062F\u0631\u0633\u062A \u0646\u06CC\u0633\u062A. \u062F\u0631 \u062F\u0627\u0634\u0628\u0648\u0631\u062F Cloudflare \u2192 Workers & Pages \u2192 Worker \u0634\u0645\u0627 \u2192 Settings \u2192 Bindings \u0628\u0627\u06CC\u062F \u06CC\u06A9 D1 \u0628\u0627 \u0646\u0627\u0645 \u0645\u062A\u063A\u06CC\u0631 \u062F\u0642\u06CC\u0642\u0627\u064B DB \u0648\u062C\u0648\u062F \u062F\u0627\u0634\u062A\u0647 \u0628\u0627\u0634\u062F.","\u062D\u062F\u0633 \u062F\u0648\u0645: \u0646\u0633\u062E\u0647\u200C\u06CC \u06A9\u062F \u0642\u062F\u06CC\u0645\u06CC \u0627\u0633\u062A. \u062F\u0648\u0628\u0627\u0631\u0647 \u062F\u06CC\u067E\u0644\u0648\u06CC \u06A9\u0646\u06CC\u062F (npm run deploy \u06CC\u0627 \u062F\u06A9\u0645\u0647 Deploy) \u062A\u0627 \u0622\u062E\u0631\u06CC\u0646 \u0646\u0633\u062E\u0647 \u0631\u0648\u06CC Worker \u0628\u0646\u0634\u06CC\u0646\u062F.","\u062D\u062F\u0633 \u0633\u0648\u0645: \u062F\u06CC\u062A\u0627\u0628\u06CC\u0633 \u067E\u0627\u06A9/\u062D\u0630\u0641 \u0634\u062F\u0647 \u0627\u0633\u062A. \u06CC\u06A9 \u062F\u06CC\u062A\u0627\u0628\u06CC\u0633 D1 \u0628\u0627 \u0646\u0627\u0645 vpn_panel \u0628\u0633\u0627\u0632\u06CC\u062F \u0648 \u0628\u0647 Worker \u0648\u0635\u0644 \u06A9\u0646\u06CC\u062F\u061B \u062C\u062F\u0648\u0644\u200C\u0647\u0627 \u062E\u0648\u062F\u06A9\u0627\u0631 \u0633\u0627\u062E\u062A\u0647 \u0645\u06CC\u200C\u0634\u0648\u0646\u062F."];function Xa({error:t,path:e,database:a,assets:n,verbose:s=!0}){let o=String(t?.message||t||"unknown error"),i=String(t?.name||"Error"),r=s?er(t):"";return`<!doctype html>
<html lang="fa" dir="rtl">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>\u062E\u0637\u0627\u06CC \u0627\u062C\u0631\u0627\u06CC Worker</title>
<style>
  :root{color-scheme:dark}
  *{box-sizing:border-box}
  body{margin:0;font-family:system-ui,-apple-system,"Segoe UI",Tahoma,sans-serif;background:#0b1020;color:#e6e9f5;line-height:1.9}
  .wrap{max-width:820px;margin:0 auto;padding:28px 20px 64px}
  .card{background:#131a2f;border:1px solid #24304f;border-radius:16px;padding:22px;margin-bottom:18px}
  h1{font-size:22px;margin:0 0 6px}
  .sub{color:#93a0c0;font-size:14px;margin:0}
  .badge{display:inline-block;background:#3a1220;color:#ff9db1;border:1px solid #6b2233;border-radius:999px;padding:2px 12px;font-size:13px;margin-bottom:14px}
  table{width:100%;border-collapse:collapse;font-size:14px}
  th,td{text-align:right;padding:8px 6px;border-bottom:1px solid #202b45;vertical-align:top}
  th{color:#93a0c0;font-weight:600;width:42%}
  code,pre{font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;direction:ltr;text-align:left}
  pre{background:#0a0f1e;border:1px solid #1e2a45;border-radius:10px;padding:12px;overflow:auto;font-size:12.5px;line-height:1.6}
  ol{padding-inline-start:20px;margin:8px 0 0}
  li{margin-bottom:8px;font-size:14.5px}
  a{color:#7aa2ff}
  .muted{color:#7c89a8;font-size:13px}
</style>
</head>
<body>
<div class="wrap">
  <div class="card">
    <div class="badge">Error 1101 \xB7 Worker threw exception</div>
    <h1>\u06CC\u06A9 \u062E\u0637\u0627\u06CC \u067E\u06CC\u0634\u200C\u0628\u06CC\u0646\u06CC\u200C\u0646\u0634\u062F\u0647 \u0631\u062E \u062F\u0627\u062F</h1>
    <p class="sub">\u0627\u06CC\u0646 \u0635\u0641\u062D\u0647 \u0631\u0627 \u062E\u0648\u062F\u0650 \u067E\u0646\u0644 \u0633\u0627\u062E\u062A\u0647 \u062A\u0627 \u0628\u0647\u200C\u062C\u0627\u06CC \u067E\u06CC\u0627\u0645 \u0645\u0628\u0647\u0645 \u06A9\u0644\u0648\u062F\u0641\u0644\u0631\u060C \u0639\u0644\u062A \u0648\u0627\u0642\u0639\u06CC \u0631\u0627 \u0628\u0628\u06CC\u0646\u06CC\u062F.</p>
  </div>

  <div class="card">
    <table>
      ${[["\u0645\u0633\u06CC\u0631 \u062F\u0631\u062E\u0648\u0627\u0633\u062A",e||"/"],["\u0646\u0648\u0639 \u062E\u0637\u0627",i],["\u067E\u06CC\u0627\u0645",o],["\u0627\u062A\u0635\u0627\u0644 \u062F\u06CC\u062A\u0627\u0628\u06CC\u0633 (DB)",a?"\u2705 \u0648\u0635\u0644 \u0627\u0633\u062A":"\u274C \u0648\u0635\u0644 \u0646\u06CC\u0633\u062A"],["\u0641\u0627\u06CC\u0644\u200C\u0647\u0627\u06CC \u0627\u0633\u062A\u0627\u062A\u06CC\u06A9 (ASSETS)",n?"\u2705 \u0647\u0633\u062A":"\u2014 (\u0646\u0633\u062E\u0647\u200C\u06CC \u062A\u06A9\u200C\u0641\u0627\u06CC\u0644\u06CC)"]].map(([u,b])=>`<tr><th>${ye(u)}</th><td><code>${ye(b)}</code></td></tr>`).join("")}
    </table>
    ${r?`<p class="muted" style="margin:14px 0 6px">\u0645\u0633\u06CC\u0631 \u062E\u0637\u0627 (stack):</p><pre>${ye(r)}</pre>`:""}
  </div>

  <div class="card">
    <h1 style="font-size:17px">\u0686\u0647 \u06A9\u0627\u0631 \u06A9\u0646\u0645\u061F</h1>
    <ol>${nr.map(u=>`<li>${ye(u)}</li>`).join("")}</ol>
    <p class="muted">\u0628\u0631\u0627\u06CC \u0644\u0627\u06AF \u06A9\u0627\u0645\u0644: \u062F\u0627\u0634\u0628\u0648\u0631\u062F Cloudflare \u2192 Workers &amp; Pages \u2192 Worker \u0634\u0645\u0627 \u2192 <b>Logs</b> \u2192 Live\u060C \u0628\u0639\u062F \u0635\u0641\u062D\u0647 \u0631\u0627 \u0631\u0641\u0631\u0634 \u06A9\u0646\u06CC\u062F. \u06CC\u0627 \u062F\u0631 \u062A\u0631\u0645\u06CC\u0646\u0627\u0644: <code>npx wrangler tail</code></p>
  </div>
</div>
</body>
</html>`}l(Xa,"crashPage");var Ka={"content-type":"text/html; charset=utf-8","cache-control":"no-store","x-content-type-options":"nosniff","x-robots-tag":"noindex"};function Ve(t){if(!t)return"\u0646\u0627\u0645\u062D\u062F\u0648\u062F";try{return new Intl.DateTimeFormat("fa-IR-u-ca-persian",{dateStyle:"medium"}).format(new Date(t*1e3))}catch{return new Date(t*1e3).toISOString().slice(0,10)}}l(Ve,"jalali");function Ya({user:t,settings:e,url:a}){let n=mt(t),s=J(e,t,a),o=a.origin,i=Number(t.quota_bytes)||0,r=Number(t.used_bytes)||0,c=i>0?Math.min(100,Math.round(r/i*100)):0,u=i>0?Math.max(0,i-r):-1,b=ht(e,a),d={active:["\u0641\u0639\u0627\u0644","#2fbf87"],disabled:["\u063A\u06CC\u0631\u0641\u0639\u0627\u0644 \u2014 \u0628\u0627 \u067E\u0634\u062A\u06CC\u0628\u0627\u0646\u06CC \u062A\u0645\u0627\u0633 \u0628\u06AF\u06CC\u0631\u06CC\u062F","#f0b429"],expired:["\u0645\u0646\u0642\u0636\u06CC \u0634\u062F\u0647","#ef5f6b"],depleted:["\u062D\u062C\u0645 \u062A\u0645\u0627\u0645 \u0634\u062F\u0647","#ef5f6b"]}[n]||["\u0646\u0627\u0645\u0634\u062E\u0635","#93a0c2"],p=l((x,k)=>k?`<div class="link-row">
           <div class="link-label">${x}</div>
           <code>${G(k)}</code>
           <button class="copy" data-copy="${G(k)}">\u06A9\u067E\u06CC</button>
         </div>`:"","linkRow");return`<!doctype html>
<html lang="fa" dir="rtl"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex,nofollow"><title>\u062D\u0633\u0627\u0628 \u0645\u0646 \u2014 ${G(e.panel_title||"VPN")}</title>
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
      <h1 style="margin:0">${G(t.name)}</h1>
      <div class="tiny muted">${G(e.panel_title||"")} \xB7 ${G(b.host)}</div>
    </div>
    <span class="pill" style="color:${d[1]}">\u25CF ${d[0]}</span>
  </div>

  <div class="grid2">
    <div class="card">
      <div class="card-head"><h2 style="margin:0">\u0645\u0635\u0631\u0641 \u0645\u0646</h2></div>
      <div class="big">${W(r)} <span class="tiny muted">\u0627\u0632 ${i>0?W(i):"\u0646\u0627\u0645\u062D\u062F\u0648\u062F"}</span></div>
      ${i>0?`<div class="bar"><i style="width:${c}%"></i></div>`:""}
      <dl class="kv" style="margin-top:12px">
        <dt>\u0628\u0627\u0642\u06CC\u0645\u0627\u0646\u062F\u0647</dt><dd>${u>=0?W(u):"\u0646\u0627\u0645\u062D\u062F\u0648\u062F"}</dd>
        <dt>\u062A\u0627\u0631\u06CC\u062E \u0627\u0646\u0642\u0636\u0627</dt><dd>${Ve(Number(t.expires_at)||0)}</dd>
        <dt>\u0622\u062E\u0631\u06CC\u0646 \u0627\u062A\u0635\u0627\u0644</dt><dd>${t.last_seen_at?Ve(Number(t.last_seen_at)):"\u2014"}</dd>
      </dl>
    </div>

    <div class="card center">
      <div class="card-head" style="justify-content:center"><h2 style="margin:0">\u0627\u0633\u06A9\u0646 \u06A9\u0646\u06CC\u062F</h2></div>
      <div class="qr"><img alt="QR" src="/qr/${encodeURIComponent(t.sub_token)}/vless"></div>
      <div class="tiny muted">VLESS</div>
      <div class="qr" style="margin-top:10px"><img alt="QR" src="/qr/${encodeURIComponent(t.sub_token)}/sub"></div>
      <div class="tiny muted">\u0644\u06CC\u0646\u06A9 \u0627\u0634\u062A\u0631\u0627\u06A9</div>
    </div>
  </div>

  <div class="card" style="margin-top:16px">
    <div class="card-head"><h2 style="margin:0">\u06A9\u0627\u0646\u0641\u06CC\u06AF\u200C\u0647\u0627</h2>
      <span class="tiny muted">\u062F\u0631 \u06A9\u0644\u0627\u06CC\u0646\u062A Import \u06A9\u0646\u06CC\u062F</span></div>
    ${p("VLESS",s.links.vless)}
    ${p("Trojan",s.links.trojan)}
    ${p("\u0627\u0634\u062A\u0631\u0627\u06A9",`${o}/sub/${t.sub_token}`)}
    ${p("Clash",`${o}/sub/${t.sub_token}?target=clash`)}
    ${p("sing-box",`${o}/sub/${t.sub_token}?target=singbox`)}
    ${s.links.ss?`<div class="tiny muted" style="margin-top:10px">
             Shadowsocks: ${G(s.links.ss.method)} \xB7 \u0633\u0631\u0648\u0631 ${G(s.links.ss.server)}:${s.links.ss.port}
             \xB7 \u0631\u0645\u0632 <code>${G(s.links.ss.password)}</code> \xB7 \u0645\u0633\u06CC\u0631 <code>${G(s.links.ss.path)}</code>
             (\u0628\u0627 \u067E\u0644\u0627\u06AF\u06CC\u0646 v2ray-plugin)
           </div>`:""}
  </div>

  <p class="tiny muted center" style="margin-top:18px">
    \u0627\u06CC\u0646 \u0635\u0641\u062D\u0647 \u062E\u0635\u0648\u0635\u06CC \u0627\u0633\u062A\u061B \u0644\u0637\u0641\u0627\u064B \u0644\u06CC\u0646\u06A9 \u0622\u0646 \u0631\u0627 \u0628\u0627 \u06A9\u0633\u06CC \u0628\u0647 \u0627\u0634\u062A\u0631\u0627\u06A9 \u0646\u06AF\u0630\u0627\u0631\u06CC\u062F.
    \u0628\u0631\u0648\u0632\u0631\u0633\u0627\u0646\u06CC: ${Ve(R())}
  </p>
</div>
<script>
  document.querySelectorAll('.copy').forEach(function (btn) {
    btn.addEventListener('click', function () {
      var text = btn.getAttribute('data-copy');
      if (navigator.clipboard) navigator.clipboard.writeText(text);
      btn.textContent = '\u06A9\u067E\u06CC \u0634\u062F';
      setTimeout(function () { btn.textContent = '\u06A9\u067E\u06CC'; }, 1500);
    });
  });
<\/script>
</body></html>`}l(Ya,"renderAccountPage");var ar="1.0.0",sr="2026-12-01 14:44Z",dt={"content-type":"text/html; charset=utf-8","x-content-type-options":"nosniff","x-frame-options":"SAMEORIGIN","referrer-policy":"same-origin","permissions-policy":"geolocation=(), microphone=(), camera=()","strict-transport-security":"max-age=31536000; includeSubDomains","content-security-policy":"default-src 'self'; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; script-src 'self' 'unsafe-inline'; connect-src 'self'; frame-ancestors 'self'; base-uri 'self'; form-action 'self'"};async function Xe(t,e,{fallback:a="index.html"}={}){let n=!!t.ASSETS&&typeof t.ASSETS.fetch=="function";try{return await rr(t,e,{fallback:a,hasBinding:n})}catch(s){console.error("asset layer failed",s?.message||s);let o=ze(new URL(e.url).pathname,{fallback:a});return o||new Response(Wt({reason:"assets"}),{headers:dt})}}l(Xe,"serveAsset");async function rr(t,e,{fallback:a,hasBinding:n}){if(!n){let o=ze(new URL(e.url).pathname,{fallback:a});return o||new Response(Wt({reason:"assets"}),{headers:dt})}let s=await t.ASSETS.fetch(e);if(s.status===404){let o=new URL(e.url);return o.pathname=a.startsWith("/")?a:`/${a}`,t.ASSETS.fetch(new Request(o.toString(),e))}return s}l(rr,"serveAssetFrom");var Gi={async fetch(t,e,a){let n="/";try{return n=new URL(t.url).pathname,await or(t,e,a)}catch(s){console.error(`unhandled error on ${n}`,s?.stack||s?.message||s);let o=await X(e).then(i=>i===0).catch(()=>!0);return new Response(Xa({error:s,path:n,database:_t(e),assets:!!e?.ASSETS,verbose:o}),{status:500,headers:Ka})}},async scheduled(t,e,a){a.waitUntil((async()=>{try{await Bt(e),await ue(e),(await pe(e)).reset&&console.log("monthly traffic reset done")}catch(n){console.error("scheduled task failed",n?.message)}})())}};async function or(t,e,a){let n=new URL(t.url),s=n.pathname;if(s==="/health"||s==="/api/health")return Z({ok:!0,version:ar,build:sr,database:_t(e),now:Math.floor(Date.now()/1e3)});if(s==="/__diag")return ir(e,n);if(s==="/__boom"){if(!await Za(e,n))return ts();throw new Error("\u0627\u06CC\u0646 \u06CC\u06A9 \u062E\u0637\u0627\u06CC \u0622\u0632\u0645\u0627\u06CC\u0634\u06CC \u0627\u0633\u062A (/__boom) \u2014 \u067E\u0633 \u0635\u0641\u062D\u0647\u200C\u06CC \u062E\u0637\u0627 \u062F\u0631\u0633\u062A \u06A9\u0627\u0631 \u0645\u06CC\u200C\u06A9\u0646\u062F.")}if(!_t(e))return s.startsWith("/api/")?Z({ok:!1,error:"database_not_configured"},{status:503}):new Response(Wt({reason:"database"}),{status:503,headers:dt});try{await Bt(e)}catch(r){return console.error("schema bootstrap failed",r?.stack||r?.message),s.startsWith("/api/")?Z({ok:!1,error:"database_unavailable"},{status:503}):new Response(Wt({reason:"error",message:String(r?.message||r)}),{status:500,headers:dt})}let o;try{o=await q(e)}catch(r){console.error("settings load failed",r?.message),o={ws_path:"/ws",protocols:"vless,trojan,ss"}}if(Ge(s,o.ws_path))return Ga({request:t,env:e,ctx:a,settings:o,connectFn:Qa,url:n});if(s.startsWith("/api/"))return Ma(t,e,a,o);if(s.startsWith("/sub/")){let r=s.slice(5).split("/")[0];return r?Ia(t,e,{token:r,url:n}):new Response("not found",{status:404})}if(s.startsWith("/s/")){let r=s.slice(3).split("/")[0],c=r?await tt(e,r):null;if(!c)return new Response(Ja(),{status:404,headers:dt});let u=new Headers(dt);return u.set("cache-control","no-store"),u.set("x-robots-tag","noindex"),new Response(Ya({user:c,settings:o,url:n}),{headers:u})}if(s.startsWith("/qr/")){let r=await je({request:t,env:e,settings:o,params:{}});if(r instanceof Response){let c=new Headers(r.headers);return c.set("cache-control","no-store"),c.set("x-robots-tag","noindex"),new Response(r.body,{status:r.status,headers:c})}return r}if(s==="/"||s==="")return await lr(e)?Response.redirect(`${n.origin}/panel`,302):Number(o.landing_enabled)?Xe(e,t,{fallback:"index.html"}):Response.redirect(`${n.origin}/panel`,302);if(s==="/panel"||s==="/panel/"||s==="/dashboard"){let r=new Request(`${n.origin}/panel.html`,t),c=await Xe(e,r,{fallback:"panel.html"}),u=new Headers(c.headers);u.set("cache-control","no-store");for(let[b,d]of Object.entries(dt))u.has(b)||u.set(b,d);return new Response(c.body,{status:c.status,headers:u})}let i=await Xe(e,t,{fallback:"index.html"});return i.status===404?new Response(Ja(),{status:404,headers:dt}):i}l(or,"handleRequest");async function Za(t,e){let a=t?.DIAG_TOKEN;return a?e.searchParams.get("token")===a:await X(t).catch(()=>0)===0}l(Za,"diagAllowed");function ts(){return Z({ok:!1,error:"diag_disabled",hint:"\u0627\u06CC\u0646 \u0635\u0641\u062D\u0647 \u0641\u0642\u0637 \u0642\u0628\u0644 \u0627\u0632 \u0633\u0627\u062E\u062A \u0627\u062F\u0645\u06CC\u0646 \u0628\u0627\u0632 \u0627\u0633\u062A. \u0628\u0631\u0627\u06CC \u062F\u0633\u062A\u0631\u0633\u06CC \u0628\u0639\u062F \u0627\u0632 \u0622\u0646\u060C \u0645\u062A\u063A\u06CC\u0631 DIAG_TOKEN \u0631\u0627 \u0633\u062A \u06A9\u0646\u06CC\u062F \u0648 ?token=... \u0631\u0627 \u0627\u0636\u0627\u0641\u0647 \u06A9\u0646\u06CC\u062F."},{status:403})}l(ts,"diagDenied");async function ir(t,e){if(!await Za(t,e))return ts();let a=await Va({env:t,assetsBinding:!!t?.ASSETS,connectFn:Qa});return Z(a,{status:a.ok?200:500})}l(ir,"handleDiag");var Ke={value:!1,at:0};async function lr(t){if(Date.now()-Ke.at<3e4)return Ke.value;let e=await X(t).catch(()=>1)===0;return Ke={value:e,at:Date.now()},e}l(lr,"isFreshInstall");function Ja(){return`<!doctype html><html lang="fa" dir="rtl"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>\u06F4\u06F0\u06F4</title>
<style>body{font-family:system-ui;background:#0b1020;color:#e6e9f5;display:grid;place-items:center;height:100vh;margin:0}
a{color:#7aa2ff}</style></head>
<body><div style="text-align:center"><h1>\u06F4\u06F0\u06F4</h1><p>\u0635\u0641\u062D\u0647\u200C\u0627\u06CC \u06A9\u0647 \u062F\u0646\u0628\u0627\u0644\u0634 \u0628\u0648\u062F\u06CC\u062F \u067E\u06CC\u062F\u0627 \u0646\u0634\u062F.</p>
<a href="/panel">\u0648\u0631\u0648\u062F \u0628\u0647 \u067E\u0646\u0644</a></div></body></html>`}l(Ja,"notFoundPage");export{Gi as default};
//# sourceMappingURL=index.js.map
