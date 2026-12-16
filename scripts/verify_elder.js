/* 长辈模式验证：切换/持久化/防闪烁/zoom与对比/回归通知与无障碍 */
const CDP = 'http://127.0.0.1:9222';
const BASE = 'http://127.0.0.1:8123';
const sleep = ms => new Promise(r => setTimeout(r, ms));
async function waitFor(fn, label, timeout = 20000) {
  const start = Date.now();
  while (Date.now() - start < timeout) { try { if (await fn()) return; } catch {} await sleep(200); }
  throw new Error('超时等待：' + label);
}
class Tab {
  constructor(ws) { this.ws = ws; this.id = 0; this.pending = new Map();
    ws.onmessage = e => { const m = JSON.parse(e.data); if (m.id && this.pending.has(m.id)) { this.pending.get(m.id)(m); this.pending.delete(m.id); } }; }
  send(method, params = {}) { const id = ++this.id; this.ws.send(JSON.stringify({ id, method, params })); return new Promise(res => this.pending.set(id, res)); }
  async evaluate(expr) { const r = await this.send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true });
    if (r.result?.exceptionDetails) throw new Error(JSON.stringify(r.result.exceptionDetails)); return r.result?.result?.value; }
}
async function open(url) {
  const t = await fetch(`${CDP}/json/new?${encodeURIComponent(url)}`, { method: 'PUT' }).then(r => r.json());
  const ws = new WebSocket(t.webSocketDebuggerUrl); await new Promise(r => ws.onopen = r);
  const tab = new Tab(ws); await tab.send('Page.enable'); await tab.send('Runtime.enable');
  await tab.send('Network.enable'); await tab.send('Network.setCacheDisabled', { cacheDisabled: true });
  await tab.send('Emulation.setDeviceMetricsOverride', { width: 1360, height: 900, deviceScaleFactor: 1, mobile: false });
  await waitFor(async () => await tab.evaluate('document.readyState') === 'complete', '加载 ' + url);
  return tab;
}
const results = [];
function check(name, cond, detail) { results.push({ name, ok: !!cond, detail }); console.log((cond ? 'PASS ' : 'FAIL ') + name + ' :: ' + detail); }
const state = tab => tab.evaluate(`JSON.stringify({
  cls: document.documentElement.classList.contains('elder-mode'),
  ls: localStorage.getItem('hy_elder_mode'),
  zoom: getComputedStyle(document.querySelector('.topbar')?.nextElementSibling || document.body).zoom,
  topbarZoom: getComputedStyle(document.querySelector('.topbar')).zoom,
  ink: getComputedStyle(document.documentElement).getPropertyValue('--ink').trim(),
  pressed: document.getElementById('nav-elder')?.getAttribute('aria-pressed'),
  label: document.getElementById('nav-elder')?.getAttribute('aria-label')
})`);

(async () => {
  let tab = await open(`${BASE}/index.html`);
  await waitFor(async () => await tab.evaluate('typeof window.ElderMode === "object"'), 'ElderMode 就绪');
  const elderBtn = await tab.evaluate(`document.getElementById('nav-elder') !== null`);
  check('长辈开关存在于顶栏', elderBtn === true, 'nav-elder=' + elderBtn);

  // 1) 默认关闭：干净复位到关闭态
  await tab.evaluate(`(function(){localStorage.removeItem('hy_elder_mode');document.documentElement.classList.remove('elder-mode');document.getElementById('nav-elder').setAttribute('aria-pressed','false');})()`);
  let s = JSON.parse(await state(tab));
  check('默认关闭态', s.cls === false && s.pressed === 'false' && (s.zoom === '1' || s.zoom === ''), JSON.stringify(s));

  // 2) 点击开启：class/localStorage/zoom/对比变量/aria
  await tab.evaluate(`document.getElementById('nav-elder').click()`);
  await sleep(150);
  s = JSON.parse(await state(tab));
  check('开启：class/localStorage/aria', s.cls === true && s.ls === '1' && s.pressed === 'true' && /关闭长辈模式/.test(s.label), JSON.stringify(s));
  check('开启：主内容 zoom 放大且顶栏不放大', parseFloat(s.zoom) >= 1.1 && (s.topbarZoom === '1' || s.topbarZoom === ''), 'zoom=' + s.zoom + ', topbar=' + s.topbarZoom);
  check('开启：高对比变量生效', s.ink === '#0e0c0b', '--ink=' + s.ink);

  // 3) 刷新持久化 + 防闪烁：在导航前注册探针，记录 DCL 时 class 是否已应用
  tab.ws.close();
  const t2 = await fetch(`${CDP}/json/new?about:blank`, { method: 'PUT' }).then(r => r.json());
  const ws2 = new WebSocket(t2.webSocketDebuggerUrl); await new Promise(r => ws2.onopen = r);
  const tab2 = new Tab(ws2); await tab2.send('Page.enable'); await tab2.send('Runtime.enable');
  await tab2.send('Network.enable'); await tab2.send('Network.setCacheDisabled', { cacheDisabled: true });
  await tab2.send('Page.addScriptToEvaluateOnNewDocument', {
    source: `document.addEventListener('DOMContentLoaded',function(){window.__clsAtDCL = document.documentElement.classList.contains('elder-mode');},{once:true});`
  });
  await tab2.send('Page.navigate', { url: BASE + '/heritage.html' });
  await waitFor(async () => await tab2.evaluate('document.readyState') === 'complete', '刷新页加载');
  const clsAtDCL = await tab2.evaluate('window.__clsAtDCL');
  s = JSON.parse(await state(tab2));
  check('刷新后持久化开启', s.cls === true && s.ls === '1', JSON.stringify(s));
  check('防闪烁：DCL 前已应用', clsAtDCL === true, 'clsAtDCL=' + clsAtDCL);

  // 4) 关闭复位：class/localStorage/zoom/aria
  await tab2.evaluate(`document.getElementById('nav-elder').click()`);
  await sleep(150);
  s = JSON.parse(await state(tab2));
  check('关闭复位', s.cls === false && s.ls === '0' && s.pressed === 'false' && (parseFloat(s.zoom) < 1.1 || s.zoom === ''), JSON.stringify(s));

  // 5) 回归：通知铃铛/无障碍/双语
  const reg = await tab2.evaluate(`(function(){
    return JSON.stringify({
      bell: !!document.getElementById('nav-notify'),
      elder: !!document.getElementById('nav-elder'),
      tools: !!document.querySelector('.nav-tools'),
      skip: !!document.getElementById('hy-skip-link'),
      navRole: document.getElementById('nav-links')?.getAttribute('role'),
      lang: !!document.querySelector('.nav-lang'),
      elderPressed: document.getElementById('nav-elder')?.getAttribute('aria-pressed')
    });
  })()`);
  const o = JSON.parse(reg);
  check('回归：通知铃铛仍在', o.bell === true && o.tools === true, JSON.stringify(o));
  check('回归：无障碍与双语未破坏', o.skip === true && o.navRole === 'navigation' && o.lang === true, JSON.stringify(o));

  // 6) 长辈模式下通知面板定位正常（zoom 下仍可见）
  await tab2.evaluate(`(function(){
    document.getElementById('nav-elder').click();
    localStorage.setItem('hy_review_unread',JSON.stringify([{key:'sub:1',kind:'sub',title:'测试',status:'approved',note:'',url:'submit.html',ts:Date.now()}]));
    ReviewNotify.toggle(true);
  })()`);
  await sleep(150);
  const panel = await tab2.evaluate(`(function(){var p=document.getElementById('notify-panel');var r=p.getBoundingClientRect();return JSON.stringify({hidden:p.hidden,x:Math.round(r.x),right:Math.round(r.right),vw:innerWidth,hasItem:!!p.querySelector('.notify-item')});})()`);
  const po = JSON.parse(panel);
  check('长辈模式下通知面板可用', po.hidden === false && po.hasItem === true && po.right <= po.vw + 5, JSON.stringify(po));

  tab2.ws.close();
  const pass = results.filter(r => r.ok).length;
  console.log(`\n=== 结果：${pass}/${results.length} 通过 ===`);
  process.exit(pass === results.length ? 0 : 1);
})().catch(e => { console.error('验证脚本异常：', e); process.exit(2); });
