/* 内容质量巡检验证：纯函数判定 + 运营看板面板渲染 + 跳转 + 回归 + SW 版本 */
const { spawn } = require('child_process');
const fs = require('fs');
const CDP = 'http://127.0.0.1:9231';
const BASE = 'http://127.0.0.1:8129';
const ROOT = 'D:/myclaw/heritage-platform';
const PROFILE = 'D:/myclaw/.tmp_chrome_quality';
const sleep = ms => new Promise(r => setTimeout(r, ms));
async function waitFor(fn, label, timeout = 30000) { const s = Date.now(); while (Date.now() - s < timeout) { try { if (await fn()) return; } catch {} await sleep(200); } throw new Error('超时等待：' + label); }
class Tab {
  constructor(ws) {
    this.ws = ws; this.id = 0; this.pending = new Map(); this.events = new Map();
    ws.onmessage = e => {
      const m = JSON.parse(e.data);
      if (m.id && this.pending.has(m.id)) { this.pending.get(m.id)(m); this.pending.delete(m.id); }
      else if (m.method && this.events.has(m.method)) this.events.get(m.method).forEach(fn => fn(m.params));
    };
  }
  on(method, fn) { if (!this.events.has(method)) this.events.set(method, []); this.events.get(method).push(fn); }
  send(method, params = {}) { const id = ++this.id; this.ws.send(JSON.stringify({ id, method, params })); return new Promise(res => this.pending.set(id, res)); }
  async evaluate(expr) {
    const r = await this.send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true });
    if (r.result?.exceptionDetails) throw new Error(JSON.stringify(r.result.exceptionDetails));
    return r.result?.result?.value;
  }
}
async function open(url) {
  const t = await fetch(`${CDP}/json/new?${encodeURIComponent(url)}`, { method: 'PUT' }).then(r => r.json());
  const ws = new WebSocket(t.webSocketDebuggerUrl);
  await new Promise(r => ws.onopen = r);
  const tab = new Tab(ws);
  await tab.send('Page.enable'); await tab.send('Runtime.enable'); await tab.send('Network.enable');
  await tab.send('Network.setCacheDisabled', { cacheDisabled: true });
  await tab.send('Emulation.setDeviceMetricsOverride', { width: 1360, height: 900, deviceScaleFactor: 1, mobile: false });
  await waitFor(async () => await tab.evaluate('document.readyState') === 'complete', '加载 ' + url);
  return tab;
}

// 桩数据：制造各类问题
const QA_HERITAGE = [
  { id: 1, title: '完整非遗', category: '民间文学', level: '国家级', region: '浙江', intro: '简介', history: '历史', technique: '技艺', inheritance: '传承', representative: '代表', tags: '["a"]', source_level: '官方名录', reference_note: '参考', last_verified_at: '2026-01-01' },
  { id: 2, title: '缺字段非遗', category: '', level: '', region: '', intro: '', history: '', technique: '', inheritance: '', representative: '', tags: '', source_level: '', reference_note: '', last_verified_at: '' },
  { id: 3, title: '部分来源非遗', category: '传统技艺', level: '省级', region: '江苏', intro: '简介', history: '历史', technique: '技艺', inheritance: '传承', representative: '代表', tags: '["b"]', source_level: '', reference_note: '有参考', last_verified_at: '' },
];
const QA_CUSTOMS = [
  { id: 1, name: '完整民俗', category: '岁时节令', region: '福建', timing: '春节', intro: '简介', custom: '活动', meaning: '寓意', tags: '["c"]', source_level: '地方志', reference_note: '参考', last_verified_at: '2026-02-01' },
  { id: 2, name: '缺字段民俗', category: '', region: '', timing: '', intro: '', custom: '', meaning: '', tags: '', source_level: '', reference_note: '', last_verified_at: '' },
];
const QA_MEDIA = [
  { id: 1, title: '正常资源', url: 'https://media.gov.cn/a.mp4', status: 'published' },
  { id: 2, title: '空链接资源', url: '', status: 'published' },
  { id: 3, title: '示例链接资源', url: 'https://example.com/test.mp3', status: 'published' },
  { id: 4, title: '非HTTP资源', url: 'ftp://foo.com/a.mp4', status: 'published' },
];
const results = [];
function check(name, cond, detail) { results.push({ name, ok: !!cond, detail }); console.log((cond ? 'PASS ' : 'FAIL ') + name + ' :: ' + detail); }
let server, chrome;
function cleanup() { try { server && server.kill(); } catch {} try { chrome && chrome.kill(); } catch {} try { fs.rmSync(PROFILE, { recursive: true, force: true }); } catch {} }

(async () => {
  server = spawn('python', ['-m', 'http.server', '8129', '--bind', '127.0.0.1', '--directory', ROOT], { stdio: 'ignore' });
  chrome = spawn('C:/Program Files/Google/Chrome/Application/chrome.exe', ['--headless=new', '--disable-gpu', '--no-sandbox', '--disable-dev-shm-usage', '--remote-debugging-port=9231', '--user-data-dir=' + PROFILE, 'about:blank'], { stdio: 'ignore' });
  await waitFor(async () => { try { return (await fetch(`${CDP}/json/version`)).ok; } catch { return false; } }, 'CDP 就绪');

  // ---- 第一部分：纯函数判定（在真实页面环境调用 core.js 的 QualityAudit） ----
  let tab = await open(`${BASE}/data.html`);
  await waitFor(async () => await tab.evaluate('typeof QualityAudit !== "undefined"'), 'QualityAudit 就绪');

  const edge = JSON.parse(await tab.evaluate(`JSON.stringify({
    empty: QualityAudit.run({}).score,
    emptyCounts: QualityAudit.run({}).counts,
    e0: QualityAudit.isEmpty(null), e1: QualityAudit.isEmpty('[]'), e2: QualityAudit.isEmpty('  '), e3: QualityAudit.isEmpty('x'), e4: QualityAudit.isEmpty([]),
    l0: QualityAudit.linkProblem(''), l1: QualityAudit.linkProblem('ftp://x.com/a'), l2: QualityAudit.linkProblem('https://example.com/a'), l3: QualityAudit.linkProblem('https://www.gov.cn/a.mp4'),
  })`));
  check('空输入得分0且各计数为0', edge.empty === 0 && Object.values(edge.emptyCounts).every(v => v === 0), JSON.stringify(edge.emptyCounts));
  check('isEmpty 判定正确', edge.e0 && edge.e1 && edge.e2 && edge.e4 && !edge.e3, JSON.stringify([edge.e0, edge.e1, edge.e2, edge.e3, edge.e4]));
  check('linkProblem 四类判定正确', edge.l0 === '资源链接为空' && edge.l1 === '非 http(s) 链接' && /占位/.test(edge.l2) && edge.l3 === null, JSON.stringify([edge.l0, edge.l1, edge.l2, edge.l3]));

  const unit = JSON.parse(await tab.evaluate(`JSON.stringify(QualityAudit.run({ heritage: ${JSON.stringify(QA_HERITAGE)}, customs: ${JSON.stringify(QA_CUSTOMS)}, media: ${JSON.stringify(QA_MEDIA)} }))`));
  check('纯函数 total=5', unit.total === 5, 'total=' + unit.total);
  check('字段缺失2条', unit.counts.missingFields === 2, JSON.stringify(unit.counts));
  check('完全无来源2条', unit.counts.noSource === 2, 'noSource=' + unit.counts.noSource);
  check('来源部分缺失1条', unit.counts.sourceThin === 1, 'sourceThin=' + unit.counts.sourceThin);
  check('可疑链接3条', unit.counts.badLinks === 3, 'badLinks=' + unit.counts.badLinks);
  check('字段完整3条/来源合规2条', unit.fieldComplete === 3 && unit.sourceCovered === 2, `${unit.fieldComplete}/${unit.sourceCovered}`);
  check('质量分计算=45', unit.score === 45, 'score=' + unit.score);
  tab.ws.close();

  // ---- 第二部分：面板渲染（加载 stats.html 后覆盖 DB 数据方法，手动触发 statsView 重渲染） ----
  const tab2 = await open(`${BASE}/stats.html`);
  await waitFor(async () => await tab2.evaluate('typeof statsView === "function"'), 'statsView 就绪');
  await tab2.evaluate(`Object.assign(DB, {
    userRole: async () => 'admin',
    visitStats: async () => ({ total: 10, today: 2, devices: 5, trend: [], top_pages: [], top_channels: [] }),
    allSubmissions: async () => [],
    allComments: async () => [],
    allHeritage: async () => ${JSON.stringify(QA_HERITAGE)},
    allCustoms: async () => ${JSON.stringify(QA_CUSTOMS)},
    categories: async () => [{ id: 1 }],
    leaderboard: async () => [],
    allMedia: async () => ${JSON.stringify(QA_MEDIA)},
  }); 'stubbed'`);
  await tab2.evaluate('statsView()');
  await waitFor(async () => await tab2.evaluate('!!document.querySelector(".qa-score-num")'), '巡检面板渲染');
  // 等待页面自身 guard() 与手动渲染的竞态收束，再以桩数据做最终一次稳定渲染
  await sleep(600);
  await tab2.evaluate('statsView()');
  await waitFor(async () => await tab2.evaluate('document.querySelectorAll(".st-card").length >= 6'), '统计卡片渲染');

  const dom = JSON.parse(await tab2.evaluate(`JSON.stringify({
    score: document.querySelector('.qa-score-num') ? document.querySelector('.qa-score-num').childNodes[0].textContent.trim() : '',
    panels: document.querySelectorAll('.qa-panel').length,
    cards: document.querySelectorAll('.qa-grid > *').length,
    badges: Array.from(document.querySelectorAll('.qa-panel h3 .qa-badge')).map(x=>x.textContent.trim()),
    rows: document.querySelectorAll('.qa-row').length,
    linkRows: document.querySelectorAll('.qa-link-row').length,
    firstHref: (document.querySelector('.qa-row')||{}).getAttribute ? document.querySelector('.qa-row').getAttribute('href') : '',
    heritageEditHref: (Array.from(document.querySelectorAll('.qa-row')).find(a=>/缺字段非遗/.test(a.textContent))||{}).getAttribute ? Array.from(document.querySelectorAll('.qa-row')).find(a=>/缺字段非遗/.test(a.textContent)).getAttribute('href') : '',
    note: (document.querySelector('.st-note')||{}).textContent||'',
  })`));
  check('质量分卡片显示45', dom.score === '45', 'score=' + dom.score);
  check('三个巡检面板+四张卡片', dom.panels === 3 && dom.cards === 4, `panels=${dom.panels} cards=${dom.cards}`);
  check('三类徽标计数 2/3/3', JSON.stringify(dom.badges) === JSON.stringify(['2', '3', '3']), JSON.stringify(dom.badges));
  check('问题条目行共5条', dom.rows === 5, 'rows=' + dom.rows);
  check('链接可疑行3条', dom.linkRows === 3, 'linkRows=' + dom.linkRows);
  check('补全跳转直达后台编辑', /admin\.html\?tab=(heritage|custom)&edit=\d+/.test(dom.heritageEditHref), dom.heritageEditHref);
  check('巡检说明写明不伪造可达性', /不作在线可达性检测|不伪造/.test(dom.note), dom.note.slice(-120));

  const reg = JSON.parse(await tab2.evaluate(`JSON.stringify({ bell: !!document.getElementById('nav-notify'), skip: !!document.getElementById('hy-skip-link'), top: !!document.getElementById('hy-backtop'), cards: document.querySelectorAll('.st-card').length })`));
  check('回归：通用UI与统计卡片仍在', reg.bell && reg.skip && reg.cards >= 6, JSON.stringify(reg));

  const sw = await tab2.evaluate(`fetch('sw.js').then(r=>r.text()).then(t=>(t.match(/hy-pwa-v\\d+/)?.[0]))`);
  check('SW 缓存版本 ≥ v21（升级未回退）', Number((sw||'').match(/hy-pwa-v(\d+)/)?.[1] || 0) >= 21, 'sw=' + sw);

  // 桌面截图
  const shot = await tab2.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true });
  fs.writeFileSync('D:/myclaw/.tmp_quality_desktop.png', Buffer.from(shot.result.data, 'base64'));
  tab2.ws.close();

  const pass = results.filter(r => r.ok).length;
  console.log(`\n=== 结果：${pass}/${results.length} 通过 ===`);
  cleanup();
  process.exit(pass === results.length ? 0 : 1);
})().catch(e => { console.error('验证脚本异常：', e); cleanup(); process.exit(2); });
