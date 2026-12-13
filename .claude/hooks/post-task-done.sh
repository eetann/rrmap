#!/usr/bin/env bash
# タスクをdoneにしたら、Web UIのビルド成果物(dist)を最新のソースに追いつかせる
set -uo pipefail

command -v jq >/dev/null 2>&1 || exit 0

cmd=$(jq -r '.tool_input.command // empty')
[ -z "$cmd" ] && exit 0

# `rrmap edit ... --status done` / `bun run rrmap edit ... --status=done` などを拾う
printf '%s' "$cmd" | grep -Eq 'rrmap[[:space:]]+edit[[:space:]]' || exit 0
printf '%s' "$cmd" | grep -Eq -- '--status([[:space:]]+|=)done([[:space:]]|$|[;&|)])' || exit 0

cd "$CLAUDE_PROJECT_DIR" || exit 0
if ! out=$(bun run build 2>&1); then
	echo "タスクをdoneにしたあとの bun run build に失敗した:" >&2
	echo "$out" | tail -30 >&2
	exit 2
fi

echo '{"systemMessage": "タスクがdoneになったので bun run build を実行した"}'
exit 0
