#!/usr/bin/env bash
# Pull applied migrations + generated TS types from the remote Supabase project.
# Needs SUPABASE_ACCESS_TOKEN (personal access token) in the environment.
set -euo pipefail
REF="${SUPABASE_PROJECT_REF:-uoqkghibjmcpwvbcsewx}"
: "${SUPABASE_ACCESS_TOKEN:?set SUPABASE_ACCESS_TOKEN}"
API="https://api.supabase.com/v1/projects/$REF"
H="Authorization: Bearer $SUPABASE_ACCESS_TOKEN"
cd "$(dirname "$0")/.."

curl -sf -X POST -H "$H" -H "Content-Type: application/json" \
  -d '{"query":"select version,name,statements from supabase_migrations.schema_migrations order by version"}' \
  "$API/database/query" | python3 -c '
import sys, json, os
for m in json.load(sys.stdin):
    p = "supabase/migrations/%s_%s.sql" % (m["version"], m["name"])
    if not os.path.exists(p):
        open(p, "w").write(";\n".join(m["statements"]).rstrip(";") + ";\n")
        print("wrote", p)
'
curl -sf -H "$H" "$API/types/typescript" | python3 -c '
import sys, json
open("lib/supabase/database.types.ts", "w").write(json.load(sys.stdin)["types"])
print("wrote lib/supabase/database.types.ts")
'
