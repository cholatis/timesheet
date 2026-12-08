#!/usr/bin/env bash
# Run the RLS/permission SQL suites in supabase/tests against the remote project.
# Each suite runs in a transaction and rolls back. Needs SUPABASE_ACCESS_TOKEN.
set -euo pipefail
REF="${SUPABASE_PROJECT_REF:-uoqkghibjmcpwvbcsewx}"
: "${SUPABASE_ACCESS_TOKEN:?set SUPABASE_ACCESS_TOKEN}"
cd "$(dirname "$0")/.."
fail=0
for f in supabase/tests/*.sql; do
  out=$(python3 -c 'import json,sys;print(json.dumps({"query":open(sys.argv[1]).read()}))' "$f" |
    curl -sf -X POST -H "Authorization: Bearer $SUPABASE_ACCESS_TOKEN" -H "Content-Type: application/json" \
      --data @- "https://api.supabase.com/v1/projects/$REF/database/query")
  echo "$out" | python3 -c '
import sys, json
name = sys.argv[1]
rows = [r for r in json.load(sys.stdin) if "result" in r]
bad = [r for r in rows if r["result"] != "PASS"]
print(f"{name}: {len(rows) - len(bad)}/{len(rows)} PASS")
for r in bad: print("  FAIL", r["t"], "got", r["v"], "expected", r["expect"])
sys.exit(1 if bad or not rows else 0)
' "$(basename "$f")" || fail=1
done
exit $fail
