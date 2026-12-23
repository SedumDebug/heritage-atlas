/* 检索升级与投稿闭环验证：高级筛选 / 关键词高亮 / 出处提示 / 审核备注 / 隐私边界 */
const { spawn } = require('child_process');
const fs = require('fs');
const CDP = 'http://127.0.0.1:9259';
const BASE = 'http://127.0.0.1:8159';
const ROOT = 'D:/myclaw/heritage-platform';
const PROFILE = 'D:/myclaw/.tmp_chrome_search_submit';
const sleep = ms => new Promise(r => setTimeout(r, ms));
async function waitFor(fn, label, timeout = 30000) { const s = Date.now(); while (Date.now() - s < timeout) { try { if (await fn()) return; } catch {} await sleep(200); } throw new Error('超时等待：' + label); }
class Tab { constructor(ws){this.ws=ws;this.id=0;this.pending=new Map();ws.onmessage=e=>{const m=JSON.parse(e.data);if(m.id&&this.pending.has(m.id)){this.pending.get(m.id)(m);this.pending.delete(m.id);}};} send(method,params={}){const id=++this.id;this.ws.send(JSON.stringify({id,method,params}));return new Promise(res=>this.pending.set(id,res));} async evaluate(expr){const r=await this.send('Runtime.evaluate',{expression:expr,returnByValue:true,awaitPromise:true});if(r.result?.exceptionDetails)throw new Error(JSON.stringify(r.result.exceptionDetails));return r.result?.result?.value;} }
async function open(url){const t=await fetch(`${CDP}/json/new?${encodeURIComponent(url)}`,{method:'PUT'}).then(r=>r.json());const ws=new WebSocket(t.webSocketDebuggerUrl);await new Promise(r=>ws.onopen=r);const tab=new Tab(ws);await tab.send('Page.enable');await tab.send('Runtime.enable');await tab.send('Network.enable');await tab.send('Network.setCacheDisabled',{cacheDisabled:true});await waitFor(async()=>{const s=await tab.evaluate('JSON.stringify({s:document.readyState,u:location.href})');const o=JSON.parse(s);return o.s==='complete'&&o.u.includes(new URL(url).pathname);},'加载 '+url);return tab;}
const results=[];
function check(name,cond,detail){results.push({name,ok:!!cond,detail});console.log((cond?'PASS ':'FAIL ')+name+' :: '+detail);}
let server,chrome;
function cleanup(){try{server&&server.kill()}catch{};try{chrome&&chrome.kill()}catch{};try{fs.rmSync(PROFILE,{recursive:true,force:true})}catch{}}
(async()=>{
  server=spawn('python',['-m','http.server','8159','--bind','127.0.0.1','--directory',ROOT],{stdio:'ignore'});
  chrome=spawn('C:/Program Files/Google/Chrome/Application/chrome.exe',['--headless=new','--disable-gpu','--no-sandbox','--disable-dev-shm-usage','--remote-debugging-port=9259','--user-data-dir='+PROFILE,'about:blank'],{stdio:'ignore'});
  await waitFor(async()=>{try{return (await fetch(`${CDP}/json/version`)).ok}catch{return false}},'CDP 就绪');

  // 1) 检索页：桩数据隔离云端快照，验证筛选与高亮
  let tab=await open(`${BASE}/search.html`);
  await waitFor(async()=>await tab.evaluate('typeof buildIndex === "function" && typeof render === "function"'),'检索函数就绪');
  await tab.evaluate(`(function(){
    var H=[
      {id:1,title:'书法',category:'传统艺术',level:'国家级',province:'浙江',region:'浙江',intro:'书法与书写艺术',tags:['书法'],source_level:'官方名录',reference_note:'国务院名录',last_verified_at:'2026-12-01',inscribed_year:2009},
      {id:2,title:'京剧',category:'传统戏剧',level:'世界级',province:'北京',region:'北京',intro:'京剧表演艺术',tags:['京剧'],source_level:'学术文献',reference_note:'学术文献',last_verified_at:'2024-01-01',inscribed_year:2010},
      {id:3,title:'待核技艺',category:'传统技艺',level:'省级',province:'江苏',region:'江苏',intro:'待核实的技艺',tags:['技艺'],source_level:null,reference_note:null,last_verified_at:null,inscribed_year:null}
    ];
    var C=[{id:1,name:'春节',category:'岁时节令',region:'全国',timing:'正月',intro:'春节民俗',tags:['春节'],source_level:'地方志',reference_note:'地方志',last_verified_at:'2026-10-01'}];
    buildIndex(H,C); fillYears(); render();
  })()`);
  const base=JSON.parse(await tab.evaluate(`JSON.stringify({items:document.querySelectorAll('.result-item').length,years:document.querySelectorAll('#f-year option').length,filters:document.querySelectorAll('.search-filters select').length})`));
  check('检索筛选控件与年份选项就位',base.filters===3&&base.years>=3&&base.items===4,JSON.stringify(base));

  await tab.evaluate(`(function(){document.getElementById('f-source').value='官方名录';document.getElementById('f-source').dispatchEvent(new Event('change'));})()`);
  const bySource=await tab.evaluate(`JSON.stringify({n:document.querySelectorAll('.result-item').length,title:document.querySelector('.result-title')?.textContent})`);
  check('按来源分级筛选生效',JSON.parse(bySource).n===1&&/书法/.test(JSON.parse(bySource).title),bySource);

  await tab.evaluate(`document.getElementById('f-reset').click()`);
  await tab.evaluate(`(function(){document.getElementById('f-verify').value='overdue';document.getElementById('f-verify').dispatchEvent(new Event('change'));})()`);
  const byOverdue=await tab.evaluate(`JSON.stringify({n:document.querySelectorAll('.result-item').length,title:document.querySelector('.result-title')?.textContent})`);
  check('按超期核实日期筛选生效',JSON.parse(byOverdue).n===1&&/京剧/.test(JSON.parse(byOverdue).title),byOverdue);

  await tab.evaluate(`document.getElementById('f-reset').click()`);
  await tab.evaluate(`(function(){document.getElementById('f-year').value='2009';document.getElementById('f-year').dispatchEvent(new Event('change'));})()`);
  const byYear=await tab.evaluate(`document.querySelectorAll('.result-item').length`);
  check('按入选年份筛选生效',Number(byYear)===1,'n='+byYear);

  await tab.evaluate(`document.getElementById('f-reset').click()`);
  await tab.evaluate(`(function(){document.getElementById('q').value='书法';document.getElementById('q').dispatchEvent(new Event('input'));})()`);
  await sleep(250);
  const hl=JSON.parse(await tab.evaluate(`JSON.stringify({marks:document.querySelectorAll('.result-item mark').length,badges:document.querySelectorAll('.result-badges .sr-badge').length})`));
  check('关键词高亮与溯源徽标展示',hl.marks>=1&&hl.badges>=1,JSON.stringify(hl));
  const src=fs.readFileSync(ROOT+'/search.html','utf8');
  check('保留 140ms 输入防抖',/debounce\(function \(\) \{ render\(\); renderSuggest\(curQ\); \}, 140\)/.test(src),'140ms 就位');
  tab.ws.close();

  // 2) 投稿页：出处提示与审核备注展示
  tab=await open(`${BASE}/submit.html`);
  await waitFor(async()=>await tab.evaluate('typeof renderMyList === "function"'),'投稿函数就绪');
  const subDOM=JSON.parse(await tab.evaluate(`JSON.stringify({
    tip:document.querySelector('.field-tip')?.textContent||'',
    formHint:document.querySelector('.form-hint')?.textContent||'',
    tokenInput:!!document.getElementById('f_token')
  })`));
  check('出处填写建议与隐私说明就位',/出处 \/ 参考/.test(subDOM.tip)&&/不公开你的联系方式/.test(subDOM.formHint)&&!subDOM.tokenInput,JSON.stringify({tip:!!subDOM.tip,hint:!!subDOM.formHint,tokenInput:subDOM.tokenInput}));

  await tab.evaluate(`renderMyList([
    {id:1,name:'已通过线索',status:'approved',category:'传统技艺',review_note:'已收录，感谢线索',created_at:'2026-12-01'},
    {id:2,name:'待审线索',status:'pending',category:'民俗',created_at:'2026-12-02'},
    {id:3,name:'未采纳线索',status:'rejected',category:'传统音乐',review_note:'出处不足',created_at:'2026-12-03'}
  ])`);
  const notes=JSON.parse(await tab.evaluate(`JSON.stringify({
    notes:Array.from(document.querySelectorAll('.my-note')).map(x=>x.textContent),
    reject:!!document.querySelector('.my-note.reject'),
    ok:!!document.querySelector('.my-note.ok')
  })`));
  check('审核备注按状态清晰展示',notes.notes.length===4&&notes.reject&&notes.ok&&/出处不足/.test(notes.notes.join(' ')),JSON.stringify({n:notes.notes.length,reject:notes.reject,ok:notes.ok}));
  check('隐私边界：匿名凭证不出现在表单',subDOM.tokenInput===false,'no credential input');

  const sw=await tab.evaluate(`fetch('sw.js').then(r=>r.text()).then(t=>(t.match(/hy-pwa-v\\d+/)?.[0]))`);
  check('SW 缓存版本 ≥ v22（升级未回退）',Number((sw||'').match(/hy-pwa-v(\d+)/)?.[1]||0)>=22,'sw='+sw);

  tab.ws.close();
  const pass=results.filter(r=>r.ok).length;
  console.log(`\n=== 结果：${pass}/${results.length} 通过 ===`);
  cleanup();
  process.exit(pass===results.length?0:1);
})().catch(e=>{console.error('验证脚本异常：',e);cleanup();process.exit(2)});
