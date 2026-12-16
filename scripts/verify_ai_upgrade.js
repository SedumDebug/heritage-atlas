/* P2 AI 问答升级验证：知识截止 / 上下文追问 / 双项目对比 / 相关项目 / 双语与回归 */
const { spawn } = require('child_process');
const fs = require('fs');
const CDP = 'http://127.0.0.1:9223';
const BASE = 'http://127.0.0.1:8125';
const ROOT = 'D:/myclaw/heritage-platform';
const PROFILE = 'D:/myclaw/.tmp_chrome_aiqa';
const sleep = ms => new Promise(r => setTimeout(r, ms));

async function waitFor(fn, label, timeout = 30000) {
  const start = Date.now();
  while (Date.now() - start < timeout) { try { if (await fn()) return; } catch {} await sleep(200); }
  throw new Error('超时等待：' + label);
}

class Tab {
  constructor(ws) { this.ws = ws; this.id = 0; this.pending = new Map();
    ws.onmessage = e => { const m = JSON.parse(e.data); if (m.id && this.pending.has(m.id)) { this.pending.get(m.id)(m); this.pending.delete(m.id); } }; }
  send(method, params = {}) { const id = ++this.id; this.ws.send(JSON.stringify({ id, method, params })); return new Promise(res => this.pending.set(id, res)); }
  async evaluate(expr) {
    const r = await this.send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true });
    if (r.result?.exceptionDetails) throw new Error(JSON.stringify(r.result.exceptionDetails));
    return r.result?.result?.value;
  }
}

async function newTab(url, mobile = false) {
  const t = await fetch(`${CDP}/json/new?${encodeURIComponent(url)}`, { method: 'PUT' }).then(r => r.json());
  const ws = new WebSocket(t.webSocketDebuggerUrl); await new Promise(r => ws.onopen = r);
  const tab = new Tab(ws);
  await tab.send('Page.enable'); await tab.send('Runtime.enable'); await tab.send('Network.enable');
  await tab.send('Network.setCacheDisabled', { cacheDisabled: true });
  await tab.send('Emulation.setDeviceMetricsOverride', mobile
    ? { width: 390, height: 844, deviceScaleFactor: 1, mobile: true }
    : { width: 1360, height: 900, deviceScaleFactor: 1, mobile: false });
  await waitFor(async () => await tab.evaluate('document.readyState') === 'complete', '加载 ' + url);
  return tab;
}

const results = [];
function check(name, cond, detail) { results.push({ name, ok: !!cond, detail }); console.log((cond ? 'PASS ' : 'FAIL ') + name + ' :: ' + detail); }

let server, chrome;
function cleanup() {
  try { server && server.kill(); } catch {}
  try { chrome && chrome.kill(); } catch {}
  try { fs.rmSync(PROFILE, { recursive: true, force: true }); } catch {}
}

(async () => {
  server = spawn('python', ['-m', 'http.server', '8125', '--bind', '127.0.0.1', '--directory', ROOT], { stdio: 'ignore' });
  chrome = spawn('C:/Program Files/Google/Chrome/Application/chrome.exe', [
    '--headless=new', '--disable-gpu', '--no-sandbox', '--disable-dev-shm-usage',
    '--remote-debugging-port=9223', '--user-data-dir=' + PROFILE, 'about:blank',
  ], { stdio: 'ignore' });
  await waitFor(async () => { try { return (await fetch(`${CDP}/json/version`)).ok; } catch { return false; } }, 'CDP 就绪');

  // ---------- A) 全站模式 ----------
  let tab = await newTab(`${BASE}/ai.html?scope=all`);
  await waitFor(async () => await tab.evaluate('typeof AIGuide === "object"'), 'AIGuide 就绪');
  await waitFor(async () => await tab.evaluate('!!document.querySelector("#ai-compare-a option")'), '语料加载完成', 40000);

  // 1) 知识截止：从 updated_at 推导，且写进两种 system prompt
  const asOf = await tab.evaluate(`AIGuide.asOf([{updated_at:'2026-01-02T10:00:00Z'},{updated_at:'2026-12-16T08:00:00Z'}])`);
  check('知识截止日期从 updated_at 推导', asOf === '2026-12-16', 'asOf=' + asOf);
  const promptOne = await tab.evaluate(`AIGuide.systemPrompt({title:'京剧',category:'传统戏剧',updated_at:'2026-12-16T08:00:00Z'},'heritage')`);
  check('单项目 prompt 含知识截止与多轮指代', /知识截止/.test(promptOne) && /2026-12-16/.test(promptOne) && /指代/.test(promptOne), promptOne.slice(-160));
  const promptAll = await tab.evaluate(`AIGuide.systemPromptAll({text:'[非遗] 京剧',asOf:'2026-12-16'})`);
  check('全站 prompt 含知识截止', /知识截止/.test(promptAll) && /2026-12-16/.test(promptAll), promptAll.slice(-140));

  // 2) 追问建议：本地规则，按问题类型变化
  const f1 = JSON.parse(await tab.evaluate(`JSON.stringify(AIGuide.followups({mode:'all',question:'比较京剧和剪纸的地域与门类'}))`));
  const f2 = JSON.parse(await tab.evaluate(`JSON.stringify(AIGuide.followups({mode:'item',question:'它的历史渊源是什么？'}))`));
  check('全站追问建议（比较类）', f1.length >= 2 && /传承状况/.test(f1[0]), JSON.stringify(f1));
  check('单项目追问建议（历史类）', f2.length >= 2 && /技艺特色/.test(f2[0]), JSON.stringify(f2));

  // 3) 对比选择器：真实项目名，两个下拉不一致
  const cmp = JSON.parse(await tab.evaluate(`JSON.stringify({
    n: document.querySelectorAll('#ai-compare-a option').length,
    a: document.getElementById('ai-compare-a').value,
    b: document.getElementById('ai-compare-b').value,
    hasCls: document.getElementById('ai-context-card').classList.contains('has-compare')
  })`));
  check('双项目对比选择器就绪', cmp.n >= 10 && cmp.a && cmp.b && cmp.a !== cmp.b && cmp.hasCls, JSON.stringify(cmp).slice(0, 200));

  // 4) 页面免责声明含资料范围与截止日期
  const disc = await tab.evaluate(`document.getElementById('ai-disclaimer').textContent`);
  check('页面显示知识截止与资料范围', /资料更新截至 \d{4}-\d{2}-\d{2}/.test(disc) && /项非遗/.test(disc), disc);

  // 5) 用桩函数走完整回答 UI：追问 chip / 相关项目 / 轮次
  const relName = await tab.evaluate(`document.getElementById('ai-compare-a').value`);
  await tab.evaluate(`(function(){
    window.__aiCalls = [];
    window.__relName = ${JSON.stringify(relName)};
    AIGuide.askGlobal = async function(o){ window.__aiCalls.push(o.question); return { text: '比较结果：'+window.__relName+'是代表性项目。', question: o.question }; };
    var i = document.getElementById('ai-input');
    i.value = '比较'+window.__relName+'和其他项目';
    document.getElementById('ai-form').dispatchEvent(new Event('submit',{cancelable:true,bubbles:true}));
  })()`);
  await waitFor(async () => await tab.evaluate('document.querySelectorAll(".ai-follow-chip").length >= 2'), '追问 chip 渲染');
  const ui = JSON.parse(await tab.evaluate(`JSON.stringify({
    chips: document.querySelectorAll('.ai-follow-chip').length,
    turn: document.getElementById('ai-turn').textContent,
    calls: window.__aiCalls.length,
    related: document.querySelectorAll('.ai-related-link').length
  })`));
  check('回答后生成追问 chip', ui.chips >= 2 && ui.calls === 1, JSON.stringify(ui));
  check('轮次显示更新', /第 2 轮/.test(ui.turn), 'turn=' + ui.turn);
  await waitFor(async () => await tab.evaluate('document.querySelectorAll(".ai-related-link").length >= 1'), '相关项目渲染', 8000);
  const related = await tab.evaluate(`document.querySelector('.ai-related-link').textContent`);
  check('回答涉及项目可直达详情', related === relName, 'related=' + related + ', expected=' + relName);

  // 6) 点击追问：沿用同一 history，轮次继续
  await tab.evaluate(`document.querySelector('.ai-follow-chip').click()`);
  await waitFor(async () => await tab.evaluate('window.__aiCalls.length === 2'), '追问请求发出');
  const turn2 = await tab.evaluate(`document.getElementById('ai-turn').textContent`);
  check('追问沿用上下文并推进轮次', /第 3 轮/.test(turn2), 'turn=' + turn2);

  // 7) 对比按钮：自动拼出包含两个真实项目名的问题
  await tab.evaluate(`(function(){document.getElementById('ai-compare-go').click();})()`);
  await waitFor(async () => await tab.evaluate('window.__aiCalls.length === 3'), '对比问题发出');
  const cmpQ = await tab.evaluate(`window.__aiCalls[2]`);
  check('对比按钮自动拼题', /请比较/.test(cmpQ) && /异同/.test(cmpQ) && cmpQ.indexOf(cmp.a) > 0 && cmpQ.indexOf(cmp.b) > 0, cmpQ.slice(0, 120));

  // 8) 单项目模式：免责声明同样带截止日期
  const items = JSON.parse(await tab.evaluate(`AIGuide.corpus().then(c=>JSON.stringify(c.items.filter(x=>x.type==='heritage').slice(0,3)))`));
  let one = await newTab(`${BASE}/ai.html?type=heritage&id=${items[0].id}`);
  await waitFor(async () => await one.evaluate(`/资料更新截至 \\d{4}-\\d{2}-\\d{2}/.test(document.getElementById('ai-disclaimer').textContent)`), '单项目免责声明', 20000);
  const discOne = await one.evaluate(`document.getElementById('ai-disclaimer').textContent`);
  check('单项目模式显示知识截止', /资料更新截至 \d{4}-\d{2}-\d{2}/.test(discOne), discOne.slice(0, 110));
  one.ws.close();

  // 9) 英文模式：prompt 与界面文案都英文化
  await tab.evaluate(`localStorage.setItem('hy_lang','en')`);
  tab.ws.close();
  tab = await newTab(`${BASE}/ai.html?scope=all`);
  await waitFor(async () => await tab.evaluate('!!document.querySelector("#ai-compare-a option")'), '英文语料加载', 40000);
  const enDisc = await tab.evaluate(`document.getElementById('ai-disclaimer').textContent`);
  const enPrompt = await tab.evaluate(`AIGuide.systemPromptAllEN({text:'[Heritage] Jingju',asOf:'2026-12-16'})`);
  check('英文界面显示 Knowledge cut-off', /Knowledge cut-off: \d{4}-\d{2}-\d{2}/.test(enDisc), enDisc.slice(0, 130));
  check('英文 prompt 含 cut-off 与多轮指代', /Knowledge cut-off/.test(enPrompt) && /conversation history/.test(enPrompt), enPrompt.slice(-150));
  const enFollow = JSON.parse(await tab.evaluate(`JSON.stringify(AIGuide.followups({mode:'all',question:'compare two items',en:true}))`));
  check('英文追问建议可用', enFollow.length >= 2 && /Could you be more specific|status/i.test(enFollow.join(' ')), JSON.stringify(enFollow));

  // 10) 移动端：对比面板仍可见，不重叠
  await tab.evaluate(`localStorage.setItem('hy_lang','zh')`);
  tab.ws.close();
  tab = await newTab(`${BASE}/ai.html?scope=all`, true);
  await waitFor(async () => await tab.evaluate('!!document.querySelector("#ai-compare-a option")'), '移动端语料加载', 40000);
  const mob = JSON.parse(await tab.evaluate(`(function(){
    var c=document.getElementById('ai-compare'), r=c.getBoundingClientRect();
    return JSON.stringify({w:Math.round(r.width),right:Math.round(r.right),vw:innerWidth,display:getComputedStyle(document.getElementById('ai-context-card')).display});
  })()`));
  check('移动端对比面板可见且不溢出', mob.display !== 'none' && mob.w > 200 && mob.right <= mob.vw + 2, JSON.stringify(mob));

  // 11) 全站回归：长辈模式/无障碍/通知入口仍在
  const reg = JSON.parse(await tab.evaluate(`JSON.stringify({
    elder: !!document.getElementById('nav-elder'),
    bell: !!document.getElementById('nav-notify'),
    skip: !!document.getElementById('hy-skip-link'),
    lang: !!document.querySelector('.nav-lang')
  })`));
  check('回归：长辈模式/通知/无障碍/双语未破坏', reg.elder && reg.bell && reg.skip && reg.lang, JSON.stringify(reg));

  tab.ws.close();
  const pass = results.filter(r => r.ok).length;
  console.log(`\n=== 结果：${pass}/${results.length} 通过 ===`);
  cleanup();
  process.exit(pass === results.length ? 0 : 1);
})().catch(e => { console.error('验证脚本异常：', e); cleanup(); process.exit(2); });
