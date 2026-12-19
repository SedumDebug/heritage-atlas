/* 时间轴与地图故事化验证：年度导读/门类故事线/地图路线聚合/?story跳转/降级/JSON-LD/回归 */
const { spawn } = require('child_process');
const fs = require('fs');
const CDP = 'http://127.0.0.1:9236';
const BASE = 'http://127.0.0.1:8136';
const ROOT = 'D:/myclaw/heritage-platform';
const PROFILE = 'D:/myclaw/.tmp_chrome_story';
const sleep = ms => new Promise(r => setTimeout(r, ms));
async function waitFor(fn, label, timeout = 30000) { const s = Date.now(); let last; while (Date.now() - s < timeout) { try { if (await fn()) return; } catch (e) { last = e; } await sleep(200); } throw new Error('超时等待：' + label + (last ? ' :: ' + last.message : '')); }
class Tab { constructor(ws){this.ws=ws;this.id=0;this.pending=new Map();ws.onmessage=e=>{const m=JSON.parse(e.data);if(m.id&&this.pending.has(m.id)){this.pending.get(m.id)(m);this.pending.delete(m.id);}};} send(method,params={}){const id=++this.id;this.ws.send(JSON.stringify({id,method,params}));return new Promise(res=>this.pending.set(id,res));} async evaluate(expr){const r=await this.send('Runtime.evaluate',{expression:expr,returnByValue:true,awaitPromise:true});if(r.result?.exceptionDetails)throw new Error(JSON.stringify(r.result.exceptionDetails));return r.result?.result?.value;} }
async function open(url){const t=await fetch(`${CDP}/json/new?${encodeURIComponent(url)}`,{method:'PUT'}).then(r=>r.json());const ws=new WebSocket(t.webSocketDebuggerUrl);await new Promise(r=>ws.onopen=r);const tab=new Tab(ws);await tab.send('Runtime.enable');await tab.send('Page.enable');await waitFor(async()=>await tab.evaluate('document.readyState')==='complete','加载 '+url);return tab;}
const results=[];
function check(name,cond,detail){results.push({name,ok:!!cond,detail});console.log((cond?'PASS ':'FAIL ')+name+' :: '+detail);}
let server,chrome;
function cleanup(){try{server&&server.kill()}catch{};try{chrome&&chrome.kill()}catch{};try{fs.rmSync(PROFILE,{recursive:true,force:true})}catch{}}
(async()=>{
  server=spawn('python',['-m','http.server','8136','--bind','127.0.0.1','--directory',ROOT],{stdio:'ignore'});
  chrome=spawn('C:/Program Files/Google/Chrome/Application/chrome.exe',['--headless=new','--disable-gpu','--no-sandbox','--disable-dev-shm-usage','--remote-debugging-port=9236','--user-data-dir='+PROFILE,'about:blank'],{stdio:'ignore'});
  await waitFor(async()=>{try{return (await fetch(`${CDP}/json/version`)).ok}catch{return false}},'CDP 就绪');

  // ===== 时间轴 =====
  let tl=await open(`${BASE}/timeline.html?sharecode=W7WZC6GTFV`);
  await waitFor(async()=>await tl.evaluate('document.querySelectorAll(".tl-year").length>0'),'时间轴渲染');
  const tlInfo=JSON.parse(await tl.evaluate(`JSON.stringify({
    years:document.querySelectorAll('.tl-year').length,
    narratives:[].concat.apply([],document.querySelectorAll('.tl-year-story')).map(x=>x.textContent).join(' || '),
    mapLinks:document.querySelectorAll('.tl-year-map').length,
    viewSwitch:!!document.querySelector('.view-switch'),
    summary:document.getElementById('tl-summary').textContent
  })`));
  check('时间轴年度分组渲染',tlInfo.years>=7,'years='+tlInfo.years);
  check('每年度有真实字段导读',tlInfo.narratives.length>100&&/平台收录的/.test(tlInfo.narratives),tlInfo.narratives.slice(0,90));
  check('导读不编造史实(含可核对说明)',/核对/.test(tlInfo.narratives),'含核对字样');
  check('年度有地图跳转入口',tlInfo.mapLinks>=6,'mapLinks='+tlInfo.mapLinks);
  check('视图切换控件存在',tlInfo.viewSwitch===true,'viewSwitch='+tlInfo.viewSwitch);

  // 切到门类故事线视图
  await tl.evaluate(`document.querySelector('.view-btn[data-view="category"]')?.click()`);
  await sleep(500);
  let story=JSON.parse(await tl.evaluate(`JSON.stringify({
    blocks:document.querySelectorAll('.story-block').length,
    chains:document.querySelectorAll('.story-chain').length,
    nodes:document.querySelectorAll('.story-node').length,
    desc:[].concat.apply([],document.querySelectorAll('.story-desc')).map(x=>x.textContent).join(' || ').slice(0,120)
  })`));
  if(!story.blocks){ // 兼容：若 data-view 命名不同，尝试按文本点击
    await tl.evaluate(`[].find.call(document.querySelectorAll('.view-btn'),b=>/门类/.test(b.textContent))?.click()`);
    await sleep(500);
    story=JSON.parse(await tl.evaluate(`JSON.stringify({
      blocks:document.querySelectorAll('.story-block').length,
      chains:document.querySelectorAll('.story-chain').length,
      nodes:document.querySelectorAll('.story-node').length,
      desc:[].concat.apply([],document.querySelectorAll('.story-desc')).map(x=>x.textContent).join(' || ').slice(0,120)
    })`));
  }
  check('门类故事线视图可切换',story.blocks>0,'blocks='+story.blocks);
  check('故事线串起真实项目节点',story.nodes>10,'nodes='+story.nodes);

  // JSON-LD
  const tlLd=await tl.evaluate(`document.querySelector('script[type="application/ld+json"]')?.textContent||''`);
  check('时间轴 JSON-LD 仍在',/"CollectionPage"/.test(tlLd),'CollectionPage ok');

  // ===== 地图 =====
  let mp=await open(`${BASE}/map.html?sharecode=W7WZC6GTFV`);
  await waitFor(async()=>await mp.evaluate('document.querySelectorAll(".route-chip").length>1'),'路线导航渲染');
  const mpInfo=JSON.parse(await mp.evaluate(`JSON.stringify({
    chips:[].concat.apply([],document.querySelectorAll('.route-chip')).map(x=>x.textContent.trim()),
    hasFallback:!!document.querySelector('.map-fallback'),
    cards:document.querySelectorAll('.map-card').length,
    narrHidden:document.getElementById('route-narrative')?.hidden
  })`));
  check('地图按真实省份聚合出路线',mpInfo.chips.length>3,'chips='+mpInfo.chips.slice(0,5).join(','));
  check('无地图key时降级清单仍渲染',mpInfo.cards>0||mpInfo.hasFallback,'cards='+mpInfo.cards+',fallback='+mpInfo.hasFallback);
  check('默认不显示路线导读',mpInfo.narrHidden===true,'narrHidden='+mpInfo.narrHidden);

  // 点选一条路线，检查导读与站点过滤
  await mp.evaluate(`document.querySelector('.route-chip[data-route]:not([data-route=""])')?.click()`);
  await sleep(500);
  const routeInfo=JSON.parse(await mp.evaluate(`JSON.stringify({
    narr:(document.getElementById('route-narrative')?.textContent||''),
    hidden:document.getElementById('route-narrative')?.hidden,
    count:document.getElementById('map-count')?.textContent
  })`));
  check('选路线后显示真实字段导读',routeInfo.hidden===false&&/路线串联/.test(routeInfo.narr),routeInfo.narr.slice(0,80));
  check('导读声明连线非实际交通线路',/并非实际交通线路/.test(routeInfo.narr),'含声明');
  check('路线过滤生效',/共\s*\d+\s*项/.test(routeInfo.count||''),routeInfo.count);

  // ?story= 跳转聚焦
  let mpStory=await open(`${BASE}/map.html?story=2009&sharecode=W7WZC6GTFV`);
  await waitFor(async()=>await mpStory.evaluate('document.querySelectorAll(".map-card").length>0'),'story地图渲染');
  const storyJump=JSON.parse(await mpStory.evaluate(`JSON.stringify({
    narr:(document.getElementById('route-narrative')?.textContent||''),
    hidden:document.getElementById('route-narrative')?.hidden,
    cards:document.querySelectorAll('.map-card').length,
    count:document.getElementById('map-count')?.textContent
  })`));
  check('时间轴跳转地图显示年份提示',storyJump.hidden===false&&/2009 年入选/.test(storyJump.narr),storyJump.narr.slice(0,60));
  check('跳转只显示该年项目',storyJump.cards>0&&storyJump.cards<=8,'cards='+storyJump.cards);
  const jumpLd=await mpStory.evaluate(`document.querySelector('script[type="application/ld+json"]')?.textContent||''`);
  check('地图 JSON-LD 已补全',/"CollectionPage"/.test(jumpLd)&&/"ItemList"/.test(jumpLd),'map ld ok');

  // ===== 源码级：不编造史实 + 回归 + SW =====
  const tsrc=fs.readFileSync(ROOT+'/timeline.html','utf8');
  const msrc=fs.readFileSync(ROOT+'/map.html','utf8');
  check('年度导读基于真实字段(引用province/category)',/x\.province|province/.test(tsrc)&&/cats\[x\.category\]/.test(tsrc),'真实字段归纳');
  const sw=await tl.evaluate(`fetch('sw.js').then(r=>r.text()).then(t=>(t.match(/hy-pwa-v\\d+/)?.[0]))`);
  check('SW 缓存版本 ≥ v18（升级未回退）', Number((sw||'').match(/hy-pwa-v(\d+)/)?.[1] || 0) >= 18, 'sw=' + sw);
  const reg=JSON.parse(await tl.evaluate(`JSON.stringify({
    skip:!!document.getElementById('hy-skip-link'),
    elder:!!document.getElementById('nav-elder'),
    bell:!!document.getElementById('nav-notify')
  })`));
  check('回归：全站能力未破坏',reg.skip&&reg.elder&&reg.bell,JSON.stringify(reg));

  tl.ws.close();mp.ws.close();mpStory.ws.close();
  const pass=results.filter(r=>r.ok).length;
  console.log(`\n==== ${pass}/${results.length} 通过 ====`);
  if(pass!==results.length){console.log('失败项:',results.filter(r=>!r.ok).map(r=>r.name).join('; '));cleanup();process.exit(1);}
  cleanup();
})().catch(e=>{console.error('验证异常:',e);cleanup();process.exit(1);});
