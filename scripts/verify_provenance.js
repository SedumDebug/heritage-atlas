/* 资料溯源验证：来源分级 / 参考书目 / 14条真实回填 / 详情展示 / JSON-LD citation / 双语与回归 */
const { spawn } = require('child_process');
const fs = require('fs');
const CDP = 'http://127.0.0.1:9226';
const BASE = 'http://127.0.0.1:8128';
const ROOT = 'D:/myclaw/heritage-platform';
const PROFILE = 'D:/myclaw/.tmp_chrome_prov';
const sleep = ms => new Promise(r => setTimeout(r, ms));
async function waitFor(fn, label, timeout = 30000) { const s = Date.now(); while (Date.now() - s < timeout) { try { if (await fn()) return; } catch {} await sleep(200); } throw new Error('超时等待：' + label); }
class Tab { constructor(ws){this.ws=ws;this.id=0;this.pending=new Map();ws.onmessage=e=>{const m=JSON.parse(e.data);if(m.id&&this.pending.has(m.id)){this.pending.get(m.id)(m);this.pending.delete(m.id);}};} send(method,params={}){const id=++this.id;this.ws.send(JSON.stringify({id,method,params}));return new Promise(res=>this.pending.set(id,res));} async evaluate(expr){const r=await this.send('Runtime.evaluate',{expression:expr,returnByValue:true,awaitPromise:true});if(r.result?.exceptionDetails)throw new Error(JSON.stringify(r.result.exceptionDetails));return r.result?.result?.value;} }
async function open(url){const t=await fetch(`${CDP}/json/new?${encodeURIComponent(url)}`,{method:'PUT'}).then(r=>r.json());const ws=new WebSocket(t.webSocketDebuggerUrl);await new Promise(r=>ws.onopen=r);const tab=new Tab(ws);await tab.send('Page.enable');await tab.send('Runtime.enable');await tab.send('Network.enable');await tab.send('Network.setCacheDisabled',{cacheDisabled:true});await tab.send('Emulation.setDeviceMetricsOverride',{width:1360,height:900,deviceScaleFactor:1,mobile:false});await waitFor(async()=>await tab.evaluate('document.readyState')==='complete','加载 '+url);return tab;}
const results=[];
function check(name,cond,detail){results.push({name,ok:!!cond,detail});console.log((cond?'PASS ':'FAIL ')+name+' :: '+detail);}
function gradeRow(tab){return tab.evaluate(`(function(){
  var r=Array.from(document.querySelectorAll('.info-box .info-row')).find(x=>/来源分级|Source grade/.test(x.textContent));
  return r?JSON.stringify({label:r.children[0].textContent,value:r.children[1].textContent,muted:r.children[1].classList.contains('info-muted')}):'';
})()`);}
let server,chrome;
function cleanup(){try{server&&server.kill()}catch{};try{chrome&&chrome.kill()}catch{};try{fs.rmSync(PROFILE,{recursive:true,force:true})}catch{}}
(async()=>{
  server=spawn('python',['-m','http.server','8128','--bind','127.0.0.1','--directory',ROOT],{stdio:'ignore'});
  chrome=spawn('C:/Program Files/Google/Chrome/Application/chrome.exe',['--headless=new','--disable-gpu','--no-sandbox','--disable-dev-shm-usage','--remote-debugging-port=9226','--user-data-dir='+PROFILE,'about:blank'],{stdio:'ignore'});
  await waitFor(async()=>{try{return (await fetch(`${CDP}/json/version`)).ok}catch{return false}},'CDP 就绪');

  let tab=await open(`${BASE}/detail.html?type=heritage&id=2`);
  await waitFor(async()=>await tab.evaluate('document.querySelectorAll(".info-box .info-row").length>0'),'详情渲染');

  // 1) 字段对游客可读 + 14 条真实回填
  const api=JSON.parse(await tab.evaluate(`DB.heritage().then(r=>JSON.stringify({
    total:r.length,
    has:['source_level','reference_note','last_verified_at'].every(k=>k in (r[0]||{})),
    graded:r.filter(x=>x.source_level==='官方名录').length,
    cited:r.filter(x=>x.reference_note&&/国务院/.test(x.reference_note)).length
  }))`));
  check('云端两字段对游客可读',api.has&&api.total>=34,JSON.stringify({total:api.total,has:api.has}));
  check('14条真实来源已回填',api.graded===14&&api.cited===14,JSON.stringify({graded:api.graded,cited:api.cited}));

  // 2) 无值降级：待标注，且无参考书目段落
  let row=JSON.parse(await gradeRow(tab));
  const noRef=await tab.evaluate('!document.querySelector(".ref-section")');
  check('无来源时显示待标注',/待标注/.test(row.value)&&row.muted===true,JSON.stringify(row));
  check('无参考书目时不渲染空段落',noRef===true,'noRef='+noRef);

  // 3) 有值详情：来源分级 + 参考书目列表
  const goodId=await tab.evaluate(`DB.heritage().then(r=>(r.find(x=>x.title==='梁祝传说')||{}).id)`);
  let tab2=await open(`${BASE}/detail.html?type=heritage&id=${goodId}`);
  await waitFor(async()=>await tab2.evaluate('document.querySelectorAll(".info-box .info-row").length>0'),'有值详情渲染');
  row=JSON.parse(await gradeRow(tab2));
  const ref=await tab2.evaluate(`(function(){var s=document.querySelector('.ref-section');return s?JSON.stringify({n:s.querySelectorAll('li').length,text:s.textContent.slice(0,120)}):'';})()`);
  check('有来源时显示官方名录分级',row.value==='官方名录'&&row.muted===false,JSON.stringify(row));
  check('参考书目按条目渲染',!!ref&&JSON.parse(ref).n>=2,ref||'(无)');
  const ld=await tab2.evaluate(`(function(){var s=document.querySelector('script[type="application/ld+json"]');return s?s.textContent:'';})()`);
  check('JSON-LD 写入 citation',/citation/.test(ld)&&/国务院/.test(ld),ld.slice(-160));
  tab2.ws.close();

  // 4) 民俗页同样降级
  let tab3=await open(`${BASE}/detail.html?type=custom&id=1`);
  await waitFor(async()=>await tab3.evaluate('document.querySelectorAll(".info-box .info-row").length>0'),'民俗详情渲染');
  row=JSON.parse(await gradeRow(tab3));
  check('民俗页显示来源分级',/来源分级/.test(row.label)&&/待标注/.test(row.value),JSON.stringify(row));
  tab3.ws.close();

  // 5) 英文模式
  await tab.evaluate(`localStorage.setItem('hy_lang','en')`);
  tab.ws.close();
  tab=await open(`${BASE}/detail.html?type=heritage&id=${goodId}`);
  await waitFor(async()=>await tab.evaluate('document.querySelectorAll(".info-box .info-row").length>0'),'英文详情渲染');
  row=JSON.parse(await gradeRow(tab));
  const enRef=await tab.evaluate(`document.querySelector('.ref-section h3')?.textContent||''`);
  check('英文界面显示 Source grade',/Source grade/.test(row.label)&&/官方名录/.test(row.value),JSON.stringify(row));
  check('英文参考书目标题',/References & sources/.test(enRef),enRef);
  await tab.evaluate(`localStorage.setItem('hy_lang','zh')`);

  // 6) 后台录入字段与保存逻辑（源码级）
  const src=fs.readFileSync(ROOT+'/admin.html','utf8');
  check('后台有来源分级与参考书目输入',/id="f_source_level"/.test(src)&&/id="f_reference"/.test(src),'表单字段就位');
  check('后台保存写入两个字段',/source_level:\s*val\('f_source_level'\)/.test(src)&&/reference_note:\s*val\('f_reference'\)/.test(src),'保存逻辑就位');

  // 7) 回归
  const reg=JSON.parse(await tab.evaluate(`JSON.stringify({
    ai:!!document.querySelector('.ai-guide-cta'),
    skip:!!document.getElementById('hy-skip-link'),
    elder:!!document.getElementById('nav-elder'),
    bell:!!document.getElementById('nav-notify')
  })`));
  check('回归：详情入口与全站能力未破坏',reg.ai&&reg.skip&&reg.elder&&reg.bell,JSON.stringify(reg));
  const sw=await tab.evaluate(`fetch('sw.js').then(r=>r.text()).then(t=>(t.match(/hy-pwa-v\\d+/)?.[0]))`);
  check('SW 缓存版本 ≥ v16（升级未回退）', Number((sw||'').match(/hy-pwa-v(\d+)/)?.[1] || 0) >= 16, 'sw=' + sw);

  tab.ws.close();
  const pass=results.filter(r=>r.ok).length;
  console.log(`\n=== 结果：${pass}/${results.length} 通过 ===`);
  cleanup();
  process.exit(pass===results.length?0:1);
})().catch(e=>{console.error('验证脚本异常：',e);cleanup();process.exit(2)});
