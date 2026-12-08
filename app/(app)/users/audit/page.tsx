import type { Metadata } from "next"

import { requireRole } from "@/lib/auth/guard"
import { isIsoDate } from "@/lib/dates"
import { createClient } from "@/lib/supabase/server"
import { AuditView, type AuditRow } from "@/features/audit/audit-view"

export const metadata: Metadata = { title: "Audit Log" }

const PAGE = 200

export default async function AuditPage({
  searchParams,
}: {
  searchParams: Promise<{ user?: string; date?: string; table?: string }>
}) {
  await requireRole("admin")
  const { user, date, table } = await searchParams
  const supabase = await createClient()

  let q = supabase
    .from("audit_log")
    .select("id, table_name, record_id, action, old_value, new_value, changed_by, changed_at")
    .order("changed_at", { ascending: false })
    .limit(PAGE)
  if (table) q = q.eq("table_name", table)
  // "per user": timesheet rows owned by that person, or changes made by them
  if (user && /^[0-9a-f-]{36}$/i.test(user)) {
    q = q.or(`changed_by.eq.${user},new_value->>profile_id.eq.${user},old_value->>profile_id.eq.${user}`)
  }
  if (isIsoDate(date)) {
    q = q.or(`new_value->>work_date.eq.${date},old_value->>work_date.eq.${date}`)
  }

  const [{ data: rows, error }, { data: people }, { data: projects }] = await Promise.all([
    q,
    supabase.from("profiles").select("id, full_name").order("full_name"),
    supabase.from("projects").select("id, code"),
  ])

  return (
    <AuditView
      rows={(rows ?? []) as AuditRow[]}
      error={error?.message ?? null}
      people={people ?? []}
      projectCodes={Object.fromEntries((projects ?? []).map((p) => [p.id, p.code]))}
      filters={{ user: user ?? "", date: date ?? "", table: table ?? "" }}
      limit={PAGE}
    />
  )
}
