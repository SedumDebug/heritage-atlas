#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""SEO 基础设施生成器：sitemap.xml + robots.txt + 全站 meta/OG 标签注入。

用法：python3 scripts/gen_seo.py
幂等：重复运行不会重复插入标签，只更新 sitemap/robots。
新增项目后重新运行即可刷新 sitemap。
"""
import os
import re
import json
import html as html_mod
import urllib.parse
import urllib.request

BASE = "https://heritage-atlas-90444.app.workbuddy.host"
SHARE_CODE = "W7WZC6GTFV"   # 平台门禁：首次带码访问建立会话后全站放行
SITE_NAME = "华韵 · 非遗数字馆"
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
REST = BASE + "/.cloud/database/rest"
PUBLIC_KEY = "wbpk_HDu239Evq8U1tkeLkhqQt2_ODljYBYVsascX2wwN1a0BiuvF9J8jwln"
TOPIC_BEGIN = "<!-- topics:auto -->"
TOPIC_END = "<!-- /topics:auto -->"
FESTIVALS = {
    "春节": r"春节|元宵|正月|除夕|社火",
    "清明": r"清明|寒食",
    "端午": r"端午|龙舟",
    "七夕": r"七夕|乞巧",
    "中秋": r"中秋|八月十五",
    "重阳": r"重阳|九月初九",
}


def url_with_code(u):
    """给 URL 追加分享码，让平台门禁放行（社交抓取器/搜索引擎跟着 sitemap 抓取时可建立会话）。"""
    sep = "&" if "?" in u else "?"
    return u + sep + "sharecode=" + SHARE_CODE

# 页面 SEO 元数据：title / description / 是否收录 / sitemap 权重与频率
PAGES = {
    "index.html": {
        "title": "华韵 · 非遗数字馆｜中华非物质文化遗产数字平台",
        "desc": "华韵非遗数字馆收录国家级与世界级非物质文化遗产，涵盖传统技艺、戏曲曲艺、民间文学与岁时节俗。一脉华韵，千年传承，让东方智慧被看见、被记住、被传承。",
        "index": True, "priority": "1.0", "freq": "weekly",
    },
    "heritage.html": {
        "title": "非遗名录 · 华韵非遗数字馆",
        "desc": "浏览中国非物质文化遗产名录，按门类、地域、级别筛选，探索代表性非遗项目的历史渊源、技艺特色与传承现状。",
        "index": True, "priority": "0.9", "freq": "weekly",
    },
    "customs.html": {
        "title": "民俗图谱 · 华韵非遗数字馆",
        "desc": "探索中华民俗图谱，了解春节、端午、中秋等岁时节令与各民族民俗活动的文化内涵与地域分布。",
        "index": True, "priority": "0.8", "freq": "monthly",
    },
    "masters.html": {
        "title": "传承人物 · 华韵非遗数字馆",
        "desc": "认识非遗代表性传承人，了解他们的技艺人生、传承故事与守护非遗的坚守。",
        "index": True, "priority": "0.7", "freq": "monthly",
    },
    "master.html": {
        "title": "传承人档案 · 华韵非遗数字馆",
        "desc": "非遗代表性传承人档案：代表项目、技艺传承与经核实来源的人物资料，每条信息标注出处。",
        "index": True, "priority": "0.6", "freq": "monthly",
    },
    "seasonal.html": {
        "title": "岁时节令历 · 华韵非遗数字馆",
        "desc": "按二十四节气与传统节日浏览民俗文化，感受中国人顺时而作、应节而行的生活智慧。",
        "index": True, "priority": "0.7", "freq": "monthly",
    },
    "daily.html": {
        "title": "每日一遗 · 华韵非遗数字馆",
        "desc": "每天了解一项非物质文化遗产，通过每日一遗打卡与知识小测，让文化学习成为日常。",
        "index": True, "priority": "0.8", "freq": "daily",
    },
    "graph.html": {
        "title": "知识关系图谱 · 华韵非遗数字馆",
        "desc": "通过知识图谱探索非遗项目、传承人与地域之间的关联，发现中华文化的内在脉络。",
        "index": True, "priority": "0.6", "freq": "monthly",
    },
    "map.html": {
        "title": "非遗地理分布 · 华韵非遗数字馆",
        "desc": "在地图上探索中华非物质文化遗产与民俗的地域分布，按门类与级别筛选，定位每一项技艺与习俗的地域参考点。",
        "index": True, "priority": "0.6", "freq": "monthly",
    },
    "timeline.html": {
        "title": "非遗大事记 · 华韵非遗数字馆",
        "desc": "按年份梳理非物质文化遗产入选联合国教科文组织名录与国家级名录的大事记，纵览非遗保护历程。",
        "index": True, "priority": "0.7", "freq": "monthly",
    },
    "submit.html": {
        "title": "投稿线索 · 华韵非遗数字馆",
        "desc": "参与非遗众包投稿，提交你身边的非遗线索与文化故事，共同守护与传承中华优秀传统文化。",
        "index": True, "priority": "0.5", "freq": "monthly",
    },
    "detail.html": {
        "title": "非遗项目详情 · 华韵非遗数字馆",
        "desc": "了解非遗项目的历史渊源、技艺特色、传承现状与影音资料，深入认识中华非物质文化遗产。",
        "index": True, "priority": "0.6", "freq": "monthly",
    },
    "search.html": {
        "title": "全局搜索 · 华韵非遗数字馆",
        "desc": "在华韵非遗数字馆搜索非遗项目、民俗条目与传承人。",
        "index": False,
    },
    "compare.html": {
        "title": "非遗对比 · 华韵非遗数字馆",
        "desc": "对比不同非遗项目的门类、地域与文化价值。",
        "index": False,
    },
    "share.html": {
        "title": "生成分享图 · 华韵非遗数字馆",
        "desc": "生成非遗项目分享卡片。",
        "index": False,
    },
    "favorites.html": {
        "title": "我的收藏 · 华韵非遗数字馆",
        "desc": "查看个人收藏的非遗项目与民俗条目。",
        "index": False,
    },
    "history.html": {
        "title": "浏览足迹 · 华韵非遗数字馆",
        "desc": "查看本机最近浏览过的非遗项目与民俗条目。",
        "index": False,
    },
    "achievements.html": {
        "title": "我的成就 · 华韵非遗数字馆",
        "desc": "查看你的探索勋章、打卡成就与投稿贡献。",
        "index": False,
    },
    "tour.html": {
        "title": "AI 参观路线 · 华韵非遗数字馆",
        "desc": "按门类与地域定制你的非遗参观路线，每一步都是平台收录的真实项目。",
        "index": False,
    },
    "passport.html": {
        "title": "我的非遗护照 · 华韵非遗数字馆",
        "desc": "把浏览足迹化作一枚枚朱砂印章，记录你与非遗相遇的每一站。",
        "index": False,
    },
    "account.html": {
        "title": "登录 / 注册 · 华韵非遗数字馆",
        "desc": "登录或注册华韵非遗数字馆账号。",
        "index": False,
    },
    "stats.html": {
        "title": "运营与访问统计 · 华韵非遗数字馆",
        "desc": "站点访问统计与运营概览看板。",
        "index": False,
    },
    "data.html": {
        "title": "数据看板 · 华韵非遗数字馆",
        "desc": "非遗数据看板。",
        "index": False,
    },
    "api.html": {
        "title": "开放只读 API · 华韵非遗数字馆",
        "desc": "华韵非遗数字馆开放只读 API：无需注册、免费调用非遗项目、民俗、门类与影音资源数据，附 PostgREST 查询示例与字段说明。",
        "index": True, "priority": "0.6", "freq": "monthly",
    },
    "topics.html": {
        "title": "主题聚合 · 华韵非遗数字馆",
        "desc": "按门类与地域、岁时节令与民俗等真实交叉维度浏览非遗项目与民俗条目。",
        "index": True, "priority": "0.7", "freq": "monthly",
    },
    "admin.html": {
        "title": "管理后台 · 华韵非遗数字馆",
        "desc": "站点内容管理后台。",
        "index": False,
    },
}

# sitemap 中的详情页（来自云数据库 heritage_items / folk_customs）
HERITAGE_IDS = list(range(1, 21)) + list(range(31, 45))   # 34 项非遗（1-20 + 新增 31-44）
CUSTOM_IDS = list(range(1, 19))                            # 18 项民俗


def e(s):
    return html_mod.escape(s, quote=True)


def meta_block(page, cfg):
    """生成要注入 </head> 前的 meta 标签块。"""
    title = cfg["title"]
    desc = cfg["desc"]
    robots = "index,follow" if cfg["index"] else "noindex,nofollow"
    url = url_with_code(BASE + "/" + page)
    lines = [
        '<meta name="description" content="%s">' % e(desc),
        '<meta name="keywords" content="非遗,非物质文化遗产,华韵,中华传统文化,传承">',
        '<meta name="robots" content="%s">' % robots,
        '<meta property="og:type" content="website">',
        '<meta property="og:site_name" content="%s">' % e(SITE_NAME),
        '<meta property="og:title" content="%s">' % e(title),
        '<meta property="og:description" content="%s">' % e(desc),
        '<meta property="og:url" content="%s">' % e(url),
        '<meta property="og:image" content="%s">' % e(url_with_code(BASE + "/og-image.png")),
        '<meta property="og:locale" content="zh_CN">',
        '<meta name="twitter:card" content="summary_large_image">',
    ]
    return "\n" + "\n".join(lines)


META_BEGIN = '<meta name="description"'
META_END = '<meta name="twitter:card" content="summary_large_image">'


def inject_meta(path, page, cfg):
    with open(path, "r", encoding="utf-8") as f:
        src = f.read()
    block = meta_block(page, cfg).strip()
    if META_BEGIN in src:
        # 已注入：整体替换旧标签块，实现可刷新（改分享码/描述后重跑即可）
        i = src.index(META_BEGIN)
        j = src.find(META_END, i)
        if j == -1:
            raise RuntimeError("incomplete meta block in " + page)
        j += len(META_END)
        new_src = src[:i] + block + src[j:]
    else:
        if "</head>" not in src:
            raise RuntimeError("no </head> in " + page)
        new_src = src.replace("</head>", block + "\n</head>", 1)
    if new_src == src:
        return False
    with open(path, "w", encoding="utf-8", newline="") as f:
        f.write(new_src)
    return True


def fetch_rest(table, select):
    req = urllib.request.Request(
        REST + "/" + table + "?select=" + urllib.parse.quote(select),
        headers={"x-wb-webapp-access-key": PUBLIC_KEY},
    )
    with urllib.request.urlopen(req, timeout=12) as resp:
        return json.loads(resp.read().decode("utf-8"))


def build_topic_entries():
    """按当前真实云端数据生成交叉主题 URL；离线或失败时返回 None（保留已有条目）。"""
    try:
        heritage = fetch_rest("heritage_items", "category,province,region")
        customs = fetch_rest("folk_customs", "name,timing,intro")
    except Exception as exc:
        print("topic sitemap skipped:", exc)
        return None
    cross = {}
    for h in heritage:
        cat, prov = h.get("category"), h.get("province") or h.get("region")
        if cat and prov:
            cross[(cat, prov)] = cross.get((cat, prov), 0) + 1
    entries = []
    for (cat, prov), n in sorted(cross.items()):
        if n >= 2:
            qs = "category=%s&province=%s" % (urllib.parse.quote(cat), urllib.parse.quote(prov))
            entries.append((BASE + "/topics.html?" + qs, "monthly", "0.5"))
    for fest, pattern in FESTIVALS.items():
        rx = re.compile(pattern)
        if any(rx.search(" ".join(str(c.get(k) or "") for k in ("name", "timing", "intro"))) for c in customs):
            entries.append((BASE + "/topics.html?festival=" + urllib.parse.quote(fest), "monthly", "0.5"))
    return entries


def url_block(entries):
    out = []
    for loc, freq, priority in entries:
        out += ["  <url>", "    <loc>%s</loc>" % e(url_with_code(loc)),
                "    <changefreq>%s</changefreq>" % freq,
                "    <priority>%s</priority>" % priority, "  </url>"]
    return out


def build_sitemap():
    entries = []
    for page, cfg in PAGES.items():
        if not cfg["index"]:
            continue
        loc = BASE + "/" + ("" if page == "index.html" else page)
        entries.append((loc, cfg.get("freq", "monthly"), cfg.get("priority", "0.5")))
    for i in HERITAGE_IDS:
        entries.append((BASE + "/detail.html?type=heritage&id=%d" % i, "monthly", "0.6"))
    for i in CUSTOM_IDS:
        entries.append((BASE + "/detail.html?type=custom&id=%d" % i, "monthly", "0.5"))
    # 分享码由 url_block 统一追加：平台门禁下裸 URL 返回 403，带码才能被抓取器访问

    # 交叉主题 URL 按真实数据自动刷新；离线时沿用现有标记块，不删条目
    sitemap_path = os.path.join(ROOT, "sitemap.xml")
    old = open(sitemap_path, "r", encoding="utf-8").read() if os.path.exists(sitemap_path) else ""
    m = re.search(re.escape(TOPIC_BEGIN) + r"(.*?)" + re.escape(TOPIC_END), old, re.S)
    topics = build_topic_entries()
    if topics is None and m:
        topic_xml = [TOPIC_BEGIN + m.group(1).strip() + TOPIC_END]
    else:
        topic_xml = [TOPIC_BEGIN] + url_block(topics or []) + [TOPIC_END]

    out = ['<?xml version="1.0" encoding="UTF-8"?>',
           '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">']
    out += url_block(entries)
    out += topic_xml
    out.append("</urlset>")
    with open(sitemap_path, "w", encoding="utf-8", newline="\n") as f:
        f.write("\n".join(out) + "\n")
    return len(entries) + len(topics or [])


def build_robots():
    lines = [
        "User-agent: *",
        "Allow: /",
        "Disallow: /admin.html",
        "Disallow: /stats.html",
        "Disallow: /data.html",
        "Disallow: /favorites.html",
        "Disallow: /history.html",
        "Disallow: /achievements.html",
        "Disallow: /tour.html",
        "Disallow: /passport.html",
        "Disallow: /account.html",
        "Disallow: /share.html",
        "Disallow: /search.html",
        "Disallow: /compare.html",
        "",
        "Sitemap: %s" % url_with_code(BASE + "/sitemap.xml"),
    ]
    with open(os.path.join(ROOT, "robots.txt"), "w", encoding="utf-8", newline="\n") as f:
        f.write("\n".join(lines) + "\n")


def main():
    changed = []
    for page, cfg in PAGES.items():
        path = os.path.join(ROOT, page)
        if os.path.exists(path) and inject_meta(path, page, cfg):
            changed.append(page)
    n = build_sitemap()
    build_robots()
    print("meta injected:", ", ".join(changed) if changed else "(all already present)")
    print("sitemap URLs:", n)
    print("robots.txt written")


if __name__ == "__main__":
    main()
