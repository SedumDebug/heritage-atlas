#!/usr/bin/env bash
# verify_ssh_keys.sh —— 一键核查 GitHub SSH key 状态（账户级 vs 仓库 Deploy Key）
#
# 背景：GitHub 上同一把公钥可能同时登记为「账户级 SSH key」和「仓库 Deploy Key」。
#       三项常规验证各有盲点，单独看任何一项都可能误判，因此本脚本串起三项并给出综合判定。
#
# 用法：
#   bash scripts/verify_ssh_keys.sh
#   GH_TOKEN=<token> bash scripts/verify_ssh_keys.sh   # 带 token 跑补充核查（列私有 key）
#
# 可覆盖的默认配置（环境变量）：
#   GH_USER           GitHub 用户名                （默认 SedumDebug）
#   GH_REPO           目标仓库名                    （默认 heritage-atlas）
#   SSH_KEY_PATH      私钥路径                      （默认 /c/Users/小曾/.ssh/id_ed25519）
#   SSH_PUB_PATH      公钥路径                      （默认 /c/Users/小曾/.ssh/id_ed25519.pub）
#   SSH_KNOWN_HOSTS   known_hosts 路径              （默认 /c/Users/小曾/.ssh/known_hosts）
#   GH_PY_PATH        gh.py 路径                    （默认 GitHub 网络技能内）
#   EXPECT_FP         期望的账户级 key 指纹          （默认本机这把的指纹）
#   PYTHON            Python 解释器                 （默认 python）
#   GH_TOKEN          账户 token（补查用）           （需 admin:public_key scope 才能列私有 key；
#                                                    也接受 GITHUB_TOKEN；不设则跳过补查）
#
# 输出：逐项原始结果 + 综合判定。不打印 token 明文。
# 注意：补充核查只读环境变量，不调用 git credential fill，避免在某些沙箱被安全策略拦截。

set -u

# ---------------- 配置 ----------------
USER="${GH_USER:-SedumDebug}"
REPO="${GH_REPO:-heritage-atlas}"
KEY="${SSH_KEY_PATH:-/c/Users/小曾/.ssh/id_ed25519}"
PUB="${SSH_PUB_PATH:-/c/Users/小曾/.ssh/id_ed25519.pub}"
KNOWN_HOSTS="${SSH_KNOWN_HOSTS:-/c/Users/小曾/.ssh/known_hosts}"
GH_PY="${GH_PY_PATH:-C:/Users/小曾/.workbuddy/skills/github-web-skill/scripts/gh.py}"
PROJ_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
PY="${PYTHON:-python}"
EXPECT_FP="${EXPECT_FP:-SHA256:nPFSNYvtqSMfHtjXmk0i3kMssNBmGvFqIGdt2lIMhc4}"
TMP="$PROJ_ROOT/.sshkeys_check.$$.tmp"
trap 'rm -f "$TMP"' EXIT

hr() { printf '%s\n' "------------------------------------------------------------"; }
title() { printf '\n== %s ==\n' "$1"; }

# ---------------- 0. 本机公钥指纹 ----------------
title "0. 本机公钥指纹"
if [ -f "$PUB" ]; then
  FP_LINE="$("$PY" -c 'import subprocess,sys; print(subprocess.run(["ssh-keygen","-lf",sys.argv[1]],capture_output=True,text=True).stdout.strip())' "$PUB" 2>/dev/null)"
  printf '%s\n' "$FP_LINE"
  FP_ACTUAL="$(printf '%s' "$FP_LINE" | awk '{print $2}')"
  if [ "$FP_ACTUAL" = "$EXPECT_FP" ]; then
    printf '指纹与期望值一致：%s\n' "$EXPECT_FP"
  else
    printf '注意：期望指纹 %s，本机实际 %s\n' "$EXPECT_FP" "$FP_ACTUAL"
  fi
else
  printf '未找到公钥：%s\n' "$PUB"
  FP_ACTUAL=""
fi

# ---------------- 验证 1：公开端点 ----------------
title "[1/3] 公开端点 GET /users/$USER/keys"
P1_CODE="$(curl -sS --max-time 20 -o "$TMP" -w '%{http_code}' "https://api.github.com/users/$USER/keys" 2>/dev/null)"
P1_COUNT="$("$PY" - "$TMP" <<'PY'
import sys, json
try:
    d = json.load(open(sys.argv[1], encoding='utf-8'))
    print(len(d) if isinstance(d, list) else -1)
except Exception:
    print(-1)
PY
)"
printf 'HTTP:%s | 公开 key 数量：%s\n' "$P1_CODE" "$P1_COUNT"
if [ "$P1_COUNT" -ge 0 2>/dev/null ]; then
  printf '盲点提示：此端点只列「标记为公开」的 key；GitHub SSH key 默认私有，查不到不代表没加。\n'
fi

# ---------------- 验证 2：SSH 认证身份 ----------------
title "[2/3] SSH 认证身份 ssh -T git@github.com"
SSH_OUT="$(ssh -i "$KEY" -o IdentitiesOnly=yes -o StrictHostKeyChecking=accept-new \
  -o UserKnownHostsFile="$KNOWN_HOSTS" -o ConnectTimeout=25 -T "git@github.com" 2>&1)"
printf '%s\n' "$SSH_OUT"
GREETING="$(printf '%s\n' "$SSH_OUT" | grep -oE 'Hi [^!]+!' | head -1)"
if printf '%s' "$SSH_OUT" | grep -qi 'permission denied\|could not open\|no such file'; then
  SSH_LAYER="fail"
elif [ -n "$GREETING" ]; then
  if printf '%s' "$GREETING" | grep -qF "$USER/"; then
    SSH_LAYER="repo"
  else
    SSH_LAYER="account"
  fi
else
  SSH_LAYER="unknown"
fi
printf '问候语：%s | 判定层级：%s\n' "${GREETING:-（无）}" "$SSH_LAYER"
if [ "$SSH_LAYER" = "repo" ]; then
  printf '盲点提示：同一把 key 同时是账户 key 与 Deploy Key 时，GitHub 会优先显示仓库名。\n'
fi

# ---------------- 验证 3：SSH 通道 git 认证 ----------------
title "[3/3] gh.py --transport ssh + git ls-remote"
P3_OUT="$(timeout 90 "$PY" "$GH_PY" git ls-remote origin HEAD --cwd "$PROJ_ROOT" --transport ssh --deadline 80 2>&1)"
printf '%s\n' "$P3_OUT" | head -25
if printf '%s' "$P3_OUT" | grep -q '"ok"[[:space:]]*:[[:space:]]*true'; then
  P3_OK=1
else
  P3_OK=0
fi
printf 'SSH 通道 git 认证：%s\n' "$([ "$P3_OK" -eq 1 ] && echo '成功' || echo '失败')"
printf '盲点提示：此项只证明认证通了，不区分账户级 / 仓库级。\n'

# ---------------- 补充核查：带认证的 /user/keys ----------------
title "补充：带认证端点 GET /user/keys（可列私有 key）"
AUTH_STATE="unknown"
AUTH_DETAIL=""
if [ -n "${GH_TOKEN:-${GITHUB_TOKEN:-}}" ]; then
  tok="${GH_TOKEN:-${GITHUB_TOKEN:-}}"
  if [ -n "$tok" ]; then
    login="$(curl -sS --max-time 20 -H "Authorization: Bearer $tok" -H 'Accept: application/vnd.github+json' \
      https://api.github.com/user 2>/dev/null | "$PY" -c 'import sys,json; print(json.load(sys.stdin).get("login",""))' 2>/dev/null)"
    code="$(curl -sS --max-time 20 -o "$TMP" -w '%{http_code}' -H "Authorization: Bearer $tok" \
      -H 'Accept: application/vnd.github+json' https://api.github.com/user/keys 2>/dev/null)"
    printf 'token 身份：%s | /user/keys HTTP:%s\n' "${login:-（未知）}" "$code"
    RESULT="$("$PY" - "$TMP" "$code" "$login" "$EXPECT_FP" <<'PY'
import sys, json
path, code, login, expect = sys.argv[1:5]
if code != '200':
    print('NO_ACCESS')
    sys.exit()
try:
    d = json.load(open(path, encoding='utf-8'))
except Exception:
    print('NO_ACCESS')
    sys.exit()
if isinstance(d, list):
    for k in d:
        if k.get('fingerprint') == expect:
            print('MATCH|%s|%s' % (k.get('title',''), k.get('fingerprint','')))
            sys.exit()
    print('NO_MATCH|%d' % len(d))
    sys.exit()
print('NO_ACCESS')
PY
)"
    case "$RESULT" in
      MATCH*)
        AUTH_STATE="confirmed"
        AUTH_DETAIL="$(printf '%s' "$RESULT" | cut -d'|' -f2-)"
        printf '账户级 key 已列示：%s\n' "$AUTH_DETAIL"
        ;;
      NO_MATCH*)
        AUTH_STATE="absent"
        printf '账户级 key 列表共 %s 把，均未匹配期望指纹。\n' "$(printf '%s' "$RESULT" | cut -d'|' -f2)"
        ;;
      *)
        printf '无法列示（token 权限不足或端点不可用，常见为缺 admin:public_key scope）。\n'
        ;;
    esac
  else
    printf '未设置 GH_TOKEN，跳过。\n'
  fi
else
  printf '未设置 GH_TOKEN / GITHUB_TOKEN，跳过带认证核查。\n'
  printf '如需核查私有 key：GH_TOKEN=<token> bash scripts/verify_ssh_keys.sh（token 需 admin:public_key scope）。\n'
fi

# ---------------- 综合判定 ----------------
hr
title "综合判定"
if [ "$AUTH_STATE" = "confirmed" ]; then
  printf '✅ 账户级 key 已确认存在（权威端点 /user/keys 列示，指纹匹配）。\n'
elif [ "$SSH_LAYER" = "account" ]; then
  printf '✅ 账户级 key 生效（ssh -T 返回纯账户名 Hi %s!）。\n' "$USER"
elif [ "$SSH_LAYER" = "fail" ]; then
  printf '❌ SSH 认证失败，请检查私钥路径 / 权限。\n'
elif [ "$AUTH_STATE" = "absent" ]; then
  printf '❌ 账户级 key 未找到（带认证端点已成功列示但无匹配指纹）。\n'
elif [ "$SSH_LAYER" = "repo" ] && [ "$AUTH_STATE" = "unknown" ]; then
  printf '⚠️ 无法定论：认证走仓库 Deploy Key，且带认证端点权限不足看不到私有 key。\n'
  printf '   请到 GitHub → Settings → SSH and GPG keys 人工确认指纹 %s。\n' "$EXPECT_FP"
else
  printf '⚠️ 信息不足，请检查上方各项原始输出。\n'
fi
printf 'SSH 通道 git 认证：%s；公开端点 key 数：%s\n' \
  "$([ "$P3_OK" -eq 1 ] && echo '成功' || echo '失败')" "$P1_COUNT"
hr
