#!/usr/bin/env bash
# 一键推送到 origin 远程分支 —— 绕过本机 schannel / 代理导致的 git push 失败。
#
# 背景（本机实测）：
#   常规 git push 走 HTTPS_PROXY=http://127.0.0.1:54247 时，代理对 GitHub CONNECT
#   返回 502 或中途断连（表现为 schannel: server closed abruptly）；清空代理直连
#   github.com:443 亦不通；http.version=HTTP/1.1、http.sslBackend=openssl、
#   schannelCheckRevoke=false 均无效。GitHub 网络技能的 pin 通道（钉 IP 直连，
#   不经第三方镜像）已验证推送成功。
#
# 用法：
#   bash scripts/push.sh              # 默认推送当前分支到 origin/master
#   bash scripts/push.sh master       # 同上，显式指定分支
#   bash scripts/push.sh <其他分支>    # 推送到指定远程分支
#
# 可选环境变量：
#   GITHUB_SKILL_DIR  技能目录（默认 C:/Users/小曾/.workbuddy/skills/github-web-skill）
#   PYTHON            Python 解释器（默认 python）
set -e

ROOT="$(git rev-parse --show-toplevel)"
SKILL="${GITHUB_SKILL_DIR:-C:/Users/小曾/.workbuddy/skills/github-web-skill}"
PY="${PYTHON:-python}"
BRANCH="${1:-master}"
GH="$SKILL/scripts/gh.py"

if [ ! -f "$GH" ]; then
  echo "错误：找不到 GitHub 网络技能脚本：$GH" >&2
  echo "请确认技能已安装，或用 GITHUB_SKILL_DIR 指定技能目录。" >&2
  exit 1
fi

cd "$ROOT"
echo ">> 项目目录：$ROOT"
echo ">> 目标分支：origin/$BRANCH"
echo ">> 通道：GitHub 网络技能 pin（钉 IP 直连，绕过本机代理/schannel）"
echo ""
"$PY" "$GH" git push origin "$BRANCH" --cwd "$ROOT" --deadline 240
