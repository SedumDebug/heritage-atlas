/* 分享渠道归因验证：UTM解析 / 分享页渠道选择与链接 / 统计页面板 / trackVisit透传 / SW v20 / 回归 */
const { spawn } = require('child_process');
const fs = require('fs');
const CDP = 'http://127.0.0.1:9249';
const BASE = 'http://127.0.0.1:8149';
const ROOT = 'D:/myclaw/heritage-platform';
const PROFILE = 'D:/myclaw/.tmp_chrome_attr';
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

let server, chrome;
function cleanup() { try { server && server.kill(); } catch {} try { chrome && chrome.kill(); } catch {} try { fs.rmSync(PROFILE, { recursive: true, force: true }); } catch {} }
(async () => {
  server = spawn('python', ['-m', 'http.server', '8149', '--bind', '127.0.0.1', '--directory', ROOT], { stdio: 'ignore' });
  chrome = spawn('C:/Program Files/Google/Chrome/Application/chrome.exe', ['--headless=new', '--disable-gpu', '--no-sandbox', '--disable-dev-shm-usage', '--remote-debugging-port=9249', '--user-data-dir=' + PROFILE, 'about:blank'], { stdio: 'ignore' });
  await waitFor(async () => { try { return (await fetch(`${CDP}/json/version`)).ok; } catch { return false; } }, 'CDP 就绪');

  // 1) UTM 解析（纯函数逐例）
  const tab = await open(`${BASE}/index.html?sharecode=W7WZC6GTFV`);
  await waitFor(async () => await tab.evaluate('typeof resolveVisitChannel === "function"'), '解析器就绪');
  const cases = [
    ['', 'direct'],
    ['?utm_source=wechat&utm_medium=qrcode', '微信·扫码'],
    ['?utm_source=moments&utm_medium=copy&utm_campaign=hy-share', '朋友圈·复制链接'],
    ['?utm_source=qq', 'QQ'],
    ['?utm_source=weibo&utm_medium=poster', '微博·海报'],
    ['?utm_source=other', '其他']
  ];
  for (const [search, expect] of cases) {
    const got = await tab.evaluate(`resolveVisitChannel(${JSON.stringify(search)})`);
    check('UTM解析 ' + (search || '(无参数)'), got === expect, `${got} / 期望 ${expect}`);
  }
  const unknown = await tab.evaluate(`resolveVisitChannel('?utm_source=weird&utm_medium=zz')`);
  check('未知渠道降级为可读标签', /weird·zz/.test(unknown), unknown);
  const longVal = await tab.evaluate(`resolveVisitChannel('?utm_source='+'x'.repeat(100))`);
  check('超长渠道截断防膨胀', longVal.length <= 48, 'len=' + longVal.length);

  // 2) trackVisit 透传 + 自动上报
  const core = fs.readFileSync(ROOT + '/js/core.js', 'utf8');
  check('trackVisit 带渠道参数', /async trackVisit\(page, channel\)/.test(core) && /p_channel:\s*channel\s*\|\|\s*null/.test(core), '第三参数就位');
  check('自动上报解析 UTM', /resolveVisitChannel\(location\.search\)/.test(core) && /DB\.trackVisit\(page, channel\)/.test(core), '落地页归因就位');

  // 3) 分享页：渠道选择 + 链接 UTM（实际运行）
  const sTab = await open(`${BASE}/share.html?type=heritage&id=1&sharecode=W7WZC6GTFV`);
  await waitFor(async () => await sTab.evaluate('typeof shareUrl === "function"'), '分享页就绪');
  const hasSelect = await sTab.evaluate(`!!document.getElementById('share-channel')`);
  check('分享页有渠道选择下拉', hasSelect, 'select#share-channel');
  const chUrls = {};
  for (const ch of ['wechat', 'moments', 'qq', 'weibo', 'other']) {
    chUrls[ch] = await sTab.evaluate(`(function(){document.getElementById('share-channel').value='${ch}';return shareUrl('qrcode')})()`);
  }
  check('5种渠道均写入 utm_source', Object.keys(chUrls).every(c => chUrls[c].includes('utm_source=' + c)), JSON.stringify(Object.keys(chUrls)));
  const moments = chUrls.moments;
  check('二维码URL三参数齐全', /utm_source=moments/.test(moments) && /utm_medium=qrcode/.test(moments) && /utm_campaign=hy-share/.test(moments) && /sharecode=W7WZC6GTFV/.test(moments), moments.slice(-140));
  const copyUrl = await sTab.evaluate(`(function(){document.getElementById('share-channel').value='wechat';return shareUrl('copy')})()`);
  check('复制文案用 copy medium', /utm_medium=copy/.test(copyUrl), copyUrl.slice(-110));
  const qrCall = fs.readFileSync(ROOT + '/share.html', 'utf8');
  check('二维码实际使用 shareUrl(qrcode)', /makeQR\(shareUrl\('qrcode'\)\)/.test(qrCall), '二维码链接带 UTM');
  check('切换渠道联动重绘', /onChannelChange[\s\S]*drawCard\(current\)[\s\S]*refreshText\(\)/.test(qrCall), '重绘二维码与文案');
  sTab.ws.close();

  // 4) 统计页面板（源码级，页面需管理员权限）
  const stats = fs.readFileSync(ROOT + '/stats.html', 'utf8');
  check('统计页有来源渠道面板', /分享来源渠道/.test(stats) && /top_channels/.test(stats), '面板就位');
  check('统计页渠道标签与说明', /CH_LABEL/.test(stats) && /share-attr-note/.test(stats), '标签与说明就位');

  // 5) SW 版本
  const sw = fs.readFileSync(ROOT + '/sw.js', 'utf8');
  check('SW 缓存版本 ≥ v20（升级未回退）', Number((sw.match(/hy-pwa-v(\d+)/)||[])[1] || 0) >= 20, 'v' + ((sw.match(/hy-pwa-v(\d+)/)||[])[1] || '?'));

  // 6) 回归
  const reg = JSON.parse(await tab.evaluate(`JSON.stringify({
    skip:!!document.getElementById('hy-skip-link'),
    elder:!!document.getElementById('nav-elder'),
    bell:!!document.getElementById('nav-notify'),
    du:typeof DataUpdate === 'object'
  })`));
  check('回归：无障碍/长辈/通知/增量更新未破坏', reg.skip && reg.elder && reg.bell && reg.du, JSON.stringify(reg));

  tab.ws.close();
  const pass = results.filter(r => r.ok).length;
  console.log(`\n=== 结果：${pass}/${results.length} 通过 ===`);
  cleanup();
  process.exit(pass === results.length ? 0 : 1);
})().catch(e => { console.error('验证脚本异常：', e); cleanup(); process.exit(2); });
