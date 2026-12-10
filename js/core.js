/* ============================================================
   核心层：云服务初始化 + 数据访问 + 公共 UI 组件
   ============================================================ */

// ---------- 云服务配置（来自 publicConfig，可安全写入前端） ----------
const CLOUD_CONFIG = {
  endpoint: 'https://heritage-atlas-90444.app.workbuddy.host',
  oauthRelayBaseUrl: 'https://www.workbuddy.cn/v2/as/genie-baas/oauth',
  publishableKey: 'wbpk_HDu239Evq8U1tkeLkhqQt2_ODljYBYVsascX2wwN1a0BiuvF9J8jwln',
};

// 初始化单一客户端（所有模块共用）
const cloud = WorkBuddyCloud.createWorkBuddyCloud({
  endpoint: CLOUD_CONFIG.endpoint,
  oauthRelayBaseUrl: CLOUD_CONFIG.oauthRelayBaseUrl,
  publishableKey: CLOUD_CONFIG.publishableKey,
});

// ---------- 数据访问封装 ----------
function unwrap({ data, error }) {
  if (error) throw error;
  return data;
}

const DB = {
  async categories() {
    return unwrap(await cloud.database.from('categories').select('*').order('sort_order'));
  },
  async heritage(params = {}) {
    let q = cloud.database.from('heritage_items').select('*').order('sort_order');
    if (params.category) q = q.eq('category', params.category);
    if (params.level) q = q.eq('level', params.level);
    if (params.province) q = q.eq('province', params.province);
    if (params.featured) q = q.eq('featured', true);
    if (params.limit) q = q.limit(params.limit);
    return unwrap(await q);
  },
  async heritageOne(id) {
    return unwrap(await cloud.database.from('heritage_items').select('*').eq('id', id).maybeSingle());
  },
  async customs(params = {}) {
    let q = cloud.database.from('folk_customs').select('*').order('sort_order');
    if (params.category) q = q.eq('category', params.category);
    if (params.featured) q = q.eq('featured', true);
    if (params.limit) q = q.limit(params.limit);
    return unwrap(await q);
  },
  async customOne(id) {
    return unwrap(await cloud.database.from('folk_customs').select('*').eq('id', id).maybeSingle());
  },
  // 后台管理写操作（需登录）
  async upsertHeritage(row) {
    // id 是 GENERATED ALWAYS 自增主键，更新时必须从 payload 中剔除，只用于 WHERE 条件
    const { id, ...rest } = row;
    const payload = { ...rest, updated_at: new Date().toISOString() };
    if (id) {
      return unwrap(await cloud.database.from('heritage_items').update(payload).eq('id', id).select());
    }
    return unwrap(await cloud.database.from('heritage_items').insert(payload).select());
  },
  async deleteHeritage(id) {
    return unwrap(await cloud.database.from('heritage_items').delete().eq('id', id).select());
  },
  async upsertCustom(row) {
    // 同 upsertHeritage：id 不能出现在 UPDATE 的 SET 中
    const { id, ...rest } = row;
    const payload = { ...rest, updated_at: new Date().toISOString() };
    if (id) {
      return unwrap(await cloud.database.from('folk_customs').update(payload).eq('id', id).select());
    }
    return unwrap(await cloud.database.from('folk_customs').insert(payload).select());
  },
  async deleteCustom(id) {
    return unwrap(await cloud.database.from('folk_customs').delete().eq('id', id).select());
  },
  // 服务端校验当前登录邮箱是否在管理员白名单（auth.email() 取自签名 token，前端无法伪造）
  async adminCheck() {
    const { data, error } = await cloud.database.rpc('admin_check');
    if (error) return false;
    return data === true;
  },
  // 服务端判定当前用户角色：guest(未登录) / user(普通用户) / admin(管理员)
  // 白名单硬编码在服务端的 user_role() 中，前端无法伪造
  async userRole() {
    const { data, error } = await cloud.database.rpc('user_role');
    if (error) return 'guest';
    return data || 'guest';
  },
  // ---------- 我的收藏（RLS 保证用户只能读写自己的收藏） ----------
  async favorites() {
    return unwrap(await cloud.database.from('favorites').select('*').order('created_at', { ascending: false }));
  },
  async isFavorite(itemType, itemId) {
    const { data, error } = await cloud.database.from('favorites')
      .select('id').eq('item_type', itemType).eq('item_id', itemId).maybeSingle();
    if (error) return false;
    return !!data;
  },
  // 写入/删除走服务端 RPC：邮箱由 auth.email() 从签名 token 注入，
  // 前端无法伪造，也不依赖 getSession() 返回的用户结构（SDK 的 user 不含 email）
  async addFavorite(itemType, itemId) {
    const { error } = await cloud.database.rpc('favorite_add', {
      p_item_type: itemType, p_item_id: Number(itemId),
    });
    if (error) throw error;
  },
  async removeFavorite(itemType, itemId) {
    const { error } = await cloud.database.rpc('favorite_remove', {
      p_item_type: itemType, p_item_id: Number(itemId),
    });
    if (error) throw error;
  },
  // 服务端返回当前登录邮箱（getSession().user 不含 email）
  async currentEmail() {
    const { data, error } = await cloud.database.rpc('current_email');
    if (error) return '';
    return data || '';
  },
  // ---------- 访问统计（匿名设备，同设备同页面同天去重由服务端 RPC 保证） ----------
  async trackVisit(page) {
    try { await cloud.database.rpc('page_visit_track', { p_device_id: anonDeviceId(), p_page: page }); }
    catch { /* 统计失败不影响页面 */ }
  },
  async visitStats() {
    const { data, error } = await cloud.database.rpc('page_visit_stats');
    if (error) throw error;
    return data;
  },
  // ---------- 影音资源（挂在非遗/民俗条目下） ----------
  async media(itemType, itemId) {
    const { data, error } = await cloud.database.from('media_assets')
      .select('*')
      .eq('item_type', itemType)
      .eq('item_id', itemId)
      .eq('status', 'published')
      .order('sort_order');
    if (error) throw error;
    return data || [];
  },
  async upsertMedia(row) {
    const { id, ...rest } = row;
    const payload = { ...rest };
    if (id) {
      return unwrap(await cloud.database.from('media_assets').update(payload).eq('id', id).select());
    }
    return unwrap(await cloud.database.from('media_assets').insert(payload).select());
  },
  async deleteMedia(id) {
    return unwrap(await cloud.database.from('media_assets').delete().eq('id', id).select());
  },
  // ---------- 众包投稿（游客提交，管理员审核） ----------
  async submitClue(row) {
    // 不带 select()：游客无表 SELECT 权限，插入后读回会触发 RLS 42501
    const { error } = await cloud.database.from('submissions').insert(row);
    if (error) throw error;
    return true;
  },
  async mySubmissions(token) {
    const { data, error } = await cloud.database.rpc('my_submissions', { p_token: token });
    if (error) throw error;
    return data || [];
  },
  async allSubmissions() {
    return unwrap(await cloud.database.from('submissions').select('*').order('created_at', { ascending: false }));
  },
  async reviewSubmission(id, status, note) {
    return unwrap(await cloud.database.from('submissions')
      .update({ status, review_note: note || null, reviewed_at: new Date().toISOString() })
      .eq('id', id).select());
  },
  async deleteSubmission(id) {
    return unwrap(await cloud.database.from('submissions').delete().eq('id', id).select());
  },
};

// 匿名设备标识：localStorage 持久化，不含任何个人信息
function anonDeviceId() {
  const KEY = 'hy_anon_device';
  try {
    let id = localStorage.getItem(KEY);
    if (!id) {
      id = 'd-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 10);
      localStorage.setItem(KEY, id);
    }
    return id;
  } catch { return 'd-anon'; }
}

// ---------- 非遗对比清单（localStorage，最多 3 项） ----------
const Compare = {
  KEY: 'hy_compare_list',
  MAX: 3,
  all() {
    try {
      const a = JSON.parse(localStorage.getItem(this.KEY) || '[]');
      return Array.isArray(a) ? a.slice(0, this.MAX) : [];
    } catch { return []; }
  },
  save(list) {
    try { localStorage.setItem(this.KEY, JSON.stringify(list.slice(0, this.MAX))); } catch {}
  },
  has(type, id) {
    return this.all().some(x => x.type === type && String(x.id) === String(id));
  },
  // 返回 'added' | 'removed' | 'full' | 'duplicate'
  toggle(item) {
    const list = this.all();
    const i = list.findIndex(x => x.type === item.type && String(x.id) === String(item.id));
    if (i >= 0) { list.splice(i, 1); this.save(list); return 'removed'; }
    if (list.length >= this.MAX) return 'full';
    list.push({
      type: item.type,
      id: String(item.id),
      title: item.title,
      category: item.category || '',
      cover: item.cover || ''
    });
    this.save(list);
    return 'added';
  },
  remove(type, id) {
    this.save(this.all().filter(x => !(x.type === type && String(x.id) === String(id))));
  },
  clear() { this.save([]); },
  count() { return this.all().length; }
};

// 对比按钮 HTML（在名录卡片/详情页复用）
function compareButtonHTML(item, cls = '') {
  const on = Compare.has(item.type, item.id);
  return `<button class="cmp-btn ${on ? 'on' : ''} ${cls}" onclick="event.stopPropagation();toggleCompare(this)" data-type="${esc(item.type)}" data-id="${esc(item.id)}" data-title="${esc(item.title)}" data-category="${esc(item.category || '')}" title="${on ? '移出对比' : '加入对比'}">
    <span class="cmp-ico">⚖</span><span class="cmp-txt">${on ? '已加入' : '对比'}</span>
  </button>`;
}
window.toggleCompare = function(btn) {
  const item = {
    type: btn.dataset.type, id: btn.dataset.id,
    title: btn.dataset.title, category: btn.dataset.category
  };
  const r = Compare.toggle(item);
  if (r === 'full') { toast(`最多对比 ${Compare.MAX} 项，请先移出一项`, true); return; }
  const on = r === 'added';
  btn.classList.toggle('on', on);
  btn.querySelector('.cmp-txt').textContent = on ? '已加入' : '对比';
  btn.title = on ? '移出对比' : '加入对比';
  document.dispatchEvent(new CustomEvent('compare-change'));
  toast(on ? '已加入对比' : '已移出对比');
};

// ---------- 会话工具 ----------
const Session = {
  async current() {
    try {
      const { data, error } = await cloud.auth.getSession();
      if (error || !data) return null;
      return data;
    } catch { return null; }
  },
  async signOut() {
    try { await cloud.auth.signOut(); } catch {}
  },
};

// ---------- 分类 -> 配色/图标 映射 ----------
const CAT_STYLE = {
  '民间文学': { cls: 'ink', ico: '文', glyph: '文' },
  '传统音乐': { cls: 'blue', ico: '乐', glyph: '樂' },
  '传统舞蹈': { cls: 'plum', ico: '舞', glyph: '舞' },
  '传统戏剧': { cls: 'cinnabar', ico: '戏', glyph: '戲' },
  '曲艺':     { cls: 'gold', ico: '曲', glyph: '曲' },
  '传统体育游艺与杂技': { cls: 'jade', ico: '武', glyph: '武' },
  '传统美术': { cls: 'plum', ico: '美', glyph: '美' },
  '传统技艺': { cls: 'gold', ico: '艺', glyph: '藝' },
  '传统医药': { cls: 'jade', ico: '医', glyph: '醫' },
  '民俗':     { cls: 'cinnabar', ico: '俗', glyph: '俗' },
  '饮食文化': { cls: 'gold', ico: '食', glyph: '食' },
  '节庆':     { cls: 'cinnabar', ico: '节', glyph: '節' },
  '游艺':     { cls: 'plum', ico: '游', glyph: '遊' },
  '礼仪':     { cls: 'blue', ico: '礼', glyph: '禮' },
  '生活':     { cls: 'jade', ico: '居', glyph: '居' },
};
function styleOf(cat) {
  return CAT_STYLE[cat] || { cls: 'ink', ico: '华', glyph: '華' };
}

// ---------- SEO：运行时更新标题 / 描述 / OG 标签 ----------
// 详情页内容来自云数据库，静态 HTML 里只能放通用兜底文案；
// 数据加载后调用本函数，让社交分享与爬虫拿到具体项目的正确信息。
function setSEO({ title, description, url }) {
  if (title) document.title = title;
  const apply = (selector, attr, value) => {
    if (!value) return;
    let el = document.head.querySelector(selector);
    if (!el) {
      el = document.createElement('meta');
      if (selector.startsWith('meta[property')) el.setAttribute('property', selector.match(/property="([^"]+)"/)[1]);
      else el.setAttribute('name', selector.match(/name="([^"]+)"/)[1]);
      document.head.appendChild(el);
    }
    el.setAttribute(attr, value);
  };
  apply('meta[name="description"]', 'content', description);
  apply('meta[property="og:title"]', 'content', title);
  apply('meta[property="og:description"]', 'content', description);
  apply('meta[property="og:url"]', 'content', url || location.href);
}

// ---------- 公共 UI 组件 ----------
function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
function parseTags(tags) {
  if (Array.isArray(tags)) return tags;
  if (typeof tags === 'string') {
    try { const a = JSON.parse(tags); return Array.isArray(a) ? a : []; } catch { return []; }
  }
  return [];
}
function coverHTML(item, catField = 'category', titleField = 'title') {
  const cat = item[catField] || '民俗';
  const st = styleOf(cat);
  const title = item[titleField] || item.name || '';
  return `<div class="cover ${st.cls}">
    <span class="cover-zh">${esc(st.glyph)}</span>
    <span class="cover-mark">${esc(st.ico)}</span>
    <span class="cover-cat">${esc(cat)}</span>
  </div>`;
}
function heritageCard(item) {
  const tags = parseTags(item.tags).slice(0, 3);
  return `<article class="card" onclick="location.href='detail.html?type=heritage&id=${item.id}'">
    ${coverHTML(item, 'category', 'title')}
    <div class="card-body">
      <div class="card-meta"><span class="level-tag">${esc(item.level)}</span><span class="dot"></span><span>${esc(item.province || item.region)}</span></div>
      <h3 class="card-title">${esc(item.title)}</h3>
      <p class="card-intro">${esc(item.intro)}</p>
      <div class="card-foot">
        <div class="tags">${tags.map(t => `<span class="tag">${esc(t)}</span>`).join('')}</div>
        <span class="more">详情</span>
      </div>
      <div class="card-actions">${compareButtonHTML({ type: 'heritage', id: item.id, title: item.title, category: item.category }, 'cmp-btn-card')}</div>
    </div>
  </article>`;
}
function customCard(item) {
  const tags = parseTags(item.tags).slice(0, 3);
  return `<article class="card" onclick="location.href='detail.html?type=custom&id=${item.id}'">
    ${coverHTML(item, 'category', 'name')}
    <div class="card-body">
      <div class="card-meta"><span class="level-tag">${esc(item.category)}</span><span class="dot"></span><span>${esc(item.timing || item.region)}</span></div>
      <h3 class="card-title">${esc(item.name)}</h3>
      <p class="card-intro">${esc(item.intro)}</p>
      <div class="card-foot">
        <div class="tags">${tags.map(t => `<span class="tag">${esc(t)}</span>`).join('')}</div>
        <span class="more">详情</span>
      </div>
    </div>
  </article>`;
}

function toast(msg, isErr = false) {
  let t = document.querySelector('.toast');
  if (!t) { t = document.createElement('div'); t.className = 'toast'; document.body.appendChild(t); }
  t.textContent = msg;
  t.className = 'toast show' + (isErr ? ' err' : '');
  clearTimeout(t._timer);
  t._timer = setTimeout(() => { t.className = 'toast'; }, 2600);
}

// ---------- 导航 / 页脚渲染 ----------
// 角色由服务端 RPC 判定，前端只负责按角色显示对应入口：
//   guest/user → 无「管理后台」入口；admin → 显示
let _roleCache = null; // 'guest' | 'user' | 'admin'
async function resolveRole() {
  if (_roleCache) return _roleCache;
  const role = await DB.userRole();
  _roleCache = role;
  return role;
}

function navAccountHTML(role, email) {
  email = email || '';
  const name = email ? email.split('@')[0] : '';
  const favLink = `<a href="favorites.html" title="我的收藏">♡ 收藏</a>`;
  if (role === 'admin') {
    return `${favLink}
      <a href="admin.html" class="nav-cta">管理后台</a>
      <span class="nav-user" title="${esc(email)}">${esc(name)}</span>
      <button class="nav-logout" onclick="chromeLogout()" title="退出登录">退出</button>`;
  }
  if (role === 'user') {
    return `${favLink}
      <span class="nav-user" title="${esc(email)}">${esc(name)}</span>
      <button class="nav-logout" onclick="chromeLogout()" title="退出登录">退出</button>`;
  }
  return `<a href="account.html" class="nav-cta">登录 / 注册</a>`;
}

function renderChrome(active) {
  const nav = document.getElementById('site-nav');
  const foot = document.getElementById('site-foot');
  const links = [
    ['index.html', '首页', 'home'],
    ['daily.html', '每日一遗', 'daily'],
    ['heritage.html', '非遗名录', 'heritage'],
    ['masters.html', '传承人物', 'masters'],
    ['customs.html', '民俗图谱', 'customs'],
    ['seasonal.html', '岁时节令', 'seasonal'],
    ['timeline.html', '大事记', 'timeline'],
    ['data.html', '数据看板', 'data'],
    ['graph.html', '关系图谱', 'graph'],
    ['submit.html', '投稿', 'submit'],
  ];
  if (nav) {
    nav.innerHTML = `
      <a class="brand" href="index.html">
        <span class="seal">华韵</span>
        <span class="brand-txt"><strong>华韵非遗</strong><small>Heritage Atlas</small></span>
      </a>
      <button class="menu-toggle" onclick="document.getElementById('nav-links').classList.toggle('open')">☰</button>
      <div class="nav-links" id="nav-links">
        <a href="search.html" class="nav-search-link" title="全局搜索 (快捷键 /)">⌕ 搜索</a>
        ${links.map(([href, label, key]) => `<a href="${href}" class="${active === key ? 'active' : ''}">${label}</a>`).join('')}
        <a href="compare.html" class="nav-compare-link ${active === 'compare' ? 'active' : ''}" title="非遗对比">⚖ 对比<span class="cmp-badge" id="cmp-badge" hidden>0</span></a>
        <span id="nav-account"></span>
      </div>`;
  }
  if (foot) {
    foot.innerHTML = `
      <div class="wrap">
        <div class="footer-grid">
          <div>
            <h4 class="serif">关于华韵</h4>
            <p>华韵非遗数字馆，致力于以数字化手段记录、整理与传播中华优秀传统文化，让千年技艺与民俗在数字时代焕发新生。</p>
            <div class="footer-seal"><span class="seal" style="width:32px;height:32px;font-size:14px">华韵</span><span style="font-size:12px;color:var(--ink-3)">传承 · 记录 · 传播</span></div>
          </div>
          <div><h4 class="serif">快速导航</h4><ul class="footer-list">
            <li><a href="heritage.html">非遗名录</a></li><li><a href="masters.html">传承人物</a></li>
            <li><a href="customs.html">民俗图谱</a></li><li><a href="seasonal.html">岁时节令</a></li>
            <li><a href="timeline.html">非遗大事记</a></li><li><a href="daily.html">每日一遗</a></li><li><a href="data.html">数据看板</a></li><li><a href="graph.html">关系图谱</a></li><li><a href="search.html">全局搜索</a></li><li><a href="compare.html">非遗对比</a></li><li><a href="submit.html">投稿线索</a></li><li id="foot-fav"></li><li id="foot-admin"></li>
          </ul></div>
          <div><h4 class="serif">数据说明</h4><p>平台数据来源于公开非遗名录资料，由管理员整理维护，仅供文化学习与传播使用。</p></div>
        </div>
        <div class="footer-bottom"><span>© 2026 华韵非遗数字馆 · 用数字守护文化根脉</span><span>数据存于云端 · 实时同步</span></div>
      </div>`;
  }
  // 对比数量徽标：随对比清单变化实时更新
  function syncCompareBadge() {
    const badge = document.getElementById('cmp-badge');
    if (!badge) return;
    const n = Compare.count();
    badge.textContent = n;
    badge.hidden = n === 0;
  }
  syncCompareBadge();
  document.addEventListener('compare-change', syncCompareBadge);
  window.addEventListener('storage', syncCompareBadge);

  // 异步按角色填充导航账户区与页脚管理入口（服务端判定，前端无法伪造）
  (async function enrichChrome() {
    const role = await resolveRole();
    const email = role === 'guest' ? '' : await DB.currentEmail();
    const slot = document.getElementById('nav-account');
    if (slot) slot.innerHTML = navAccountHTML(role, email);
    const footFav = document.getElementById('foot-fav');
    if (footFav && role !== 'guest') footFav.innerHTML = '<a href="favorites.html">我的收藏</a>';
    const footAdmin = document.getElementById('foot-admin');
    if (footAdmin && role === 'admin') footAdmin.innerHTML = '<a href="admin.html">管理后台</a><a href="stats.html">访问统计</a>';
    // 管理员导航加统计入口
    if (role === 'admin') {
      const navLinks = document.getElementById('nav-links');
      if (navLinks && !navLinks.querySelector('a[href="stats.html"]')) {
        const anchor = document.createElement('a');
        anchor.href = 'stats.html';
        anchor.textContent = '统计';
        anchor.className = active === 'stats' ? 'active' : '';
        const accountSlot = document.getElementById('nav-account');
        if (accountSlot) navLinks.insertBefore(anchor, accountSlot);
      }
    }
    // 通知页面角色已就绪（account.html 等页面可监听）
    document.dispatchEvent(new CustomEvent('role-ready', { detail: { role, email } }));
  })();
}

window.chromeLogout = async function() {
  await Session.signOut();
  _roleCache = null;
  location.reload();
};

// ---------- 访问自动上报 ----------
// 每个页面加载后上报一次；统计页自身不上报，避免看板访问污染数据
(function autoTrackVisit() {
  const page = (location.pathname.split('/').pop() || 'index.html') || 'index.html';
  if (page === 'stats.html') return;
  const fire = () => DB.trackVisit(page);
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', fire, { once: true });
  else fire();
})();
