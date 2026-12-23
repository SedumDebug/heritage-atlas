/* ============================================================
   华韵 · 非遗数字馆 — Service Worker（PWA 离线访问）
   策略：
   - 核心页面/资源：install 预缓存
   - 导航请求：network-first，离线回退缓存
   - 静态资源：stale-while-revalidate
   - 公开只读表 API：stale-while-revalidate（离线可看已缓存数据）
   - 门禁/登录/RPC/写操作：不缓存
   注意：平台分享码门禁，注册与预缓存请求均带 sharecode；
        缓存 key 统一剔除 sharecode，使带码/不带码请求命中同一份缓存。
   ============================================================ */
const CACHE = 'hy-pwa-v23';
const SHARE = '?sharecode=W7WZC6GTFV';

const SHELL = [
  '/', '/index.html',
  '/heritage.html', '/customs.html', '/masters.html', '/master.html', '/timeline.html',
  '/daily.html', '/seasonal.html', '/graph.html', '/map.html', '/data.html',
  '/search.html', '/compare.html', '/favorites.html', '/history.html', '/submit.html', '/achievements.html', '/tour.html', '/passport.html',
  '/ai.html', '/share.html', '/account.html', '/detail.html', '/api.html', '/topics.html',
  '/css/style.css', '/js/core.js', '/js/i18n.js', '/js/i18n-data.js', '/js/masters-data.js', '/js/vendor/qrcode.min.js',
  '/manifest.webmanifest', '/icon-192.png', '/icon-512.png',
  '/favicon.svg', '/favicon.png', '/og-image.png'
];

// 缓存 key：剔除 sharecode，避免门禁参数造成缓存分裂
function keyOf(url) {
  const u = new URL(url, self.location.origin);
  u.searchParams.delete('sharecode');
  return u.pathname + u.search;
}

self.addEventListener('install', e => {
  e.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    // 逐条缓存，单条失败不影响整体（如个别页面需登录）
    await Promise.allSettled(SHELL.map(async p => {
      try {
        const fetchUrl = p + SHARE; // p 均无查询串，直接追加 ?sharecode=...
        const res = await fetch(fetchUrl, { cache: 'no-store' });
        if (res && res.ok) await cache.put(keyOf(p), res.clone());
      } catch (_) {}
    }));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', e => {
  e.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter(k => k.indexOf('hy-pwa-') === 0 && k !== CACHE).map(k => caches.delete(k)));
    await self.clients.claim();
  })());
});

async function staleWhileRevalidate(req) {
  const cache = await caches.open(CACHE);
  const key = keyOf(req.url);
  const cached = await cache.match(key);
  const net = fetch(req).then(res => {
    if (res && res.ok) cache.put(key, res.clone());
    return res;
  }).catch(() => cached);
  return cached || net;
}

async function networkFirstNav(req) {
  const cache = await caches.open(CACHE);
  const key = keyOf(req.url);
  try {
    const res = await fetch(req);
    if (res && res.ok) await cache.put(key, res.clone());
    return res;
  } catch (_) {
    return (await cache.match(key)) || (await cache.match('/index.html')) || Response.error();
  }
}

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  let u;
  try { u = new URL(req.url); } catch (_) { return; }
  if (u.origin !== self.location.origin) return;

  // 门禁回调、OAuth、RPC 不缓存
  if (u.pathname.indexOf('/v2/') === 0 || u.pathname.indexOf('oauth') >= 0) return;

  // 云数据库只读公开表：离线可看已缓存数据
  if (u.pathname.indexOf('/rest/v1/') >= 0) {
    const table = u.pathname.split('/rest/v1/')[1].split('?')[0];
    if (['categories', 'heritage_items', 'folk_customs', 'media_assets'].indexOf(table) >= 0) {
      // 离线增量更新：数据版本指纹只查 updated_at 一列，必须拿实时值，
      // 否则 stale-while-revalidate 会先返回旧缓存，导致「有新内容」提示滞后一个访问周期。
      // 该查询仅取一列、开销极小，离线时回退缓存。
      const sel = u.searchParams.get('select') || '';
      if (sel === 'updated_at') {
        e.respondWith((async () => {
          const cache = await caches.open(CACHE);
          const key = keyOf(req.url);
          try {
            const res = await fetch(req);
            if (res && res.ok) await cache.put(key, res.clone());
            return res;
          } catch (_) {
            return (await cache.match(key)) || Response.error();
          }
        })());
      } else {
        e.respondWith(staleWhileRevalidate(req));
      }
    }
    return;
  }

  // 页面导航：先网络，离线回退
  if (req.mode === 'navigate') {
    e.respondWith(networkFirstNav(req));
    return;
  }

  // 其余静态资源：stale-while-revalidate
  e.respondWith(staleWhileRevalidate(req));
});
