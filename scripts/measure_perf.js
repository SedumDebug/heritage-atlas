/* 性能基线采集（不纳入 npm run verify，仅产出基线报告供预算制定）
   用法：
     node scripts/measure_perf.js [--online] [--runs=3] [--out=D:/myclaw/output/perf_baseline.json]
   指标：DCL / Load / TTFB / FCP / LCP / CLS / 近似 TBT / 首屏传输体积与请求数（按类型、内外域拆分）
   口径：冷启动（每次导航前清空 Storage/CacheStorage），多轮取中位数；不改动云端与前端资源。 */
const fs = require('fs');
const path = require('path');
const ENV = require('./lib/cdp_env');

const ROOT = path.resolve(__dirname, '..');
const SHARE = 'sharecode=W7WZC6GTFV';
const ONLINE_ORIGIN = 'https://heritage-atlas-90444.app.workbuddy.host';
const LOCAL_ORIGIN = 'http://127.0.0.1:8170';
const CDP = 'http://127.0.0.1:9270';
const BASE_PORT = 8170;
const PROFILE = 'C:/tmp/hy-perf';

const PAGES = ['index.html', 'heritage.html', 'detail.html', 'topics.html', 'search.html', 'stats.html', 'ai.html', 'api.html'];
const VIEWPORT = { width: 1366, height: 768, deviceScaleFactor: 1, mobile: false };

const OBSERVER_SCRIPT = `
window.__PERF__ = { lcp: 0, lcpTag: '', cls: 0, shifts: [], longTasks: [], fcp: 0 };
(function(){
  try {
    new PerformanceObserver(function(l){ for (var e of l.getEntries()) {
      if (e.startTime > window.__PERF__.lcp) { window.__PERF__.lcp = e.startTime; window.__PERF__.lcpTag = (e.element && e.element.tagName) || 'unknown'; }
    }}).observe({type:'largest-contentful-paint', buffered:true});
    new PerformanceObserver(function(l){ for (var e of l.getEntries()) {
      if (!e.hadRecentInput) {
        window.__PERF__.cls += e.value;
        var src = [];
        (e.sources || []).forEach(function(s){
          var n = s.node;
          src.push((n && n.tagName ? n.tagName.toLowerCase() : '?') + (n && n.className && typeof n.className === 'string' ? '.' + n.className.trim().split(/\\s+/).slice(0,2).join('.') : ''));
        });
        window.__PERF__.shifts.push({t:Math.round(e.startTime),v:Math.round(e.value*10000)/10000,src:src.slice(0,3)});
      }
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
  return a.length % 2 ? a[m] : Math.round((a[m - 1] + a[m]) / 2 * 10) / 10;
};
const round = (v, d = 1) => Math.round((Number(v) || 0) * 10 ** d) / 10 ** d;

async function measureOnce(tab, url, origin) {
  const state = { reqs: new Map(), loadTs: 0, failed: [], consoleErrors: [] };
  tab.on('Network.requestWillBeSent', p => {
    state.reqs.set(p.requestId, {
      url: p.request.url, type: p.type || 'Other', startTs: p.timestamp,
      bytes: 0, status: 0, mime: '', finishedTs: 0,
      external: !p.request.url.startsWith(origin) && !p.request.url.startsWith('data:')
    });
  });
  tab.on('Network.responseReceived', p => {
    const r = state.reqs.get(p.requestId);
    if (r) { r.status = p.response.status; r.mime = p.response.mimeType || ''; }
  });
  tab.on('Network.loadingFinished', p => {
    const r = state.reqs.get(p.requestId);
    if (r) { r.bytes = p.encodedDataLength || 0; r.finishedTs = p.timestamp; }
  });
  tab.on('Network.loadingFailed', p => {
    const r = state.reqs.get(p.requestId);
    if (r) r.failed = p.errorText || 'failed';
    state.failed.push((r && r.url || p.requestId) + ' :: ' + (p.errorText || 'failed'));
  });
  tab.on('Page.loadEventFired', p => { state.loadTs = p.timestamp; });
  tab.on('Runtime.exceptionThrown', p => {
    state.consoleErrors.push((p.exceptionDetails && p.exceptionDetails.text) || 'exception');
  });

  await tab.send('Page.enable');
  await tab.send('Runtime.enable');
  await tab.send('Network.enable');
  await tab.send('Network.setCacheDisabled', { cacheDisabled: true });
  await tab.send('Page.addScriptToEvaluateOnNewDocument', { source: OBSERVER_SCRIPT });
  await tab.send('Page.navigate', { url });

  await ENV.waitFor(async () => {
    const v = await tab.evaluate('document.readyState');
    return v === 'complete';
  }, `首屏加载 ${url}`, 45000);
  await ENV.sleep(1200); // 等待 LCP / CLS 观察窗口落定

  const raw = await tab.evaluate(`JSON.stringify((function(){
    var n = performance.getEntriesByType('navigation')[0] || {};
    var p = window.__PERF__ || {};
    return {
      dcl: n.domContentLoadedEventEnd || 0,
      load: n.loadEventEnd || 0,
      ttfb: (n.responseStart || 0) - (n.requestStart || 0),
      responseStart: n.responseStart || 0,
      domInteractive: n.domInteractive || 0,
      fcp: p.fcp || 0,
      lcp: p.lcp || 0,
      lcpTag: p.lcpTag || '',
      cls: p.cls || 0,
      shifts: (p.shifts || []).length,
      shiftDetails: p.shifts || [],
      longTasks: p.longTasks || [],
      docBytes: n.transferSize || n.encodedBodySize || 0,
      domNodes: document.querySelectorAll('*').length,
      sw: navigator.serviceWorker && navigator.serviceWorker.controller ? 'controlled' : 'none',
      title: document.title || ''
    };
  })())`);
  const m = JSON.parse(raw);
  const cutoff = state.loadTs || 0;
  const first = [...state.reqs.values()].filter(r => r.finishedTs && (!cutoff || r.finishedTs <= cutoff));
  const all = [...state.reqs.values()].filter(r => r.finishedTs);
  const sumBytes = list => list.reduce((a, r) => a + r.bytes, 0);
  const byType = {};
  for (const r of first) {
    const k = r.type || 'Other';
    byType[k] = byType[k] || { count: 0, bytes: 0 };
    byType[k].count++;
    byType[k].bytes += r.bytes;
  }
  const tbt = m.longTasks
    .filter(t => t.t >= (m.fcp || 0) && t.t < Math.max(m.load, m.fcp) + 500)
    .reduce((a, t) => a + Math.max(0, t.d - 50), 0);

  return {
    dcl: round(m.dcl), load: round(m.load), ttfb: round(m.ttfb),
    fcp: round(m.fcp), lcp: round(m.lcp), lcpTag: m.lcpTag,
    cls: round(m.cls, 4), shifts: m.shifts, shiftDetails: m.shiftDetails || [],
    tbt: round(tbt), longTaskCount: m.longTasks.length,
    longTaskMax: round(Math.max(0, ...m.longTasks.map(t => t.d))),
    firstBytes: sumBytes(first), firstRequests: first.length,
    totalBytes: sumBytes(all), totalRequests: all.length,
    localFirstBytes: sumBytes(first.filter(r => !r.external)),
    externalFirstBytes: sumBytes(first.filter(r => r.external)),
    externalFirstRequests: first.filter(r => r.external).length,
    byType, docBytes: m.docBytes, domNodes: m.domNodes, sw: m.sw,
    failed: state.failed, exceptions: state.consoleErrors,
    topRequests: [...state.reqs.values()].sort((a, b) => b.bytes - a.bytes).slice(0, 8)
      .map(r => ({ url: r.url.replace(origin, ''), type: r.type, bytes: r.bytes, external: r.external }))
  };
}

(async () => {
  const argv = process.argv.slice(2);
  const online = argv.includes('--online');
  const runs = Number((argv.find(a => a.startsWith('--runs=')) || '').slice(7) || 3);
  const outArg = argv.find(a => a.startsWith('--out='));
  const outPath = outArg ? path.resolve(outArg.slice(6)) : path.resolve(ROOT, '../output/perf_baseline.json');
  const origin = online ? ONLINE_ORIGIN : LOCAL_ORIGIN;

  const env = await ENV.startEnv({
    cdpPort: 9270, basePort: BASE_PORT, profile: PROFILE, root: ROOT,
    label: '性能基线环境', readyTimeout: 30000
  });
  const results = [];
  try {
    await ENV.waitFor(async () => (await fetch(`${CDP}/json/version`, { signal: AbortSignal.timeout(3000) })).ok, 'CDP 就绪');
    for (const page of PAGES) {
      const url = `${origin}/${page}?${SHARE}`;
      const samples = [];
      for (let i = 0; i < runs; i++) {
        const tab = await ENV.newTab(CDP, 'about:blank', { readyTimeout: 20000, matchPath: false });
        try {
          await tab.send('Emulation.setDeviceMetricsOverride', VIEWPORT);
          // 冷启动：清空所有站点存储与 Service Worker 缓存，避免命中上一轮缓存
          try {
            await tab.send('Storage.clearDataForOrigin', { origin, storageTypes: 'all' });
          } catch (e) {
            await tab.evaluate('if(caches) caches.keys().then(ks=>ks.forEach(k=>caches.delete(k)))');
          }
          samples.push(await measureOnce(tab, url, origin));
        } finally {
          try { tab.ws.close(); } catch {}
          if (tab.targetId) {
            try { await fetch(`${CDP}/json/close/${tab.targetId}`, { method: 'PUT', signal: AbortSignal.timeout(3000) }); } catch {}
          }
        }
      }
      const row = {
        page, url, runs,
        dcl: median(samples.map(s => s.dcl)),
        load: median(samples.map(s => s.load)),
        ttfb: median(samples.map(s => s.ttfb)),
        fcp: median(samples.map(s => s.fcp)),
        lcp: median(samples.map(s => s.lcp)),
        cls: round(median(samples.map(s => s.cls)), 4),
        tbt: median(samples.map(s => s.tbt)),
        longTaskCount: median(samples.map(s => s.longTaskCount)),
        longTaskMax: median(samples.map(s => s.longTaskMax)),
        firstBytes: median(samples.map(s => s.firstBytes)),
        firstRequests: median(samples.map(s => s.firstRequests)),
        localFirstBytes: median(samples.map(s => s.localFirstBytes)),
        externalFirstBytes: median(samples.map(s => s.externalFirstBytes)),
        externalFirstRequests: median(samples.map(s => s.externalFirstRequests)),
        totalBytes: median(samples.map(s => s.totalBytes)),
        domNodes: median(samples.map(s => s.domNodes)),
        lcpTag: samples[0].lcpTag,
        shifts: samples[0].shifts,
        shiftDetails: samples[0].shiftDetails || [],
        byType: samples[0].byType,
        topRequests: samples[0].topRequests,
        failed: samples.flatMap(s => s.failed).slice(0, 5),
        exceptions: samples.flatMap(s => s.exceptions).slice(0, 5),
        samples: samples.map(s => ({ dcl: s.dcl, lcp: s.lcp, cls: s.cls, firstBytes: s.firstBytes, tbt: s.tbt, ttfb: s.ttfb }))
      };
      results.push(row);
      console.log(`${page.padEnd(16)} DCL=${String(row.dcl).padStart(7)}ms  LCP=${String(row.lcp).padStart(7)}ms  CLS=${String(row.cls).padStart(6)}  TBT≈${String(row.tbt).padStart(6)}ms  首屏=${(row.firstBytes / 1024).toFixed(1).padStart(8)}KB  req=${row.firstRequests}`);
    }
  } finally {
    ENV.stopEnv(env);
  }
  const report = {
    at: new Date().toISOString(),
    mode: online ? 'online' : 'local',
    origin, sharecode: 'W7WZC6GTFV', viewport: VIEWPORT,
    runs, coldStart: true, note: '本地模式为未压缩传输体积（127.0.0.1 无 gzip）；线上模式为真实压缩后传输体积。',
    pages: results
  };
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, JSON.stringify(report, null, 2));
  console.log('报告：' + outPath);
})().catch(e => { console.error('性能基线采集失败：' + (e && e.stack || e)); process.exit(1); });
