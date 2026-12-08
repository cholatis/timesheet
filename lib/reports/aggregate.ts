// Report calculations. Pure: the page loads rows (already limited by RLS) and
// these functions shape them. All dates are "YYYY-MM-DD" (Thai business day).

import { eachDay, isWeekendDate } from "@/lib/dates"

export const DAY_HOURS = 8
export const ALLOCATION_THRESHOLD = 20 // percentage points

export type RPerson = {
  id: string
  empCode: string | null
  fullName: string
  nickname: string | null
  team: string | null
  role: string
  /** first day the person is expected to fill in (profile creation, Thai date) */
  since: string
}
export type RProject = { id: string; code: string; name: string; color: string }
export type REntry = {
  profileId: string
  workDate: string
  entryType: "work" | "leave"
  projectId: string | null
  taskId: string | null
  hours: number
}
export type RMember = {
  projectId: string
  profileId: string
  allocationPct: number
  startDate: string | null
  endDate: string | null
}
export type RTask = {
  id: string
  projectId: string
  code: string
  title: string
  groupCode: string | null
  groupName: string | null
  startDate: string | null
  endDate: string | null
}
export type RCommitDay = {
  profileId: string
  workDate: string
  projectId: string
  count: number
  urls: string[]
}

export type Period = { dates: string[]; today: string; holidays: Set<string> }

// ── filters ────────────────────────────────────────────────────────────────

/** Selected months (YYYY-MM) × day-of-month range → sorted dates. */
export function periodDates(months: string[], fromDay: number, toDay: number): string[] {
  const out: string[] = []
  for (const m of [...new Set(months)].sort()) {
    const [y, mo] = m.split("-").map(Number)
    const last = new Date(Date.UTC(y, mo, 0)).getUTCDate()
    const a = Math.max(1, Math.min(fromDay, last))
    const b = Math.max(a, Math.min(toDay, last))
    out.push(...eachDay(`${m}-${String(a).padStart(2, "0")}`, `${m}-${String(b).padStart(2, "0")}`))
  }
  return out
}

const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0)
const round1 = (n: number) => Math.round(n * 10) / 10

// ── report 1: hours summary ────────────────────────────────────────────────

export type SummaryRow = {
  person: RPerson
  workHours: number
  leaveHours: number
  /** working days in period (≤ today, ≥ since) × 8 − leave */
  expectedHours: number
  missingDays: string[]
  warn: boolean
}

export function workingDaysFor(person: RPerson, p: Period): string[] {
  return p.dates.filter(
    (d) => d <= p.today && d >= person.since && !isWeekendDate(d) && !p.holidays.has(d)
  )
}

export function hoursSummary(people: RPerson[], entries: REntry[], p: Period): SummaryRow[] {
  const inPeriod = new Set(p.dates)
  return people.map((person) => {
    const mine = entries.filter((e) => e.profileId === person.id && inPeriod.has(e.workDate))
    const workHours = sum(mine.filter((e) => e.entryType === "work").map((e) => e.hours))
    const leaveHours = sum(mine.filter((e) => e.entryType === "leave").map((e) => e.hours))
    const working = workingDaysFor(person, p)
    const filled = new Set(mine.map((e) => e.workDate))
    const missingDays = working.filter((d) => !filled.has(d))
    const expectedHours = Math.max(0, working.length * DAY_HOURS - leaveHours)
    return {
      person,
      workHours: round1(workHours),
      leaveHours: round1(leaveHours),
      expectedHours: round1(expectedHours),
      missingDays,
      warn: workHours < expectedHours || missingDays.length > 0,
    }
  })
}

export type ProjectSlice = { project: RProject; hours: number; pct: number }

export function hoursByProject(entries: REntry[], projects: RProject[], p: Period): ProjectSlice[] {
  const inPeriod = new Set(p.dates)
  const work = entries.filter((e) => e.entryType === "work" && e.projectId && inPeriod.has(e.workDate))
  const total = sum(work.map((e) => e.hours))
  return projects
    .map((project) => {
      const hours = sum(work.filter((e) => e.projectId === project.id).map((e) => e.hours))
      return { project, hours: round1(hours), pct: total ? round1((hours / total) * 100) : 0 }
    })
    .filter((s) => s.hours > 0)
    .sort((a, b) => b.hours - a.hours)
}

export type DailyRow = { date: string; work: number; leave: number; byProject: Record<string, number>; status: "ok" | "short" | "missing" | "off" | "future" }

export function personDaily(person: RPerson, entries: REntry[], p: Period): DailyRow[] {
  return p.dates.map((date) => {
    const mine = entries.filter((e) => e.profileId === person.id && e.workDate === date)
    const work = sum(mine.filter((e) => e.entryType === "work").map((e) => e.hours))
    const leave = sum(mine.filter((e) => e.entryType === "leave").map((e) => e.hours))
    const byProject: Record<string, number> = {}
    for (const e of mine) if (e.projectId) byProject[e.projectId] = (byProject[e.projectId] ?? 0) + e.hours
    const off = isWeekendDate(date) || p.holidays.has(date) || date < person.since
    const status: DailyRow["status"] =
      date > p.today ? "future" : off ? "off" : work + leave === 0 ? "missing" : work + leave < DAY_HOURS ? "short" : "ok"
    return { date, work, leave, byProject, status }
  })
}

// ── report 2: allocation matrix ────────────────────────────────────────────

export type AllocationCell = {
  hours: number
  pct: number
  plannedPct: number | null
  flag: "over" | "under" | "not_member" | null
}
export type AllocationRow = { person: RPerson; total: number; cells: Record<string, AllocationCell> }

function memberActiveIn(m: RMember, dates: string[]) {
  return dates.some((d) => (!m.startDate || d >= m.startDate) && (!m.endDate || d <= m.endDate))
}

export function allocationMatrix(
  people: RPerson[],
  projects: RProject[],
  entries: REntry[],
  members: RMember[],
  p: Period,
  threshold = ALLOCATION_THRESHOLD
): AllocationRow[] {
  const inPeriod = new Set(p.dates)
  return people.map((person) => {
    const work = entries.filter(
      (e) => e.profileId === person.id && e.entryType === "work" && e.projectId && inPeriod.has(e.workDate)
    )
    const total = sum(work.map((e) => e.hours))
    const cells: Record<string, AllocationCell> = {}
    for (const project of projects) {
      const hours = sum(work.filter((e) => e.projectId === project.id).map((e) => e.hours))
      const m = members.find(
        (x) => x.profileId === person.id && x.projectId === project.id && memberActiveIn(x, p.dates)
      )
      if (!hours && !m) continue
      const pct = total ? round1((hours / total) * 100) : 0
      const planned = m ? Number(m.allocationPct) : null
      let flag: AllocationCell["flag"] = null
      if (hours > 0 && !m) flag = "not_member"
      else if (planned !== null && total > 0 && Math.abs(pct - planned) > threshold) flag = pct > planned ? "over" : "under"
      cells[project.id] = { hours: round1(hours), pct, plannedPct: planned, flag }
    }
    return { person, total: round1(total), cells }
  })
}

// ── report 3: project & task effort ────────────────────────────────────────

export type TaskEffort = {
  task: RTask
  hours: number
  people: number
  first: string | null
  last: string | null
  flags: ("before_start" | "after_end" | "no_hours")[]
}
export type ProjectEffort = {
  groups: { code: string | null; name: string; hours: number; tasks: TaskEffort[] }[]
  totalHours: number
  people: number
  unassignedHours: number
  first: string | null
  last: string | null
}

export function projectEffort(projectId: string, tasks: RTask[], entries: REntry[], p: Period): ProjectEffort {
  const inPeriod = new Set(p.dates)
  const rows = entries.filter((e) => e.entryType === "work" && e.projectId === projectId && inPeriod.has(e.workDate))
  const periodEnd = [...p.dates].filter((d) => d <= p.today).pop() ?? p.today
  const periodStart = p.dates[0] ?? p.today

  const effort = tasks
    .filter((t) => t.projectId === projectId)
    .map((task): TaskEffort => {
      const mine = rows.filter((e) => e.taskId === task.id)
      const dates = mine.map((e) => e.workDate).sort()
      const flags: TaskEffort["flags"] = []
      if (task.startDate && mine.some((e) => e.workDate < task.startDate!)) flags.push("before_start")
      if (task.endDate && mine.some((e) => e.workDate > task.endDate!)) flags.push("after_end")
      // planned to run during the (elapsed part of the) period, but nobody logged time
      const overlaps =
        (!task.startDate || task.startDate <= periodEnd) && (!task.endDate || task.endDate >= periodStart)
      if (!mine.length && overlaps && (task.startDate ?? periodStart) <= p.today) flags.push("no_hours")
      return {
        task,
        hours: round1(sum(mine.map((e) => e.hours))),
        people: new Set(mine.map((e) => e.profileId)).size,
        first: dates[0] ?? null,
        last: dates[dates.length - 1] ?? null,
        flags,
      }
    })

  const groups = new Map<string, ProjectEffort["groups"][number]>()
  for (const t of effort) {
    const key = t.task.groupCode ?? "-"
    if (!groups.has(key)) groups.set(key, { code: t.task.groupCode, name: t.task.groupName ?? "ไม่ระบุกลุ่ม", hours: 0, tasks: [] })
    const g = groups.get(key)!
    g.tasks.push(t)
    g.hours = round1(g.hours + t.hours)
  }
  const dates = rows.map((e) => e.workDate).sort()
  return {
    groups: [...groups.values()],
    totalHours: round1(sum(rows.map((e) => e.hours))),
    people: new Set(rows.map((e) => e.profileId)).size,
    unassignedHours: round1(sum(rows.filter((e) => !e.taskId).map((e) => e.hours))),
    first: dates[0] ?? null,
    last: dates[dates.length - 1] ?? null,
  }
}

// ── report 4: timesheet vs commits ─────────────────────────────────────────

export const COMMIT_CHECK_ROLES = ["pg", "sa"]

export type VsRow = {
  person: RPerson
  date: string
  projectId: string
  hours: number
  commits: number
  urls: string[]
  flag: "commit_no_hours" | "hours_no_commit" | null
}

export function timesheetVsCommits(
  people: RPerson[],
  entries: REntry[],
  commits: RCommitDay[],
  p: Period
): VsRow[] {
  const inPeriod = new Set(p.dates)
  const out: VsRow[] = []
  for (const person of people) {
    const keys = new Set<string>()
    for (const e of entries)
      if (e.profileId === person.id && e.entryType === "work" && e.projectId && inPeriod.has(e.workDate))
        keys.add(`${e.workDate}|${e.projectId}`)
    for (const c of commits) if (c.profileId === person.id && inPeriod.has(c.workDate)) keys.add(`${c.workDate}|${c.projectId}`)

    for (const key of keys) {
      const [date, projectId] = key.split("|")
      const hours = sum(
        entries
          .filter((e) => e.profileId === person.id && e.workDate === date && e.projectId === projectId)
          .map((e) => e.hours)
      )
      const c = commits.filter((x) => x.profileId === person.id && x.workDate === date && x.projectId === projectId)
      const count = sum(c.map((x) => x.count))
      let flag: VsRow["flag"] = null
      if (count > 0 && hours === 0) flag = "commit_no_hours"
      else if (hours > 0 && count === 0 && COMMIT_CHECK_ROLES.includes(person.role)) flag = "hours_no_commit"
      out.push({ person, date, projectId, hours: round1(hours), commits: count, urls: c.flatMap((x) => x.urls).slice(0, 5), flag })
    }
  }
  return out.sort((a, b) => a.person.fullName.localeCompare(b.person.fullName) || a.date.localeCompare(b.date))
}

// ── export ─────────────────────────────────────────────────────────────────

/** CSV with BOM so Excel opens Thai text correctly. */
export function toCsv(header: string[], rows: (string | number | null | undefined)[][]): string {
  const cell = (v: string | number | null | undefined) => {
    const s = v === null || v === undefined ? "" : String(v)
    return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
  }
  return "﻿" + [header, ...rows].map((r) => r.map(cell).join(",")).join("\r\n")
}
