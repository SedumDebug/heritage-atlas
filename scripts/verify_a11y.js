/* 无障碍改造验证：skip-link / 主内容目标 / 导航与筛选语义 / 焦点环 */
const CDP = 'http://127.0.0.1:9222';
const BASE = 'http://127.0.0.1:8123';
const sleep = ms => new Promise(r => setTimeout(r, ms));

async function waitFor(fn, label, timeout = 20000) {
  const start = Date.now();
  while (Date.now() - start < timeout) {
    try { if (await fn()) return; } catch {}
    await sleep(250);
  }
  throw new Error('超时等待：' + label);
}

class Tab {
  constructor(ws) {
    this.ws = ws; this.id = 0; this.pending = new Map();
    ws.onmessage = e => {
      const m = JSON.parse(e.data);
      if (m.id && this.pending.has(m.id)) { this.pending.get(m.id)(m); this.pending.delete(m.id); }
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
}

async function open(url) {
  const t = await fetch(`${CDP}/json/new?${encodeURIComponent(url)}`, { method: 'PUT' }).then(r => r.json());
  const ws = new WebSocket(t.webSocketDebuggerUrl);
  await new Promise(r => { ws.onopen = r; });
  const tab = new Tab(ws);
  await tab.send('Page.enable');
  await tab.send('Runtime.enable');
  await tab.send('Emulation.setDeviceMetricsOverride', { width: 1360, height: 1000, deviceScaleFactor: 1, mobile: false });
  await waitFor(async () => await tab.evaluate('document.readyState') === 'complete', '加载 ' + url);
  return tab;
}

const checks = [];
function report(name, pass, detail) { checks.push({ name, pass, detail }); console.log((pass ? 'PASS ' : 'FAIL ') + name + ' :: ' + detail); }

(async () => {
  const pages = ['index.html', 'heritage.html', 'customs.html', 'seasonal.html', 'ai.html', 'detail.html?id=1', 'account.html'];
  for (const p of pages) {
    const tab = await open(`${BASE}/${p}`);
    await waitFor(async () => await tab.evaluate("!!document.getElementById('hy-skip-link')"), 'skip-link ' + p);
    await sleep(400);
    const r = await tab.evaluate(`JSON.stringify((function(){
      var skip = document.getElementById('hy-skip-link');
      var main = document.querySelector('[tabindex="-1"]');
      var nav = document.querySelector('.nav-links[role="navigation"]');
      var toggle = document.getElementById('menu-toggle');
      var searches = document.querySelectorAll('input[type="search"]').length;
      var labelBtns = document.querySelectorAll('button[aria-label]').length;
      return {
        skip: !!skip,
        skipText: skip ? skip.textContent : '',
        skipTop: skip ? getComputedStyle(skip).top : '',
        main: !!main,
        mainTag: main ? main.tagName + (main.id ? '#'+main.id : '') : '',
        nav: !!nav,
        navLabel: nav ? nav.getAttribute('aria-label') : '',
        toggle: !!toggle,
        toggleExpanded: toggle ? toggle.getAttribute('aria-expanded') : null,
        searches: searches,
        labelBtns: labelBtns,
        title: document.title
      };
    })())`);
    const d = JSON.parse(r);
    report(p + ' skip-link', d.skip && d.skipText.includes('跳转'), 'text=' + d.skipText);
    report(p + ' 主内容目标', d.main, d.mainTag);
    report(p + ' 导航语义', d.nav && d.navLabel === '主导航', 'label=' + d.navLabel);
    report(p + ' 菜单aria-expanded', d.toggle && d.toggleExpanded === 'false', 'expanded=' + d.toggleExpanded);
    if (p !== 'index.html') report(p + ' 图标按钮aria-label数', d.labelBtns > 0, 'count=' + d.labelBtns);
    tab.ws.close();
  }

  // 交互验证：skip-link 聚焦时 top 变为可见；筛选点击后 aria-pressed 切换
  const h = await open(`${BASE}/heritage.html`);
  await waitFor(async () => (await h.evaluate("document.querySelectorAll('#filters .filter-btn').length")) > 0, '筛选按钮');
  await waitFor(async () => (await h.evaluate("document.querySelectorAll('#level-filters .filter-btn').length")) > 0, '级别筛选按钮');
  await h.evaluate(`(function(){document.getElementById('hy-skip-link').focus();})()`);
  await sleep(350);
  const skipFocused = await h.evaluate("JSON.stringify({top:getComputedStyle(document.getElementById('hy-skip-link')).top,isFocus:document.getElementById('hy-skip-link').matches(':focus')})");
  await h.evaluate(`(function(){var b=document.querySelector('#level-filters .filter-btn[data-val=\"国家级\"]');if(b)b.click();})()`);
  await sleep(200);
  const pressed = await h.evaluate(`JSON.stringify([...document.querySelectorAll('#level-filters .filter-btn')].map(x=>({v:x.dataset.val,p:x.getAttribute('aria-pressed')})).filter(x=>x.v==='国家级'||x.v===''))`);
  report('skip-link 聚焦可见', JSON.parse(skipFocused).isFocus && JSON.parse(skipFocused).top === '12px', skipFocused);
  report('筛选 aria-pressed 切换', /"v":"国家级","p":"true"/.test(pressed) && /"v":"","p":"false"/.test(pressed), pressed);
  h.ws.close();

  // 焦点环 CSS 是否注入
  const idx = await open(`${BASE}/index.html`);
  // 等待样式表规则真正注入，避免 CSS 异步加载时序造成的误报
  await waitFor(async () => await idx.evaluate(`(function(){var s=[...document.styleSheets].flatMap(function(ss){try{return [...ss.cssRules].map(function(r){return r.cssText})}catch(e){return []}}).join(' ');return s.includes(':focus-visible')&&s.includes('prefers-reduced-motion')&&s.includes('.sr-only')&&s.includes('hy-skip-link')})()`), '无障碍 CSS 规则注入', 10000);
  const focusCss = await idx.evaluate(`(function(){var s=[...document.styleSheets].flatMap(function(ss){try{return [...ss.cssRules].map(function(r){return r.cssText})}catch(e){return []}}).join(' ');return s.includes(':focus-visible')&&s.includes('prefers-reduced-motion')&&s.includes('.sr-only')&&s.includes('hy-skip-link')})()`);
  report('无障碍CSS已加载', focusCss, 'focus-visible/reduced-motion/sr-only/skip-link');
  idx.ws.close();

  const failed = checks.filter(c => !c.pass);
  console.log('\n=== 汇总 ===');
  console.log('总检查:', checks.length, '通过:', checks.length - failed.length, '失败:', failed.length);
  if (failed.length) { failed.forEach(f => console.log('  失败:', f.name, f.detail)); process.exit(1); }
  console.log('全部通过');
})().catch(e => { console.error('验证异常:', e.message); process.exit(2); });
