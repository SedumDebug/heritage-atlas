/* 核心网页指标预算门禁（第 2 项闭环）：基于 2026-12-26 本地冷启动基线固化预算
   用法：node scripts/verify_perf.js
   口径：本地 HTTP 127.0.0.1:8165，8 个核心页 × 3 轮冷启动（清空 Storage/CacheStorage），取中位数；
         不改变云端数据、不影响 PWA SHELL 与线上入口/分享码。
   预算（一期）：DCL ≤ 950ms（硬预算，逐页超基线×1.15 仅提醒，规避本地冷启动抖动误报）；
         LCP ≤ 1200ms（>1000ms 仅警告）；CLS ≤ 逐页基线+0.01；近似 TBT ≤ 150ms；
         首屏 ≤ 440KB / ≤ 24 请求；零失败请求与 JS 异常。 */
const fs = require('fs');
const path = require('path');
const ENV = require('./lib/cdp_env');

const ROOT = path.resolve(__dirname, '..');
const SHARE = 'sharecode=W7WZC6GTFV';
const CDP = 'http://127.0.0.1:9275';
const BASE = 'http://127.0.0.1:8165';
const PROFILE = 'C:/tmp/hy-verify-perf';
const REPORT = path.resolve(ROOT, '../output/perf_budget_report.json');
const VIEWPORT = { width: 1366, height: 768, deviceScaleFactor: 1, mobile: false };
const RUNS = 3;

// 2026-12-26 实测基线（scripts/measure_perf.js，本地 3 轮冷启动中位数）
const BASELINE = {
  'index.html':     { dcl: 368.0, cls: 0.0619 },
  'heritage.html':  { dcl: 224.1, cls: 0.0974 },
  'detail.html':    { dcl: 273.6, cls: 0.1074 },
  'topics.html':    { dcl: 247.9, cls: 0.1420 },
  'search.html':    { dcl: 201.4, cls: 0.0553 },
  'stats.html':     { dcl: 267.9, cls: 0.1199 },
  'ai.html':        { dcl: 212.1, cls: 0.0619 },
  'api.html':       { dcl: 238.2, cls: 0.0620 }
};
const BUDGET = { dclMax: 950, dclFactor: 1.15, lcpMax: 1200, lcpWarn: 1000, clsDelta: 0.01, tbtMax: 150, bytesMax: 440 * 1024, requestsMax: 24 };
const PAGES = Object.keys(BASELINE);

const OBSERVER_SCRIPT = `
window.__PERF__ = { lcp: 0, cls: 0, longTasks: [], fcp: 0 };
(function(){
  try {
    new PerformanceObserver(function(l){ for (var e of l.getEntries()) {
      if (e.startTime > window.__PERF__.lcp) window.__PERF__.lcp = e.startTime;
    }}).observe({type:'largest-contentful-paint', buffered:true});
    new PerformanceObserver(function(l){ for (var e of l.getEntries()) {
      if (!e.hadRecentInput) window.__PERF__.cls += e.value;
    }}).observe({type:'layout-shift', buffered:true});
    new PerformanceObserver(function(l){ for (var e of l.getEntries()) {
      window.__PERF__.longTasks.push({t:e.startTime,d:e.duration});
    }}).observe({type:'longtask', buffered:true});
    new PerformanceObserver(function(l){ for (var e of l.getEntries()) {
      if (e.name === 'first-contentful-paint') window.__PERF__.fcp = e.startTime;
    }}).observe({type:'paint', buffered:true});
  } catch (e) {}
})();`;

const median = arr => {
  if (!arr.length) return 0;
  const a = arr.slice().sort((x, y) => x - y);
  const m = Math.floor(a.length / 2);
  return a.length % 2 ? a[m] : (a[m - 1] + a[m]) / 2;
};
const round = (v, d = 1) => Math.round((Number(v) || 0) * 10 ** d) / 10 ** d;
let pass = 0, fail = 0;
const results = [];
function check(cond, label) {
  if (cond) { pass++; console.log('PASS ' + label); }
  else { fail++; console.log('FAIL ' + label); }
}

async function measureOnce(tab, url, origin) {
  const state = { reqs: new Map(), loadTs: 0, failed: [], exceptions: [] };
  tab.on('Network.requestWillBeSent', p => state.reqs.set(p.requestId, { url: p.request.url, bytes: 0, finishedTs: 0 }));
  tab.on('Network.loadingFinished', p => {
    const r = state.reqs.get(p.requestId);
    if (r) { r.bytes = p.encodedDataLength || 0; r.finishedTs = p.timestamp; }
  });
  tab.on('Network.loadingFailed', p => {
    const r = state.reqs.get(p.requestId);
    state.failed.push((r && r.url || p.requestId) + ' :: ' + (p.errorText || 'failed'));
  });
  tab.on('Page.loadEventFired', p => { state.loadTs = p.timestamp; });
  tab.on('Runtime.exceptionThrown', p => state.exceptions.push((p.exceptionDetails && p.exceptionDetails.text) || 'exception'));

  await tab.send('Page.addScriptToEvaluateOnNewDocument', { source: OBSERVER_SCRIPT });
  await tab.send('Page.navigate', { url });
  await ENV.waitFor(async () => (await tab.evaluate('document.readyState')) === 'complete', `首屏加载 ${url}`, 45000);
  await ENV.sleep(1000); // LCP / CLS 观察窗口

  const m = JSON.parse(await tab.evaluate(`JSON.stringify((function(){
    var n = performance.getEntriesByType('navigation')[0] || {};
    var p = window.__PERF__ || {};
    return {
      dcl: n.domContentLoadedEventEnd || 0, load: n.loadEventEnd || 0,
      fcp: p.fcp || 0, lcp: p.lcp || 0, cls: p.cls || 0, longTasks: p.longTasks || []
    };
  })())`));
  const cutoff = state.loadTs || 0;
  const first = [...state.reqs.values()].filter(r => r.finishedTs && (!cutoff || r.finishedTs <= cutoff));
  const tbt = m.longTasks.filter(t => t.t >= m.fcp && t.t < Math.max(m.load, m.fcp) + 500)
    .reduce((a, t) => a + Math.max(0, t.d - 50), 0);
  return {
    dcl: round(m.dcl), load: round(m.load), fcp: round(m.fcp), lcp: round(m.lcp),
    cls: round(m.cls, 4), tbt: round(tbt),
    firstBytes: first.reduce((a, r) => a + r.bytes, 0),
    firstRequests: first.length,
    failed: state.failed, exceptions: state.exceptions
  };
}

/** 静态资源与 PWA SHELL 完整性、图片懒加载适用性 */
function staticChecks() {
  const sw = fs.readFileSync(path.join(ROOT, 'sw.js'), 'utf8');
  const cache = (sw.match(/const CACHE\s*=\s*'([^']+)'/) || [])[1] || '';
  const shellBlock = (sw.match(/const SHELL\s*=\s*\[([\s\S]*?)\];/) || [])[1] || '';
  const shell = [...shellBlock.matchAll(/'([^']+)'/g)].map(m => m[1]);
  const missing = shell.filter(p => {
    const file = p === '/' ? 'index.html' : p.replace(/^\//, '');
    return !fs.existsSync(path.join(ROOT, file));
  });
  check(/^hy-pwa-v\d+$/.test(cache), `PWA 缓存版本号规范：${cache || '缺失'}`);
  check(shell.length >= 30 && missing.length === 0,
    `PWA SHELL 完整性：${shell.length} 项，缺失 ${missing.length} 项${missing.length ? '（' + missing.join(', ') + '）' : ''}`);

  const htmlFiles = fs.readdirSync(ROOT).filter(f => f.endsWith('.html'));
  const coreFiles = fs.readdirSync(path.join(ROOT, 'js')).filter(f => f.endsWith('.js') && f !== 'vendor');
  const sources = [...htmlFiles.map(f => path.join(ROOT, f)), ...coreFiles.map(f => path.join(ROOT, 'js', f))];
  let imgCount = 0, badImg = 0;
  for (const file of sources) {
    const src = fs.readFileSync(file, 'utf8');
    for (const tag of src.match(/<img\b[^>]*>/gi) || []) {
      imgCount++;
      if (!/\bloading\s*=/.test(tag) || !/\bdecoding\s*=/.test(tag)) badImg++;
    }
  }
  check(badImg === 0, `非首屏图片懒加载与异步解码：扫描 ${sources.length} 文件，${imgCount} 个 img 标签，${badImg} 个缺属性${imgCount === 0 ? '（无 img 适用对象）' : ''}`);
  return { cache, shellCount: shell.length, imgCount };
}

(async () => {
  const stat = staticChecks();
  const env = await ENV.startEnv({
    cdpPort: 9275, basePort: 8165, profile: PROFILE, root: ROOT,
    label: '性能预算门禁环境', readyTimeout: 30000
  });
  try {
    await ENV.waitFor(async () => (await fetch(`${CDP}/json/version`, { signal: AbortSignal.timeout(3000) })).ok, 'CDP 就绪');
    async function sampleRuns(url, n, samples) {
      for (let i = 0; i < n; i++) {
        const tab = await ENV.newTab(CDP, 'about:blank', { readyTimeout: 20000, matchPath: false });
        try {
          await tab.send('Emulation.setDeviceMetricsOverride', VIEWPORT);
          try { await tab.send('Storage.clearDataForOrigin', { origin: BASE, storageTypes: 'all' }); }
          catch { await tab.evaluate('if(caches) caches.keys().then(ks=>ks.forEach(k=>caches.delete(k)))'); }
          samples.push(await measureOnce(tab, url, BASE));
        } finally {
          try { tab.ws.close(); } catch {}
          if (tab.targetId) {
            try { await fetch(`${CDP}/json/close/${tab.targetId}`, { method: 'PUT', signal: AbortSignal.timeout(3000) }); } catch {}
          }
        }
      }
    }
    for (const page of PAGES) {
      const url = `${BASE}/${page}?${SHARE}`;
      const samples = [];
      await sampleRuns(url, RUNS, samples);
      let extra = 0;
      // 超预算时追加 2 轮复测，区分本地 Chrome 冷启动抖动与真实劣化；全部轮次留档
      if (median(samples.map(s => s.dcl)) > BUDGET.dclMax || median(samples.map(s => s.lcp)) > BUDGET.lcpMax) {
        extra = 2;
        await sampleRuns(url, extra, samples);
      }
      const m = {
        page, runs: RUNS + extra,
        dcl: median(samples.map(s => s.dcl)),
        lcp: median(samples.map(s => s.lcp)),
        cls: round(median(samples.map(s => s.cls)), 4),
        tbt: median(samples.map(s => s.tbt)),
        firstBytes: median(samples.map(s => s.firstBytes)),
        firstRequests: median(samples.map(s => s.firstRequests)),
        failed: samples.flatMap(s => s.failed).slice(0, 3),
        exceptions: samples.flatMap(s => s.exceptions).slice(0, 3),
        samples: samples.map(s => ({ dcl: s.dcl, lcp: s.lcp, cls: s.cls, tbt: s.tbt, bytes: s.firstBytes, req: s.firstRequests }))
      };
      const base = BASELINE[page];
      const dclLimit = BUDGET.dclMax;
      const clsLimit = round(base.cls + BUDGET.clsDelta, 4);
      m.budgets = { dcl: dclLimit, lcp: BUDGET.lcpMax, cls: clsLimit, tbt: BUDGET.tbtMax, bytes: BUDGET.bytesMax, requests: BUDGET.requestsMax };
      results.push(m);
      check(m.dcl <= dclLimit, `${page} DCL ${m.dcl}ms ≤ 预算 ${dclLimit}ms（基线 ${base.dcl}ms）`);
      if (m.dcl > base.dcl * BUDGET.dclFactor) console.log(`WARN ${page} DCL ${m.dcl}ms 高于基线×1.15（${Math.round(base.dcl * BUDGET.dclFactor)}ms），请关注冷启动抖动`);
      check(m.lcp <= BUDGET.lcpMax, `${page} LCP ${m.lcp}ms ≤ 预算 ${BUDGET.lcpMax}ms`);
      if (m.lcp > BUDGET.lcpWarn) console.log(`WARN ${page} LCP ${m.lcp}ms 超过提醒线 ${BUDGET.lcpWarn}ms`);
      check(m.cls <= clsLimit, `${page} CLS ${m.cls} ≤ 预算 ${clsLimit}（基线 ${base.cls}）`);
      check(m.tbt <= BUDGET.tbtMax, `${page} 近似 TBT ${m.tbt}ms ≤ 预算 ${BUDGET.tbtMax}ms`);
      check(m.firstBytes <= BUDGET.bytesMax, `${page} 首屏传输 ${(m.firstBytes / 1024).toFixed(1)}KB ≤ 预算 440KB`);
      check(m.firstRequests <= BUDGET.requestsMax, `${page} 首屏请求 ${m.firstRequests} ≤ 预算 ${BUDGET.requestsMax}`);
      check(m.failed.length === 0 && m.exceptions.length === 0,
        `${page} 无失败请求与 JS 异常（失败 ${m.failed.length} / 异常 ${m.exceptions.length}）`);
    }
  } finally {
    ENV.stopEnv(env);
  }

  const report = {
    at: new Date().toISOString(), baselineAt: '2026-12-26', mode: 'local-cold-start',
    sharecode: 'W7WZC6GTFV', viewport: VIEWPORT, runs: RUNS,
    budget: BUDGET, static: stat, pass, fail, pages: results,
    largeAssetAdvice: '仓库 output/preview_pages 下存在 >1MB 的既有预览大图（如 compare_three_versions_8k.jpg 6.06MB），页面未引用；按策划不改动既有预览产物，后续如需外发建议转 WebP 并压缩。'
  };
  try { fs.mkdirSync(path.dirname(REPORT), { recursive: true }); fs.writeFileSync(REPORT, JSON.stringify(report, null, 2)); } catch (e) { console.log('WARN 报告写入失败：' + e.message); }
  console.log(`=== 结果：${pass} PASS / ${fail} FAIL；报告：${REPORT} ===`);
  process.exit(fail === 0 ? 0 : 1);
})().catch(e => { console.error('性能预算门禁异常：' + (e && e.stack || e)); process.exit(2); });
