"use client"

import { useRouter } from "next/navigation"

import { formatThaiDateTime } from "@/lib/dates"
import { Badge } from "@/components/reui/badge"
import { Card, CardContent } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { EmptyRow, Table, Td, Th } from "@/components/app/data-table"
import { NativeSelect } from "@/components/app/native-select"
import { PageTitle } from "@/components/app/page-title"

type Json = Record<string, unknown> | null

export type AuditRow = {
  id: number
  table_name: string
  record_id: string
  action: "insert" | "update" | "delete"
  old_value: Json
  new_value: Json
  changed_by: string | null
  changed_at: string
}

const TABLES = [
  "timesheet_entries",
  "profiles",
  "projects",
  "project_members",
  "project_tasks",
  "project_repos",
  "git_identities",
  "holidays",
  "roles",
]
const IGNORE = new Set(["updated_at", "created_at"])
const ACTION_BADGE = { insert: "success-light", update: "info-light", delete: "destructive-light" } as const

function fmt(v: unknown) {
  if (v === null || v === undefined || v === "") return "–"
  return typeof v === "object" ? JSON.stringify(v) : String(v)
}

function changes(row: AuditRow, label: (k: string, v: unknown) => string) {
  const o = row.old_value ?? {}
  const n = row.new_value ?? {}
  const keys = [...new Set([...Object.keys(o), ...Object.keys(n)])].filter((k) => !IGNORE.has(k) && k !== "id")
  if (row.action === "update") {
    return keys
      .filter((k) => JSON.stringify(o[k]) !== JSON.stringify(n[k]))
      .map((k) => `${k}: ${label(k, o[k])} → ${label(k, n[k])}`)
  }
  const v = row.action === "insert" ? n : o
  return keys.filter((k) => v[k] !== null && v[k] !== "").map((k) => `${k}: ${label(k, v[k])}`)
}

export function AuditView({
  rows,
  error,
  people,
  projectCodes,
  filters,
  limit,
}: {
  rows: AuditRow[]
  error: string | null
  people: { id: string; full_name: string }[]
  projectCodes: Record<string, string>
  filters: { user: string; date: string; table: string }
  limit: number
}) {
  const router = useRouter()
  const names = Object.fromEntries(people.map((p) => [p.id, p.full_name]))
  const label = (k: string, v: unknown) => {
    if (k === "profile_id" || k === "changed_by") return names[String(v)] ?? fmt(v)
    if (k === "project_id") return projectCodes[String(v)] ?? fmt(v)
    return fmt(v)
  }
  const go = (patch: Partial<typeof filters>) => {
    const next = { ...filters, ...patch }
    const qs = new URLSearchParams(Object.entries(next).filter(([, v]) => v))
    router.push(`/users/audit${qs.size ? `?${qs}` : ""}`)
  }

  return (
    <div className="flex flex-col gap-4">
      <PageTitle title="Audit Log" description="ประวัติการแก้ไข timesheet และ master data ทุกครั้ง (ค่าเดิม → ค่าใหม่, ใครแก้, เมื่อไร)" />
      <div className="flex flex-wrap gap-2">
        <div className="w-56">
          <NativeSelect aria-label="ผู้ใช้" value={filters.user} onChange={(e) => go({ user: e.target.value })}>
            <option value="">ทุกคน</option>
            {people.map((p) => (
              <option key={p.id} value={p.id}>
                {p.full_name}
              </option>
            ))}
          </NativeSelect>
        </div>
        <Input type="date" aria-label="วันที่ทำงาน" className="w-40" value={filters.date} onChange={(e) => go({ date: e.target.value })} />
        <div className="w-48">
          <NativeSelect aria-label="ตาราง" value={filters.table} onChange={(e) => go({ table: e.target.value })}>
            <option value="">ทุกตาราง</option>
            {TABLES.map((t) => (
              <option key={t}>{t}</option>
            ))}
          </NativeSelect>
        </div>
      </div>
      {error ? <p className="text-sm text-destructive">{error}</p> : null}
      <Card className="py-0">
        <CardContent className="px-0">
          <Table>
            <thead>
              <tr>
                <Th>เวลา</Th>
                <Th>โดย</Th>
                <Th>ตาราง</Th>
                <Th>การกระทำ</Th>
                <Th>รายละเอียด</Th>
              </tr>
            </thead>
            <tbody>
              {rows.length === 0 ? (
                <EmptyRow colSpan={5}>ไม่มีรายการ</EmptyRow>
              ) : (
                rows.map((r) => (
                  <tr key={r.id} className="align-top">
                    <Td className="whitespace-nowrap tabular-nums text-muted-foreground">{formatThaiDateTime(r.changed_at, { seconds: true })}</Td>
                    <Td className="whitespace-nowrap">{r.changed_by ? (names[r.changed_by] ?? "?") : <span className="text-muted-foreground">ระบบ</span>}</Td>
                    <Td className="whitespace-nowrap text-muted-foreground">{r.table_name}</Td>
                    <Td>
                      <Badge variant={ACTION_BADGE[r.action]}>{r.action}</Badge>
                    </Td>
                    <Td>
                      <ul className="flex flex-col gap-0.5 text-xs">
                        {changes(r, label).map((c, i) => (
                          <li key={i} className="break-all">
                            {c}
                          </li>
                        ))}
                      </ul>
                    </Td>
                  </tr>
                ))
              )}
            </tbody>
          </Table>
        </CardContent>
      </Card>
      {rows.length === limit ? <p className="text-xs text-muted-foreground">แสดง {limit} รายการล่าสุด — ใช้ตัวกรองเพื่อดูเพิ่ม</p> : null}
    </div>
  )
}
