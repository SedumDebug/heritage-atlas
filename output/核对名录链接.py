#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
非遗14项目来源表 —— 名录官方链接核对脚本
用途：核对「名录官方链接」列是否保持正确状态（13 行国家级=gov.cn，玛纳斯世界级=UNESCO）。
以后每次改动表格后直接运行：python3 核对名录链接.py
输出 PASS / FAIL 及逐行明细，FAIL 时会列出具体异常行号。
"""

from openpyxl import load_workbook

# ============ 核对基准（如需变更预期状态，只改这里）============
XLSX = "D:/myclaw/heritage-platform/output/非遗14项目来源表.xlsx"
SHEET = "项目来源一览"
J_COL = 10          # 名录官方链接（列 J）
NAME_COL = 2        # 项目名称
LEVEL_COL = 4       # 级别
L_COL = 12          # 世界级链接(UNESCO)

GOV = "https://www.gov.cn/zwgk/2006-06/02/content_297946.htm"   # 国务院首批国家级名录
MANAS = "https://ich.unesco.org/en/RL/manas-00209"              # 玛纳斯 UNESCO 条目页
CHINA_UNESCO = "https://ich.unesco.org/en/state/china-CN"       # 不应残留的临时链接

EXPECTED_GOV_ROWS = [2, 3, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15]  # 13 行国家级
MANAS_ROW = 4       # 玛纳斯（世界级）所在行
EXPECTED_DATA_ROWS = list(range(2, 16))  # 共 14 行数据（第 2~15 行）
# ===========================================================


def main():
    wb = load_workbook(XLSX)
    ws = wb[SHEET] if SHEET in wb.sheetnames else wb.active

    problems = []

    # 1. 数据行数
    if ws.max_row - 1 != len(EXPECTED_DATA_ROWS):
        problems.append(f"数据行数异常：应为 {len(EXPECTED_DATA_ROWS)}，实际 {ws.max_row - 1}")

    # 2. 逐行核对 J 列值 + 超链接一致性
    gov_rows = []
    print("=== 逐行核对（行号 | 项目 | 级别 | J列归类 | 链接一致）===")
    for r in EXPECTED_DATA_ROWS:
        name = ws.cell(r, NAME_COL).value
        level = ws.cell(r, LEVEL_COL).value
        jv = ws.cell(r, J_COL).value
        link = ws.cell(r, J_COL).hyperlink.target if ws.cell(r, J_COL).hyperlink else None
        consistent = (jv == link)

        if jv == GOV:
            tag = "gov.cn"
            gov_rows.append(r)
        elif jv == MANAS:
            tag = "UNESCO-玛纳斯"
        elif jv == CHINA_UNESCO:
            tag = "UNESCO-中国页(残留!)"
            problems.append(f"第 {r} 行仍残留 UNESCO 中国页链接")
        else:
            tag = f"未知({jv})"
            problems.append(f"第 {r} 行 J 列链接异常：{jv}")

        print(f"{r:>2} | {name:<10} | {level:<6} | {tag:<20} | {'OK' if consistent else '不一致!'}")

        if not consistent:
            problems.append(f"第 {r} 行 J 列显示值与超链接目标不一致：{jv} / {link}")

    # 3. gov.cn 行集合是否与预期完全一致（无遗漏、无多余）
    if gov_rows != EXPECTED_GOV_ROWS:
        problems.append(
            f"gov.cn 行集合不符：预期 {EXPECTED_GOV_ROWS}，实际 {gov_rows}"
        )

    # 4. 玛纳斯例外行
    if ws.cell(MANAS_ROW, J_COL).value != MANAS:
        problems.append(f"第 {MANAS_ROW} 行玛纳斯 J 列应为 UNESCO 条目，实际 {ws.cell(MANAS_ROW, J_COL).value}")
    if ws.cell(MANAS_ROW, L_COL).value != MANAS:
        problems.append(f"第 {MANAS_ROW} 行玛纳斯第 12 列应为 UNESCO 条目")

    # 5. 结论
    print("\n=== 结论 ===")
    if problems:
        print("FAIL —— 发现以下问题：")
        for p in problems:
            print("  -", p)
    else:
        print(f"PASS —— {len(gov_rows)} 行 gov.cn（{gov_rows}），玛纳斯为 UNESCO，"
              f"无残留、无遗漏、超链接全部有效。")

    return 1 if problems else 0


if __name__ == "__main__":
    raise SystemExit(main())
