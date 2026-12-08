import "server-only"

import type { SessionProfile } from "@/lib/auth/session"
import { todayBangkok } from "@/lib/dates"
import {
  periodDates,
  type RCommitDay,
  type REntry,
  type RMember,
  type RPerson,
  type RProject,
  type RTask,
} from "@/lib/reports/aggregate"
import { createClient } from "@/lib/supabase/server"

export type ReportTab = "summary" | "allocation" | "project" | "commits"

export type ReportFilters = {
  tab: ReportTab
  months: string[]
  fromDay: number
  toDay: number
  teams: string[]
  projectId: string | null
  personId: string | null
  unit: "pct" | "hours"
}

const TABS: ReportTab[] = ["summary", "allocation", "project", "commits"]

export function parseFilters(sp: Record<string, string | undefined>): ReportFilters {
  const month = todayBangkok().slice(0, 7)
  const months = (sp.months ?? month).split(",").filter((m) => /^\d{4}-(0[1-9]|1[0-2])$/.test(m))
  const day = (v: string | undefined, d: number) => {
    const n = Number(v)
    return Number.isInteger(n) && n >= 1 && n <= 31 ? n : d
  }
  const fromDay = day(sp.from, 1)
  const uuid = (v?: string) => (v && /^[0-9a-f-]{36}$/i.test(v) ? v : null)
  return {
    tab: TABS.includes(sp.tab as ReportTab) ? (sp.tab as ReportTab) : "summary",
    months: months.length ? months.slice(0, 12) : [month],
    fromDay,
    toDay: Math.max(fromDay, day(sp.to, 31)),
    teams: (sp.teams ?? "").split(",").filter(Boolean),
    projectId: uuid(sp.project),
    personId: uuid(sp.person),
    unit: sp.unit === "hours" ? "hours" : "pct",
  }
}

/** Page through a PostgREST query (default cap is 1,000 rows). */
async function all<T>(page: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: unknown }>) {
  const out: T[] = []
  for (let from = 0; ; from += 1000) {
    const { data, error } = await page(from, from + 999)
    if (error) throw error
    out.push(...(data ?? []))
    if (!data || data.length < 1000) return out
  }
}

export async function loadReportData(me: SessionProfile, f: ReportFilters) {
  const supabase = await createClient()
  const dates = periodDates(f.months, f.fromDay, f.toDay)
  const from = dates[0]
  const to = dates[dates.length - 1]
  const isAdmin = me.role === "admin"

  const [profiles, projects, members, holidays] = await Promise.all([
    all((a, b) =>
      supabase
        .from("profiles")
        .select("id, emp_code, full_name, nickname, team, role, active, created_at")
        .order("full_name")
        .range(a, b)
    ),
    supabase.from("projects").select("id, code, name, color").order("code"),
    all((a, b) =>
      supabase.from("project_members").select("project_id, profile_id, is_pm, allocation_pct, start_date, end_date").range(a, b)
    ),
    supabase.from("holidays").select("date").gte("date", from).lte("date", to),
  ])

  // Who may appear: admin → everyone; PM → people in projects they manage + self; others → self.
  const pmProjects = new Set(members.filter((m) => m.is_pm && m.profile_id === me.id).map((m) => m.project_id))
  const visible = new Set<string>([me.id])
  if (!isAdmin) for (const m of members) if (pmProjects.has(m.project_id)) visible.add(m.profile_id)

  const allPeople: RPerson[] = profiles
    .filter((p) => (isAdmin ? p.active || p.id === me.id : visible.has(p.id)))
    .map((p) => ({
      id: p.id,
      empCode: p.emp_code,
      fullName: p.full_name,
      nickname: p.nickname,
      team: p.team,
      role: p.role,
      since: todayBangkok(new Date(p.created_at)),
    }))
  const teams = [...new Set(allPeople.map((p) => p.team).filter(Boolean))].sort() as string[]
  const people = f.teams.length ? allPeople.filter((p) => p.team && f.teams.includes(p.team)) : allPeople
  const ids = people.map((p) => p.id)

  const [entriesRaw, commitsRaw, tasksRes] = await Promise.all([
    ids.length
      ? all((a, b) =>
          supabase
            .from("timesheet_entries")
            .select("profile_id, work_date, entry_type, project_id, task_id, hours")
            .gte("work_date", from)
            .lte("work_date", to)
            .in("profile_id", ids)
            .range(a, b)
        )
      : Promise.resolve([]),
    f.tab === "commits" && ids.length
      ? all((a, b) => {
          let q = supabase
            .from("git_events")
            .select("profile_id, work_date, project_id, url")
            .gte("work_date", from)
            .lte("work_date", to)
            .in("profile_id", ids)
          if (f.projectId) q = q.eq("project_id", f.projectId)
          return q.range(a, b)
        })
      : Promise.resolve([]),
    f.projectId
      ? supabase
          .from("project_tasks")
          .select("id, project_id, task_code, title, group_code, group_name, start_date, end_date")
          .eq("project_id", f.projectId)
          .eq("archived", false)
          .order("sort_order")
      : Promise.resolve({ data: [] }),
  ])

  // PMs only see entries of their projects through RLS; a project filter narrows work rows further.
  const entries: REntry[] = entriesRaw
    .filter((e) => e.entry_type === "leave" || !f.projectId || e.project_id === f.projectId)
    .map((e) => ({
      profileId: e.profile_id,
      workDate: e.work_date,
      entryType: e.entry_type as "work" | "leave",
      projectId: e.project_id,
      taskId: e.task_id,
      hours: Number(e.hours),
    }))

  const commitMap = new Map<string, RCommitDay>()
  for (const c of commitsRaw) {
    if (!c.profile_id || !c.work_date) continue
    const key = `${c.profile_id}|${c.work_date}|${c.project_id}`
    const agg = commitMap.get(key) ?? { profileId: c.profile_id, workDate: c.work_date, projectId: c.project_id, count: 0, urls: [] }
    agg.count++
    if (c.url && agg.urls.length < 5) agg.urls.push(c.url)
    commitMap.set(key, agg)
  }

  const projectList: RProject[] = projects.data ?? []
  const tasks: RTask[] = (tasksRes.data ?? []).map((t) => ({
    id: t.id,
    projectId: t.project_id,
    code: t.task_code,
    title: t.title,
    groupCode: t.group_code,
    groupName: t.group_name,
    startDate: t.start_date,
    endDate: t.end_date,
  }))
  const memberRows: RMember[] = members.map((m) => ({
    projectId: m.project_id,
    profileId: m.profile_id,
    allocationPct: Number(m.allocation_pct),
    startDate: m.start_date,
    endDate: m.end_date,
  }))

  return {
    period: { dates, today: todayBangkok(), holidays: new Set((holidays.data ?? []).map((h) => h.date)) },
    people,
    teams,
    projects: projectList,
    // PMs pick among projects they manage; admins among all
    projectOptions: isAdmin ? projectList : projectList.filter((p) => pmProjects.has(p.id) || entries.some((e) => e.projectId === p.id)),
    entries,
    members: memberRows,
    tasks,
    commits: [...commitMap.values()],
  }
}
