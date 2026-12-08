import "server-only"

import type { Json } from "@/lib/supabase/database.types"
import { createAdminClient } from "@/lib/supabase/admin"

// App-side audit log (the DB has no triggers by rule). Timesheet entries are
// audited inside save_timesheet_day(); master data is audited here, right
// after a successful write. Failures are logged, never block the user's save.

export type AuditInput = {
  table: string
  recordId: string
  action: "insert" | "update" | "delete"
  oldValue?: unknown
  newValue?: unknown
}

const IGNORED = new Set(["updated_at"])

function changed(a: unknown, b: unknown) {
  if (!a || !b || typeof a !== "object" || typeof b !== "object") return true
  const strip = (o: object) =>
    JSON.stringify(Object.fromEntries(Object.entries(o).filter(([k]) => !IGNORED.has(k)).sort()))
  return strip(a) !== strip(b)
}

export async function writeAudit(changedBy: string | null, items: AuditInput[]) {
  const rows = items
    .filter((i) => i.action !== "update" || changed(i.oldValue, i.newValue))
    .map((i) => ({
      table_name: i.table,
      record_id: i.recordId,
      action: i.action,
      old_value: (i.oldValue ?? null) as Json,
      new_value: (i.newValue ?? null) as Json,
      changed_by: changedBy,
    }))
  if (!rows.length) return
  try {
    for (let i = 0; i < rows.length; i += 500) {
      const { error } = await createAdminClient().from("audit_log").insert(rows.slice(i, i + 500))
      if (error) console.error("audit write failed", error.message)
    }
  } catch (e) {
    console.error("audit write failed", e)
  }
}

export const nowIso = () => new Date().toISOString()
