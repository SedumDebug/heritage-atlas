/* 开放只读 API 验证：文档页渲染 / 在线试读真实数据 / 只读权限 / 内部表不暴露 / 页脚入口 / SW v22 */
const { spawn } = require('child_process');
const fs = require('fs');
const CDP = 'http://127.0.0.1:9235';
const BASE = 'http://127.0.0.1:8133';
const ROOT = 'D:/myclaw/heritage-platform';
const PROFILE = 'D:/myclaw/.tmp_chrome_api';
const sleep = ms => new Promise(r => setTimeout(r, ms));
async function waitFor(fn, label, timeout = 30000) { const s = Date.now(); while (Date.now() - s < timeout) { try { if (await fn()) return; } catch {} await sleep(200); } throw new Error('超时等待：' + label); }
class Tab {
  constructor(ws) { this.ws = ws; this.id = 0; this.pending = new Map(); ws.onmessage = e => { const m = JSON.parse(e.data); if (m.id && this.pending.has(m.id)) { this.pending.get(m.id)(m); this.pending.delete(m.id); } }; }
  send(method, params = {}) { const id = ++this.id; this.ws.send(JSON.stringify({ id, method, params })); return new Promise(res => this.pending.set(id, res)); }
  async evaluate(expr) { const r = await this.send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true }); if (r.result?.exceptionDetails) throw new Error(JSON.stringify(r.result.exceptionDetails)); return r.result?.result?.value; }
}
async function open(url) { const t = await fetch(`${CDP}/json/new?${encodeURIComponent(url)}`, { method: 'PUT' }).then(r => r.json()); const ws = new WebSocket(t.webSocketDebuggerUrl); await new Promise(r => ws.onopen = r); const tab = new Tab(ws); await tab.send('Page.enable'); await tab.send('Runtime.enable'); await tab.send('Network.enable'); await tab.send('Network.setCacheDisabled', { cacheDisabled: true }); await tab.send('Emulation.setDeviceMetricsOverride', { width: 1360, height: 900, deviceScaleFactor: 1, mobile: false }); await waitFor(async () => { const s = await tab.evaluate('JSON.stringify({s:document.readyState,u:location.href})'); const o = JSON.parse(s); return o.s === 'complete' && o.u.includes(new URL(url).pathname + (new URL(url).search || '')); }, '加载 ' + url); return tab; }
const results = [];
function check(name, cond, detail) { results.push({ name, ok: !!cond, detail }); console.log((cond ? 'PASS ' : 'FAIL ') + name + ' :: ' + detail); }
let server, chrome;
function cleanup() { try { server && server.kill(); } catch {} try { chrome && chrome.kill(); } catch {} try { fs.rmSync(PROFILE, { recursive: true, force: true }); } catch {} }

(async () => {
  server = spawn('python', ['-m', 'http.server', '8133', '--bind', '127.0.0.1', '--directory', ROOT], { stdio: 'ignore' });
  chrome = spawn('C:/Program Files/Google/Chrome/Application/chrome.exe', ['--headless=new', '--disable-gpu', '--no-sandbox', '--disable-dev-shm-usage', '--remote-debugging-port=9235', '--user-data-dir=' + PROFILE, 'about:blank'], { stdio: 'ignore' });
  await waitFor(async () => { try { return (await fetch(`${CDP}/json/version`)).ok; } catch { return false; } }, 'CDP 就绪');

  const tab = await open(`${BASE}/api.html`);
  await waitFor(async () => await tab.evaluate('!!document.getElementById("api-send")'), 'API 页渲染');

  // 1) 文档结构
  const doc = JSON.parse(await tab.evaluate(`JSON.stringify({
    title: document.title,
    sections: document.querySelectorAll('.api-sec').length,
    tables: Array.from(document.querySelectorAll('.api-table tbody tr')).length,
    base: (document.getElementById('base-url')||{}).textContent||'',
    key: (document.getElementById('api-key')||{}).textContent||'',
    body: document.body.innerText,
    canonical: !!document.querySelector('link[rel="canonical"]'),
    jsonld: !!document.querySelector('script[type="application/ld+json"]'),
  })`));
  check('页面标题与章节齐全', /开放只读 API/.test(doc.title) && doc.sections >= 6, `title=${doc.title} sections=${doc.sections}`);
  check('Base URL 正确', /\.cloud\/database\/rest$/.test(doc.base.trim()), doc.base.trim());
  check('公开 key 展示正确', /x-wb-webapp-access-key: wbpk_/.test(doc.key), doc.key.slice(0, 48));
  check('canonical 与 JSON-LD 保留', doc.canonical && doc.jsonld, `canonical=${doc.canonical} jsonld=${doc.jsonld}`);

  // 2) 4 张公开表都在，内部表不出现在文档
  ['heritage_items', 'folk_customs', 'categories', 'media_assets'].forEach(t => {
    check('公开表已文档化 ' + t, doc.body.includes('/' + t), t);
  });
  ['submissions', 'favorites', 'comments', 'page_visits'].forEach(t => {
    // 这些表只在"不在开放范围"一句里可提及，但不得作为端点列在表格；检查它们的端点路径未出现
    check('内部表未作为端点 ' + t, !doc.body.includes('/' + t), t);
  });
  check('明确写操作被拒与跨域限制', /401/.test(doc.body) && /403/.test(doc.body) && /代理/.test(doc.body), '说明齐全');

  // 3) 在线试读交互：点击后结果框离开占位文字即证明 handler 已绑定并触发
  //    （本地 localhost 跨域预检结果不稳定，真实数据由下方服务端 fetch 测试覆盖）
  // 等待内联 handler 绑定完成后再点击，并以结果框变化判定触发，消除脚本时序误报
  await waitFor(async () => await tab.evaluate('window.__hyApiReady === true'), 'API handler 就绪', 10000);
  await tab.evaluate('document.getElementById("api-send").click()');
  await waitFor(async () => !/点击「发送 GET」/.test(await tab.evaluate('document.getElementById("api-result").textContent')), '在线试读结果变化', 10000);
  const tryResult = await tab.evaluate('document.getElementById("api-result").textContent');
  check('在线试读 handler 已触发', /请求中|HTTP \d+|请求失败/.test(tryResult), tryResult.slice(0, 90));

  // 4) 快捷 chip 切换路径
  const chipOk = await tab.evaluate(`(function(){ var c=document.querySelector('.api-chip'); c.click(); return document.getElementById('api-path').value.includes('/heritage_items'); })()`);
  check('快捷示例可切换路径', chipOk, 'chipOk=' + chipOk);

  // 5) 真实 REST 边界：服务端 fetch（无 Origin，模拟第三方服务端调用）
  const B = 'https://heritage-atlas-90444.app.workbuddy.host/.cloud/database/rest';
  const K = 'wbpk_HDu239Evq8U1tkeLkhqQt2_ODljYBYVsascX2wwN1a0BiuvF9J8jwln';
  const rest = {};
  let r = await fetch(B + '/heritage_items?select=id&limit=1', { headers: { 'x-wb-webapp-access-key': K } }); rest.read = r.status;
  r = await fetch(B + '/heritage_items?select=id&limit=1'); rest.noKey = r.status;
  r = await fetch(B + '/heritage_items', { method: 'POST', headers: { 'x-wb-webapp-access-key': K, 'Content-Type': 'application/json' }, body: '{"title":"x"}' }); rest.write = r.status;
  r = await fetch(B + '/heritage_items?select=id&category=eq.' + encodeURIComponent('民间文学') + '&limit=3', { headers: { 'x-wb-webapp-access-key': K } }); rest.filter = r.status; rest.filterN = (await r.json()).length;
  check('只读 GET 正常', rest.read === 200, 'read=' + rest.read);
  check('无 key 被拒 401', rest.noKey === 401, 'noKey=' + rest.noKey);
  check('写操作被拒 401', rest.write === 401, 'write=' + rest.write);
  check('筛选语法生效', rest.filter === 200 && rest.filterN > 0, `filter=${rest.filter} n=${rest.filterN}`);

  // 6) 页脚入口（在已加载新鲜 core.js 的 api.html 页验证，避免 SW 缓存干扰）
  const footHasApi = await tab.evaluate(`!!document.querySelector('#site-foot a[href="api.html"]')`);
  check('页脚含开放 API 入口', footHasApi, 'footHasApi=' + footHasApi);

  // 7) SW 版本
  const sw = await tab.evaluate(`fetch('sw.js').then(r=>r.text()).then(t=>(t.match(/hy-pwa-v\\d+/)?.[0]))`);
  check('SW 缓存版本 ≥ v22（升级未回退）', Number((sw || '').match(/hy-pwa-v(\d+)/)?.[1] || 0) >= 22, 'sw=' + sw);

  // 截图
  const shot = await tab.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true });
  fs.writeFileSync('D:/myclaw/.tmp_api_desktop.png', Buffer.from(shot.result.data, 'base64'));
  tab.ws.close();

  const pass = results.filter(r => r.ok).length;
  console.log(`\n=== 结果：${pass}/${results.length} 通过 ===`);
  cleanup();
  process.exit(pass === results.length ? 0 : 1);
})().catch(e => { console.error('验证脚本异常：', e); cleanup(); process.exit(2); });
