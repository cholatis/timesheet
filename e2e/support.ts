import { randomBytes } from "node:crypto"
import { readFileSync } from "node:fs"

import { addDays, pendingDays, todayBangkok } from "../lib/dates"

const env: Record<string, string> = Object.fromEntries(
  readFileSync(".env.local", "utf8")
    .split("\n")
    .filter((l) => l.includes("=") && !l.trim().startsWith("#"))
    .map((l) => [l.slice(0, l.indexOf("=")), l.slice(l.indexOf("=") + 1).replace(/^"|"$/g, "")])
)

// Plain fetch helpers (Playwright's loader can't import supabase-js under Node 24).
const URL_ = env.NEXT_PUBLIC_SUPABASE_URL
const KEY = env.SUPABASE_SECRET_KEY
const H = { apikey: KEY, Authorization: `Bearer ${KEY}`, "Content-Type": "application/json" }

async function call<T>(method: string, path: string, body?: unknown, prefer = "return=representation"): Promise<T> {
  const res = await fetch(`${URL_}${path}`, { method, headers: { ...H, Prefer: prefer }, body: body ? JSON.stringify(body) : undefined })
  const text = await res.text()
  if (!res.ok) throw new Error(`${method} ${path} → ${res.status} ${text}`)
  return (text ? JSON.parse(text) : null) as T
}

/** PostgREST: select rows with simple eq filters. */
export async function select<T = Record<string, unknown>>(table: string, cols: string, eq: Record<string, string>, order?: string) {
  const qs = new URLSearchParams({ select: cols })
  for (const [k, v] of Object.entries(eq)) qs.set(k, `eq.${v}`)
  if (order) qs.set("order", order)
  return call<T[]>("GET", `/rest/v1/${table}?${qs}`)
}
async function insert<T = { id: string }>(table: string, row: unknown) {
  return (await call<T[]>("POST", `/rest/v1/${table}`, row))[0]
}
async function del(table: string, col: string, value: string) {
  await call("DELETE", `/rest/v1/${table}?${col}=eq.${value}`, undefined, "return=minimal")
}

export type TestUser = {
  email: string
  password: string
  profileId: string
  authId: string
  projectId: string
  taskId: string
  pending: string[]
}

/** A PG member of a fresh project, created 7 days ago, with a plan task covering this month. */
export async function createTestUser(tag: string): Promise<TestUser> {
  const suffix = `${tag}-${randomBytes(3).toString("hex")}`
  const email = `e2e-${suffix}@timesheet.test`
  const password = `E2e${randomBytes(6).toString("hex")}9`
  const today = todayBangkok()

  const auth = await call<{ id: string }>("POST", "/auth/v1/admin/users", { email, password, email_confirm: true })
  const created = new Date(Date.now() - 7 * 864e5).toISOString()
  const profile = await insert("profiles", {
    email, full_name: `E2E ${tag}`, role: "pg", auth_user_id: auth.id, created_at: created, notify_email: false,
  })
  const project = await insert("projects", { code: `E2E-${suffix}`.toUpperCase(), name: `E2E ${tag}`, color: "#0ea5e9" })
  await insert("project_members", { project_id: project.id, profile_id: profile.id, allocation_pct: 100 })
  const task = await insert("project_tasks", {
      project_id: project.id,
      task_code: "1.1",
      title: "E2E task",
      group_code: "1",
      group_name: "E2E",
      start_date: addDays(today, -30),
      end_date: addDays(today, 30),
    })

  const holidays = await call<{ date: string }[]>("GET", "/rest/v1/holidays?select=date")
  const pending = pendingDays({
    today,
    since: todayBangkok(new Date(created)),
    holidays: new Set((holidays ?? []).map((h) => h.date)),
    recorded: new Set(),
    lookback: 10,
  })
  return { email, password, profileId: profile.id, authId: auth.id, projectId: project.id, taskId: task.id, pending }
}

export async function deleteTestUser(u: TestUser) {
  await del("timesheet_entries", "profile_id", u.profileId)
  await del("audit_log", "changed_by", u.profileId)
  await del("projects", "id", u.projectId)
  await del("profiles", "id", u.profileId)
  await call("DELETE", `/auth/v1/admin/users/${u.authId}`, undefined, "return=minimal")
}
