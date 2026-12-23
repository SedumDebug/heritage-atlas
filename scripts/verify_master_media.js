/* 传承人口述影音验证：口述讲述稿/非原声标注/TTS按钮/真实影音通道/无资料空态/后台入口/JSON-LD/回归 */
const { spawn } = require('child_process');
const fs = require('fs');
const CDP = 'http://127.0.0.1:9231';
const BASE = 'http://127.0.0.1:8131';
const ROOT = 'D:/myclaw/heritage-platform';
const PROFILE = 'D:/myclaw/.tmp_chrome_oral';
const sleep = ms => new Promise(r => setTimeout(r, ms));
async function waitFor(fn, label, timeout = 30000) { const s = Date.now(); let last; while (Date.now() - s < timeout) { try { if (await fn()) return; } catch (e) { last = e; } await sleep(200); } throw new Error('超时等待：' + label + (last ? ' :: ' + last.message : '')); }
class Tab { constructor(ws){this.ws=ws;this.id=0;this.pending=new Map();ws.onmessage=e=>{const m=JSON.parse(e.data);if(m.id&&this.pending.has(m.id)){this.pending.get(m.id)(m);this.pending.delete(m.id);}};} send(method,params={}){const id=++this.id;this.ws.send(JSON.stringify({id,method,params}));return new Promise(res=>this.pending.set(id,res));} async evaluate(expr){const r=await this.send('Runtime.evaluate',{expression:expr,returnByValue:true,awaitPromise:true});if(r.result?.exceptionDetails)throw new Error(JSON.stringify(r.result.exceptionDetails));return r.result?.result?.value;} }
async function open(url){const t=await fetch(`${CDP}/json/new?${encodeURIComponent(url)}`,{method:'PUT'}).then(r=>r.json());const ws=new WebSocket(t.webSocketDebuggerUrl);await new Promise(r=>ws.onopen=r);const tab=new Tab(ws);await tab.send('Runtime.enable');await tab.send('Page.enable');await waitFor(async()=>await tab.evaluate('document.readyState')==='complete','加载 '+url);return tab;}
const results=[];
function check(name,cond,detail){results.push({name,ok:!!cond,detail});console.log((cond?'PASS ':'FAIL ')+name+' :: '+detail);}
let server,chrome;
function cleanup(){try{server&&server.kill()}catch{};try{chrome&&chrome.kill()}catch{};try{fs.rmSync(PROFILE,{recursive:true,force:true})}catch{}}
(async()=>{
  server=spawn('python',['-m','http.server','8131','--bind','127.0.0.1','--directory',ROOT],{stdio:'ignore'});
  chrome=spawn('C:/Program Files/Google/Chrome/Application/chrome.exe',['--headless=new','--disable-gpu','--no-sandbox','--disable-dev-shm-usage','--remote-debugging-port=9231','--user-data-dir='+PROFILE,'about:blank'],{stdio:'ignore'});
  await waitFor(async()=>{try{return (await fetch(`${CDP}/json/version`)).ok}catch{return false}},'CDP 就绪');

  // 1) 有核实资料的传承人档案：口述区块
  let tab=await open(`${BASE}/master.html?name=%E9%99%88%E7%A7%8B%E5%BC%BA`);
  try { await waitFor(async()=>await tab.evaluate('!!document.querySelector(".master-hero-name")'),'档案页渲染'); }
  catch(e){ console.log('DIAG url=',await tab.evaluate('location.href'),'ready=',await tab.evaluate('document.readyState'),'root=',String(await tab.evaluate('document.getElementById("master-root")?.innerHTML.slice(0,300)'))); throw e; }
  const oral=JSON.parse(await tab.evaluate(`(function(){
    var b=document.querySelector('.oral-block');
    return JSON.stringify({
      hasBlock:!!b,
      hasBtn:!!document.querySelector('.oral-btn'),
      transcript:(document.getElementById('oralTranscript')?.textContent||'').length,
      note:(document.querySelector('.oral-note')?.textContent||''),
      title:document.querySelector('.oral-title')?.textContent||'',
      sectionTitle:[].concat.apply([],document.querySelectorAll('.master-block-title')).map(x=>x.textContent).join('|')
    });
  })()`));
  check('口述区块存在',oral.hasBlock,'hasBlock='+oral.hasBlock);
  check('口述稿来自已核实资料(非空且足够长)',oral.transcript>60,'transcript chars='+oral.transcript);
  check('明确标注非本人原声',/语音合成/.test(oral.note)&&/并非传承人本人原声/.test(oral.note),oral.note.slice(0,70));
  check('档案页有「口述与技艺影音」区块',/口述与技艺影音/.test(oral.sectionTitle),oral.sectionTitle.slice(0,80));
  check('TTS 试听按钮就位',oral.hasBtn,'按钮支持由浏览器决定，此处验证DOM');

  // 2) 无影音时如实显示空态，不伪造播放器
  const empty=await tab.evaluate(`(function(){
    var e=document.querySelector('.oral-empty');
    return JSON.stringify({hasEmpty:!!e,text:(e?.textContent||'').slice(0,80),players:document.querySelectorAll('.oral-media .media-player').length});
  })()`);
  const emptyObj=JSON.parse(empty);
  check('无授权影音时显示如实空态',emptyObj.hasEmpty&&/暂未收录/.test(emptyObj.text),JSON.stringify(emptyObj));
  check('无资料时不伪造播放器',emptyObj.players===0,'players='+emptyObj.players);

  // 3) DB.masterMedia 可按姓名调用（当前无数据返回数组，不报错）
  const mm=JSON.parse(await tab.evaluate(`DB.masterMedia('陈秋强').then(r=>JSON.stringify({isArray:Array.isArray(r),n:r.length})).catch(e=>JSON.stringify({err:e.message}))`));
  check('DB.masterMedia 按姓名可用',mm.isArray===true,JSON.stringify(mm));

  // 4) JSON-LD 不写入伪造 audio（无真实资源时）
  const ld=await tab.evaluate(`(function(){var s=document.querySelector('script[type="application/ld+json"]');return s?s.textContent:'';})()`);
  check('无真实影音时不伪造 audio 结构化数据',!/"audio"/.test(ld),'audio字段存在?='+/\"audio\"/.test(ld));
  check('传承人 Person 结构化数据仍在',/"Person"/.test(ld),'Person ok');

  // 5) 有真实影音资源的展示分支（源码级：模板与 JSON-LD 逻辑就位，不注入假数据落地）
  const msrc=fs.readFileSync(ROOT+'/master.html','utf8');
  check('有音频时渲染 audio 播放器模板',/class=\"media-player audio\"/.test(msrc)&&/<source src="\$\{safe\}"?/.test(msrc.replace(/\$\{safe\}/g,'${safe}'))||/class=\"media-player audio\"[\s\S]{0,120}<source src=/.test(msrc),'audio模板就位');
  check('有视频时渲染 video 播放器模板',/class=\"media-player\"/.test(msrc)&&/<video controls/.test(msrc),'video模板就位');
  check('影音展示来源署名',/media-source/.test(msrc)&&/来源：\$\{esc\(m\.source\)\}/.test(msrc),'来源署名模板就位');
  check('有真实音频时写入 JSON-LD audio',/personLD\.audio\s*=/.test(msrc)&&/AudioObject/.test(msrc),'audio结构化逻辑就位');

  // 6) 列表页「可听」标识
  let tab3=await open(`${BASE}/masters.html`);
  await waitFor(async()=>await tab3.evaluate('document.querySelectorAll(".master-card").length>0'),'列表渲染');
  const listen=JSON.parse(await tab3.evaluate(`JSON.stringify({
    cards:document.querySelectorAll('.master-card').length,
    marks:document.querySelectorAll('.master-listen').length,
    hasDossier:typeof MASTER_DOSSIER!=='undefined'
  })`));
  check('传承人列表加载资料库',listen.hasDossier===true,'hasDossier='+listen.hasDossier);
  check('有核实资料者显示可听标识',listen.marks>0&&listen.marks<=listen.cards,'marks='+listen.marks+'/'+listen.cards);
  tab3.ws.close();

  // 7) 后台 master tab 与录入逻辑（源码级）
  const src=fs.readFileSync(ROOT+'/admin.html','utf8');
  check('后台有传承人影音 tab',/data-tab="master"/.test(src)&&/currentTab==='master'/.test(src),'tab就位');
  check('后台口述影音入口',/openMedia\('master'/.test(src),'入口就位');
  check('后台要求来源署名',/请填写.*来源署名/.test(src)&&/row.master_name = id/.test(src)&&/QualityAudit\.linkProblem\(url\)/.test(src),'来源署名、姓名字段与占位链接校验就位');

  // 8) 无障碍 / 长辈 / 通知回归 + SW v17
  const reg=JSON.parse(await tab.evaluate(`JSON.stringify({
    skip:!!document.getElementById('hy-skip-link'),
    elder:!!document.getElementById('nav-elder'),
    bell:!!document.getElementById('nav-notify')
  })`));
  check('回归：全站能力未破坏',reg.skip&&reg.elder&&reg.bell,JSON.stringify(reg));
  const sw=await tab.evaluate(`fetch('sw.js').then(r=>r.text()).then(t=>(t.match(/hy-pwa-v\\d+/)?.[0]))`);
  check('SW 缓存版本 ≥ v17（升级未回退）', Number((sw||'').match(/hy-pwa-v(\d+)/)?.[1] || 0) >= 17, 'sw=' + sw);

  tab.ws.close();
  const pass=results.filter(r=>r.ok).length;
  console.log(`\n==== ${pass}/${results.length} 通过 ====`);
  if(pass!==results.length){console.log('失败项:',results.filter(r=>!r.ok).map(r=>r.name).join('; '));cleanup();process.exit(1);}
  cleanup();
})().catch(e=>{console.error('验证异常:',e);cleanup();process.exit(1);});
