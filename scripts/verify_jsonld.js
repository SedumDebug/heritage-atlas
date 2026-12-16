/* 结构化数据验证：新增 seasonal/timeline + 回归已有 6 处 JSON-LD */
const CDP = 'http://127.0.0.1:9222';
const BASE = 'http://127.0.0.1:8123';
const sleep = ms => new Promise(r => setTimeout(r, ms));
async function waitFor(fn, label, timeout = 20000) {
  const start = Date.now();
  while (Date.now() - start < timeout) { try { if (await fn()) return; } catch {} await sleep(250); }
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
  await tab.send('Emulation.setDeviceMetricsOverride', { width: 1360, height: 1000, deviceScaleFactor: 1, mobile: false });
  await waitFor(async () => await tab.evaluate('document.readyState') === 'complete', '加载 ' + url);
  return tab;
}
const results = [];
function check(name, cond, detail) { results.push({ name, ok: !!cond, detail }); console.log((cond ? 'PASS ' : 'FAIL ') + name + ' :: ' + detail); }
async function parseLD(tab, id) {
  return await tab.evaluate(`(function(){var e=document.getElementById('${id}');if(!e)return null;try{return JSON.parse(e.textContent)}catch(err){return {__parseError:String(err)}}})()`);
}

(async () => {
  // 新增：seasonal
  const s = await open(`${BASE}/seasonal.html`);
  await waitFor(async () => (await s.evaluate("!!document.getElementById('ld-json-list')")), 'seasonal JSON-LD');
  const sld = await parseLD(s, 'ld-json-list');
  const sItems = await s.evaluate("document.querySelectorAll('#calendar .mo-item').length");
  check('seasonal JSON-LD 可解析', sld && !sld.__parseError, sld?.__parseError || 'ok');
  check('seasonal 类型 CollectionPage', sld?.['@type'] === 'CollectionPage', sld?.['@type']);
  check('seasonal ItemList 存在', sld?.mainEntity?.['@type'] === 'ItemList', sld?.mainEntity?.['@type']);
  check('seasonal numberOfItems 与列表一致', sld?.mainEntity?.numberOfItems === sItems, 'ld=' + sld?.mainEntity?.numberOfItems + ' page=' + sItems);
  const sPos = sld?.mainEntity?.itemListElement || [];
  const sPosOK = sPos.length > 0 && sPos.every((it, i) => it.position === i + 1 && it.name && it.url?.includes('sharecode=W7WZC6GTFV'));
  check('seasonal 条目 position/name/url 正确', sPosOK, 'count=' + sPos.length + ' sample=' + JSON.stringify(sPos[0] || {}));
  s.ws.close();

  // 新增：timeline
  const t = await open(`${BASE}/timeline.html`);
  await waitFor(async () => (await t.evaluate("!!document.getElementById('ld-json-list')")), 'timeline JSON-LD');
  const tld = await parseLD(t, 'ld-json-list');
  const tItems = await t.evaluate("document.querySelectorAll('#timeline .tl-year .tl-card, #timeline .tl-year .tl-item, #timeline .tl-card').length");
  check('timeline JSON-LD 可解析', tld && !tld.__parseError, tld?.__parseError || 'ok');
  check('timeline 类型 CollectionPage', tld?.['@type'] === 'CollectionPage', tld?.['@type']);
  check('timeline ItemList 存在', tld?.mainEntity?.['@type'] === 'ItemList', tld?.mainEntity?.['@type']);
  const tPos = tld?.mainEntity?.itemListElement || [];
  const tPosOK = tPos.length > 0 && (tld.mainEntity.numberOfItems === tPos.length) && tPos.every((it, i) => it.position === i + 1 && it.name && it.url?.includes('sharecode=W7WZC6GTFV'));
  check('timeline 条目 position/name/url 正确', tPosOK, 'count=' + tPos.length + ' sample=' + JSON.stringify(tPos[0] || {}));
  t.ws.close();

  // 回归：已有 6 处
  const regress = [
    ['heritage.html', 'ld-json-list'],
    ['customs.html', 'ld-json-list'],
    ['masters.html', 'ld-json-list'],
    ['detail.html?type=heritage&id=1', 'ld-json-detail'],
    ['detail.html?type=custom&id=1', 'ld-json-detail'],
    ['master.html?name=' + encodeURIComponent('陈秋强'), 'ld-json-master'],
  ];
  for (const [page, id] of regress) {
    const tab = await open(`${BASE}/${page}`);
    await waitFor(async () => (await tab.evaluate(`!!document.getElementById('${id}')`)), '回归 ' + page + ' JSON-LD');
    const ld = await parseLD(tab, id);
    check('回归 ' + page.slice(0, 20), ld && !ld.__parseError, ld?.__parseError || ('type=' + (ld?.['@type'] || (ld?.['@graph'] ? 'graph' : 'none'))));
    tab.ws.close();
  }

  const failed = results.filter(r => !r.ok);
  console.log('\n=== 汇总 ===');
  console.log('总检查:', results.length, '通过:', results.length - failed.length, '失败:', failed.length);
  if (failed.length) { failed.forEach(f => console.log('  失败:', f.name, f.detail)); process.exit(1); }
  console.log('全部通过');
})().catch(e => { console.error('验证异常:', e.message); process.exit(2); });
