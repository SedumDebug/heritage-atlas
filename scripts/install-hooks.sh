#!/usr/bin/env bash
# 安装 post-commit hook：每次提交后自动把提交记录写入 README
set -e
ROOT="$(git rev-parse --show-toplevel)"
HOOK="$ROOT/.git/hooks/post-commit"
cat > "$HOOK" <<'EOF'
#!/usr/bin/env bash
python "$(git rev-parse --show-toplevel)/scripts/sync_readme.py" || true
EOF
chmod +x "$HOOK"
echo "已安装 post-commit hook: $HOOK"
