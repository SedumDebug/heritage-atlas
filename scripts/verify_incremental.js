/* 离线增量更新验证：数据版本指纹 / 首次不提示 / 变化提示 / 忽略去重 / 刷新 / 双语 / 离线静默 / SW v19 / 回归 */
const { spawn } = require('child_process');
const fs = require('fs');
const CDP = 'http://127.0.0.1:9243';
const BASE = 'http://127.0.0.1:8143';
const ROOT = 'D:/myclaw/heritage-platform';
const PROFILE = 'D:/myclaw/.tmp_chrome_inc';
const sleep = ms => new Promise(r => setTimeout(r, ms));
async function waitFor(fn, label, timeout = 30000) { const s = Date.now(); while (Date.now() - s < timeout) { try { if (await fn()) return; } catch {} await sleep(200); } throw new Error('超时等待：' + label); }
class Tab {
  constructor(ws) { this.ws = ws; this.id = 0; this.pending = new Map(); ws.onmessage = e => { const m = JSON.parse(e.data); if (m.id && this.pending.has(m.id)) { this.pending.get(m.id)(m); this.pending.delete(m.id); } }; }
  send(method, params = {}) { const id = ++this.id; this.ws.send(JSON.stringify({ id, method, params })); return new Promise(res => this.pending.set(id, res)); }
  async evaluate(expr) { const r = await this.send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true }); if (r.result?.exceptionDetails) throw new Error(JSON.stringify(r.result.exceptionDetails)); return r.result?.result?.value; }
}
async function open(url) {
  const t = await fetch(`${CDP}/json/new?${encodeURIComponent(url)}`, { method: 'PUT' }).then(r => r.json());
  const ws = new WebSocket(t.webSocketDebuggerUrl); await new Promise(r => ws.onopen = r);
  const tab = new Tab(ws); await tab.send('Page.enable'); await tab.send('Runtime.enable');
  await waitFor(async () => await tab.evaluate('document.readyState') === 'complete', '加载 ' + url);
  return tab;
}
const results = [];
function check(name, cond, detail) { results.push({ name, ok: !!cond, detail }); console.log((cond ? 'PASS ' : 'FAIL ') + name + ' :: ' + detail); }

// 桩：替换 DB.heritage/customs 返回可控 updated_at（DB 是 const，只能替换其方法）
function stub(heritageStamp, customStamp, fail = false) {
  const f = fail ? 'true' : 'false';
  return `(function(){
    try {
      DB.heritage = async function(){ if(${f}) throw new Error('offline'); return [{updated_at:'${heritageStamp}'}]; };
      DB.customs  = async function(){ if(${f}) throw new Error('offline'); return [{updated_at:'${customStamp}'}]; };
    } catch(e) {}
  })();`;
}
const BAR_SHOWN = `!!document.getElementById('hy-update-bar')?.classList.contains('show')`;
const CLEAR = `localStorage.removeItem('hy_data_rev');localStorage.removeItem('hy_data_rev_dismissed');`;

let server, chrome;
function cleanup() { try { server && server.kill(); } catch {} try { chrome && chrome.kill(); } catch {} try { fs.rmSync(PROFILE, { recursive: true, force: true }); } catch {} }
(async () => {
  server = spawn('python', ['-m', 'http.server', '8143', '--bind', '127.0.0.1', '--directory', ROOT], { stdio: 'ignore' });
  chrome = spawn('C:/Program Files/Google/Chrome/Application/chrome.exe', ['--headless=new', '--disable-gpu', '--no-sandbox', '--disable-dev-shm-usage', '--remote-debugging-port=9243', '--user-data-dir=' + PROFILE, 'about:blank'], { stdio: 'ignore' });
  await waitFor(async () => { try { return (await fetch(`${CDP}/json/version`)).ok; } catch { return false; } }, 'CDP 就绪');

  const V0 = '2026-01-01T00:00:00.000Z', V1 = '2026-12-10T00:00:00.000Z', V2 = '2026-12-16T00:00:00.000Z';

  // 中文页：DataUpdate 就绪后清空快照，用桩驱动各场景
  let tab = await open(`${BASE}/index.html?sharecode=W7WZC6GTFV`);
  await waitFor(async () => await tab.evaluate('typeof DB === "object" && typeof DataUpdate === "object"'), 'DataUpdate 就绪');
  await tab.evaluate(CLEAR);
  await tab.evaluate(stub(V1, V1));
  await tab.evaluate('DataUpdate.check()');
  await sleep(250);
  const snap = JSON.parse(await tab.evaluate(`localStorage.getItem('hy_data_rev')`));
  check('首次访问记录版本基线', snap && /2026-12-10/.test(snap.rev), JSON.stringify(snap));
  check('首次访问不弹提示', !(await tab.evaluate(BAR_SHOWN)), 'bar 未显示');

  // 同版本再次检查，仍不提示
  await tab.evaluate('DataUpdate.check()');
  check('同版本不重复提示', !(await tab.evaluate(BAR_SHOWN)), 'bar 未显示');

  // 版本变化 → 提示
  await tab.evaluate(stub(V2, V1));
  await tab.evaluate('DataUpdate.check()');
  await waitFor(async () => await tab.evaluate(BAR_SHOWN), '变化提示出现');
  const bar = JSON.parse(await tab.evaluate(`(function(){var b=document.getElementById('hy-update-bar');return b?JSON.stringify({role:b.getAttribute('role'),live:b.getAttribute('aria-live'),txt:b.textContent,btn:!!b.querySelector('.hy-update-btn'),close:!!b.querySelector('.hy-update-close')}):'';})()`));
  check('版本变化时弹出提示条', !!bar, bar.txt ? bar.txt.trim().slice(0, 46) : '(无)');
  check('提示条无障碍语义', bar.role === 'status' && bar.live === 'polite', JSON.stringify({ role: bar.role, live: bar.live }));
  check('提示含刷新与忽略按钮', bar.btn && bar.close, JSON.stringify({ btn: bar.btn, close: bar.close }));

  // 忽略 → 隐藏 + 去重
  await tab.evaluate('DataUpdate.dismiss()');
  check('忽略后提示条隐藏', !(await tab.evaluate(BAR_SHOWN)), 'bar 已隐藏');
  const dismissed = await tab.evaluate(`localStorage.getItem('hy_data_rev_dismissed')`);
  check('忽略记录当前版本指纹', /2026-12-16/.test(dismissed || ''), dismissed);
  await tab.evaluate('DataUpdate.check()');
  check('已忽略版本不再提示', !(await tab.evaluate(BAR_SHOWN)), 'bar 未显示');

  // 刷新按钮
  check('刷新按钮调用 reload', await tab.evaluate(`/location\s*\.\s*reload\s*\(\s*\)/.test(DataUpdate.reload.toString())`), 'reload 逻辑就位');

  // 离线静默：查询抛错时，保持当前状态、无未捕获异常
  await tab.evaluate(CLEAR);
  await tab.evaluate(stub(V1, V1, true));
  await tab.evaluate('DataUpdate.check()');
  await sleep(250);
  check('离线查询失败静默降级', !(await tab.evaluate(BAR_SHOWN)), '无提示、无崩溃');

  // 回归：全站能力未破坏（在关闭 tab 前做）
  const reg = JSON.parse(await tab.evaluate(`JSON.stringify({
    skip:!!document.getElementById('hy-skip-link'),
    elder:!!document.getElementById('nav-elder'),
    bell:!!document.getElementById('nav-notify'),
    backtop:!!document.getElementById('hy-backtop'),
    a11yAttr:!!document.querySelector('[aria-label]')
  })`));
  check('回归：无障碍/长辈/通知/返回顶部未破坏', reg.skip && reg.elder && reg.bell && reg.backtop, JSON.stringify(reg));

  // 英文文案：设置语言后重新打开页面
  await tab.evaluate(`localStorage.setItem('hy_lang','en')`);
  tab.ws.close();
  const tabEn = await open(`${BASE}/index.html?sharecode=W7WZC6GTFV`);
  await waitFor(async () => await tabEn.evaluate('typeof DataUpdate === "object"'), 'DataUpdate EN 就绪');
  await tabEn.evaluate(CLEAR);
  await tabEn.evaluate(stub(V1, V1));
  await tabEn.evaluate('DataUpdate.check()');
  await tabEn.evaluate(stub(V2, V1));
  await tabEn.evaluate('DataUpdate.check()');
  await waitFor(async () => await tabEn.evaluate(BAR_SHOWN), '英文提示出现');
  const enTxt = await tabEn.evaluate(`document.getElementById('hy-update-bar')?.textContent||''`);
  check('英文提示文案', /New content is available/i.test(enTxt) && /Refresh/.test(enTxt), enTxt.trim().slice(0, 60));
  await tabEn.evaluate(`localStorage.setItem('hy_lang','zh')`);
  tabEn.ws.close();

  // 源码级：SW network-first 分支 + 版本 + 注册钩子
  const sw = fs.readFileSync(ROOT + '/sw.js', 'utf8');
  check('SW 缓存版本 ≥ v19（升级未回退）', Number((sw.match(/hy-pwa-v(\d+)/)||[])[1] || 0) >= 19, 'v' + ((sw.match(/hy-pwa-v(\d+)/)||[])[1] || '?'));
  check('SW 对 updated_at 查询走 network-first', /sel\s*===\s*'updated_at'/.test(sw) && /cache\.match\(key\)/.test(sw), '精确分支就位');
  const core = fs.readFileSync(ROOT + '/js/core.js', 'utf8');
  check('数据指纹基于真实 updated_at', /DB\.heritage\(\{\s*fields:\s*\['updated_at'\]\s*\}\)/.test(core) && /DB\.customs\(\{\s*fields:\s*\['updated_at'\]\s*\}\)/.test(core), '两表指纹就位');
  check('首次基线+忽略去重逻辑', /typeof snap\.rev !== 'string'/.test(core) && /rev !== dismissed/.test(core), '去重就位');
  check('联网/回页触发复查', /addEventListener\('online', check\)/.test(core) && /visibilitychange/.test(core), '触发器就位');

  const pass = results.filter(r => r.ok).length;
  console.log(`\n=== 结果：${pass}/${results.length} 通过 ===`);
  cleanup();
  process.exit(pass === results.length ? 0 : 1);
})().catch(e => { console.error('验证脚本异常：', e); cleanup(); process.exit(2); });
