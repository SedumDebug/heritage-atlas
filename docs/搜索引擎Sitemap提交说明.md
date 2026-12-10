# 搜索引擎 Sitemap 提交说明

> 适用站点：华韵 · 非遗数字馆
> 站点域名：`https://heritage-atlas-90444.app.workbuddy.host`
> 分享码：`W7WZC6GTFV`
> 整理日期：2026-12-10

---

## 一、拿来即用的地址

| 项目 | 地址 |
|------|------|
| **Sitemap（提交给搜索引擎用这个）** | `https://heritage-atlas-90444.app.workbuddy.host/sitemap.xml?sharecode=W7WZC6GTFV` |
| robots.txt | `https://heritage-atlas-90444.app.workbuddy.host/robots.txt?sharecode=W7WZC6GTFV` |
| 站点首页 | `https://heritage-atlas-90444.app.workbuddy.host/?sharecode=W7WZC6GTFV` |

Sitemap 共 **48 条 URL**：首页 + 9 个内容页 + 20 个非遗详情页 + 18 个民俗详情页。后台、登录、收藏、统计等页面已在 robots.txt 中屏蔽，且标记为 `noindex`。

> ⚠️ **关键：地址末尾的 `?sharecode=W7WZC6GTFV` 不能删。**
> 本应用开启了云数据库等云服务，WorkBuddy 平台在 HTTP 层强制要求分享码：不带码访问任何页面（含 sitemap、robots、图片）一律返回 **403**。带码首次访问会建立会话（下发 30 天 cookie），之后才能正常抓取。这是平台机制，没有关闭选项，所以所有提交地址都必须带码。

---

## 二、提交前的共同前提：验证站点归属

所有搜索引擎都要求**先验证你是站点所有者**，才能提交 Sitemap。这里有一个绕不开的限制：

| 验证方式 | 本站点是否可行 | 说明 |
|----------|--------------|------|
| 文件验证（上传验证文件到根目录） | ✅ 可行 | 需把平台给的验证文件加入项目根目录，然后重新发布（让我协助即可） |
| HTML 标签验证（首页 `<head>` 加 meta） | ✅ 可行 | 同样需改代码后重新发布，让我协助即可 |
| DNS / CNAME 验证 | ❌ 不可行 | 域名 `app.workbuddy.host` 由平台托管，你无法修改 DNS 记录 |

**操作建议**：在平台申请验证方式后，把要求的**验证文件内容或 meta 标签**发给我，我加入项目并重新发布，你再回平台点"验证"。验证通过后即可提交 Sitemap。

> 若暂时无法完成归属验证，可跳过验证直接走 robots.txt 被动发现路径（见第四节），但收录效果会弱很多。

---

## 三、各搜索引擎提交步骤

### 1. 百度（国内最重要）

1. 打开 **百度搜索资源平台** https://ziyuan.baidu.com/ ，用百度账号登录
2. 站点管理 → 添加网站，填入站点地址（含协议与域名，末尾分享码按平台要求处理）
3. 按第二节方式完成归属验证
4. 左侧菜单 **数据引入 → 普通收录 → Sitemap**（部分版本路径为"链接提交 → Sitemap"）
5. 点"添加新数据"，文件类型选 **URL 列表**，填入：
   ```
   https://heritage-atlas-90444.app.workbuddy.host/sitemap.xml?sharecode=W7WZC6GTFV
   ```
6. 在 Sitemap 列表查看抓取状态，显示"已生效"即提交成功

补充：百度还提供**手动提交**（少量 URL，一次上限以页面提示为准）和 **API 主动推送**（效率最高，需 token）。Sitemap 适合全站批量、自动定期抓取。

### 2. Google

1. 打开 **Google Search Console** https://search.google.com/search-console
2. 添加资源：建议选 **网址前缀（URL prefix）**，填入站点完整地址
3. 完成归属验证（HTML 标签 / 文件验证均需改代码后重新发布；域名验证本站点不可用）
4. 左侧菜单 **Sitemaps** → "添加新的 sitemap"，填入：
   ```
   sitemap.xml?sharecode=W7WZC6GTFV
   ```
   （GSC 会自动补全域名，也可填完整 URL）
5. 状态显示"成功"即 Google 已读取；在 Sitemaps 报告里可看读取了多少 URL

> 注意：Google 早已停用 `google.com/ping?sitemap=` 这种旧推送方式，只用 GSC 提交或 robots.txt 声明。

### 3. Bing（必应，同时影响 ChatGPT / Copilot 的搜索结果）

1. 打开 **Bing Webmaster Tools** https://www.bing.com/webmasters ，用 Microsoft 账号登录
2. 添加站点并完成验证；**快捷方式**：若已在 Google Search Console 验证过，直接选"从 Google 导入"，一步完成验证和 Sitemap 迁移
3. 左侧 **Sitemaps**（Configure My Site 下）→ "Submit sitemap"，填入完整 URL：
   ```
   https://heritage-atlas-90444.app.workbuddy.host/sitemap.xml?sharecode=W7WZC6GTFV
   ```
4. 24–48 小时内查看抓取状态与 URL 数量
5. 可选：配置 **IndexNow**，内容更新后实时推送（需把密钥文件传至站点根目录，可让我协助）

---

## 四、不登录平台也能被发现：robots.txt 声明

站点 `robots.txt` 里已经写了：

```
Sitemap: https://heritage-atlas-90444.app.workbuddy.host/sitemap.xml?sharecode=W7WZC6GTFV
```

Google、Bing 抓取 robots.txt 时会**自动发现**这条声明，即使你没在后台手动提交。百度对 robots 声明的支持不稳定，仍建议走第三节的后台提交。

---

## 五、提交后如何确认是否生效

1. **看平台报告**：Sitemap 状态是否为"成功/已生效"，读取了多少 URL，有无错误
2. **搜索验证收录**：在搜索框输入
   ```
   site:heritage-atlas-90444.app.workbuddy.host
   ```
   或用具体项目名搜索，如 `site:... 京剧`
3. **用 URL 检查工具**：GSC 的"网址检查"、Bing 的 URL Inspection，输入具体页面 URL 看是否被收录

**时间预期**：Sitemap 提交后一般数天到数周才有收录，新站可能 1–4 周，属正常。

---

## 六、常见误区与重要提醒

- **Sitemap 只帮"发现"，不保证"收录"**：提交成功 ≠ 页面进索引，搜索引擎仍会逐页评估质量。
- **不要重复提交**：反复提交同一 Sitemap 不会加快收录，反而可能触发平台限制。
- **URL 必须与规范地址一致**：本 Sitemap 里的 URL 均已带分享码，与平台门禁下实际可访问地址一致，不要手动改成不带码版本（会 403）。
- **新增项目后要更新 Sitemap**：运行 `python3 scripts/gen_seo.py`，它会按云数据库里的全部项目 ID 重新生成 48+ 条 URL（脚本幂等，不会重复注入 meta）。
- **分享码会变的情况**：若日后分享码变更，需同步修改 `scripts/gen_seo.py` 顶部的 `SHARE_CODE`，重跑脚本并重新发布，再在各平台更新 Sitemap 地址。
- **平台不可控因素**：若搜索引擎的爬虫 UA 被平台额外拦截，即使做了上述全部配置也可能无法收录——这一层不受站点代码控制。

---

## 七、快速清单（照着做）

- [ ] 在百度 / Google / Bing 注册账号并添加站点
- [ ] 申请验证方式，把验证文件或 meta 标签发给我 → 我加入站点并重新发布
- [ ] 平台点"验证"，确认归属通过
- [ ] 三个平台分别提交 Sitemap 地址（本文第一节）
- [ ] Bing 可"从 Google 导入"省去重复验证
- [ ] 数天后查看 Sitemap 报告与 `site:` 搜索结果
- [ ] 以后新增项目：重跑 `gen_seo.py` + 重新发布 +（必要时）平台点"更新所选"
