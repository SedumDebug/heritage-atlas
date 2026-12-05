#!/usr/bin/env python3
"""post-commit hook：把最新提交自动写入 README 的「提交记录」表。

由 .git/hooks/post-commit 调用。带 [skip-sync] 标记的提交会被跳过，避免递归。
"""
import subprocess
import sys
from pathlib import Path


def git(*args):
    return subprocess.check_output(
        ["git", *args], text=True, encoding="utf-8", errors="replace"
    ).strip()


def main():
    root = Path(git("rev-parse", "--show-toplevel"))
    readme = root / "README.md"

    msg = git("log", "-1", "--format=%s")
    if "[skip-sync]" in msg:
        return  # 同步提交本身，跳过

    sha = git("log", "-1", "--format=%h")
    if f"`{sha}`" in readme.read_text(encoding="utf-8"):
        return  # 已记录

    stat = git("show", "--stat", "--format=", "HEAD")
    stat_lines = [l.strip() for l in stat.splitlines() if "changed" in l or "insertion" in l]
    summary = stat_lines[-1] if stat_lines else "—"

    def cell(s):
        return str(s).replace("|", "\\|").replace("\n", " ")

    lines = readme.read_text(encoding="utf-8").splitlines()
    # 定位提交表："| 提交 | 说明 | 内容 |"
    try:
        head = next(i for i, l in enumerate(lines) if l.startswith("| 提交 |"))
    except StopIteration:
        print("[sync-readme] 未找到提交表，跳过")
        return

    # 跳过表头分隔行，找到最后一条数据行的下一行
    ins = head + 2
    while ins < len(lines) and lines[ins].lstrip().startswith("|"):
        ins += 1

    new_row = f"| `{sha}` | {cell(msg)} | {cell(summary)} |"
    lines.insert(ins, new_row)
    readme.write_text("\n".join(lines) + "\n", encoding="utf-8")

    subprocess.run(["git", "-C", str(root), "add", "README.md"], check=True)
    subprocess.run(
        ["git", "-C", str(root), "-c", "user.name=Heritage Atlas",
         "-c", "user.email=heritage@example.com", "commit", "-q", "-m",
         "docs: 自动同步提交记录到 README [skip-sync]"],
        check=True,
    )
    print(f"[sync-readme] 已记录 {sha}: {msg}")


if __name__ == "__main__":
    try:
        main()
    except Exception as e:  # hook 不应阻断正常提交
        print(f"[sync-readme] 跳过（{e}）", file=sys.stderr)
