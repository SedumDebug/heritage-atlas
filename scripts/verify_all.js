/* 一键回归门禁：自动拉起公共 HTTP / CDP 环境，串行运行全部 verify_*.js 并汇总 PASS/FAIL
   用法：npm run verify   或   node scripts/verify_all.js [--json] [--only=name1,name2]
   说明：自带 server/chrome 的脚本仍由自身管理；依赖共享 9222/8123 等端口的脚本由本门禁按组拉起，
         串行执行消除端口冲突与时序误报。退出码 0=全绿，1=存在失败项，2=运行异常。 */
const { spawn, spawnSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const SCRIPTS = path.join(ROOT, 'scripts');
const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const PROFILE_BASE = 'C:/tmp/hy-verify';
const DEFAULT_REPORT = path.resolve(ROOT, '../output/verify_report.json');
const TIMEOUT = Number(process.env.HY_VERIFY_TIMEOUT || 180000);

const sleep = ms => new Promise(r => setTimeout(r, ms));
async function waitFor(fn, label, timeout = 30000) {
  const s = Date.now();
  while (Date.now() - s < timeout) { try { if (await fn()) return; } catch {} await sleep(200); }
  throw new Error('超时等待：' + label);
}

function killTree(pid) {
  if (!pid) return;
  try {
    if (process.platform === 'win32') spawnSync('taskkill', ['/F', '/T', '/PID', String(pid)], { stdio: 'ignore' });
    else process.kill(-pid, 'SIGKILL');
  } catch {}
}

function startGroup(cdpPort, basePort) {
  const profile = `${PROFILE_BASE}-${cdpPort}`;
  try { fs.rmSync(profile, { recursive: true, force: true }); } catch {}
  fs.mkdirSync(path.dirname(profile), { recursive: true });
  const server = spawn('python', ['-m', 'http.server', String(basePort), '--bind', '127.0.0.1', '--directory', ROOT], { stdio: 'ignore' });
  const chrome = spawn(CHROME, [
    '--headless=new', '--disable-gpu', '--no-sandbox', '--disable-dev-shm-usage',
    `--remote-debugging-port=${cdpPort}`, '--user-data-dir=' + profile, 'about:blank'
  ], { stdio: 'ignore' });
  return { cdpPort, basePort, profile, server, chrome };
}

async function readyGroup(g) {
  await waitFor(async () => (await fetch(`http://127.0.0.1:${g.cdpPort}/json/version`)).ok, `CDP ${g.cdpPort}`);
  await waitFor(async () => (await fetch(`http://127.0.0.1:${g.basePort}/index.html`)).ok, `HTTP ${g.basePort}`);
}

function stopGroup(g) {
  if (!g) return;
  killTree(g.chrome && g.chrome.pid);
  killTree(g.server && g.server.pid);
  try { fs.rmSync(g.profile, { recursive: true, force: true }); } catch {}
}

function runScript(file) {
  return new Promise(resolve => {
    const t0 = Date.now();
    const child = spawn(process.execPath, [file], { cwd: ROOT, stdio: ['ignore', 'pipe', 'pipe'] });
    let out = '';
    child.stdout.on('data', d => { out += d.toString(); });
    child.stderr.on('data', d => { out += d.toString(); });
    let done = false;
    const timer = setTimeout(() => { if (!done) { done = true; killTree(child.pid); resolve({ out: out + '\nTIMEOUT ' + TIMEOUT + 'ms', code: 124, ms: Date.now() - t0 }); } }, TIMEOUT);
    child.on('close', code => {
      if (done) return;
      done = true; clearTimeout(timer);
      resolve({ out, code, ms: Date.now() - t0 });
    });
  });
}

function parseOutput(out, code) {
  const passes = (out.match(/^PASS\s/gm) || []).length;
  const fails = (out.match(/^FAIL\s/gm) || []).length;
  const failed = out.split(/\r?\n/).filter(l => /^FAIL\s/.test(l));
  // 兼容旧式 "key: value" 断言输出的脚本（features / passport）
  const legacy = passes + fails === 0 && code === 0 ? (out.match(/^[a-zA-Z_][\w-]*:\s.+$/gm) || []).length : 0;
  const summary = out.match(/=== 结果：[^=]+===/) || out.match(/=== 汇总 ===[\s\S]{0,200}/);
  return { passes: passes + legacy, fails, failed, summary: summary ? summary[0].trim() : '' };
}

(async () => {
  const argv = process.argv.slice(2);
  const jsonMode = argv.includes('--json');
  const log = (...a) => { if (!jsonMode) console.log(...a); };
  const onlyArg = argv.find(a => a.startsWith('--only='));
  const only = onlyArg ? new Set(onlyArg.slice(7).split(',').map(s => s.trim().replace(/\.js$/, ''))) : null;
  const reportArg = argv.find(a => a.startsWith('--report='));
  const reportPath = reportArg ? path.resolve(reportArg.slice(9)) : DEFAULT_REPORT;

  const files = fs.readdirSync(SCRIPTS).filter(f => /^verify_.*\.js$/.test(f) && f !== 'verify_all.js').sort();
  const targets = only ? files.filter(f => only.has(f.replace(/\.js$/, ''))) : files;
  if (!targets.length) { console.error('没有匹配的验证脚本'); process.exit(2); }

  const meta = targets.map(f => {
    const src = fs.readFileSync(path.join(SCRIPTS, f), 'utf8');
    return {
      file: f,
      name: f.replace(/\.js$/, ''),
      cdp: Number((src.match(/CDP\s*=\s*['"`]http:\/\/127\.0\.0\.1:(\d+)['"`]/) || [])[1] || 0),
      base: Number((src.match(/BASE\s*=\s*['"`]http:\/\/127\.0\.0\.1:(\d+)['"`]/) || [])[1] || 0),
      selfManaged: /spawn\(['"]python['"],\s*\[['"]-m['"],\s*['"]http\.server['"]/.test(src) && /--remote-debugging-port=/.test(src),
    };
  });

  log(`=== 一键验证门禁：${targets.length} 个脚本 ===`);
  const rows = [];
  let group = null, groupKey = '';
  let totalPass = 0, totalFail = 0, abnormal = 0;

  try {
    for (const m of meta) {
      const key = `${m.cdp}:${m.base}`;
      if (!m.selfManaged && key !== groupKey) {
        stopGroup(group); group = null; groupKey = '';
        if (m.cdp && m.base) {
          group = startGroup(m.cdp, m.base);
          await readyGroup(group);
          groupKey = key;
          log(`[环境] 已拉起 HTTP ${m.base} + CDP ${m.cdp}`);
        }
      }
      const r = await runScript(path.join(SCRIPTS, m.file));
      const p = parseOutput(r.out, r.code);
      totalPass += p.passes; totalFail += p.fails;
      if (r.code !== 0) abnormal++;
      const status = r.code === 0 && p.fails === 0 ? 'OK' : (r.code === 124 ? 'TIMEOUT' : 'FAIL');
      rows.push({ script: m.name, status, exit: r.code, pass: p.passes, fail: p.fails, ms: r.ms, failed: p.failed, summary: p.summary });
      log(`${status === 'OK' ? '✔' : '✘'} ${m.name.padEnd(22)} PASS=${String(p.passes).padStart(2)} FAIL=${String(p.fails).padStart(2)} ${r.ms}ms`);
      p.failed.forEach(l => log('    ' + l));
      if (r.code !== 0 && !p.failed.length) log('    ' + (r.out.trim().split(/\r?\n/).slice(-2).join(' | ') || '无输出'));
    }
  } finally {
    stopGroup(group);
  }

  const report = {
    at: new Date().toISOString(),
    scripts: rows.length,
    passed: rows.length - abnormal,
    failed: abnormal,
    checksPass: totalPass,
    checksFail: totalFail,
    rows,
  };
  try { fs.mkdirSync(path.dirname(reportPath), { recursive: true }); fs.writeFileSync(reportPath, JSON.stringify(report, null, 2)); } catch (e) { console.error('报告写入失败：' + e.message); }
  log(`\n=== 门禁汇总：${report.passed}/${report.scripts} 脚本通过，检查项 ${totalPass} PASS / ${totalFail} FAIL ===`);
  log('报告：' + reportPath);
  if (jsonMode) console.log(JSON.stringify(report));
  process.exit(abnormal === 0 && totalFail === 0 ? 0 : 1);
})().catch(e => { console.error('门禁异常：', e); process.exit(2); });
