/* 通过 Chrome CDP 验证地域可视化与多维筛选功能 */
const CDP = 'http://127.0.0.1:9222';
const BASE = 'http://127.0.0.1:8123';
const sleep = ms => new Promise(r => setTimeout(r, ms));

async function waitFor(fn, label, timeout = 25000) {
  const start = Date.now();
  while (Date.now() - start < timeout) {
    try { if (await fn()) return; } catch {}
    await sleep(300);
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
  async shot(path) {
    const r = await this.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false });
    require('fs').writeFileSync(path, Buffer.from(r.result.data, 'base64'));
  }
}

async function open(url) {
  const t = await fetch(`${CDP}/json/new?${encodeURIComponent(url)}`, { method: 'PUT' }).then(r => r.json());
  const ws = new WebSocket(t.webSocketDebuggerUrl);
  await new Promise(r => { ws.onopen = r; });
  const tab = new Tab(ws);
  await tab.send('Page.enable');
  await tab.send('Runtime.enable');
  await tab.send('Emulation.setDeviceMetricsOverride', { width: 1360, height: 1100, deviceScaleFactor: 1, mobile: false });
  await waitFor(async () => await tab.evaluate('document.readyState') === 'complete', '页面加载 ' + url);
  return tab;
}

(async () => {
  const results = {};

  const data = await open(`${BASE}/data.html`);
  await waitFor(async () => (await data.evaluate("document.querySelectorAll('#region-heatmap .heat-cell').length")) > 0, '热力图渲染');
  results.data = await data.evaluate(`JSON.stringify({
    cells: document.querySelectorAll('#region-heatmap .heat-cell').length,
    stats: document.querySelectorAll('#stat-grid .stat-card').length,
    sample: [...document.querySelectorAll('#region-heatmap .heat-cell')].slice(0,3).map(e => ({ text: e.textContent.trim().replace(/\\s+/g,' '), href: e.getAttribute('href'), cls: e.className })),
    title: document.querySelector('h1')?.textContent
  })`);
  await data.shot('D:/myclaw/heritage-platform/.tmp_verify_data.png');

  const heritage = await open(`${BASE}/heritage.html?province=${encodeURIComponent('江苏')}`);
  await waitFor(async () => (await heritage.evaluate("document.getElementById('result-count').textContent")).includes('共'), '名录加载');
  results.urlFilter = await heritage.evaluate(`JSON.stringify({
    count: document.getElementById('result-count').textContent,
    cards: document.querySelectorAll('#grid .card').length,
    activeProvince: document.querySelector('#province-filters .filter-btn.active')?.textContent.trim(),
    activeLevel: document.querySelector('#level-filters .filter-btn.active')?.textContent.trim(),
    chips: [...document.querySelectorAll('.filter-chip')].map(e => e.textContent.trim()),
    search: location.search
  })`);
  await heritage.shot('D:/myclaw/heritage-platform/.tmp_verify_heritage.png');

  await heritage.evaluate(`document.querySelector('#level-filters .filter-btn[data-val="国家级"]')?.click()`);
  results.combined = await heritage.evaluate(`JSON.stringify({
    count: document.getElementById('result-count').textContent,
    cards: document.querySelectorAll('#grid .card').length,
    chips: [...document.querySelectorAll('.filter-chip')].map(e => e.textContent.trim()),
    search: location.search
  })`);

  await heritage.evaluate(`document.getElementById('clear-all')?.click()`);
  results.cleared = await heritage.evaluate(`JSON.stringify({
    count: document.getElementById('result-count').textContent,
    cards: document.querySelectorAll('#grid .card').length,
    chips: document.querySelectorAll('.filter-chip').length,
    search: location.search
  })`);

  for (const [k, v] of Object.entries(results)) console.log(k + ':', v);
  process.exit(0);
})().catch(e => { console.error('验证失败:', e.message); process.exit(1); });
