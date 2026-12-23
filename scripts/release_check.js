/* 发布清单与缓存版本自动化检查
   用法：npm run release:check [-- --online] [-- --out=路径]
   检查项：工作区状态、本地/远端一致性、SW 缓存版本、sitemap 与页面对应、README 同步、验证报告、线上冒烟 URL 清单 */
const { spawnSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const DEFAULT_REPORT = path.resolve(ROOT, '../output/verify_report.json');
const DEFAULT_OUT = path.resolve(ROOT, '../output/发布清单.md');
const SITE = 'https://heritage-atlas-90444.app.workbuddy.host';
const SHARE = 'W7WZC6GTFV';
const SMOKE = ['index.html', 'api.html', 'stats.html', 'sw.js', 'ai.html', 'topics.html', 'search.html', 'submit.html'];

const argv = process.argv.slice(2);
const online = argv.includes('--online');
const outArg = argv.find(a => a.startsWith('--out='));
const outPath = outArg ? path.resolve(outArg.slice(6)) : DEFAULT_OUT;
const reportArg = argv.find(a => a.startsWith('--report='));
const reportPath = reportArg ? path.resolve(reportArg.slice(9)) : DEFAULT_REPORT;

function git(...args) {
  const r = spawnSync('git', args, { cwd: ROOT, encoding: 'utf8' });
  return r.status === 0 ? r.stdout.trim() : '';
}
const items = [];
function add(name, ok, detail) { items.push({ name, ok: !!ok, detail }); console.log((ok ? 'PASS ' : 'FAIL ') + name + ' :: ' + detail); }

(async () => {
  const status = git('status', '--porcelain');
  const head = git('log', '-1', '--format=%h %s');
  const tracking = git('rev-parse', '--abbrev-ref', '--symbolic-full-name', '@{u}');
  const remoteRef = tracking || (git('rev-parse', '--verify', 'origin/master') ? 'origin/master' : '');
  const ahead = remoteRef ? git('rev-list', '--left-right', '--count', `HEAD...${remoteRef}`) : '';
  add('工作区干净', status === '', status ? status.split(/\r?\n/).slice(0, 6).join(' | ') : 'clean');
  add('本地与远端一致', !remoteRef || ahead === '0\t0', `ref=${remoteRef || '(无)'} ahead/behind=${ahead || '(无)'}`);

  const sw = fs.readFileSync(path.join(ROOT, 'sw.js'), 'utf8');
  const ver = Number((sw.match(/hy-pwa-v(\d+)/) || [])[1] || 0);
  add('SW 缓存版本有效', ver >= 23, 'hy-pwa-v' + ver);
  const swHead = git('show', 'HEAD:sw.js');
  const headVer = Number((swHead.match(/hy-pwa-v(\d+)/) || [])[1] || 0);
  add('SW 版本不低于上一稳定提交', !swHead || ver >= headVer, `HEAD=v${headVer} 工作区=v${ver}`);

  const htmls = fs.readdirSync(ROOT).filter(f => /\.html$/.test(f));
  const sitemap = fs.readFileSync(path.join(ROOT, 'sitemap.xml'), 'utf8');
  const urls = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map(m => m[1]);
  const noindex = htmls.filter(f => /<meta\s+name="robots"\s+content="noindex/.test(fs.readFileSync(path.join(ROOT, f), 'utf8')));
  const indexable = htmls.filter(f => !noindex.includes(f));
  const hasUrl = f => urls.some(u => u.includes('/' + f) || (f === 'index.html' && /\/\?sharecode=/.test(u)));
  const missing = indexable.filter(f => !hasUrl(f));
  add('sitemap 覆盖可索引页面', missing.length === 0, `可索引=${indexable.length} 缺失=${missing.join(',') || '无'}`);

  const readme = fs.readFileSync(path.join(ROOT, 'README.md'), 'utf8');
  const hash = head.split(' ')[0];
  const parentHash = git('log', '-1', '--format=%h', 'HEAD^');
  // 自动同步 README 的提交本身不能包含自身哈希：此时校验其父提交已写入 README
  const readmeOk = !hash || readme.includes(hash) || (/自动同步提交记录/.test(head) && parentHash && readme.includes(parentHash));
  add('README 同步提交记录', readmeOk, `HEAD=${head} 父=${parentHash}`);

  let verifyInfo = '无验证报告，请先运行 npm run verify';
  if (fs.existsSync(reportPath)) {
    try {
      const rep = JSON.parse(fs.readFileSync(reportPath, 'utf8'));
      const ok = rep.failed === 0 && rep.checksFail === 0;
      const ageH = ((Date.now() - new Date(rep.at)) / 3600000).toFixed(1);
      verifyInfo = `${rep.passed}/${rep.scripts} 脚本，${rep.checksPass} PASS / ${rep.checksFail} FAIL，${ageH} 小时前（${rep.at.slice(0, 19)}）`;
      add('一键验证门禁全绿', ok, verifyInfo);
    } catch (e) { add('一键验证门禁全绿', false, '报告解析失败：' + e.message); }
  } else add('一键验证门禁全绿', false, verifyInfo);

  const smoke = [];
  if (online) {
    for (const p of SMOKE) {
      try {
        const url = `${SITE}/${p}?sharecode=${SHARE}`;
        const res = await fetch(url, { method: 'GET' });
        smoke.push({ url, status: res.status });
        add('线上冒烟 ' + p, res.status === 200, 'HTTP ' + res.status);
      } catch (e) { smoke.push({ url: p, status: 'ERR' }); add('线上冒烟 ' + p, false, e.message); }
    }
  }

  const md = [
    '# 发布清单 · 华韵 · 非遗数字馆',
    '',
    `- 检查时间：${new Date().toISOString().slice(0, 19).replace('T', ' ')}`,
    `- 当前 HEAD：${head || '(无)'}`,
    `- 缓存版本：hy-pwa-v${ver}`,
    `- 线上入口与分享码：${SITE}/index.html?sharecode=${SHARE}（固定不变）`,
    `- 一键验证：${verifyInfo}`,
    '',
    '## 检查项',
    ...items.map(x => `- [${x.ok ? 'x' : ' '}] ${x.name} — ${x.detail}`),
    '',
    '## 发布流程（不裸推）',
    '1. 提交前列改动清单，`.ref/` 不入库；',
    '2. `git add` 后 `git commit`；',
    '3. 走 `gh.py` 通道推送并展示输出：',
    '   ```bash',
    '   python "/c/Users/小曾/.workbuddy/skills/github-web-skill/scripts/gh.py" git push origin master --cwd /d/myclaw/heritage-platform --transport proxy --deadline 170',
    '   ```',
    '4. 发布后按下列冒烟 URL 线上核验 200 与分享码门禁。',
    '',
    '## 线上冒烟 URL（带分享码）',
    ...SMOKE.map(p => `- ${SITE}/${p}?sharecode=${SHARE}`),
    '',
    smoke.length ? '## 本次线上核验结果\n' + smoke.map(x => `- ${x.status} ${x.url}`).join('\n') : '',
    '',
  ].join('\n');
  try { fs.mkdirSync(path.dirname(outPath), { recursive: true }); fs.writeFileSync(outPath, md); } catch (e) { console.error('清单写入失败：' + e.message); }
  console.log('\n发布清单：' + outPath);
  const failed = items.filter(x => !x.ok).length;
  console.log(`=== 发布检查：${items.length - failed}/${items.length} 通过 ===`);
  process.exit(failed ? 1 : 0);
})().catch(e => { console.error('检查异常：', e); process.exit(2); });
