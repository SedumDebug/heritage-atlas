/* 通过 Chrome CDP 验证「我的非遗护照」集章墙/地域/文牒/长图/双语 */
const ENV = require('./lib/cdp_env');
const CDP = 'http://127.0.0.1:9351';
const BASE = 'http://127.0.0.1:8126';
const sleep = ms => new Promise(r => setTimeout(r, ms));

const waitFor = ENV.waitFor;

class Tab {
  constructor(ws) {
    this.ws = ws; this.id = 0; this.pending = new Map(); this.errors = [];
    ws.onmessage = e => {
      const m = JSON.parse(e.data);
      if (m.id && this.pending.has(m.id)) { this.pending.get(m.id)(m); this.pending.delete(m.id); }
      if (m.method === 'Runtime.exceptionThrown') this.errors.push(m.params?.exceptionDetails?.text || 'exception');
      if (m.method === 'Runtime.consoleAPICalled' && m.params?.type === 'error') this.errors.push('console.error');
    };
  }
  send(method, params = {}) {
    const id = ++this.id;
    this.ws.send(JSON.stringify({ id, method, params }));
    return new Promise(res => this.pending.set(id, res));
  }
  async evaluate(expr) {
    const r = await this.send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true });
    if (r.result?.exceptionDetails) throw new Error(JSON.stringify(r.result.exceptionDetails));
    return r.result?.result?.value;
  }
  async shot(path, full = false) {
    const r = await this.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: full });
    require('fs').writeFileSync(path, Buffer.from(r.result.data, 'base64'));
  }
}

async function open(url) {
  const t = await fetch(`${CDP}/json/new?${encodeURIComponent(url)}`, { method: 'PUT', signal: AbortSignal.timeout(5000) }).then(r => r.json());
  const ws = new WebSocket(t.webSocketDebuggerUrl);
  await Promise.race([
    new Promise((res, rej) => { ws.onopen = res; ws.onerror = () => rej(new Error('WebSocket 连接失败')); }),
    sleep(10000).then(() => { throw new Error('WebSocket 连接超时'); })
  ]);
  const tab = new Tab(ws);
  await tab.send('Page.enable');
  await tab.send('Runtime.enable');
  await tab.send('Emulation.setDeviceMetricsOverride', { width: 1360, height: 1100, deviceScaleFactor: 1, mobile: false });
  // 必须同时等到目标路径与 complete，避免标签仍停在 about:blank 时访问 localStorage 报 SecurityError
  const expected = new URL(url).pathname;
  await waitFor(async () => {
    const s = await tab.evaluate('JSON.stringify({s:document.readyState,u:location.href})');
    const o = JSON.parse(s);
    return o.s === 'complete' && o.u.includes(expected);
  }, '页面加载 ' + url);
  return tab;
}

(async () => {
  const results = {};

  // 先打开首页同源写入足迹 localStorage（跨页同源可见），并确保中文态
  const seed = await open(`${BASE}/index.html`);
  await seed.evaluate(`localStorage.setItem('hy_lang','zh'); true`);
  const trail = [
    { type:'heritage', id:'1', title:'书法', category:'传统艺术', region:'浙江', intro:'', at:Date.now()-86400000*3 },
    { type:'heritage', id:'2', title:'京剧', category:'传统戏剧', region:'北京', intro:'', at:Date.now()-86400000*2 },
    { type:'heritage', id:'3', title:'剪纸', category:'传统美术', region:'山西', intro:'', at:Date.now()-86400000 },
    { type:'heritage', id:'4', title:'古琴艺术', category:'传统音乐', region:'江苏', intro:'', at:Date.now()-60000 },
    { type:'custom',  id:'5', title:'春节', category:'岁时节令', region:'全国', intro:'', at:Date.now()-30000 }
  ];
  await seed.evaluate(`localStorage.setItem('hy_browse_history', ${JSON.stringify(JSON.stringify(trail))})`);
  console.log('seeded trail:', trail.length, 'items');

  // 中文护照页
  const zh = await open(`${BASE}/passport.html?sharecode=W7WZC6GTFV`);
  await waitFor(async () => (await zh.evaluate("document.querySelectorAll('#pass-stamps .pass-stamp').length")) > 0, '印章墙渲染');
  results.zh = await zh.evaluate(`JSON.stringify({
    h1: document.querySelector('#pass-h1')?.textContent,
    coverGlyph: document.querySelector('#pass-cover-glyph')?.textContent,
    coverLevel: document.querySelector('#pass-cover-level')?.textContent,
    stamps: document.querySelectorAll('#pass-stamps .pass-stamp').length,
    litStamps: document.querySelectorAll('#pass-stamps .pass-stamp.lit').length,
    litNames: [...document.querySelectorAll('#pass-stamps .pass-stamp.lit .pass-stamp-name')].map(e=>e.textContent.trim()),
    regs: document.querySelectorAll('#pass-regions .pass-reg').length,
    litRegs: document.querySelectorAll('#pass-regions .pass-reg.lit').length,
    logRows: document.querySelectorAll('#pass-log .pass-log-row').length,
    coverStats: document.querySelector('#pass-cover-stats')?.textContent.replace(/\\s+/g,' ').trim(),
    summary: document.querySelector('#pass-summary')?.textContent.replace(/\\s+/g,' ').trim(),
    navHasPassport: [...document.querySelectorAll('#site-nav a')].some(a=>a.getAttribute('href')==='passport.html'),
    footHasPassport: [...document.querySelectorAll('#site-foot a')].some(a=>a.getAttribute('href')==='passport.html'),
    canvasW: document.querySelector('#pass-card')?.width,
    dlEnabled: document.querySelector('#pass-dl')?.disabled === false,
    bodyScrollW: document.body.scrollWidth, innerW: window.innerWidth
  })`);
  await zh.shot('D:/myclaw/heritage-platform/output/非遗护照验证-中文.png', true);
  // 长图单独导出
  await zh.evaluate(`(function(){const a=document.createElement('a');window.__passDataUrl=document.getElementById('pass-card').toDataURL('image/png');return window.__passDataUrl.length})()`);
  const pngLen = await zh.evaluate('window.__passDataUrl.length');
  const pngB64 = await zh.evaluate('window.__passDataUrl.split(",")[1]');
  require('fs').writeFileSync('D:/myclaw/heritage-platform/output/非遗护照-长图.png', Buffer.from(pngB64, 'base64'));
  results.zh.cardPngBytes = pngLen;
  results.zh.errors = zh.errors.slice();

  // 切英文：设 localStorage.hy_lang=en 重新打开
  const enSeed = await open(`${BASE}/index.html`);
  await enSeed.evaluate(`localStorage.setItem('hy_lang','en')`);
  const en = await open(`${BASE}/passport.html?sharecode=W7WZC6GTFV`);
  await waitFor(async () => (await en.evaluate("document.querySelectorAll('#pass-stamps .pass-stamp').length")) > 0, '英文印章墙渲染');
  results.en = await en.evaluate(`JSON.stringify({
    h1: document.querySelector('#pass-h1')?.textContent,
    coverLevel: document.querySelector('#pass-cover-level')?.textContent,
    stampTitle: document.querySelector('[data-pk=stampTitle]')?.textContent,
    logTitle: document.querySelector('[data-pk=logTitle]')?.textContent,
    firstStampLit: document.querySelector('#pass-stamps .pass-stamp.lit .pass-stamp-state')?.textContent,
    download: document.querySelector('#pass-dl')?.textContent,
    htmlLang: document.documentElement.lang,
    bodyScrollW: document.body.scrollWidth, innerW: window.innerWidth
  })`);
  await en.shot('D:/myclaw/heritage-platform/output/非遗护照验证-英文.png', true);
  results.en.errors = en.errors.slice();
  // 复原语言
  await enSeed.evaluate(`localStorage.setItem('hy_lang','zh')`);

  console.log('=== ZH ===');
  console.log(results.zh);
  console.log('=== EN ===');
  console.log(results.en);
  require('fs').writeFileSync('D:/myclaw/heritage-platform/output/verify_passport_result.json', JSON.stringify(results, null, 2));
  process.exit(0);
})().catch(e => { console.error('FAIL:', e.message); process.exit(1); });
