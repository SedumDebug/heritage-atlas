/* 内容导入校验 / 影音署名 / 本机数据迁移验证 */
const { spawn, spawnSync } = require('child_process');
const fs = require('fs');
const CDP = 'http://127.0.0.1:9261';
const BASE = 'http://127.0.0.1:8161';
const ROOT = 'D:/myclaw/heritage-platform';
const PROFILE = 'D:/myclaw/.tmp_chrome_import_sync';
const sleep = ms => new Promise(r => setTimeout(r, ms));
async function waitFor(fn, label, timeout = 30000) { const s = Date.now(); while (Date.now() - s < timeout) { try { if (await fn()) return; } catch {} await sleep(200); } throw new Error('超时等待：' + label); }
class Tab { constructor(ws){this.ws=ws;this.id=0;this.pending=new Map();ws.onmessage=e=>{const m=JSON.parse(e.data);if(m.id&&this.pending.has(m.id)){this.pending.get(m.id)(m);this.pending.delete(m.id);}};} send(method,params={}){const id=++this.id;this.ws.send(JSON.stringify({id,method,params}));return new Promise(res=>this.pending.set(id,res));} async evaluate(expr){const r=await this.send('Runtime.evaluate',{expression:expr,returnByValue:true,awaitPromise:true});if(r.result?.exceptionDetails)throw new Error(JSON.stringify(r.result.exceptionDetails));return r.result?.result?.value;} }
async function open(url){const t=await fetch(`${CDP}/json/new?${encodeURIComponent(url)}`,{method:'PUT'}).then(r=>r.json());const ws=new WebSocket(t.webSocketDebuggerUrl);await new Promise(r=>ws.onopen=r);const tab=new Tab(ws);await tab.send('Page.enable');await tab.send('Runtime.enable');await tab.send('Network.enable');await tab.send('Network.setCacheDisabled',{cacheDisabled:true});await waitFor(async()=>{const s=await tab.evaluate('JSON.stringify({s:document.readyState,u:location.href})');const o=JSON.parse(s);return o.s==='complete'&&o.u.includes(new URL(url).pathname);},'加载 '+url);return tab;}
const results=[];
function check(name,cond,detail){results.push({name,ok:!!cond,detail});console.log((cond?'PASS ':'FAIL ')+name+' :: '+detail);}
let server,chrome;
function cleanup(){try{server&&server.kill()}catch{};try{chrome&&chrome.kill()}catch{};try{fs.rmSync(PROFILE,{recursive:true,force:true})}catch{}}
(async()=>{
  server=spawn('python',['-m','http.server','8161','--bind','127.0.0.1','--directory',ROOT],{stdio:'ignore'});
  chrome=spawn('C:/Program Files/Google/Chrome/Application/chrome.exe',['--headless=new','--disable-gpu','--no-sandbox','--disable-dev-shm-usage','--remote-debugging-port=9261','--user-data-dir='+PROFILE,'about:blank'],{stdio:'ignore'});
  await waitFor(async()=>{try{return (await fetch(`${CDP}/json/version`)).ok}catch{return false}},'CDP 就绪');

  // 1) 内容导入校验门禁：空模板通过，缺来源样本拒绝
  const tpl=spawnSync(process.execPath,[ROOT+'/scripts/validate_content_import.js',ROOT+'/scripts/new_items_template.json'],{encoding:'utf8'});
  check('空模板通过且不写数据',tpl.status===0&&/PASS/.test(tpl.stdout),tpl.stdout.trim());
  const bad=spawnSync(process.execPath,[ROOT+'/scripts/validate_content_import.js',ROOT+'/scripts/new_items_20261210.json'],{encoding:'utf8'});
  check('无来源条目被拒绝入库',bad.status===1&&/source_level/.test(bad.stdout)&&/last_verified_at/.test(bad.stdout),'拦截'+ (bad.stdout.match(/  - /g)||[]).length +'项');

  // 2) 影音署名校验（源码级）
  const admin=fs.readFileSync(ROOT+'/admin.html','utf8');
  const master=fs.readFileSync(ROOT+'/master.html','utf8');
  check('影音链接与署名双重校验',/QualityAudit\.linkProblem\(url\)/.test(admin)&&/待补|示例/.test(admin)&&/无明确来源的影音不予展示/.test(admin),'拒绝占位链接与占位署名');
  check('档案页保留署名与非本人原声说明',/media-source/.test(master)&&/非本人原声/.test(master),'署名与TTS标注就位');

  // 3) 本机数据导出/导入/合并（跨设备迁移）
  const tab=await open(`${BASE}/account.html`);
  await waitFor(async()=>await tab.evaluate('!!window.LocalDataSync'),'LocalDataSync 就绪');
  const acc=JSON.parse(await tab.evaluate(`JSON.stringify({
    exportBtn:!!document.getElementById('exportLocalBtn'),
    importBtn:!!document.getElementById('importLocalBtn'),
    privacy:(document.querySelector('.account-local')||{}).textContent||''
  })`));
  check('账号页提供备份合并入口与隐私说明',acc.exportBtn&&acc.importBtn&&/不含匿名投稿凭证/.test(acc.privacy)&&/不做用户横向排名/.test(acc.privacy),'入口与隐私说明就位');

  const sync=JSON.parse(await tab.evaluate(`(function(){
    localStorage.setItem('hy_anon_device','secret-token');
    localStorage.removeItem('hy_elder_mode');
    localStorage.setItem('hy_browse_history',JSON.stringify([{type:'heritage',id:'1',title:'书法',at:1000}]));
    var json=LocalDataSync.exportJSON();
    var exported=JSON.parse(json);
    var inc=JSON.stringify({app:'huayun-heritage-atlas',version:1,data:{
      hy_browse_history:JSON.stringify([{type:'heritage',id:'1',title:'书法',at:500},{type:'custom',id:'2',title:'端午',at:2000}]),
      hy_compare_list:JSON.stringify(['1','2']),
      hy_elder_mode:'1'
    }});
    var r=LocalDataSync.importJSON(inc);
    var trail=JSON.parse(localStorage.getItem('hy_browse_history'));
    return JSON.stringify({
      noToken:!JSON.stringify(exported).includes('secret-token'),
      hasApp:exported.app==='huayun-heritage-atlas',
      trail:trail.length,
      firstTitle:trail[0]&&trail[0].title,
      merged:r.mergedTrail,
      compare:r.mergedCompare,
      prefs:r.prefs,
      tokenStill:localStorage.getItem('hy_anon_device')==='secret-token'
    });
  })()`));
  check('导出不含匿名凭证且保留本机凭证',sync.noToken&&sync.hasApp&&sync.tokenStill,JSON.stringify({noToken:sync.noToken,tokenStill:sync.tokenStill}));
  check('导入按项目去重保留较新记录',sync.trail===2&&sync.firstTitle==='端午'&&sync.merged===2&&sync.compare===2&&sync.prefs===1,JSON.stringify(sync));

  const badImport=await tab.evaluate(`(function(){try{LocalDataSync.importJSON('{"app":"other"}');return false}catch(e){return true}})()`);
  check('拒绝非本平台备份文件',badImport===true,'badImport='+badImport);

  const sw=await tab.evaluate(`fetch('sw.js').then(r=>r.text()).then(t=>(t.match(/hy-pwa-v\\d+/)?.[0]))`);
  check('SW 缓存版本 ≥ v22（升级未回退）',Number((sw||'').match(/hy-pwa-v(\d+)/)?.[1]||0)>=22,'sw='+sw);

  tab.ws.close();
  const pass=results.filter(r=>r.ok).length;
  console.log(`\n=== 结果：${pass}/${results.length} 通过 ===`);
  cleanup();
  process.exit(pass===results.length?0:1);
})().catch(e=>{console.error('验证脚本异常：',e);cleanup();process.exit(2)});
