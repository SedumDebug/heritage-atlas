/* 审核通知中心验证：mock 审核状态驱动 check，覆盖角标/面板/已读/去重/跳转/回归 */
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
  await tab.send('Log.enable');
  await tab.send('Emulation.setDeviceMetricsOverride', { width: 1360, height: 1000, deviceScaleFactor: 1, mobile: false });
  await waitFor(async () => await tab.evaluate('document.readyState') === 'complete', '加载 ' + url);
  return tab;
}
const results = [];
function check(name, cond, detail) { results.push({ name, ok: !!cond, detail }); console.log((cond ? 'PASS ' : 'FAIL ') + name + ' :: ' + detail); }

(async () => {
  const tab = await open(`${BASE}/index.html`);
  await waitFor(async () => await tab.evaluate('typeof window.ReviewNotify === "object"'), 'ReviewNotify 就绪');

  // 安装 mock DB：可控返回投稿/评论，覆盖 core.js 的 RPC 方法
  await tab.evaluate(`
    window.__mockSubs = [];
    window.__mockCmts = [];
    DB.mySubmissions = async () => window.__mockSubs;
    DB.myComments = async () => window.__mockCmts;
    function setSnap(o){ localStorage.setItem('hy_review_snapshot', JSON.stringify(o)); }
    function cls(){ localStorage.removeItem('hy_review_snapshot'); localStorage.removeItem('hy_review_unread'); }
    window.__setSnap = setSnap; window.__cls = cls;
  `);

  // 1) 首访：空快照 + 数据里已有 approved → 不应误报（角标隐藏）
  await tab.evaluate(`(function(){
    __cls();
    window.__mockSubs=[{id:1,name:'历史投稿',status:'approved',review_note:'已收录'}];
    window.__mockCmts=[];
    document.dispatchEvent(new Event('hy-review-check'));
  })()`);
  await sleep(300);
  let hidden = await tab.evaluate(`document.getElementById('notify-badge').hidden`);
  let unread = await tab.evaluate(`JSON.parse(localStorage.getItem('hy_review_unread')||'[]').length`);
  check('首访不误报历史已通过', hidden === true && unread === 0, 'badge.hidden=' + hidden + ', unread=' + unread);

  // 2) pending→approved：快照记录 pending，数据源变为 approved → 角标出现
  await tab.evaluate(`(function(){
    __cls();
    window.__setSnap({'sub:2':'pending'});
    window.__mockSubs=[{id:2,name:'竹林守护技艺',status:'approved',review_note:'已收录，感谢线索'}];
    window.__mockCmts=[];
    document.dispatchEvent(new Event('hy-review-check'));
  })()`);
  await sleep(300);
  hidden = await tab.evaluate(`document.getElementById('notify-badge').hidden`);
  const badgeTxt = await tab.evaluate(`document.getElementById('notify-badge').textContent`);
  unread = await tab.evaluate(`JSON.parse(localStorage.getItem('hy_review_unread')||'[]').length`);
  check('pending→approved 产生角标', hidden === false && badgeTxt === '1' && unread === 1, 'hidden=' + hidden + ', badge=' + badgeTxt + ', unread=' + unread);

  // 3) 面板渲染：点开铃铛，标题/状态/备注正确
  await tab.evaluate(`ReviewNotify.toggle()`);
  await sleep(150);
  const panelText = await tab.evaluate(`document.getElementById('notify-panel').innerText`);
  const expanded = await tab.evaluate(`document.getElementById('nav-notify').getAttribute('aria-expanded')`);
  check('面板渲染标题与备注', /竹林守护技艺/.test(panelText) && /已通过/.test(panelText) && /已收录，感谢线索/.test(panelText), 'aria-expanded=' + expanded + ', text=' + panelText.replace(/\s+/g, ' ').slice(0, 120));
  check('面板 aria-expanded 同步', expanded === 'true', 'aria-expanded=' + expanded);

  // 4) 去重：再次 check，不应重复生成同一 key 的通知
  await tab.evaluate(`document.dispatchEvent(new Event('hy-review-check'))`);
  await sleep(300);
  unread = await tab.evaluate(`JSON.parse(localStorage.getItem('hy_review_unread')||'[]').length`);
  check('重复 check 不产生重复通知', unread === 1, 'unread=' + unread);

  // 5) 全部已读：角标隐藏、面板显示空态
  await tab.evaluate(`ReviewNotify.readAll()`);
  await sleep(150);
  hidden = await tab.evaluate(`document.getElementById('notify-badge').hidden`);
  const emptyTxt = await tab.evaluate(`document.getElementById('notify-panel').innerText`);
  check('全部已读后角标隐藏', hidden === true, 'badge.hidden=' + hidden);
  check('空态提示正确', /暂无新的审核结果/.test(emptyTxt), emptyTxt.replace(/\s+/g, ' ').slice(0, 60));

  // 6) 已读后再次 check：快照已是 approved，不应重新生成
  await tab.evaluate(`document.dispatchEvent(new Event('hy-review-check'))`);
  await sleep(300);
  unread = await tab.evaluate(`JSON.parse(localStorage.getItem('hy_review_unread')||'[]').length`);
  check('已读后不再重新生成', unread === 0, 'unread=' + unread);

  // 7) 评论 rejected + 跳转链接：detail.html?type=&id=
  await tab.evaluate(`(function(){
    ReviewNotify.toggle(false);  // 先确保面板关闭，避免读到上一轮空态 DOM
    __cls();
    window.__setSnap({'cmt:9':'pending'});
    window.__mockSubs=[];
    window.__mockCmts=[{id:9,content:'这段故事很动人',status:'rejected',review_note:'需补充来源',item_type:'heritage',item_id:42}];
    document.dispatchEvent(new Event('hy-review-check'));
  })()`);
  await sleep(300);
  const cmtUnread = await tab.evaluate(`JSON.parse(localStorage.getItem('hy_review_unread')||'[]').length`);
  const href = await tab.evaluate(`(function(){ReviewNotify.toggle(true);var a=document.querySelector('.notify-item');return a?a.getAttribute('href'):null})()`);
  const cmtTxt = await tab.evaluate(`document.getElementById('notify-panel').innerText`);
  check('评论未采纳生成未读', cmtUnread === 1, 'unread=' + cmtUnread);
  check('评论未采纳状态渲染', /未采纳/.test(cmtTxt) && /需补充来源/.test(cmtTxt), cmtTxt.replace(/\s+/g, ' ').slice(0, 100));
  check('评论跳转链接正确', href === 'detail.html?type=heritage&id=42', 'href=' + href);

  // 8) 查询失败静默降级：RPC 抛错不影响页面、无角标
  await tab.evaluate(`(function(){
    __cls();
    DB.mySubmissions = async () => { throw new Error('net down'); };
    DB.myComments = async () => { throw new Error('net down'); };
    document.dispatchEvent(new Event('hy-review-check'));
  })()`);
  await sleep(300);
  const stillAlive = await tab.evaluate(`document.getElementById('nav-notify') !== null`);
  check('RPC 失败静默降级', stillAlive === true, '导航铃铛仍存在=' + stillAlive);

  // 9) 导航/无障碍回归（等待样式表规则注入，避免时序误报）
  await waitFor(async () => await tab.evaluate(`[...document.styleSheets].some(function(ss){try{return [...ss.cssRules].some(function(r){return r.selectorText&&/\\.nav-tools\\s*>\\s*button:focus-visible/.test(r.selectorText)})}catch(e){return false}})`), '焦点环 CSS 就绪', 10000);
  const reg = await tab.evaluate(`(function(){
    var bell=document.getElementById('nav-notify');
    var skip=document.getElementById('hy-skip-link');
    return JSON.stringify({
      bellAria: bell.getAttribute('aria-label'),
      bellHaspopup: bell.getAttribute('aria-haspopup'),
      skip: !!skip,
      navRole: document.getElementById('nav-links')?.getAttribute('role'),
      focusRule: [...document.styleSheets].some(function(ss){try{return [...ss.cssRules].some(function(r){return r.selectorText&&/\\.nav-tools\\s*>\\s*button:focus-visible/.test(r.selectorText)})}catch(e){return false}})
    });
  })()`);
  const o = JSON.parse(reg);
  check('铃铛无障碍属性', /审核通知/.test(o.bellAria) && o.bellHaspopup === 'true', 'aria=' + o.bellAria);
  check('无障碍改造未回归', o.skip === true && o.navRole === 'navigation' && o.focusRule === true, JSON.stringify(o));

  tab.ws.close();
  const pass = results.filter(r => r.ok).length;
  console.log(`\n=== 结果：${pass}/${results.length} 通过 ===`);
  process.exit(pass === results.length ? 0 : 1);
})().catch(e => { console.error('验证脚本异常：', e); process.exit(2); });
