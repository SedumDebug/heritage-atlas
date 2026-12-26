/* 验证脚本公共 CDP / HTTP 环境管理：端口与 profile 隔离、有限重试、阶段化超时归因
   仅用于本地 127.0.0.1 回归验证；不改变任何验证脚本的断言口径。 */
const { spawn, spawnSync } = require('child_process');
const fs = require('fs');

const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const sleep = ms => new Promise(r => setTimeout(r, ms));

class EnvError extends Error {
  constructor(stage, message, attempt = 1) {
    super(`[环境:${stage}] 第 ${attempt} 次尝试失败：${message}`);
    this.name = 'EnvError';
    this.stage = stage;
    this.attempt = attempt;
  }
}

async function reachable(url, timeout = 3000) {
  try { return (await fetch(url, { signal: AbortSignal.timeout(timeout) })).ok; } catch { return false; }
}

/** 统一等待：超时抛出带阶段标记的错误，便于门禁区分「环境超时」与「断言失败」 */
async function waitFor(fn, label, timeout = 45000) {
  const start = Date.now();
  let last;
  while (Date.now() - start < timeout) {
    try { const v = await fn(); if (v) return v; } catch (e) { last = e; }
    await sleep(200);
  }
  throw new EnvError('等待', `超时等待 ${label}（>${timeout}ms）${last ? '：' + last.message : ''}`);
}

function killTree(pid) {
  if (!pid) return;
  try {
    if (process.platform === 'win32') spawnSync('taskkill', ['/F', '/T', '/PID', String(pid)], { stdio: 'ignore' });
    else process.kill(-pid, 'SIGKILL');
  } catch {}
}

/** Windows 上 Chrome 退出有滞后，profile 删除需短暂重试，避免残留锁文件影响下一次启动 */
function removeProfile(profile, tries = 5) {
  for (let i = 0; i < tries; i++) {
    try { fs.rmSync(profile, { recursive: true, force: true }); return true; } catch {}
    const until = Date.now() + 150;
    while (Date.now() < until) { /* 同步等待，避免占用事件循环 */ }
  }
  return false;
}

/** 启动独立 HTTP + Chrome 环境；失败时清理并重试（默认最多 2 次重试） */
async function startEnv({ cdpPort, basePort, profile, root, label = '', retries = 2, readyTimeout = 30000 }) {
  let lastErr;
  for (let attempt = 1; attempt <= retries + 1; attempt++) {
    let env = null;
    try {
      if (await reachable(`http://127.0.0.1:${cdpPort}/json/version`)) {
        throw new EnvError('端口占用', `CDP ${cdpPort} 已被占用，可能存在残留 Chrome`, attempt);
      }
      if (await reachable(`http://127.0.0.1:${basePort}/index.html`)) {
        throw new EnvError('端口占用', `HTTP ${basePort} 已被占用，可能存在残留服务`, attempt);
      }
      removeProfile(profile);
      const server = spawn('python', ['-m', 'http.server', String(basePort), '--bind', '127.0.0.1', '--directory', root], { stdio: 'ignore' });
      const chrome = spawn(CHROME, [
        '--headless=new', '--disable-gpu', '--no-sandbox', '--disable-dev-shm-usage',
        '--disable-background-networking', '--disable-extensions', '--mute-audio',
        `--remote-debugging-port=${cdpPort}`, '--user-data-dir=' + profile, 'about:blank'
      ], { stdio: 'ignore' });
      env = { cdpPort, basePort, profile, server, chrome, attempt, label };
      await waitFor(async () => reachable(`http://127.0.0.1:${cdpPort}/json/version`), `CDP ${cdpPort} 就绪`, readyTimeout);
      await waitFor(async () => reachable(`http://127.0.0.1:${basePort}/index.html`), `HTTP ${basePort} 就绪`, readyTimeout);
      if (attempt > 1) console.log(`[环境] ${label || cdpPort} 第 ${attempt} 次启动成功`);
      return env;
    } catch (e) {
      lastErr = e;
      if (env) stopEnv(env);
      else removeProfile(profile);
      if (attempt <= retries) await sleep(400 * attempt);
    }
  }
  throw new EnvError('启动', `${label || cdpPort} 连续 ${retries + 1} 次失败：${lastErr && lastErr.message}`, retries + 1);
}

function stopEnv(env) {
  if (!env) return;
  killTree(env.chrome && env.chrome.pid);
  killTree(env.server && env.server.pid);
  removeProfile(env.profile);
}

class Tab {
  constructor(ws) {
    this.ws = ws;
    this.id = 0;
    this.pending = new Map();
    this.events = new Map();
    ws.onmessage = e => {
      const m = JSON.parse(e.data);
      if (m.id && this.pending.has(m.id)) { this.pending.get(m.id)(m); this.pending.delete(m.id); }
      else if (m.method && this.events.has(m.method)) this.events.get(m.method).forEach(fn => fn(m.params));
    };
  }
  on(method, fn) {
    if (!this.events.has(method)) this.events.set(method, []);
    this.events.get(method).push(fn);
  }
  send(method, params = {}, timeout = 30000) {
    const id = ++this.id;
    let timer;
    const p = new Promise((res, rej) => {
      timer = setTimeout(() => { this.pending.delete(id); rej(new Error(`CDP 命令超时：${method}`)); }, timeout);
      this.pending.set(id, m => { clearTimeout(timer); res(m); });
    });
    try { this.ws.send(JSON.stringify({ id, method, params })); }
    catch (e) { clearTimeout(timer); this.pending.delete(id); return Promise.reject(e); }
    return p;
  }
  async evaluate(expr) {
    const r = await this.send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true });
    if (r.result?.exceptionDetails) throw new Error(JSON.stringify(r.result.exceptionDetails));
    return r.result?.result?.value;
  }
}

/** 统一创建标签：WS 连接超时保护、可选 init(tab) 注入自定义 CDP 命令、加载阶段重试 */
async function newTab(cdp, url, { init, readyTimeout = 45000, retries = 1, matchPath = true } = {}) {
  let lastErr;
  for (let attempt = 1; attempt <= retries + 1; attempt++) {
    let ws;
    try {
      const t = await fetch(`${cdp}/json/new?${encodeURIComponent(url)}`, { method: 'PUT', signal: AbortSignal.timeout(5000) }).then(r => {
        if (!r.ok) throw new Error(`创建标签 HTTP ${r.status}`);
        return r.json();
      });
      if (!t || !t.webSocketDebuggerUrl) throw new Error('未返回 webSocketDebuggerUrl');
      ws = new WebSocket(t.webSocketDebuggerUrl);
      await Promise.race([
        new Promise((res, rej) => { ws.onopen = res; ws.onerror = () => rej(new Error('WebSocket 连接失败')); }),
        sleep(10000).then(() => { throw new Error('WebSocket 连接超时'); })
      ]);
      const tab = new Tab(ws);
      tab.targetId = t.id;
      await tab.send('Page.enable');
      await tab.send('Runtime.enable');
      await tab.send('Network.enable');
      await tab.send('Network.setCacheDisabled', { cacheDisabled: true });
      if (init) await init(tab);
      const expected = new URL(url).pathname;
      await waitFor(async () => {
        const s = await tab.evaluate('JSON.stringify({s:document.readyState,u:location.href})');
        const o = JSON.parse(s);
        return o.s === 'complete' && (!matchPath || o.u.includes(expected));
      }, `加载 ${url}`, readyTimeout);
      return tab;
    } catch (e) {
      lastErr = e;
      try { ws && ws.close(); } catch {}
      if (attempt <= retries) await sleep(300 * attempt);
    }
  }
  throw new EnvError('页面加载', `打开 ${url} 失败：${lastErr && lastErr.message}`, retries + 1);
}

/** 按输出与退出码分类失败原因，供门禁汇总与日志定位 */
function classifyFailure(out, code) {
  if (code === 124) return '环境超时';
  if (/\[环境:|超时等待：|TIMEOUT \d+ms/.test(out)) return '环境异常';
  if (/^FAIL\s/m.test(out)) return '断言失败';
  if (code === 0) return '无';
  return '脚本异常';
}

module.exports = { CHROME, EnvError, sleep, waitFor, killTree, removeProfile, startEnv, stopEnv, Tab, newTab, classifyFailure };
