/* 安全与隐私加固门禁：CSP 覆盖与白名单、外链 rel、文本转义与匿名凭证不外泄
   用法：node scripts/verify_security.js
         VERIFY_ONLINE=1 node scripts/verify_security.js  （发布后追加线上核心页 CSP 实测）
   口径：静态检查 27 个 HTML 与 js/core.js，并在本地 CDP 环境逐页实测 CSP 违规与加载失败；
         线上实测为发布后可选开关，不改动云端数据、不写入任何业务表。 */
const fs = require('fs');
const path = require('path');
const ENV = require('./lib/cdp_env');

const ROOT = path.resolve(__dirname, '..');
const SHARE = 'sharecode=W7WZC6GTFV';
const CDP = 'http://127.0.0.1:9279';
const BASE = 'http://127.0.0.1:8169';
const ONLINE = 'https://heritage-atlas-90444.app.workbuddy.host';
const ONLINE_PAGES = ['index.html', 'map.html', 'detail.html', 'ai.html', 'submit.html'];
const PROFILE = 'C:/tmp/hy-verify-sec';
const ALLOWED_HOSTS = new Set(['cdn.jsdelivr.net', 'heritage-atlas-90444.app.workbuddy.host', '*.amap.com', 'dem.rumt-zh.com']);
const ALLOWED_FORM_ACTION = new Set(["'self'", 'https://heritage-atlas-90444.app.workbuddy.host']);
const ALLOWED_CSP_TOKENS = new Set(["'self'", "'unsafe-inline'", "'none'", 'data:', 'blob:']);
const SCHEME_WILDCARD_DIRS = new Set(['img-src', 'media-src']);

const HTML_FILES = fs.readdirSync(ROOT).filter(f => f.endsWith('.html')).sort();
let pass = 0, fail = 0;
function check(cond, label) {
  if (cond) { pass++; console.log('PASS ' + label); }
  else { fail++; console.log('FAIL ' + label); }
}

function parseCSP(content) {
  const out = {};
  for (const part of String(content || '').split(';')) {
    const s = part.trim();
    if (!s) continue;
    const i = s.indexOf(' ');
    const key = (i < 0 ? s : s.slice(0, i)).toLowerCase();
    const vals = (i < 0 ? [] : s.slice(i + 1).trim().split(/\s+/));
    out[key] = vals;
  }
  return out;
}

function staticAudit() {
  let hasCSP = 0, strict = 0, whitelistOK = 0, badHosts = new Set();
  for (const f of HTML_FILES) {
    const src = fs.readFileSync(path.join(ROOT, f), 'utf8');
    const m = src.match(/<meta\s+http-equiv="Content-Security-Policy"\s+content="([^"]+)"/i);
    if (!m) continue;
    hasCSP++;
    const p = parseCSP(m[1]);
    const allVals = Object.values(p).flat();
    const formAction = p['form-action'] || [];
    const ok = (p['default-src'] || []).includes("'self'") &&
      (p['object-src'] || []).includes("'none'") &&
      (p['base-uri'] || []).includes("'self'") &&
      !allVals.includes("'unsafe-eval'") &&
      formAction.length > 0 &&
      formAction.every(v => ALLOWED_FORM_ACTION.has(v));
    if (ok) strict++;
    for (const [dir, vals] of Object.entries(p)) {
      for (const v of vals) {
        if (ALLOWED_CSP_TOKENS.has(v)) continue;
        if (v === 'https:' && SCHEME_WILDCARD_DIRS.has(dir)) continue;
        if (v.startsWith('https://')) {
          const host = v.slice(8);
          if (!ALLOWED_HOSTS.has(host)) badHosts.add(f + ':' + dir + ':' + host);
        } else {
          badHosts.add(f + ':' + dir + ':' + v);
        }
      }
    }
    if (![...badHosts].some(x => x.startsWith(f + ':'))) whitelistOK++;
  }
  check(hasCSP === HTML_FILES.length, `CSP meta 覆盖：${hasCSP}/${HTML_FILES.length} 个 HTML`);
  check(strict === HTML_FILES.length, `CSP 关键边界（default-src 'self' / object-src 'none' / base-uri 'self' / 全指令禁 unsafe-eval / form-action 限本站与云 API）：${strict}/${HTML_FILES.length}`);
  check(whitelistOK === HTML_FILES.length && badHosts.size === 0,
    `CSP 外域白名单仅含本站云 API / cdn.jsdelivr.net / *.amap.com / 平台统计域：${whitelistOK}/${HTML_FILES.length}${badHosts.size ? '，越界=' + [...badHosts].join(',') : ''}`);

  const sources = [...HTML_FILES.map(f => path.join(ROOT, f)), ...fs.readdirSync(path.join(ROOT, 'js')).filter(f => f.endsWith('.js')).map(f => path.join(ROOT, 'js', f))];
  let blank = 0, badRel = 0, winOpen = 0;
  for (const file of sources) {
    const src = fs.readFileSync(file, 'utf8');
    for (const tag of src.match(/<a\b[^>]*>/gi) || []) {
      if (!/\btarget\s*=\s*["']_blank["']/i.test(tag)) continue;
      blank++;
      const relM = tag.match(/\brel\s*=\s*["']([^"']*)["']/i);
      const rels = (relM ? relM[1] : '').toLowerCase().split(/\s+/);
      if (!rels.includes('noopener') || !rels.includes('noreferrer')) badRel++;
    }
    if (/\bwindow\.open\s*\(/.test(src)) winOpen++;
  }
  check(blank > 0 && badRel === 0, `外链 rel="noopener noreferrer"（兼容单/双引号与顺序）覆盖：${blank - badRel}/${blank}`);
  check(winOpen === 0, `无 window.open 无保护外链调用：${winOpen} 处`);

  const core = fs.readFileSync(path.join(ROOT, 'js/core.js'), 'utf8');
  const escFn = (core.match(/function esc\(s\)\s*\{[\s\S]*?\n\}/) || [])[0] || '';
  check(/&amp;/.test(escFn) && /&lt;/.test(escFn) && /&gt;/.test(escFn) && /&quot;/.test(escFn) && /&#39;/.test(escFn),
    '统一转义函数 esc() 覆盖 & < > " \' 五类字符');
  const keys = (core.match(/KEYS:\s*\[([^\]]*)\]/) || [])[1] || '';
  const keyItems = keys.split(',').map(s => s.trim().replace(/^['"]|['"]$/g, '')).filter(Boolean);
  check(keyItems.length >= 5 && !/hy_anon_device|contact|token/i.test(keys), `本机导出白名单不含匿名凭证/联系方式（≥5 项）：${keyItems.length} 项${keys ? '，' + keys : '，缺失'}`);

  const keyFiles = sources.filter(f => /wbpk_/.test(fs.readFileSync(f, 'utf8'))).map(f => path.basename(f));
  check(keyFiles.length >= 2 && keyFiles.includes('api.html') && keyFiles.includes('core.js') &&
    keyFiles.every(f => f === 'api.html' || f === 'core.js'),
    `公开只读 key 仅出现在 API 文档与核心脚本（两项均命中）：${keyFiles.join(', ')}`);
}

(async () => {
  staticAudit();
  const env = await ENV.startEnv({
    cdpPort: 9279, basePort: 8169, profile: PROFILE, root: ROOT,
    label: '安全门禁环境', readyTimeout: 30000
  });
  let violations = [], failedReqs = 0;

  /** 等待网络空闲：readyState=complete 后仍可能有高德瓦片等异步请求，避免短等待窗口漏报 */
  async function waitForIdle(tab, { quietMs = 600, maxMs = 4000 } = {}) {
    let pending = 0, last = Date.now();
    const start = last;
    const bump = () => { pending++; last = Date.now(); };
    const done = () => { pending = Math.max(0, pending - 1); last = Date.now(); };
    tab.on('Network.requestWillBeSent', bump);
    tab.on('Network.loadingFinished', done);
    tab.on('Network.loadingFailed', done);
    while (Date.now() - start < maxMs) {
      await ENV.sleep(100);
      if (pending === 0 && Date.now() - last >= quietMs) break;
    }
  }

  async function auditPage(label, url, { runXss = false, runLeak = false, idle = true } = {}) {
    const tab = await ENV.newTab(CDP, 'about:blank', { readyTimeout: 20000, matchPath: false });
    try {
      tab.on('Log.entryAdded', p => {
        const txt = (p.entry && p.entry.text) || '';
        if (/violates the following Content Security Policy|Refused to (load|execute|apply)/i.test(txt)) violations.push(label + ': ' + txt.slice(0, 160));
      });
      tab.on('Runtime.consoleAPICalled', p => {
        const txt = (p.args || []).map(a => a.value || a.description || '').join(' ');
        if (/Content Security Policy|Refused to (load|execute|apply)/i.test(txt)) violations.push(label + ': ' + txt.slice(0, 160));
      });
      tab.on('Network.loadingFailed', () => { failedReqs++; });
      await tab.send('Log.enable');
      await tab.send('Page.navigate', { url });
      await ENV.waitFor(async () => (await tab.evaluate('document.readyState')) === 'complete', `加载 ${label}`, 30000);
      if (idle) await waitForIdle(tab);
      if (runXss) {
        const xss = await tab.evaluate(`(function(){
          var s = esc('<img src=x onerror=alert(1)>"\\'&');
          return JSON.stringify({ s: s, safe: s.indexOf('<') === -1 && s.indexOf('&lt;') !== -1 && s.indexOf('&#39;') !== -1 });
        })()`);
        const r = JSON.parse(xss);
        check(r.safe, `运行时 XSS 转义测试（<img onerror> 转义为实体文本）：${r.s.slice(0, 60)}…`);
      }
      if (runLeak) {
        const leak = await tab.evaluate(`(function(){
          localStorage.setItem('hy_anon_device', 'CANARY_TOKEN_XYZ');
          var exp = LocalDataSync.exportJSON();
          return JSON.stringify({
            inDom: document.body.innerText.indexOf('CANARY_TOKEN_XYZ') !== -1,
            inExport: exp.indexOf('CANARY_TOKEN_XYZ') !== -1,
            kept: localStorage.getItem('hy_anon_device') === 'CANARY_TOKEN_XYZ'
          });
        })()`);
        const r = JSON.parse(leak);
        check(!r.inDom && !r.inExport && r.kept, '匿名投稿凭证不外泄到页面 DOM 与本机导出数据');
      }
    } finally {
      try { tab.ws.close(); } catch {}
      if (tab.targetId) {
        try { await fetch(`${CDP}/json/close/${tab.targetId}`, { method: 'PUT', signal: AbortSignal.timeout(3000) }); } catch {}
      }
    }
  }

  try {
    await ENV.waitFor(async () => (await fetch(`${CDP}/json/version`, { signal: AbortSignal.timeout(3000) })).ok, 'CDP 就绪');
    for (const page of HTML_FILES) {
      await auditPage(page, `${BASE}/${page}?${SHARE}`, {
        runXss: page === 'index.html', runLeak: page === 'submit.html',
        idle: page === 'map.html' || page === 'index.html' || page === 'detail.html' || page === 'ai.html'
      });
    }
    if (process.env.VERIFY_ONLINE === '1') {
      console.log('--- 线上核心页 CSP 实测（VERIFY_ONLINE=1）---');
      for (const page of ONLINE_PAGES) {
        await auditPage('线上:' + page, `${ONLINE}/${page}?${SHARE}`, { idle: true });
      }
    }
  } finally {
    ENV.stopEnv(env);
  }
  check(violations.length === 0, `运行时 CSP 违规：${violations.length} 条${violations.length ? '（' + violations.slice(0, 2).join(' | ') + '）' : ''}`);
  check(failedReqs === 0, `运行时资源加载失败：${failedReqs} 次`);
  console.log(`=== 结果：${pass} PASS / ${fail} FAIL ===`);
  process.exit(fail === 0 ? 0 : 1);
})().catch(e => { console.error('安全门禁异常：' + (e && e.stack || e)); process.exit(2); });
