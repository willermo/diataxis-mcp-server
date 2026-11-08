#!/usr/bin/env bash
# scripts/full-check.sh — the full check of diataxis-mcp-server (AGENTS.md, "Tests and checks").
#
# Usage, from the root of a clean checkout whose dependencies are installed (npm ci):
#   scripts/full-check.sh
#
# The authoritative command. Run it directly, never through npm: npm exports npm_config_*
# variables to its scripts, and this script refuses them. Steps, in this order, all of them
# every time:
#   build      npm run build (clean, tsc -p tsconfig.json, verify:bin)
#   typecheck  tsc -p tsconfig.test.json: src/, test/ and vitest.config.ts, no emit
#   vitest     the whole suite of vitest.config.ts, no filter, .only refused, JUnit report;
#              green only when vitest exits 0 and scripts/full-check-junit.mjs reads the report
#              and finds at least one executed test and no failures or errors
#   pack       npm pack --dry-run --json; green only when scripts/full-check-pack.mjs finds
#              the files that must ship and nothing outside package.json "files"
#
# STOP before any step (exit 2): arguments; inherited VITEST_* variables, a non-empty
# NODE_OPTIONS or NODE_PATH, npm_config_* variables (any case) or git variables that point
# away from this checkout; a missing tool or node_modules; not at the root of the checkout;
# a tree that is not clean; an evidence folder that git does not ignore. Variable names are
# printed, never their values. No network and no installation.
#
# Output: one line per step, then FULL_CHECK_PASS <commit> or FULL_CHECK_FAIL <reasons> as
# the last line. Read the verdict there, not from the exit code alone. Step logs, the JUnit
# report and the pack report go to temp/full-check/<short-hash>-<UTC time>/ (ignored by git).
# Exit codes: 0 green, 1 red, 2 refused to start.
set -euo pipefail

verdict_printed=no
on_exit() {
  local rc=$?
  if [ "$verdict_printed" = no ]; then
    echo "FULL_CHECK_FAIL aborted (exit $rc)"
    [ "$rc" -ne 0 ] || exit 1
  fi
}
trap on_exit EXIT
stop() {
  echo "STOP $*"
  echo "FULL_CHECK_FAIL stop"
  verdict_printed=yes
  exit 2
}

# --- arguments and inherited settings, before any tool runs -----------------------------------
[ "$#" -eq 0 ] || stop "usage: scripts/full-check.sh (no arguments)"
for name in $(compgen -e); do
  case $name in
    # vitest reads VITEST_* (VITEST_MAX_WORKERS, VITEST_MODE, VITEST_MODULE_DIRECTORIES, ...).
    VITEST_*) stop "inherited $name changes the vitest run" ;;
    # NODE_OPTIONS reaches every node process, the tools included (--require, --import,
    # --conditions); NODE_PATH lets a module missing from node_modules resolve elsewhere.
    NODE_OPTIONS | NODE_PATH) [ -z "${!name}" ] || stop "inherited non-empty $name changes every node process" ;;
    # npm reads npm_config_* in any case (script-shell, ignore-scripts, userconfig, ...); npm also
    # exports them to its scripts, so they mean the check was started through npm.
    [Nn][Pp][Mm]_[Cc][Oo][Nn][Ff][Ii][Gg]_*) stop "inherited $name changes how npm runs the build and the pack" ;;
    # The commit and tree checks must read this checkout and no other.
    GIT_DIR | GIT_WORK_TREE | GIT_INDEX_FILE | GIT_COMMON_DIR) stop "inherited $name points git away from this checkout" ;;
  esac
done
for tool in git node npm; do
  command -v "$tool" > /dev/null || stop "$tool not found"
done

# --- the checkout ----------------------------------------------------------------------------
top=$(git rev-parse --show-toplevel 2> /dev/null) || stop "not inside a git checkout"
[ "$(pwd -P)" = "$top" ] || stop "not at the root of the checkout ($top)"
# --untracked-files on every status: status.showUntrackedFiles=no would hide untracked files.
tree=$(git status --porcelain --untracked-files=normal) || stop "git status failed"
[ -z "$tree" ] || stop "tree not clean"
for bin in tsc vitest; do
  [ -x "node_modules/.bin/$bin" ] || stop "node_modules/.bin/$bin is missing: run npm ci first (the full check installs nothing)"
done
head=$(git rev-parse HEAD)
short=$(git rev-parse --short HEAD)
ev=temp/full-check/$short-$(date -u +%Y%m%dT%H%M%SZ)
git check-ignore -q "$ev/junit.xml" || stop "$ev is not ignored by git: the evidence would dirty the tree"
mkdir -p temp/full-check && mkdir "$ev" || stop "cannot create $ev"

# npm must not ask the registry for a newer npm.
export npm_config_update_notifier=false

echo "full check of $head"
echo "evidence: $ev"
echo "node $(node --version), npm $(npm --version), tsc $(node -p 'require("./node_modules/typescript/package.json").version'), vitest $(node -p 'require("./node_modules/vitest/package.json").version')"

# --- steps -----------------------------------------------------------------------------------
failed=
t0=$SECONDS
red() { failed="$failed $1"; echo "  red: $1"; }
step() { # step <name> <command...>: log in $ev/<name>.log, one line in the output
  local name=$1 rc=0 start=$SECONDS
  shift
  "$@" < /dev/null > "$ev/$name.log" 2>&1 || rc=$?
  echo "step $name: exit $rc ($((SECONDS - start))s)"
  if [ "$rc" -ne 0 ]; then
    tail -n 30 "$ev/$name.log" | sed 's/^/  | /'
    red "$name"
  fi
}

step build npm run build

step typecheck node_modules/.bin/tsc -p tsconfig.test.json

step vitest node_modules/.bin/vitest run --config vitest.config.ts --no-cache --allowOnly=false \
  --reporter=default --reporter=junit --outputFile.junit="$ev/junit.xml"
if verdict=$(node scripts/full-check-junit.mjs "$ev/junit.xml" 2>&1); then
  echo "  $verdict"
else
  echo "$verdict" | sed 's/^/  /'
  red vitest-junit
fi

start=$SECONDS
rc=0
npm pack --dry-run --json < /dev/null > "$ev/pack.json" 2> "$ev/pack.log" || rc=$?
echo "step pack: exit $rc ($((SECONDS - start))s)"
[ "$rc" -eq 0 ] || { tail -n 30 "$ev/pack.log" | sed 's/^/  | /'; red pack; }
if verdict=$(node scripts/full-check-pack.mjs "$ev/pack.json" 2>&1); then
  echo "  package: $verdict"
else
  echo "$verdict" | sed 's/^/  /'
  red pack-content
fi

# --- end -------------------------------------------------------------------------------------
[ "$(git rev-parse HEAD)" = "$head" ] || red "HEAD changed"
tree=$(git status --porcelain --untracked-files=normal) || tree="git status failed"
[ -z "$tree" ] || red "tree changed"
echo "total $((SECONDS - t0))s"
verdict_printed=yes
if [ -z "$failed" ]; then
  echo "FULL_CHECK_PASS $head"
else
  echo "FULL_CHECK_FAIL$failed"
  exit 1
fi
