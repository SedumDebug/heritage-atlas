/* 一键回归门禁：自动拉起公共 HTTP / CDP 环境，串行运行全部 verify_*.js 并汇总 PASS/FAIL
   用法：npm run verify   或   node scripts/verify_all.js [--json] [--only=name1,name2]
   说明：自带 server/chrome 的脚本仍由自身管理；依赖共享 9222/8123 等端口的脚本由本门禁按组拉起，
         串行执行消除端口冲突与时序误报。退出码 0=全绿，1=存在失败项，2=运行异常。 */
const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');
const ENV = require('./lib/cdp_env');

const ROOT = path.resolve(__dirname, '..');
const SCRIPTS = path.join(ROOT, 'scripts');
const PROFILE_BASE = 'C:/tmp/hy-verify';
const DEFAULT_REPORT = path.resolve(ROOT, '../output/verify_report.json');
const TIMEOUT = Number(process.env.HY_VERIFY_TIMEOUT || 180000);

const killTree = ENV.killTree;

async function startGroup(cdpPort, basePort) {
  const profile = `${PROFILE_BASE}-${cdpPort}`;
  fs.mkdirSync(path.dirname(profile), { recursive: true });
  return ENV.startEnv({
    cdpPort, basePort, profile, root: ROOT,
    label: `共享环境 HTTP ${basePort} + CDP ${cdpPort}`
  });
}

function stopGroup(g) {
  if (g) ENV.stopEnv(g);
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
  const category = ENV.classifyFailure(out, code);
  const stageMatch = out.match(/\[环境:([^\]]+)\]/) || out.match(/超时等待：([^\r\n]+)/);
  const stage = stageMatch ? stageMatch[1].trim() : (code === 124 ? '脚本总超时' : (category === '断言失败' ? '断言检查' : ''));
  return { passes: passes + legacy, fails, failed, summary: summary ? summary[0].trim() : '', category, stage };
}

function durationStats(rows) {
  const ms = rows.map(r => r.ms).sort((a, b) => a - b);
  if (!ms.length) return { minMs: 0, medianMs: 0, p90Ms: 0, maxMs: 0, totalMs: 0, slowest: [] };
  const pct = p => ms[Math.min(ms.length - 1, Math.floor((ms.length - 1) * p))];
  return {
    minMs: ms[0],
    medianMs: pct(0.5),
    p90Ms: pct(0.9),
    maxMs: ms[ms.length - 1],
    totalMs: ms.reduce((a, b) => a + b, 0),
    slowest: [...rows].sort((a, b) => b.ms - a.ms).slice(0, 3).map(r => `${r.script} ${r.ms}ms`)
  };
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
      selfManaged: /ENV\.startEnv\(/.test(src) || (/spawn\(['"]python['"]/.test(src) && /--remote-debugging-port=/.test(src)),
    };
  });

  log(`=== 一键验证门禁：${targets.length} 个脚本 ===`);
  const rows = [];
  let group = null, groupKey = '';
  let totalPass = 0, totalFail = 0, abnormal = 0;

  try {
    for (const m of meta) {
      const key = `${m.cdp}:${m.base}`;
      if (group && (m.selfManaged || key !== groupKey)) {
        stopGroup(group); group = null; groupKey = '';
      }
      if (!m.selfManaged && !group && m.cdp && m.base) {
        try {
          group = await startGroup(m.cdp, m.base);
          groupKey = key;
          log(`[环境] 已拉起 HTTP ${m.base} + CDP ${m.cdp}（第 ${group.attempt} 次尝试）`);
        } catch (e) {
          const detail = String(e && e.message || e);
          const stage = (e && e.stage) ? String(e.stage) : '环境组启动';
          rows.push({ script: m.name, status: 'ENV_ERROR', exit: 2, pass: 0, fail: 0, ms: 0,
                      failed: [], summary: '', category: '环境异常', stage, detail });
          abnormal++;
          log(`✘ ${m.name.padEnd(22)} 环境组启动失败 [阶段:${stage}] ${detail}`);
          continue;
        }
      }
      const r = await runScript(path.join(SCRIPTS, m.file));
      const p = parseOutput(r.out, r.code);
      totalPass += p.passes; totalFail += p.fails;
      if (r.code !== 0) abnormal++;
      const status = r.code === 0 && p.fails === 0 ? 'OK' : (r.code === 124 ? 'TIMEOUT' : 'FAIL');
      const lines = r.out.trim().split(/\r?\n/);
      const envLine = lines.find(l => /\[环境:|超时等待：/.test(l));
      const detail = status === 'OK' ? '' : (envLine || lines.slice(-2).join(' | ') || '无输出');
      rows.push({ script: m.name, status, exit: r.code, pass: p.passes, fail: p.fails, ms: r.ms,
                  failed: p.failed, summary: p.summary, category: p.category, stage: p.stage, detail });
      log(`${status === 'OK' ? '✔' : '✘'} ${m.name.padEnd(22)} PASS=${String(p.passes).padStart(2)} FAIL=${String(p.fails).padStart(2)} ${r.ms}ms${status === 'OK' ? '' : ` [${p.category}${p.stage ? ':' + p.stage : ''}]`}`);
      p.failed.forEach(l => log('    ' + l));
      if (status !== 'OK' && !p.failed.length) log('    ' + detail);
    }
  } finally {
    stopGroup(group);
  }

  const duration = durationStats(rows);
  const categories = {};
  const failures = [];
  for (const r of rows) {
    if (r.status !== 'OK') {
      categories[r.category] = (categories[r.category] || 0) + 1;
      failures.push({ script: r.script, category: r.category, stage: r.stage || '未知阶段', detail: r.detail || (r.failed[0] || '') });
    }
  }
  const report = {
    at: new Date().toISOString(),
    scripts: rows.length,
    passed: rows.length - abnormal,
    failed: abnormal,
    checksPass: totalPass,
    checksFail: totalFail,
    duration,
    categories,
    failures,
    rows,
  };
  try { fs.mkdirSync(path.dirname(reportPath), { recursive: true }); fs.writeFileSync(reportPath, JSON.stringify(report, null, 2)); } catch (e) { console.error('报告写入失败：' + e.message); }
  log(`\n=== 门禁汇总：${report.passed}/${report.scripts} 脚本通过，检查项 ${totalPass} PASS / ${totalFail} FAIL ===`);
  log(`耗时分布：min ${duration.minMs}ms / 中位 ${duration.medianMs}ms / P90 ${duration.p90Ms}ms / max ${duration.maxMs}ms / 合计 ${(duration.totalMs / 1000).toFixed(1)}s`);
  log(`最慢脚本：${duration.slowest.join('；')}`);
  if (failures.length) {
    log('失败分类：' + Object.entries(categories).map(([k, v]) => `${k} ${v}`).join('；'));
    failures.forEach(f => log(`  - ${f.script} [${f.category} / ${f.stage}] ${f.detail}`));
  }
  log('报告：' + reportPath);
  if (jsonMode) console.log(JSON.stringify(report));
  process.exit(abnormal === 0 && totalFail === 0 ? 0 : 1);
})().catch(e => { console.error('门禁异常：', e); process.exit(2); });
