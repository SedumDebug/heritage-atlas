/* 核实日期年度复核验证：纯函数分档 / 不改写原数据 / 统计面板渲染 / 巡检回归 */
const { spawn } = require('child_process');
const fs = require('fs');
const CDP = 'http://127.0.0.1:9255';
const BASE = 'http://127.0.0.1:8155';
const ROOT = 'D:/myclaw/heritage-platform';
const PROFILE = 'D:/myclaw/.tmp_chrome_review';
const sleep = ms => new Promise(r => setTimeout(r, ms));
async function waitFor(fn, label, timeout = 30000) { const s = Date.now(); while (Date.now() - s < timeout) { try { if (await fn()) return; } catch {} await sleep(200); } throw new Error('超时等待：' + label); }
class Tab { constructor(ws){this.ws=ws;this.id=0;this.pending=new Map();ws.onmessage=e=>{const m=JSON.parse(e.data);if(m.id&&this.pending.has(m.id)){this.pending.get(m.id)(m);this.pending.delete(m.id);}};} send(method,params={}){const id=++this.id;this.ws.send(JSON.stringify({id,method,params}));return new Promise(res=>this.pending.set(id,res));} async evaluate(expr){const r=await this.send('Runtime.evaluate',{expression:expr,returnByValue:true,awaitPromise:true});if(r.result?.exceptionDetails)throw new Error(JSON.stringify(r.result.exceptionDetails));return r.result?.result?.value;} }
async function open(url){const t=await fetch(`${CDP}/json/new?${encodeURIComponent(url)}`,{method:'PUT'}).then(r=>r.json());const ws=new WebSocket(t.webSocketDebuggerUrl);await new Promise(r=>ws.onopen=r);const tab=new Tab(ws);await tab.send('Page.enable');await tab.send('Runtime.enable');await tab.send('Network.enable');await tab.send('Network.setCacheDisabled',{cacheDisabled:true});await waitFor(async()=>{const s=await tab.evaluate('JSON.stringify({s:document.readyState,u:location.href})');const o=JSON.parse(s);return o.s==='complete'&&o.u.includes(new URL(url).pathname);},'加载 '+url);return tab;}
const results=[];
function check(name,cond,detail){results.push({name,ok:!!cond,detail});console.log((cond?'PASS ':'FAIL ')+name+' :: '+detail);}
let server,chrome;
function cleanup(){try{server&&server.kill()}catch{};try{chrome&&chrome.kill()}catch{};try{fs.rmSync(PROFILE,{recursive:true,force:true})}catch{}}
(async()=>{
  server=spawn('python',['-m','http.server','8155','--bind','127.0.0.1','--directory',ROOT],{stdio:'ignore'});
  chrome=spawn('C:/Program Files/Google/Chrome/Application/chrome.exe',['--headless=new','--disable-gpu','--no-sandbox','--disable-dev-shm-usage','--remote-debugging-port=9255','--user-data-dir='+PROFILE,'about:blank'],{stdio:'ignore'});
  await waitFor(async()=>{try{return (await fetch(`${CDP}/json/version`)).ok}catch{return false}},'CDP 就绪');

  const tab=await open(`${BASE}/stats.html`);
  await waitFor(async()=>await tab.evaluate('typeof statsView === "function" && typeof QualityAudit.verificationReview === "function"'),'复核函数就绪');

  // 1) 纯函数：空输入
  const empty=JSON.parse(await tab.evaluate(`JSON.stringify(QualityAudit.verificationReview([]))`));
  check('空输入各档为0',empty.total===0&&Object.values(empty.buckets).every(v=>v===0),JSON.stringify(empty.buckets));

  // 2) 纯函数：4 档分桶 + 不改写原数据（固定基准日 2026-12-23）
  const unit=JSON.parse(await tab.evaluate(`(function(){
    var now=new Date(2026,11,23).getTime();
    var d=function(n){return new Date(now-n*86400000).toLocaleDateString('sv-SE')};
    var rows=[
      {type:'heritage',id:1,title:'近期',last_verified_at:d(10)},
      {type:'heritage',id:2,title:'有效',last_verified_at:d(200)},
      {type:'custom',id:3,name:'超期',last_verified_at:d(400)},
      {type:'custom',id:4,name:'待核实',last_verified_at:null}
    ];
    var before=JSON.stringify(rows);
    var r=QualityAudit.verificationReview(rows,new Date(now));
    return JSON.stringify({r:r,unchanged:before===JSON.stringify(rows)});
  })()`));
  const b=unit.r.buckets;
  check('四档分桶正确',b.fresh===1&&b.normal===1&&b.overdue===1&&b.unverified===1,JSON.stringify(b));
  check('超期与待核实清单可筛出',unit.r.overdueRows.length===1&&unit.r.overdueRows[0].name==='超期'&&unit.r.unverifiedRows.length===1&&unit.r.unverifiedRows[0].name==='待核实',JSON.stringify({overdue:unit.r.overdueRows.map(x=>x.name),unverified:unit.r.unverifiedRows.map(x=>x.name)}));
  check('分布合计等于总数',unit.r.distribution.reduce((a,x)=>a+x.count,0)===unit.r.total&&unit.r.total===4,'total=4');
  check('纯函数不改写输入',unit.unchanged===true,'unchanged='+unit.unchanged);

  // 3) 统计面板渲染（桩数据隔离云端快照）
  await tab.evaluate(`Object.assign(DB,{
    userRole:async()=>'admin',
    visitStats:async()=>({total:10,today:2,devices:5,trend:[],top_pages:[],top_channels:[]}),
    allSubmissions:async()=>[],allComments:async()=>[],categories:async()=>[{id:1}],leaderboard:async()=>[],allMedia:async()=>[],
    allHeritage:async()=>[{id:1,title:'超期非遗',category:'传统技艺',level:'国家级',region:'浙江',intro:'简介',history:'史',technique:'技',inheritance:'承',representative:'某人',tags:['a'],source_level:'官方名录',reference_note:'官方名录',last_verified_at:'2024-01-01'}],
    allCustoms:async()=>[{id:1,name:'待核实民俗',category:'岁时节令',region:'全国',timing:'正月',intro:'简介',custom:'活动',meaning:'寓意',tags:['b'],source_level:null,reference_note:null,last_verified_at:null}]
  });'stubbed'`);
  await tab.evaluate('statsView()');
  await waitFor(async()=>await tab.evaluate('!!document.querySelector(".vr-panel")'),'复核面板渲染');
  await sleep(600);
  await tab.evaluate('statsView()');
  await waitFor(async()=>await tab.evaluate('!!document.querySelector(".vr-panel")'),'复核面板稳定渲染');
  const dom=JSON.parse(await tab.evaluate(`JSON.stringify({
    vrPanel:document.querySelectorAll('.vr-panel').length,
    vrStat:document.querySelectorAll('.vr-stat').length,
    vrRow:document.querySelectorAll('.vr-row').length,
    href:(document.querySelector('.vr-row')||{}).getAttribute?document.querySelector('.vr-row').getAttribute('href'):'',
    qaPanel:document.querySelectorAll('.qa-panel').length,
    qaCards:document.querySelectorAll('.qa-grid > *').length,
    badges:Array.from(document.querySelectorAll('.qa-panel h3 .qa-badge')).map(x=>x.textContent.trim()),
    note:(document.querySelector('.st-note')||{}).textContent||''
  })`));
  check('核实日期分布面板渲染',dom.vrPanel===1&&dom.vrStat===4,JSON.stringify({vrPanel:dom.vrPanel,vrStat:dom.vrStat}));
  check('超期条目直达后台并预填今日',dom.vrRow===1&&/admin\.html\?tab=heritage&edit=1&verify=today/.test(dom.href),dom.href);
  check('年度复核口径写入说明',/超过 12 个月|不以 updated_at 充当核实日期/.test(dom.note),'说明就位');
  check('回归：质量巡检面板与徽标口径未变',dom.qaPanel===3&&dom.qaCards===4&&JSON.stringify(dom.badges)===JSON.stringify(['0','1','0']),JSON.stringify({qaPanel:dom.qaPanel,qaCards:dom.qaCards,badges:dom.badges}));

  const src=fs.readFileSync(ROOT+'/admin.html','utf8');
  check('后台支持一键标记今日与溯源状态',/window\.markVerifiedToday/.test(src)&&/function traceLabel/.test(src),'后台功能就位');
  const sw=await tab.evaluate(`fetch('sw.js').then(r=>r.text()).then(t=>(t.match(/hy-pwa-v\\d+/)?.[0]))`);
  check('SW 缓存版本 ≥ v22（升级未回退）',Number((sw||'').match(/hy-pwa-v(\d+)/)?.[1]||0)>=22,'sw='+sw);

  tab.ws.close();
  const pass=results.filter(r=>r.ok).length;
  console.log(`\n=== 结果：${pass}/${results.length} 通过 ===`);
  cleanup();
  process.exit(pass===results.length?0:1);
})().catch(e=>{console.error('验证脚本异常：',e);cleanup();process.exit(2)});
