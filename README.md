# 华韵 · 非遗数字馆

一个以数字化手段记录、整理与传播中华优秀传统文化的平台，聚焦**非物质文化遗产**与**民俗文化**，采用前后端分离 + 云数据库架构，数据实时持久化，本地即可运行。

## 功能

| 模块 | 页面 | 说明 |
|------|------|------|
| 中英双语 | 全站（导航 `EN` / `中` 开关） | localStorage 记住语言；界面文案全站英文化，项目名/民俗名/传承人/门类/地域显示「English（中文原名）」；英文模式下页面标题、描述、OG 与 `<html lang>` 同步切换，AI 讲解员改用英文作答；中文原名、来源链接与核实资料始终保留 |
| 适老化（长辈模式） | 全站（导航 `A+` 开关） | 一键放大正文字号（zoom 1.15，顶栏布局不变）、提高文字与边框对比、放大点击区；localStorage 记住状态，脚本尽早应用避免首屏闪烁；与无障碍共用样式体系 |
| 无障碍 | 全站 | 键盘跳主内容链接、通用 `:focus-visible` 焦点环、导航/筛选/表单语义（aria-label/expanded/pressed/group）、图标按钮可读名称、`prefers-reduced-motion` 降级 |
| 审核通知 | 全站（导航 `✦` 铃铛） | 投稿/留言由待审转为通过/未采纳时，铃铛亮起未读角标；面板显示结果与审核备注并跳转「我的投稿/我的留言」；基于本机匿名凭证与状态快照，支持已读、去重、失败静默降级 |
| 首页 | `index.html` | Hero 展示、数据统计、精选非遗、分类探索、民俗速览 |
| 非遗名录 | `heritage.html` | 多维筛选（门类/地域/级别/传承人）、关键词搜索、卡片详情 |
| 民俗图谱 | `customs.html` | 民俗分类浏览、搜索、岁时节令时间轴 |
| 详情页 | `detail.html` | 非遗/民俗完整档案（历史渊源、技艺特色、传承现状、文化寓意）＋影音赏析（音频/视频播放器）＋AI 讲解员入口 |
| 资料溯源 | `detail.html` / `admin.html` | 非遗/民俗条目新增 `last_verified_at`（最后核实日期，可一键标记今日）、`source_level`（来源分级：官方名录/学术文献/地方志/媒体报道/传承人口述/其他）、`reference_note`（参考书目与来源说明）；详情页档案区如实展示，空缺显示「待核实 / 待标注」，参考书目同时写入 CreativeWork 的 `citation`；14 条有真实来源标注的非遗已按导入脚本回填 |
| AI 非遗讲解员 | `ai.html` | 免密钥大模型对话；单项目模式以当前项目资料作答，全站问答模式（`?scope=all`）基于 34 项非遗 + 18 条民俗 + 24 位核实传承人摘要回答跨项目比较/归纳/关系问题；均只依据平台资料、流式输出、可停止/新对话、语音朗读；支持语音提问（SpeechRecognition，不支持自动隐藏）、自动朗读开关，游客可用；P2 升级：回答后按问题生成上下文追问 chip（沿用同一 history）、全站双项目对比选择器（真实项目名自动拼题）、知识截止提示（按 `updated_at` 动态生成，prompt 与页面口径一致，资料外内容明确答「暂未收录」）、回答涉及项目的详情直达 |
| AI 参观路线 | `tour.html` | 按门类/地域/站点数定制参观路线；站点全部来自真实数据库项目，AI 仅依据真实字段撰写导览理由，解析失败回退本地真实字段；每站可跳详情或问 AI，支持中英双语 |
| 传承人专区 | `masters.html` | 传承人名录与代表项目关联；有核实生平资料者可试听讲述的卡片标识 |
| 传承人档案 | `master.html` | 独立档案页：人物头部、代表项目与传承原句、经核实生平资料（来源可追溯、查不到留空）、来源标注；口述与技艺影音区块：依据已核实生平资料由浏览器语音合成「试听讲述」（明确标注非本人原声），并展示管理员挂接的有来源授权影音，无资料时如实留空 |
| 岁时节令历 | `seasonal.html` | 按节气/节日组织的民俗日历 |
| 数据看板 | `data.html` | 门类分布、地域 TOP、民俗类别分布可视化 |
| 我的收藏 | `favorites.html` | 登录用户收藏非遗/民俗，云端持久化 |
| 浏览足迹 | `history.html` | 本机 localStorage 记录最近浏览的非遗/民俗（最多 30 条），按今天/更早分组，可单条移除或一键清空，无需登录 |
| 全局智能搜索 | `search.html` | 跨非遗/民俗/传承人中文全文检索，支持简拼、标签、分类计数与直达；升级增加按来源分级、核实日期状态（近 12 个月 / 超期 / 待核实）、入选年份的高级筛选，结果全词高亮与溯源徽标，保留 140ms 防抖 |
| 非遗对比 | `compare.html` | 最多 3 项并排对照 10 个维度，差异行高亮 |
| 知识关系图谱 | `graph.html` | Canvas 力导向图，按门类/地域/传承人三种关系视图 |
| 非遗地理分布 | `map.html` | 高德地图 JS API 2.0 打点展示 34 项非遗 + 18 条民俗的地域参考点，支持按类型/门类/级别筛选与搜索；坐标为 GCJ-02（高德原生坐标系，无需转换），字段 `lat/lng/geo_note` 存于云端两张表。文化路线：按真实省份聚合（同省≥2站成线），站点按真实入选年份排序、地图虚线连线并逐站讲述，导读只归纳真实字段、连线仅供浏览不代表实际交通线路；支持从大事记 `?story=年份` 跳转聚焦。加载路径自动选择：①已配置自有高德 key（合法域名白名单内显示真实底图，key 由用户提供并写入 `map.html`）②无 key 或 SDK 加载失败时降级为按地域浏览的项目清单（52 条数据）；降级逻辑与源码见 `docs/地图降级视图脚本源码.md` |
| 每日一遗 · 趣味答题 | `daily.html` | 每日确定性推荐一项非遗 + 5 道题，打卡记录连续天数 |
| 分享长图 | `share.html` | Canvas 生成 1500×2668 竖版长图（大书法字主视觉 + 门类/标题/标签 + 一句话金句 + 可扫码直达项目的真二维码），可保存 PNG/复制文案；可选发布渠道（微信好友/朋友圈/QQ/微博/其他），二维码与复制文案的链接带 `utm_source/utm_medium/utm_campaign` 参数，落地页据此记录来源渠道 |
| 运营与访问统计看板 | `stats.html` | 仅管理员可见；运营概览（内容资产、投稿/评论待审与通过率、待处理清单直达后台、近 7 日互动趋势、平均审核时长、投稿贡献榜 TOP5）＋访问统计（累计/今日/独立设备、近 7 日趋势、热门页面 TOP8、**分享来源渠道分布**）；渠道由分享 UTM 归因，首次到达记录、不覆盖，历史无来源归入「直接访问 / 无来源」；新增「核实日期分布与超期提醒」（90 天内 / 91–365 天 / 超 12 个月 / 待核实四档，超期条目直达后台核对并一键标记今日，只读展示不自动改写日期） |
| 内容质量巡检 | `stats.html` / `js/core.js` / `admin.html` | 仅管理员可见的静态巡检：按预设核心字段核查非遗/民俗主体内容是否缺失（简介/历史/技艺/传承/代表/标签等）、来源三项（来源分级/参考书目/最后核实日期）是否齐全（全空=完全无来源、部分空=待补）、影音资源 `url` 格式是否可疑（空值/非 http(s)/占位示例/域名格式）；质量分 = 字段完整度×60 + 来源覆盖度×40 − 可疑链接扣分（上限 10）；三类问题清单可直接点「补全」经 `admin.html?tab=&edit=` 直达编辑器；`QualityAudit` 为纯函数、不发起在线请求、不对真实可达性下结论、不伪造结果；配套 `QualityAudit.verificationReview()` 年度复核分档纯函数，后台列表显示溯源状态与「标记今日」快捷操作 |
| 非遗大事记 | `timeline.html` | 按 UNESCO/国家级名录入选年份纵向时间轴，7 个年份 19 项，可按级别筛选；故事化：每年度一段基于真实字段归纳的导读、可跳转地图聚焦该年；「门类故事线」视图把同门类项目按年份串成脉络。导读只陈述可核对事实，不编造史实 |
| 投稿线索 | `submit.html` | 游客提交非遗线索 + 匿名凭证查自己的投稿与审核进度；出处/参考填写建议（不强制、不编造）、按状态展示审核备注与积分到账提示；投稿积分（通过 1 条 +10 分）与等级进度、公开投稿贡献榜 |
| 留言评论 | `detail.html` | 详情页游客留言（昵称+内容），经管理员审核后公开；本人凭本机凭证查留言状态与审核备注 |
| PWA 离线访问 | `manifest.webmanifest` / `sw.js` / `js/core.js` | 可添加到主屏全屏启动；Service Worker 预缓存全站页面与公开数据，离线可浏览；3 个桌面快捷方式；**离线增量更新**：后台以两张主表真实 `updated_at` 组成数据版本指纹，联网/回到页面时静默复查，发现新内容弹「刷新查看」提示（首次只记基线不误报、忽略后去重、离线查询失败静默降级，双语）；版本查询 `select=updated_at` 单独走 network-first 保证实时，其余数据仍 stale-while-revalidate；缓存版本 v24（导航仍 network-first，升版本号触发一次预缓存刷新，让老用户首次加载即拿到含开放 API 文档的 `api.html`、主题聚合 `topics.html`、最新 `core.js`/`style.css`） |
| 我的成就 | `achievements.html` | 聚合本机足迹/打卡与云端投稿贡献派生的勋章墙（探索/坚持/贡献三类），只读现有数据、不做用户横向排名；打卡页显示最长连续，投稿页显示基于本人凭证的激励反馈 |
| 我的非遗护照 | `passport.html` | 把本机浏览足迹化作朱砂集章墙：门类印章（浏览即点亮）、地域足迹进度、通关文牒时间线，均由本机足迹与平台真实项目数据派生；探索等级（初/识/探/博/通）纯本地纪念、不排名；可一键生成竖版探索长图（含等级印章、集章缩略与回平台二维码）保存分享 |
| 加载与交互优化 | 全站 26 页 | 云 SDK 用 `rel=preload as=script` 在 head 提前并行下载，且 preload 与 script 标签均带 `crossorigin=anonymous` 使 CORS 模式一致、避免双份下载（实测 SDK 仍只下载 1 次、initiator 由 script 变 link，冷启动 DCL 中位数 ~913ms→~706ms）；jsdelivr CDN 预连接/dns-prefetch 提前建连；统计脚本（analytics 约 503KB）由 head async 改为 load 后 idle 动态加载，完全移出首屏关键路径、DCL 前不下载，统计对象 `WorkBuddyAnalytics` 最终仍正常就绪；i18n 动态补翻由「每次全量扫描 body」改为「只翻译新增节点 + rAF 同帧批处理」，高频筛选/搜索不再反复全站扫描；5 个列表页（非遗名录/民俗图谱/传承人专区/全局搜索/岁时节令）的搜索框加 140ms 防抖；全站返回顶部按钮（滚动超过一屏显示、平滑滚动、尊重减少动效偏好）；英文下动态计数与空状态改为语言感知字符串，消除中英夹杂 |
| 首屏查询瘦身 | `index.html` / `data.html` | DB 层 `heritage()` / `customs()` 支持可选 `fields`（数组或逗号串，不传仍 `select('*')`，其余页面零改动）；首页只取卡片所需 10/9 个字段，数据看板只取统计所需 4/2 个字段。实测云响应非遗 21.3KB→6.7KB（-68%）、民俗 8.3KB→3.0KB（-64%）；首页 34/18/11 统计、5+3 卡片与看板 16 项世界级/19 个地域格均不变，默认筛选与名录页 34 卡回归正常 |
| 开放只读 API | `api.html` | 面向第三方的免费、免注册只读数据接口：端点 `/.cloud/database/rest/{表}`，公开只读 key 走请求头 `x-wb-webapp-access-key`（与网页前端同源、非私密凭证）；仅开放 `heritage_items`/`folk_customs`/`categories`/`media_assets` 四张公开内容表，遵循 PostgREST 语法（select/limit/offset/order/eq/in 筛选、`Prefer:count=exact`），文档含字段表、fetch/curl 示例与在线试读；写操作 POST/PATCH/DELETE 服务端 401 拒绝、无 key 401、收藏/投稿/评论/访问统计等内部表不作为端点；浏览器调用受平台 Origin/Referer 白名单限制（第三方 Web 需服务端代理，服务端直连无此限制），已如实写入说明；api.html 已入 sitemap、页脚设入口；补充基于 `updated_at=gt.` 的增量拉取示例（游标推进与幂等去重）、curl / JavaScript / Python 三类调用片段、200/400/401/403/404/429 错误码表与服务端联调口径 |
| 主题聚合 | `topics.html` | 按「门类 × 地域」「岁时节令 × 民俗」真实交叉维度聚合，入口由当前云端数据实时统计生成（无空白聚合页），动态写入 canonical 与 CollectionPage/BreadcrumbList JSON-LD；`scripts/gen_seo.py` 按真实数据同步刷新 sitemap 中的交叉 URL |
| 本机数据备份与合并 | `account.html` / `js/core.js` | `LocalDataSync` 提供本机足迹/对比清单/偏好的导出与导入合并（按项目去重、保留较新记录），不含匿名投稿凭证与联系方式、不上传服务器、不做用户横向排名；云端按账号隔离同步待后端就绪后启用 |
| 登录 / 注册 | `account.html` | 邮箱 OTP 认证与用户角色体系 |
| 管理后台 | `admin.html` | 白名单管理员，非遗/民俗数据增删改查，为条目增删影音资源，审核投稿线索与留言评论 |

> 访问统计采用自建匿名记录（`page_visits`）：浏览器生成随机设备标识，同设备同页面每天只计一次，不含个人信息；`channel` 字段记录分享来源（来自 UTM，中文可读标签，无来源记 `direct`），与平台官方 RUM 报表相互独立。

## 技术架构

- **前端**：原生 HTML / CSS / JavaScript，无构建步骤，东方美学设计系统（程序化生成封面，零图片依赖）
- **后端**：WorkBuddy 云服务 —— 云数据库（PostgreSQL / PostgREST）、认证（邮箱 OTP）、免密钥大模型 API（LLM，`cloud.llm.chat.completions.create` 流式调用）
- **SDK**：`@tencent-ai/workbuddy-cloud-sdk`（CDN 引入，单一客户端初始化）
- **数据**：11 个分类、34 项非遗、18 项民俗，全部存于云端

### 数据表

- `categories` — 文化门类（11 条）
- `heritage_items` — 非遗项目（34 条；2026-12-10 扩充 14 项，补齐民间文学/传统舞蹈/曲艺/传统医药/杂技等门类，数据含来源标注见 `scripts/new_items_20261210.json`）
- `folk_customs` — 民俗条目（18 条）
- `favorites` — 用户收藏（按用户隔离）
- `page_visits` — 匿名访问记录（同设备同页面同天去重）；`channel` 存分享来源渠道（text，可空，`page_visit_track` 第三参数写入，首次触达保留不被覆盖）
- `media_assets` — 影音资源（关联非遗/民俗条目，视频/音频直链＋来源署名；游客只读已发布，管理员可写）；`item_type='master'` 且 `master_name` 存传承人姓名时，作为该传承人的口述/技艺影音展示在档案页，管理后台「传承人影音」tab 维护；无来源署名的资源不予展示，口述讲述为浏览器 TTS 合成、不冒充本人原声
- `submissions` — 众包投稿线索（游客可插入、不可读；白名单管理员可读/审核/删除）
- `comments` — 公开留言评论（游客仅可插入 status=pending、公开只读 approved；白名单管理员可读全部/审核/删除）
- `heritage_items` 增补字段：`inscribed_year`（入选年份）、`batch`（入选名录），用于大事记时间轴；`last_verified_at`（最后核实日期，date，可空）、`source_level`（来源分级，text，可空）、`reference_note`（参考书目与来源说明，text，可空），均由后台录入
- `folk_customs` 增补字段：`last_verified_at`、`source_level`、`reference_note`（同上，可空）；空缺时前端如实显示「待核实 / 待标注」，不以 `updated_at` 代替

统计聚合通过 RPC 完成：`page_visit_track()` 上报（ON CONFLICT DO NOTHING 静默去重）、`page_visit_stats()` 一次返回总量/今日/设备数/近 7 日趋势/热门页面、`my_submissions(token)` 按匿名凭证只返回本人投稿（SECURITY DEFINER）、`my_comments(token)` 按匿名凭证只返回本人留言及状态（SECURITY DEFINER）、`submission_leaderboard()` 聚合公开贡献榜（SECURITY DEFINER，仅返回称呼/通过数/积分，不暴露 token、联系方式与投稿内容）。投稿积分在前端按本人已通过投稿数 ×10 计算，等级门槛 1/3/5/10/20 条。

行级安全（RLS）：全表开启。基础数据游客可读、白名单管理员可写；收藏按登录用户隔离；访问记录匿名上报且全员可读（统计不含隐私）；投稿仅游客可写、管理员可读审，投稿人凭本机匿名凭证经 RPC 查自己的记录；留言游客仅能插入待审状态（INSERT 策略强制 status=pending 且限制内容长度，无法绕过审核），公开只能读已通过评论，管理员可读全部并审核/删除，留言人凭本机匿名凭证经 RPC 查自己留言的状态与备注。

## 本地运行

```bash
cd heritage-platform
python -m http.server 8123
```

浏览器打开 http://localhost:8123/index.html

> 说明：页面通过 CDN 加载云 SDK 后直连云数据库，本地运行需联网。后台管理使用邮箱验证码登录。

## 项目结构

```
heritage-platform/
├── index.html        首页
├── heritage.html     非遗名录
├── customs.html      民俗图谱
├── detail.html       详情页（含 AI 讲解员入口）
├── ai.html           AI 非遗讲解员（单项目讲解 + ?scope=all 全站跨项目问答 + 上下文追问/双项目对比 + 知识截止提示 + 语音提问/自动朗读）
├── tour.html         AI 参观路线（按门类/地域/站点数定制，站点为真实项目）
├── masters.html      传承人专区
├── master.html       传承人档案页（按 ?name= 展示个人）
├── seasonal.html     岁时节令历
├── data.html         数据看板
├── favorites.html    我的收藏
├── history.html      浏览足迹（本机 localStorage，不上传云端）
├── achievements.html 我的成就（聚合足迹/打卡/投稿的勋章墙，只读现有数据）
├── passport.html     我的非遗护照（足迹派生集章墙/地域进度/通关文牒＋Canvas 探索长图）
├── search.html       全局智能搜索
├── compare.html      非遗对比
├── graph.html        知识关系图谱
├── map.html          非遗地理分布（高德地图 JS API 2.0，经纬度打点 + 筛选 + 文化路线逐站讲述 + 无 key 清单降级）
├── daily.html        每日一遗 · 趣味答题
├── share.html        分享卡片
├── stats.html        运营与访问统计看板（管理员）
├── timeline.html     非遗大事记（按年份时间轴 + 年度导读 + 门类故事线）
├── submit.html       投稿线索（游客提交 + 进度查询）
├── account.html      登录 / 注册（含本机数据备份与合并）
├── topics.html       主题聚合（门类×地域 / 节令×民俗真实交叉维度）
├── admin.html        管理后台（溯源状态列 + 一键标记今日 + 影音署名校验）
├── css/style.css     设计系统
├── js/core.js        云服务初始化 / 数据访问层 / 公共组件 / 角色判定 / 访问上报 / SEO 动态 meta / JSON-LD 结构化数据 / AIGuide 讲解员（单项目 + 全站语料与 askGlobal） / Masters 传承人聚合 / 中英切换器 / AI 英汉提示词
├── js/i18n.js        全站中英切换引擎（单次扫描替换、动态渲染自动补翻、防二次翻译、英文 SEO 元信息）
├── js/i18n-data.js   内容双语数据：34 项非遗/18 条民俗译名与英简介、24 位传承人拼音、门类与地域英译
├── js/masters-data.js  传承人核实资料库（按姓名补录生平来源，查到才填、无来源留空）
├── js/vendor/qrcode.min.js  本地二维码库（分享长图扫码，零 CDN 依赖）
├── sw.js             PWA Service Worker（预缓存 + 离线回退 + 公开数据缓存）
├── manifest.webmanifest  PWA 应用清单（主屏图标/主题色/快捷方式）
├── icon-192.png / icon-512.png  PWA 主屏图标
├── package.json      npm run verify（一键验证门禁）/ release:check（发布清单）/ seo
├── scripts/          README 同步 hook、gen_seo.py（SEO 与交叉主题 sitemap 生成器）、verify_all.js（一键门禁）、release_check.js（发布清单）、validate_content_import.js（内容导入来源校验）、push.sh（一键推送，绕过 schannel/代理问题）
├── api.html          开放只读 API 文档（PostgREST 端点/公开 key/字段表/增量示例/在线试读/调用边界）
├── sitemap.xml       站点地图（11 个内容页含 api.html/topics.html + 34 项非遗 + 18 项民俗详情页 + 真实交叉主题 URL）
├── robots.txt        爬虫规则（屏蔽后台/工具页，指向 sitemap）
├── og-image.svg/png  社交分享图（1200×630）
└── docs/             后台问题排查与修复记录、用户角色与导航权限说明、首屏查询瘦身上线报告（md/html/docx 三版）、地图降级视图脚本源码与变更清单、两份文档核对结果清单、项目清单同步（md/html 三配色）
```

### SEO 基础设施
- 全站 18 页均含 `meta description`、`og:*`、`twitter:card`、`canonical` 等价标签；后台/个人/工具页标记 `noindex,nofollow`。
- 详情页内容为云数据库动态渲染：`core.js` 的 `setSEO()` 在数据加载后更新 title / description / og:title / og:description / og:url，社交分享可抓取到具体项目信息。
- **JSON-LD 结构化数据**（`core.js` 的 `setJSONLD(id, data)` 幂等注入，`breadcrumb()` 生成面包屑）：首页静态写死 `WebSite + Organization + SearchAction`；非遗/民俗详情页动态注入 `CreativeWork + BreadcrumbList`；传承人档案页 `Person + knowsAbout`（只写经核实字段）；三个列表页 `CollectionPage + ItemList`。所有 URL 均带 sharecode 以通过平台门禁。schema.org 无专门"非遗"类型，项目统一用 `CreativeWork` 表达。
- 新增非遗/民俗项目后，需更新 `scripts/gen_seo.py` 顶部的 `HERITAGE_IDS` / `CUSTOM_IDS` 并重跑 `python3 scripts/gen_seo.py` 刷新 sitemap；脚本幂等，不会重复注入 meta，并按真实云端数据同步刷新 `topics.html` 交叉主题 URL。列表页 ItemList 基于全量数据动态生成，无需手改。

### 验证与发布（一键门禁）

```bash
npm run verify          # 自动拉起公共 HTTP/CDP 环境，串行运行全部 verify_*.js 并汇总 PASS/FAIL
npm run release:check   # 发布清单：工作区、远端一致性、SW 版本、sitemap、README、验证报告
npm run release:online  # 同上，并线上冒烟核验带分享码的核心页面 200
```

- 一键门禁将 4 项历史误报/快照依赖修复：无障碍与通知断言等待样式表规则注入、`verify_api` 等待 handler 就绪与页面 URL 就绪、`verify_notify` 改用实际 `.nav-tools>button:focus-visible` 口径、`verify_traceability` 改用桩数据隔离云端快照；报告写入 `../output/verify_report.json`。
- 内容扩充须先过 `node scripts/validate_content_import.js <待导入.json>`：来源分级、参考书目、最后核实日期、入选年份/批次、地域与主体字段缺一不可，占位内容一律拒绝；校验脚本纯本地校验、不写云端。
- 发布前逐项确认发布清单，提交与推送走 `gh.py` 通道并展示输出，`.ref/` 不入库；线上核验带分享码的核心页面 200 与分享码门禁正常。

### 上线报告文档

`docs/上线报告-首屏查询瘦身.*` 以三种格式交付同一份上线报告：

- **Markdown**（`.md`）：可编辑源文件，便于继续修订与归档。
- **HTML**（`.html`）：带样式的预览版，支持浏览器直接打印。
- **Word**（`.docx`）：便于团队批注，保留章节层级、数据表格与风险提示框；正文前含**自动目录**（Word `TOC` 域，收录一/二级标题共 13 条、条目带超链接，标题为 15pt 黑体红棕色居中），页脚含**居中页码**（"第 X 页"，宋体 9pt 灰棕色）。目录条目页码为域缓存值（显示 0），用 Word/WPS 打开后更新域即显示实际页码。

## Git 仓库与提交记录

- **远程仓库**：https://github.com/SedumDebug/heritage-atlas （公开）
- **默认分支**：`master`
- **本地路径**：`D:/myclaw/heritage-platform`

| 提交 | 说明 | 内容 |
|------|------|------|
| `ddbaf2c` | feat: 华韵非遗数字馆 - 传统文化数据化平台 | 首次提交，10 个文件 / 1263 行，含 6 个页面、设计系统与云数据访问层 |
| `e6519a5` | docs: README 补充 Git 仓库与提交推送说明 | 1 file changed, 16 insertions(+) |
| `29435a3` | feat: 添加提交记录自动同步 README 的 hook | 3 files changed, 85 insertions(+) |
| `40d803c` | feat: 全站接入 WorkBuddy 访问统计 | 6 files changed, 6 insertions(+) |
| `cca02f4` | feat: 管理后台加入管理员邮箱白名单 | 1 file changed, 7 insertions(+), 1 deletion(-) |
| `c76b6e3` | feat: 后台登录态改由服务端RPC校验，防伪造会话 | 2 files changed, 10 insertions(+), 1 deletion(-) |
| `169519f` | fix: 后台编辑保存失败 - 更新时剔除自增主键id | 1 file changed, 10 insertions(+), 8 deletions(-) |
| `7866623` | fix: 删除确认改用自定义弹窗，兼容内嵌预览面板 | 1 file changed, 18 insertions(+), 3 deletions(-) |
| `edcf361` | docs: 整理后台问题排查与修复记录 | 2 files changed, 179 insertions(+), 1 deletion(-) |
| `079ba81` | feat: 新增用户注册登录与角色分层，导航按角色显示管理后台入口 | 3 files changed, 169 insertions(+), 3 deletions(-) |
| `838fc1a` | docs: 整理用户角色与导航权限说明 | 2 files changed, 153 insertions(+), 2 deletions(-) |
| `7bb45bc` | docs: 新增导航状态对照表图（SVG+PNG） | 3 files changed, 154 insertions(+) |
| `61128a2` | 新增地域可视化与多维筛选，附导航对照表导出脚本 | 8 files changed, 348 insertions(+), 30 deletions(-) |
| `f5540c5` | 新增传承人专区，接入导航与详情页人物链接 | 5 files changed, 265 insertions(+), 2 deletions(-) |
| `8004e48` | 新增我的收藏功能：收藏表、详情页收藏按钮、收藏列表页 | 5 files changed, 230 insertions(+), 9 deletions(-) |
| `994d0e5` | 修复收藏：写入删除改走服务端RPC注入邮箱，解决getSession无email导致误判未登录 | 1 file changed, 10 insertions(+), 8 deletions(-) |
| `b72c0ae` | 修复导航用户名显示：新增服务端 current_email RPC，getSession无email时正确显示 | 1 file changed, 11 insertions(+), 5 deletions(-) |
| `401e3bd` | 新增岁时节令历：按十二个月令聚合民俗，接入导航与页脚 | 3 files changed, 182 insertions(+), 1 deletion(-) |
| `9969a36` | 新增分享卡片：Canvas生成竖版分享图，支持下载PNG与复制文案 | 3 files changed, 294 insertions(+) |
| `34929e3` | 新增网站favicon：朱砂印章华字图标，全页面声明 | 14 files changed, 48 insertions(+) |
| `70530a5` | 新增全局智能搜索：跨非遗/民俗/传承人统一检索，简拼匹配与搜索建议 | 3 files changed, 359 insertions(+), 1 deletion(-) |
| `aa6b421` | 新增非遗对比：2-3项并排对照10维度，差异高亮，对比清单持久化 | 4 files changed, 396 insertions(+), 1 deletion(-) |
| `6469326` | 新增知识关系图谱：Canvas力导向图，门类/地域/传承人三视图，节点交互 | 3 files changed, 466 insertions(+), 3 deletions(-) |
| `05625f7` | 新增每日一遗与趣味答题：日期确定性推荐、5题自动生成、判分解析、打卡记录 | 4 files changed, 508 insertions(+), 4 deletions(-) |
| `1375c8a` | 新增访问统计看板：匿名设备去重上报，管理员查看累计/今日/趋势/热门页面 | 3 files changed, 201 insertions(+), 1 deletion(-) |
| `e72fa61` | docs: 同步功能清单至全部 16 个页面与 5 张数据表 | 1 file changed, 35 insertions(+), 10 deletions(-) |
| `6c476c7` | feat: 新增音视频展示 - 详情页播放器与后台影音管理 | 5 files changed, 119 insertions(+), 6 deletions(-) |
| `bdb2607` | fix: share.html 无项目参数时给出引导，避免 id=eq.null 无效查询 | 1 file changed, 6 insertions(+) |
| `4243385` | feat: 新增非遗大事记时间线与众包投稿审核功能 | 6 files changed, 382 insertions(+), 5 deletions(-) |
| `40e1754` | feat: SEO 改造 - sitemap/robots/全站 meta OG 标签/详情页动态 SEO/社交分享图 | 25 files changed, 752 insertions(+), 4 deletions(-) |
| `57837cb` | fix: 适配平台分享码门禁 - sitemap/og:image/og:url 带 sharecode，保障爬虫与社交抓取可达 | 21 files changed, 122 insertions(+), 100 deletions(-) |
| `45af246` | docs: 新增搜索引擎 Sitemap 提交说明（百度/Google/Bing 步骤与门禁注意事项） | 1 file changed, 129 insertions(+) |
| `916a6ce` | docs: 新增搜索引擎 Sitemap 提交说明 HTML 版（自包含排版/一键复制/可勾选清单） | 1 file changed, 337 insertions(+) |
| `d246ebe` | docs: 新增搜索引擎 Sitemap 提交说明 Word 版（封面/目录/七章完整内容，可直接转发平台） | 2 files changed, 1 insertion(+) |
| `ab7c8a3` | docs: Word 版措辞改为中性表述（验证文件交由站点管理员，去掉对话式「发给我」） | 1 file changed, 0 insertions(+), 0 deletions(-) |
| `d88c7a0` | chore: 输出目录忽略打印预览 PDF 产物 | 1 file changed, 2 insertions(+) |
| `6365f70` | chore: 忽略打印预览渲染图片产物 | 1 file changed, 3 insertions(+) |
| `5333a76` | feat: 扩充非遗项目数据 +14 项（34 项，补齐民间文学/传统舞蹈/曲艺/传统医药/杂技等空白门类，传承人与名录年份均核实）+ sitemap 增至 62 URL | 4 files changed, 328 insertions(+), 4 deletions(-) |
| `c74237b` | feat: AI 非遗讲解员 - 免密钥大模型流式对话，以项目资料为上下文，详情页入口+独立对话页，游客可用 | 5 files changed, 385 insertions(+), 7 deletions(-) |
| `2e78c26` | feat: 分享长图升级 - 大书法字主视觉+一句话金句+可扫码直达项目的真二维码(本地库)，750x1334 竖版 | 3 files changed, 93 insertions(+), 74 deletions(-) |
| `23324b3` | feat: PWA 离线访问 - manifest+图标+Service Worker(预缓存全站/离线回退/公开数据缓存)，添加到主屏全屏启动 | 7 files changed, 193 insertions(+) |
| `7987f11` | feat: 传承人档案与核实资料库 + JSON-LD 结构化数据 + AI语音朗读 + 留言评论与审核RLS | 15 files changed, 1024 insertions(+), 39 deletions(-) |
| `dd6cf41` | feat: 浏览足迹 - 本机记录最近浏览的非遗/民俗，按今天/更早分组，支持单条移除与清空，接入导航页脚与PWA预缓存 | 8 files changed, 215 insertions(+), 8 deletions(-) |
| `79a8ee7` | feat: 投稿积分 - 通过1条+10分、六级等级与进度、公开贡献榜(SECURITY DEFINER RPC 仅暴露称呼/通过数/积分) | 4 files changed, 119 insertions(+), 6 deletions(-) |
| `428e8cd` | feat: 运营看板增强 - 内容资产/审核待办与通过率/待处理清单直达后台/近7日互动趋势/平均审核时长/投稿贡献榜TOP5，后台支持?tab=直达 | 4 files changed, 210 insertions(+), 15 deletions(-) |
| `aff2ac7` | feat: 全站中英双语 - 导航EN/中开关(localStorage记忆)，界面全站英文化，34项非遗/18条民俗/24位传承人/门类/地域英译(保留中文原名)，英文SEO元信息与AI讲解英文作答，PWA预缓存v4 | 27 files changed, 869 insertions(+), 14 deletions(-) |
| `0f89b48` | feat: 非遗地理分布地图 - 52项经纬度(GCJ-02地域参考点)+腾讯地图合规代理打点+类型/门类/级别筛选+中英双语，附代理不可用时的降级清单；修正stats页SEO配置 | 9 files changed, 335 insertions(+), 6 deletions(-) |
| `7dda655` | fix: map.html 补入 cloud SDK 引入脚本（否则线上 WorkBuddyCloud 未定义、数据加载失败） | 1 file changed, 1 insertion(+) |
| `056dbb7` | fix: map.html 数据加载改为顶层 async IIFE（与名录页一致），修复线上 map-count 不更新 | 1 file changed, 26 insertions(+), 24 deletions(-) |
| `759f726` | debug: 地图页加载诊断日志 + DB查询超时重试 | 1 file changed, 13 insertions(+), 2 deletions(-) |
| `77c1d76` | fix: 地图页项目清单始终渲染（此前地图代理不可用时 refresh 未调用导致列表空白）；清理诊断日志 | 1 file changed, 1 insertion(+), 4 deletions(-) |
| `7367c4d` | feat: 全站跨项目 AI 问答 - 基于34项非遗/18条民俗/24位传承人摘要回答比较与关系问题，接入导航/图谱入口与双语，PWA缓存v6 | 7 files changed, 192 insertions(+), 20 deletions(-) |
| `e6276f9` | feat: 首页首屏新增醒目 AI 问答入口按钮，指向全站问答，补齐中英双语 | 2 files changed, 2 insertions(+) |
| `3b4b454` | feat: 社区与激励 - 成就中心勋章墙(聚合足迹/打卡/投稿,只读现有数据),打卡页最长连续与连续天数bug修复,投稿页本人激励反馈,PWA缓存v7,双语与SEO | 10 files changed, 310 insertions(+), 8 deletions(-) |
| `a779d6a` | feat: AI导览升级 - 语音提问(SpeechRecognition,不支持自动降级)+自动朗读开关,AI参观路线页(站点全部来自真实DB项目,AI仅据实写导览词,解析失败回退),接入导航/页脚/首页/图谱,双语与SEO,PWA缓存v8 | 11 files changed, 582 insertions(+), 10 deletions(-) |
| `3c3b116` | feat: 我的非遗护照 - 足迹派生朱砂集章墙(门类印章/地域进度/通关文牒)+探索等级+Canvas竖版探索长图(含回平台二维码),入口页脚/成就页,双语与SEO noindex,修复英文导航溢出,PWA缓存v9 | 10 files changed, 765 insertions(+), 3 deletions(-) |
| `a220947` | perf: 页面加载与交互优化 - jsdelivr CDN预连接/dns-prefetch；i18n动态补翻改为只翻译新增节点+rAF同帧批处理(消除筛选/搜索时全站body扫描)；6个搜索框140ms防抖；全站返回顶部按钮(rAF节流+平滑滚动+尊重减少动效)；英文动态计数与空状态语言感知化消除中英夹杂 | 29 files changed, 181 insertions(+), 44 deletions(-) |
| `04aeb89` | perf: 页面加载速度优化 - 统计脚本(analytics约503KB)由head async改为load后idle动态加载,完全移出首屏关键路径且DCL前不下载(统计对象最终仍正常就绪);评估并回退defer/external-SDK-preload/SW导航SWR三种高风险方案(分别因破坏内联脚本依赖/双份下载/门禁与新鲜度风险) | 26 files changed, 226 insertions(+), 26 deletions(-) |
| `a6da902` | perf: 云 SDK 预加载优化 - head 加 rel=preload as=script 提前并行下载体积71KB的 index.global.js, preload 与 script 标签均带 crossorigin=anonymous 使 CORS 模式一致避免双份下载(修正上一轮只给preload加crossorigin导致双下载的问题); A/B实测SDK仍下载1次(initiator script->link)、冷启动DCL中位数913->706ms(-23%),全站25页覆盖,功能/双语零回归 | 26 files changed, 51 insertions(+), 26 deletions(-) |
| `162301f` | perf: 首屏查询瘦身 - DB层heritage/customs支持可选fields(默认仍select('*')，其余页面零改动)；首页只取卡片10/9字段、数据看板只取统计4/2字段；实测云响应非遗21.3KB->6.7KB(-68%)、民俗8.3KB->3.0KB(-64%)，统计/卡片/筛选/名录页回归正常 | 4 files changed, 24 insertions(+), 4 deletions(-) |
| `46425e8` | fix: 首屏fields兼容SW旧缓存 - core.js被stale-while-revalidate命中旧版时内联脚本改用全字段降级,避免LIST_FIELDS未定义导致首页/看板加载失败 | 2 files changed, 8 insertions(+), 4 deletions(-) |
| `62b5686` | docs: 首屏查询瘦身上线报告 - 汇总改动清单/发布信息/验证口径/HTTP与云请求体积/页面功能/PWA缓存风险处置/提交记录与结论 | 2 files changed, 349 insertions(+) |
| `73df72f` | docs: 首屏查询瘦身上线报告 Word 版 - 便于团队批注，保留章节层级、数据表格与风险提示 | 1 file changed, 0 insertions(+), 0 deletions(-) |
| `a202fe1` | docs: 上线报告 Word 版补自动目录与页码，README 同步版式说明 - docx 正文前加 TOC 域目录(收录一/二级标题13条、带超链接、标题15pt黑体红棕色居中)，页脚加居中页码(第X页/宋体9pt灰棕)；README 新增上线报告文档小节说明 md/html/docx 三版与 Word 版目录页码需更新域，项目结构 docs 行同步 | 2 files changed, 9 insertions(+), 1 deletion(-) |
| `5f06dfe` | docs: 汇总本次推送的完整 commit message - 记录36b6993..fd1b088共10个提交(5实质+5hook同步)的完整hash/作者/日期/message原文 | 1 file changed, 145 insertions(+) |
| `62c449a` | tools: 新增一键推送脚本 scripts/push.sh - 封装GitHub网络技能pin通道(钉IP直连),绕过本机HTTPS_PROXY对GitHub CONNECT返回502导致的schannel报错;自动定位项目根/支持可选分支/技能缺失时明确报错 | 1 file changed, 38 insertions(+) |
| `2de773e` | docs: README固化推送约定 - 明确后续统一用bash scripts/push.sh推送,不再直接git push或调整SSL/schannel配置;scripts目录说明补push.sh | 1 file changed, 4 insertions(+), 2 deletions(-) |
| `323a9a3` | docs: 修正README防抖计数 6个搜索框->5个列表页(非遗名录/民俗图谱/传承人专区/全局搜索/岁时节令),逐页核对实际各接入1处140ms防抖 | 1 file changed, 1 insertion(+), 1 deletion(-) |
| `d84da64` | feat: 地图底图升级+SW缓存v10 - map.html改三通道(key占位符直连/零key合规代理/降级清单),填入自有key后线上可显示真实底图,不内嵌有效key;SW缓存v9->v10触发预缓存刷新让老用户首载拿fields瘦身core.js(导航仍network-first,策略不变);附key申请指引文档,README同步 | 4 files changed, 113 insertions(+), 12 deletions(-) |
| `c0df981` | docs: 腾讯地图Key申请指引Word版 - 由md导出,保留五章节/提示框/key示例/三通道对照表/常见问题,并在引言后加操作步骤速览表(申请-填入-发布-验证四步,步骤与关键结果合并为两列);便于发团队与打印 | 1 file changed, 0 insertions(+), 0 deletions(-) |
| `798335e` | 地图底图升级：腾讯地图切换为高德地图 JS API 2.0 | 1 file changed, 40 insertions(+), 51 deletions(-) |
| `bdfae9d` | docs: 同步README地图描述为高德JS API 2.0并补齐本轮核对文档产物 | 22 files changed, 1205 insertions(+), 3 deletions(-) |
| `8127580` | feat: 无障碍改造第一轮 - 全站skip-link/焦点环/导航与筛选语义 | 9 files changed, 223 insertions(+), 31 deletions(-) |
| `f2dd4f0` | chore: SW缓存v10->v11 - 触发预缓存刷新让老用户拿到无障碍改造后的core.js/style.css | 2 files changed, 2 insertions(+), 2 deletions(-) |
| `d238c5b` | feat: 结构化数据补全 - 岁时节令历与大事记加CollectionPage/ItemList JSON-LD | 3 files changed, 117 insertions(+) |
| `0c32ce8` | feat: 站内审核通知中心 - 全站铃铛角标/状态快照对比/已读闭环 | 3 files changed, 350 insertions(+), 2 deletions(-) |
| `ff25088` | chore: SW缓存v11->v12 - 触发预缓存刷新让老用户拿到审核通知版core.js/style.css | 2 files changed, 2 insertions(+), 2 deletions(-) |
| `661ae90` | feat: 适老化长辈模式 - 全站A+开关/正文放大高对比/顶栏工具区布局修复/PWA v13 | 5 files changed, 186 insertions(+), 12 deletions(-) |
| `522f408` | feat: P2 AI问答升级 - 上下文追问chip/双项目对比选择器/动态知识截止提示/相关项目直达，PWA缓存v14 | 6 files changed, 404 insertions(+), 6 deletions(-) |
| `3556ec1` | feat: 数据溯源第1步 - 非遗/民俗新增最后核实日期字段，后台可录入/一键标记今日，详情页如实展示待核实，PWA缓存v15 | 6 files changed, 101 insertions(+), 3 deletions(-) |
| `1ab1a97` | feat: 数据溯源第2步 - 来源分级与参考书目字段/后台录入/详情展示/JSON-LD citation，14条真实来源回填，PWA缓存v16 | 6 files changed, 129 insertions(+), 7 deletions(-) |
| `e7b26a5` | feat: 传承人口述影音 - 档案页口述讲述(TTS/非原声标注)+media_assets打通传承人维度+后台影音管理与来源署名+列表可听标识，PWA缓存v17 | 8 files changed, 272 insertions(+), 20 deletions(-) |
| `4ed0008` | feat: 时间轴与地图故事化 - 年度真实字段导读/门类故事线视图/地图文化路线逐站讲述/大事记与地图互相跳转/地图JSON-LD，排除泛化地域，PWA缓存v18 | 6 files changed, 342 insertions(+), 13 deletions(-) |
| `60d55fd` | feat: 离线增量更新 - 双表updated_at版本指纹后台静默复查/有新内容提示条(首次不误报/忽略去重/双语/离线静默降级)，版本查询network-first保证实时，PWA缓存v19 | 5 files changed, 275 insertions(+), 3 deletions(-) |
| `9404776` | feat: 分享渠道归因 - 分享图二维码/文案带UTM(微信/朋友圈/QQ/微博/其他)，落地页按UTM记page_visits.channel(首次归因不覆盖/白名单截断)，page_visit_stats加top_channels，统计页加来源渠道分布，PWA缓存v20 | 7 files changed, 187 insertions(+), 16 deletions(-) |
| `5b819ca` | feat: 内容质量巡检 - 运营看板质量分(字段完整度60+来源覆盖40-链接扣分)/三类问题清单(核心字段缺失/来源待补/影音链接格式可疑)直达后台编辑(?edit=ID)/QualityAudit纯函数不伪造在线可达性,PWA缓存v21 | 7 files changed, 391 insertions(+), 5 deletions(-) |
| `e489be9` | feat: 开放只读API - api.html文档页(PostgREST端点/.cloud/database/rest+公开key头x-wb-webapp-access-key/四张公开表heritage_items·folk_customs·categories·media_assets/字段表/筛选分页计数语法/fetch与curl示例/在线试读),写操作401只读、无key401、内部表不暴露、浏览器跨域受Origin白名单需服务端代理(如实说明),页脚入口+入sitemap(65URL),PWA缓存v22 | 8 files changed, 338 insertions(+), 5 deletions(-) |
| `a56af96` | docs: 变更说明 - 开放只读API补推(两笔提交e489be9/1a16438逐文件清单+未提交项+验证发布状态,共8+1文件) | 1 file changed, 74 insertions(+) |
| `a608bee` | fix: 更新7个验证脚本过时的SW版本断言(v15-v21改为>=引入版本数字比较,当前v22不再误报,后续升级同样有效;verify_api本就v22未改) | 7 files changed, 7 insertions(+), 7 deletions(-) |
| `9ed3513` | chore: 新增 SSH key 三项验证一键脚本 | 1 file changed, 181 insertions(+) |
| `bb1317c` | fix: SSH 验证脚本补查 token 改从环境变量读取 | 1 file changed, 9 insertions(+), 5 deletions(-) |
| `aaed90d` | feat: 落地平台升级策划四梯队12项 - 一键验证门禁/发布清单开关(SW v23)/核实日期年度复核与溯源工单/来源导入校验/影音署名双重校验/地图key前置检查/API增量与错误码/真实交叉主题聚合(topics.html,sitemap)/检索高级筛选/投稿出处建议与审核备注/本机数据备份合并 | 31 files changed, 1532 insertions(+), 67 deletions(-) |
| `02b4db6` | test: 加固验证门禁抗并发能力 | 21 files changed, 347 insertions(+), 221 deletions(-) |
| `93d6fc2` | perf: 增加性能基线采集脚本并补齐 CDP 标签 targetId | 2 files changed, 232 insertions(+) |
| `6616043` | perf: 新增核心网页指标预算门禁并纳入一键验证 | 1 file changed, 212 insertions(+) |
| `a9f1d43` | sec: 全站 CSP 与外链加固、安全门禁并升级 SW 缓存至 v24 | 30 files changed, 189 insertions(+), 11 deletions(-) |
| `2a319b0` | sec: CSP 补齐平台统计域并修复 passport 验证脚本偶发竞态 | 29 files changed, 41 insertions(+), 32 deletions(-) |
| `8de9c8c` | sec: 修复安全门禁 5 类判定缺陷并增加网络空闲与线上实测开关 | 1 file changed, 104 insertions(+), 58 deletions(-) |

推送记录：首次提交已推送至 `origin/master`，远端文件与本地提交完全一致。

> 说明：本项目不使用本地数据库文件，非遗与民俗数据存于 WorkBuddy 云数据库；`js/core.js` 中的 `publicConfig` 为可公开的客户端配置（endpoint / publishableKey），不含任何密钥。
>
> **推送方式（固定约定）**：后续改动 `git add` → `git commit` 后，统一用 `bash scripts/push.sh` 推送，**不要再直接 `git push` 或调整 SSL/schannel 配置**。脚本走 GitHub 网络技能的 pin 通道（钉 IP 直连）绕过本机 `HTTPS_PROXY` 对 GitHub CONNECT 返回 502 / schannel 断连的问题，已实测可用；支持可选分支参数（默认 `master`）。

### 提交记录自动同步

本仓库安装了 `post-commit` hook：每次 `git commit` 后，`scripts/sync_readme.py` 会自动把该提交（hash / 说明 / 变更统计）追加到上表，并生成一个带 `[skip-sync]` 标记的同步提交。同步提交本身不会被再次记录，不会递归。

- 换机器或重新 clone 后，运行一次 `bash scripts/install-hooks.sh` 即可启用自动同步。
- 同步提交只改动 `README.md`，不影响功能代码。

## 数据来源与说明

平台数据来源于公开非遗名录资料整理，仅供文化学习与传播使用。
