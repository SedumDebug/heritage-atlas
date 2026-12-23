/* 资料溯源验证：最后核实日期字段 / 后台录入 / 详情展示 / 无值降级 / 双语与回归 */
const { spawn } = require('child_process');
const fs = require('fs');
const CDP = 'http://127.0.0.1:9225';
const BASE = 'http://127.0.0.1:8127';
const ROOT = 'D:/myclaw/heritage-platform';
const PROFILE = 'D:/myclaw/.tmp_chrome_trace';
const sleep = ms => new Promise(r => setTimeout(r, ms));
async function waitFor(fn, label, timeout = 30000) { const s = Date.now(); while (Date.now() - s < timeout) { try { if (await fn()) return; } catch {} await sleep(200); } throw new Error('超时等待：' + label); }
class Tab { constructor(ws){this.ws=ws;this.id=0;this.pending=new Map();ws.onmessage=e=>{const m=JSON.parse(e.data);if(m.id&&this.pending.has(m.id)){this.pending.get(m.id)(m);this.pending.delete(m.id);}};} send(method,params={}){const id=++this.id;this.ws.send(JSON.stringify({id,method,params}));return new Promise(res=>this.pending.set(id,res));} async evaluate(expr){const r=await this.send('Runtime.evaluate',{expression:expr,returnByValue:true,awaitPromise:true});if(r.result?.exceptionDetails)throw new Error(JSON.stringify(r.result.exceptionDetails));return r.result?.result?.value;} }
async function open(url){const t=await fetch(`${CDP}/json/new?${encodeURIComponent(url)}`,{method:'PUT'}).then(r=>r.json());const ws=new WebSocket(t.webSocketDebuggerUrl);await new Promise(r=>ws.onopen=r);const tab=new Tab(ws);await tab.send('Page.enable');await tab.send('Runtime.enable');await tab.send('Network.enable');await tab.send('Network.setCacheDisabled',{cacheDisabled:true});await tab.send('Emulation.setDeviceMetricsOverride',{width:1360,height:900,deviceScaleFactor:1,mobile:false});await waitFor(async()=>await tab.evaluate('document.readyState')==='complete','加载 '+url);return tab;}
const results=[];
function check(name,cond,detail){results.push({name,ok:!!cond,detail});console.log((cond?'PASS ':'FAIL ')+name+' :: '+detail);}
function verifiedRow(tab){return tab.evaluate(`(function(){
  var rows=Array.from(document.querySelectorAll('.info-box .info-row'));
  var r=rows.find(x=>/最后核实|Last verified/.test(x.textContent));
  return r ? JSON.stringify({label:r.children[0].textContent,value:r.children[1].textContent,muted:r.children[1].classList.contains('info-muted')}) : '';
})()`);}
let server,chrome;
function cleanup(){try{server&&server.kill()}catch{};try{chrome&&chrome.kill()}catch{};try{fs.rmSync(PROFILE,{recursive:true,force:true})}catch{}}
(async()=>{
  server=spawn('python',['-m','http.server','8127','--bind','127.0.0.1','--directory',ROOT],{stdio:'ignore'});
  chrome=spawn('C:/Program Files/Google/Chrome/Application/chrome.exe',['--headless=new','--disable-gpu','--no-sandbox','--disable-dev-shm-usage','--remote-debugging-port=9225','--user-data-dir='+PROFILE,'about:blank'],{stdio:'ignore'});
  await waitFor(async()=>{try{return (await fetch(`${CDP}/json/version`)).ok}catch{return false}},'CDP 就绪');

  // 1) 云端字段已存在且游客可读
  let tab=await open(`${BASE}/detail.html?type=heritage&id=1`);
  await waitFor(async()=>await tab.evaluate('document.querySelectorAll(".info-box .info-row").length>0'),'详情渲染');
  const api=JSON.parse(await tab.evaluate(`DB.heritage({limit:1}).then(r=>JSON.stringify({n:r.length,has:'last_verified_at' in (r[0]||{})}))`));
  check('云端字段对游客可读',api.n>0&&api.has,JSON.stringify(api));

  // 2) 有值：用桩数据调用真实 renderHeritage，隔离云端快照，验证显示真实日期且不标灰
  const STUB_H = `{id:1,title:'书法（核实桩）',category:'传统艺术',level:'国家级',province:'浙江',region:'浙江',intro:'仅用于验证核实日期展示的桩数据',representative:'',created_at:'2026-01-01',last_verified_at:'2026-12-16',source_level:'官方名录',tags:'书法'}`;
  const STUB_H_EMPTY = `{...${STUB_H},last_verified_at:null}`;
  const STUB_C = `{id:1,name:'春节（核实桩）',category:'岁时节令',region:'全国',timing:'正月',intro:'仅用于验证核实日期展示的桩数据',last_verified_at:null,tags:'春节'}`;
  await tab.evaluate(`renderHeritage(${STUB_H})`);
  let row=JSON.parse(await verifiedRow(tab));
  check('有核实日期时显示真实日期',row.value==='2026-12-16'&&row.muted===false,JSON.stringify(row));

  // 3) 无值：如实显示「待核实」并标灰（桩数据隔离）
  await tab.evaluate(`renderHeritage(${STUB_H_EMPTY})`);
  row=JSON.parse(await verifiedRow(tab));
  check('无核实日期显示待核实',/待核实/.test(row.value)&&row.muted===true,JSON.stringify(row));

  // 4) 民俗页同样展示
  await tab.evaluate(`renderCustom(${STUB_C})`);
  row=JSON.parse(await verifiedRow(tab));
  check('民俗详情页档案展示核实日期',/最后核实/.test(row.label)&&/待核实/.test(row.value),JSON.stringify(row));

  // 5) 英文模式文案
  await tab.evaluate(`localStorage.setItem('hy_lang','en'); renderHeritage(${STUB_H_EMPTY});`);
  await waitFor(async()=>/Last verified/.test(await verifiedRow(tab)),'英文详情渲染',10000);
  row=JSON.parse(await verifiedRow(tab));
  check('英文界面显示 Last verified',/Last verified/.test(row.label)&&/Not yet verified/.test(row.value),JSON.stringify(row));
  await tab.evaluate(`localStorage.setItem('hy_lang','zh')`);

  // 6) 后台录入字段与保存逻辑（源码级核验，后台需管理员登录）
  const src=fs.readFileSync(ROOT+'/admin.html','utf8');
  check('后台有日期输入与今日快捷按钮',/id="f_verified" type="date"/.test(src)&&/标记今日/.test(src),'表单字段就位');
  check('后台保存写入 last_verified_at',/last_verified_at:\s*val\('f_verified'\)/.test(src),'保存逻辑就位');

  // 7) 回归：详情入口 / 无障碍 / 长辈 / 通知 / AI
  const reg=JSON.parse(await tab.evaluate(`JSON.stringify({
    ai:!!document.querySelector('.ai-guide-cta'),
    skip:!!document.getElementById('hy-skip-link'),
    elder:!!document.getElementById('nav-elder'),
    bell:!!document.getElementById('nav-notify'),
    sw:null
  })`));
  const sw=await tab.evaluate(`fetch('sw.js').then(r=>r.text()).then(t=>(t.match(/hy-pwa-v\\d+/)?.[0]))`);
  reg.sw=sw;
  check('回归：详情入口与全站能力未破坏',reg.ai&&reg.skip&&reg.elder&&reg.bell,JSON.stringify({ai:reg.ai,skip:reg.skip,elder:reg.elder,bell:reg.bell}));
  check('SW 缓存版本 ≥ v15（升级未回退）', Number((reg.sw||'').match(/hy-pwa-v(\d+)/)?.[1] || 0) >= 15, 'sw=' + reg.sw);

  tab.ws.close();
  const pass=results.filter(r=>r.ok).length;
  console.log(`\n=== 结果：${pass}/${results.length} 通过 ===`);
  cleanup();
  process.exit(pass===results.length?0:1);
})().catch(e=>{console.error('验证脚本异常：',e);cleanup();process.exit(2)});
