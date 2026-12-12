#!/usr/bin/env bash
# Copies /shared (source of truth) into the apps. `--check` only verifies they match (used by CI).
set -euo pipefail
cd "$(dirname "$0")/.."
targets=(mobile/src/shared desktop/src/shared)
files=(adjust.js adjust.d.ts presets.js presets.d.ts geometry.js geometry.d.ts export.js export.d.ts)
status=0
for t in "${targets[@]}"; do
  mkdir -p "$t"
  for f in "${files[@]}"; do
    if [ "${1:-}" = "--check" ]; then
      cmp -s "shared/$f" "$t/$f" || { echo "::error::$t/$f is out of sync with shared/$f — run scripts/sync-shared.sh"; status=1; }
    else
      cp "shared/$f" "$t/$f"
    fi
  done
done
exit $status
