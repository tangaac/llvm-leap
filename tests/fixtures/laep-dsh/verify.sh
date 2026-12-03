#!/usr/bin/env bash
set -euo pipefail
umask 077

fixture="$(cd "$(dirname "$0")" && pwd)"
repo="$(cd "$fixture/../../.." && pwd)"
# coreutils >=9.9 不再为 -t 模板自动补 X，显式模板更可移植
root="$(mktemp -d "${TMPDIR:-/tmp}/laep-dsh-role-test.XXXXXXXX")"
model_pid=
host_pid=
cleanup() {
    for pid in "$host_pid" "$model_pid"; do
        if [ -n "$pid" ]; then
            kill "$pid" 2>/dev/null || true
            wait "$pid" 2>/dev/null || true
        fi
    done
    if [ "${LAEP_KEEP_DSH_FIXTURE:-0}" = "1" ]; then
        echo "Fixture files: $root"
    else
        rm -rf "$root"
    fi
}
trap cleanup EXIT

export DSH_HOME="$root/dsh" LAEP_HOME="$root/laep"
export LAEP_LLVM_CHECKOUT="$root/llvm" DEEPSEEK_API_KEY=synthetic-fixture-key
export LAEP_ENABLE_AGENT_WRITES=1 LAEP_ENABLE_AGENT_BUILDS=1 LAEP_ENABLE_LOCAL_VERIFICATION=1 LAEP_LIT_TARGET=check-llvm
export NO_PROXY=127.0.0.1,localhost no_proxy=127.0.0.1,localhost
mkdir -p "$DSH_HOME/profiles/web/node_modules" "$LAEP_LLVM_CHECKOUT/llvm/test"
ln -s "$repo" "$DSH_HOME/profiles/web/node_modules/dsh-llvm-issue-workflow"
ln -s "$repo" "$root/project"
cp "$fixture/"*.mjs "$root"
cat > "$LAEP_LLVM_CHECKOUT/llvm/CMakeLists.txt" <<'CMAKE'
cmake_minimum_required(VERSION 3.20)
project(LaepFixture NONE)
add_custom_target(check-llvm COMMAND "${CMAKE_COMMAND}" -E echo "LAEP DSH synthetic fixture")
CMAKE
printf 'baseline\n' > "$LAEP_LLVM_CHECKOUT/llvm/test/fperm.txt"
git -C "$LAEP_LLVM_CHECKOUT" init -q
git -C "$LAEP_LLVM_CHECKOUT" add .
git -C "$LAEP_LLVM_CHECKOUT" -c user.name=Fixture -c user.email=fixture@localhost commit -qm fixture
git -C "$LAEP_LLVM_CHECKOUT" worktree add -qb ai/fixture "$root/worktree" HEAD
cat > "$DSH_HOME/profiles/web/package.json" <<'JSON'
{"name":"laep-acceptance","private":true,"dsh":{"profile":{"bundles":["@deepseek-ai/dsh-base","@deepseek-ai/dsh-web-app","dsh-llvm-issue-workflow"]}}}
JSON
cat > "$DSH_HOME/profiles/web/cordis.patch.yml" <<YAML
- insert:
    - id: laep-role-acceptance
      name: $root/acceptance.mjs
YAML

wait_for() {
    local pid="$1" file="$2"
    for ((i=0; i<240; i++)); do
        if [ -s "$file" ]; then return; fi
        kill -0 "$pid" 2>/dev/null || break
        sleep 0.25
    done
    echo "Could not start fixture process. Rerun with LAEP_KEEP_DSH_FIXTURE=1 for logs." >&2
    return 1
}
node "$root/model.mjs" > "$root/model-stderr.log" 2>&1 &
model_pid=$!
wait_for "$model_pid" "$root/model.port"
export DEEPSEEK_BASE_URL="http://127.0.0.1:$(cat "$root/model.port")"
# Resolve the pinned npm CLI, then run DSH directly so this script owns its PID.
# loong64 主机上 npx 缓存的 dsh@0.2.2-rc.5 需要的 node-addon-require-builtin@0.1.10
# 上游未发布 loong64 预编译（支持矩阵不含 loong64），宿主无法启动；
# 环境修复：用 2026-11-11 本地编译的 loong64 napi 二进制补齐 npx 缓存（0.1.9→0.1.10 包差异仅 package.json，JS 契约不变）。
cli="$(cd "$repo" && npx --yes --package @deepseek-ai/dsh@0.2.2-rc.5 -c 'command -v dsh')"
(cd "$repo" && exec "$cli" web --no-open --port 0) > "$root/host.log" 2>&1 &
host_pid=$!
for ((i=0; i<240; i++)); do
    port="$(sed -nE 's|^dsh web: http://127.0.0.1:([0-9]+).*|\1|p' "$root/host.log" | head -1)"
    if [ -n "$port" ]; then break; fi
    kill -0 "$host_pid" 2>/dev/null || break
    sleep 0.25
done
if [ -z "$port" ]; then
    echo "DSH Web did not publish a listening address. Rerun with LAEP_KEEP_DSH_FIXTURE=1 for logs." >&2
    exit 1
fi
curl -fsS --max-time 90 -X POST "http://127.0.0.1:$port/laep-role-acceptance" -o "$root/report.json"
node "$root/check.mjs"
