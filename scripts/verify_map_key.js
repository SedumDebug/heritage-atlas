/* 地图真实底图前置检查：key 配置 / SDK 可达 / 线上页面 / 降级视图保留
   说明：域名白名单与真实底图渲染须在白名单域名下用浏览器核验；本脚本不擅自宣称底图已上线。 */
const fs = require('fs');
const path = require('path');
const ROOT = path.resolve(__dirname, '..');
const SITE = 'https://heritage-atlas-90444.app.workbuddy.host';
const SHARE = 'W7WZC6GTFV';
const results = [];
function check(name, ok, detail) { results.push({ name, ok: !!ok, detail }); console.log((ok ? 'PASS ' : 'FAIL ') + name + ' :: ' + detail); }

(async () => {
  const src = fs.readFileSync(path.join(ROOT, 'map.html'), 'utf8');
  const key = (src.match(/window\.HY_AMAP_KEY\s*=\s*['"]([^'"]+)['"]/) || [])[1] || '';
  const code = (src.match(/window\.HY_AMAP_SECURITY_CODE\s*=\s*['"]([^'"]+)['"]/) || [])[1] || '';
  const validKey = /^[a-f0-9]{32}$/i.test(key) && !/请到|占位符|替换|YOUR_KEY/i.test(key);
  check('高德 JS API key 已配置且非占位', validKey, `key=${key ? key.slice(0, 8) + '****' : '(空)'} securityCode=${code ? '已填' : '未填(可选)'}`);
  check('SDK 加载与降级保留', /webapi\.amap\.com\/maps\?v=2\.0&key=/.test(src) && /showMapError/.test(src) && /map-fallback/.test(src), 'SDK + 降级清单齐全');
  check('地域参考点与文化路线逻辑保留', /geo_note/.test(src) && /Polyline/.test(src) && /storyYear/.test(src), '打点/路线/大事记跳转齐全');

  try {
    const sdk = await fetch('https://webapi.amap.com/maps?v=2.0&key=' + encodeURIComponent(key));
    const text = await sdk.text();
    check('高德 SDK 端点可达', sdk.status === 200 && text.length > 10000 && !/INVALID_USER_KEY/.test(text), `HTTP ${sdk.status}, ${text.length} bytes`);
  } catch (e) { check('高德 SDK 端点可达', false, e.message); }

  try {
    const page = await fetch(`${SITE}/map.html?sharecode=${SHARE}`);
    check('线上地图页带分享码可访问', page.status === 200, 'HTTP ' + page.status);
  } catch (e) { check('线上地图页带分享码可访问', false, e.message); }

  console.log('\n提示：域名白名单与真实底图渲染需在白名单域名下打开 map.html 核验（确认 .map-fallback 不出现且打点/路线正常）；非白名单环境应保持降级清单可用。');
  const pass = results.filter(r => r.ok).length;
  console.log(`=== 结果：${pass}/${results.length} 通过 ===`);
  process.exit(pass === results.length ? 0 : 1);
})().catch(e => { console.error('检查异常：', e); process.exit(2); });
