/* 主题聚合与 SEO / API 增量文档验证：真实交叉维度 / JSON-LD / sitemap / 增量示例 */
const { spawn } = require('child_process');
const fs = require('fs');
const CDP = 'http://127.0.0.1:9257';
const BASE = 'http://127.0.0.1:8157';
const ROOT = 'D:/myclaw/heritage-platform';
const PROFILE = 'D:/myclaw/.tmp_chrome_topics';
const sleep = ms => new Promise(r => setTimeout(r, ms));
async function waitFor(fn, label, timeout = 30000) { const s = Date.now(); while (Date.now() - s < timeout) { try { if (await fn()) return; } catch {} await sleep(200); } throw new Error('超时等待：' + label); }
class Tab { constructor(ws){this.ws=ws;this.id=0;this.pending=new Map();ws.onmessage=e=>{const m=JSON.parse(e.data);if(m.id&&this.pending.has(m.id)){this.pending.get(m.id)(m);this.pending.delete(m.id);}};} send(method,params={}){const id=++this.id;this.ws.send(JSON.stringify({id,method,params}));return new Promise(res=>this.pending.set(id,res));} async evaluate(expr){const r=await this.send('Runtime.evaluate',{expression:expr,returnByValue:true,awaitPromise:true});if(r.result?.exceptionDetails)throw new Error(JSON.stringify(r.result.exceptionDetails));return r.result?.result?.value;} }
async function open(url){const t=await fetch(`${CDP}/json/new?${encodeURIComponent(url)}`,{method:'PUT'}).then(r=>r.json());const ws=new WebSocket(t.webSocketDebuggerUrl);await new Promise(r=>ws.onopen=r);const tab=new Tab(ws);await tab.send('Page.enable');await tab.send('Runtime.enable');await tab.send('Network.enable');await tab.send('Network.setCacheDisabled',{cacheDisabled:true});await waitFor(async()=>{const s=await tab.evaluate('JSON.stringify({s:document.readyState,u:location.href})');const o=JSON.parse(s);return o.s==='complete'&&o.u.includes(new URL(url).pathname);},'加载 '+url);return tab;}
const results=[];
function check(name,cond,detail){results.push({name,ok:!!cond,detail});console.log((cond?'PASS ':'FAIL ')+name+' :: '+detail);}
let server,chrome;
function cleanup(){try{server&&server.kill()}catch{};try{chrome&&chrome.kill()}catch{};try{fs.rmSync(PROFILE,{recursive:true,force:true})}catch{}}
(async()=>{
  server=spawn('python',['-m','http.server','8157','--bind','127.0.0.1','--directory',ROOT],{stdio:'ignore'});
  chrome=spawn('C:/Program Files/Google/Chrome/Application/chrome.exe',['--headless=new','--disable-gpu','--no-sandbox','--disable-dev-shm-usage','--remote-debugging-port=9257','--user-data-dir='+PROFILE,'about:blank'],{stdio:'ignore'});
  await waitFor(async()=>{try{return (await fetch(`${CDP}/json/version`)).ok}catch{return false}},'CDP 就绪');

  // 1) 聚合索引页
  let tab=await open(`${BASE}/topics.html?sharecode=W7WZC6GTFV`);
  await waitFor(async()=>await tab.evaluate('document.querySelectorAll(".topic-entry").length>0'),'主题索引渲染');
  const idx=JSON.parse(await tab.evaluate(`JSON.stringify({
    entries:document.querySelectorAll('.topic-entry').length,
    region:document.querySelectorAll('.topic-entry-k').length,
    canonical:!!document.querySelector('link[rel="canonical"]'),
    ld:JSON.parse(document.querySelector('#ld-json-topic')?.textContent||'{}')
  })`));
  check('真实交叉主题入口已生成',idx.entries>=4,JSON.stringify({entries:idx.entries}));
  check('索引页 canonical 与 CollectionPage JSON-LD',idx.canonical&&idx.ld['@type']==='CollectionPage','canonical='+idx.canonical+' type='+idx.ld['@type']);

  // 2) 门类 × 地域详情聚合
  tab.ws.close();
  tab=await open(`${BASE}/topics.html?category=${encodeURIComponent('传统医药')}&province=${encodeURIComponent('北京')}&sharecode=W7WZC6GTFV`);
  await waitFor(async()=>await tab.evaluate('document.querySelectorAll(".topic-card").length>0'),'交叉主题卡片渲染');
  const cross=JSON.parse(await tab.evaluate(`JSON.stringify({
    cards:document.querySelectorAll('.topic-card').length,
    title:document.title,
    ld:JSON.parse(document.querySelector('#ld-json-topic')?.textContent||'{}')
  })`));
  check('交叉主题展示真实项目',cross.cards===3&&/传统医药/.test(cross.title),JSON.stringify({cards:cross.cards,title:cross.title}));
  check('交叉主题 JSON-LD 含面包屑',Array.isArray(cross.ld['@graph'])&&cross.ld['@graph'].some(x=>x['@type']==='BreadcrumbList'),'graph='+cross.ld['@graph']?.map(x=>x['@type']).join(','));

  // 3) 节令 × 民俗聚合
  tab.ws.close();
  tab=await open(`${BASE}/topics.html?festival=${encodeURIComponent('春节')}&sharecode=W7WZC6GTFV`);
  await waitFor(async()=>await tab.evaluate('document.querySelectorAll(".topic-card").length>0'),'节令主题渲染');
  const fest=await tab.evaluate('document.querySelectorAll(".topic-card").length');
  check('节令主题展示真实民俗',Number(fest)>=1,'cards='+fest);

  // 4) sitemap 与 API 增量文档（源码级核验）
  const sm=fs.readFileSync(ROOT+'/sitemap.xml','utf8');
  const locs=[...sm.matchAll(/<loc>([^<]+)<\/loc>/g)].map(m=>m[1]);
  const dupShare=locs.filter(u=>(u.match(/sharecode=W7WZC6GTFV/g)||[]).length>1);
  check('sitemap 收录主题与交叉 URL',locs.some(u=>u.includes('/topics.html?sharecode='))&&locs.filter(u=>u.includes('/topics.html?category=')).length>=2,'topics='+locs.filter(u=>u.includes('topics.html')).length);
  check('sitemap 分享码无重复',dupShare.length===0,'dup='+dupShare.length);

  const api=fs.readFileSync(ROOT+'/api.html','utf8');
  check('API 文档含增量拉取与三类示例',/updated_at=gt\./.test(api)&&/code-inc-js/.test(api)&&/code-curl/.test(api)&&/code-py/.test(api),'增量/JS/curl/Python 就位');
  check('API 文档含错误码与跨域边界',/400/.test(api)&&/401/.test(api)&&/403/.test(api)&&/429/.test(api)&&/服务端代理/.test(api),'错误码与边界就位');

  const sw=await tab.evaluate(`fetch('sw.js').then(r=>r.text()).then(t=>(t.match(/hy-pwa-v\\d+/)?.[0]))`);
  check('SW 缓存版本 ≥ v22（升级未回退）',Number((sw||'').match(/hy-pwa-v(\d+)/)?.[1]||0)>=22,'sw='+sw);

  tab.ws.close();
  const pass=results.filter(r=>r.ok).length;
  console.log(`\n=== 结果：${pass}/${results.length} 通过 ===`);
  cleanup();
  process.exit(pass===results.length?0:1);
})().catch(e=>{console.error('验证脚本异常：',e);cleanup();process.exit(2)});
