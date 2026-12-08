// Draft engine — suggested timesheet rows for one person and one day.
// Pure: all data is passed in, nothing is saved. A draft only becomes hours
// when the person presses Save.
//
// Priority:
//   1. git work that day → split the day by count per (project, task); a "commit"
//      here is one push or merged MR/PR of the person (see lib/draft/load.ts)
//   2. plan              → member projects active that day, split by allocation_pct
//   3. previous day      → copy the last recorded working day
// Skipped: weekend/holiday without push/merge, full-day leave. Half-day leave reduces the target.

export const DAY_HOURS = 8
export const STEP = 0.5

export type DraftReason = "commit" | "plan" | "previous"

export type DraftCommit = {
  sha: string
  projectId: string
  taskId: string | null
  message: string
  url: string | null
}

export type Membership = {
  projectId: string
  allocationPct: number
  startDate: string | null
  endDate: string | null
  /** project start/end and status, to drop closed/finished projects */
  projectActive: boolean
  projectStart: string | null
  projectEnd: string | null
}

export type PlanTask = {
  id: string
  projectId: string
  taskCode: string
  title: string
  startDate: string | null
  endDate: string | null
}

export type PreviousEntry = {
  projectId: string
  taskId: string | null
  hours: number
}

export type DraftInput = {
  workDate: string // YYYY-MM-DD
  isHoliday: boolean
  /** leave hours already recorded for that day */
  leaveHours: number
  commits: DraftCommit[]
  memberships: Membership[]
  planTasks: PlanTask[]
  /** work entries of the last recorded day before workDate */
  previous: { workDate: string; entries: PreviousEntry[] } | null
  dayHours?: number
}

export type DraftRow = {
  projectId: string
  taskId: string | null
  hours: number
  reason: DraftReason
  commitCount: number
  commits: DraftCommit[]
  /** other plan tasks active that day for this project (for the task picker) */
  alternativeTaskIds: string[]
}

export type Draft =
  | { skip: "weekend" | "holiday" | "leave"; targetHours: 0; rows: [] }
  | { skip: null; targetHours: number; rows: DraftRow[]; previousDate?: string }

export function isWeekend(date: string): boolean {
  const d = new Date(`${date}T00:00:00Z`).getUTCDay()
  return d === 0 || d === 6
}

const inRange = (date: string, start: string | null, end: string | null) =>
  (!start || date >= start) && (!end || date <= end)

/**
 * Split `total` into STEP units proportionally to `weights` (largest remainder).
 * Result sums exactly to `total`; zero-weight items get 0.
 */
export function allocate(weights: number[], total: number, step = STEP): number[] {
  const units = Math.round(total / step)
  const sum = weights.reduce((a, b) => a + Math.max(0, b), 0)
  if (!weights.length || sum <= 0 || units <= 0) return weights.map(() => 0)

  const exact = weights.map((w) => (Math.max(0, w) / sum) * units)
  const base = exact.map(Math.floor)
  let left = units - base.reduce((a, b) => a + b, 0)
  const order = exact
    .map((x, i) => ({ i, frac: x - Math.floor(x), w: weights[i] }))
    .sort((a, b) => b.frac - a.frac || b.w - a.w || a.i - b.i)
  for (const { i } of order) {
    if (left <= 0) break
    base[i]++
    left--
  }
  return base.map((u) => u * step)
}

function dropZero(rows: DraftRow[]) {
  return rows.filter((r) => r.hours > 0)
}

export function computeDraft(input: DraftInput): Draft {
  const dayHours = input.dayHours ?? DAY_HOURS
  // Weekend/holiday: nothing to fill, unless there was push/merge work that day.
  const off = isWeekend(input.workDate) ? "weekend" : input.isHoliday ? "holiday" : null
  if (off && !input.commits.length) return { skip: off, targetHours: 0, rows: [] }
  const target = Math.max(0, dayHours - input.leaveHours)
  if (target <= 0) return { skip: "leave", targetHours: 0, rows: [] }

  const activeTasks = input.planTasks.filter((t) => inRange(input.workDate, t.startDate, t.endDate))
  const alternativesFor = (projectId: string, exclude: string | null) =>
    activeTasks
      .filter((t) => t.projectId === projectId && t.id !== exclude)
      .sort(byEndDate)
      .map((t) => t.id)

  // 1. commits
  if (input.commits.length) {
    const groups = new Map<string, DraftCommit[]>()
    for (const c of input.commits) {
      const key = `${c.projectId}|${c.taskId ?? ""}`
      groups.set(key, [...(groups.get(key) ?? []), c])
    }
    const entries = [...groups.values()].sort((a, b) => b.length - a.length)
    const hours = allocate(entries.map((g) => g.length), target)
    return {
      skip: null,
      targetHours: target,
      rows: dropZero(
        entries.map((g, i) => ({
          projectId: g[0].projectId,
          taskId: g[0].taskId,
          hours: hours[i],
          reason: "commit" as const,
          commitCount: g.length,
          commits: g,
          alternativeTaskIds: alternativesFor(g[0].projectId, g[0].taskId),
        }))
      ),
    }
  }

  // 2. plan — member projects active that day
  const members = input.memberships.filter(
    (m) =>
      m.projectActive &&
      m.allocationPct > 0 &&
      inRange(input.workDate, m.startDate, m.endDate) &&
      inRange(input.workDate, m.projectStart, m.projectEnd)
  )
  const planned = members.filter((m) => activeTasks.some((t) => t.projectId === m.projectId))
  if (planned.length) {
    const hours = allocate(planned.map((m) => m.allocationPct), target)
    return {
      skip: null,
      targetHours: target,
      rows: dropZero(
        planned.map((m, i) => {
          // most urgent task (earliest end date) first; others offered as alternatives
          const tasks = activeTasks.filter((t) => t.projectId === m.projectId).sort(byEndDate)
          return {
            projectId: m.projectId,
            taskId: tasks[0]?.id ?? null,
            hours: hours[i],
            reason: "plan" as const,
            commitCount: 0,
            commits: [],
            alternativeTaskIds: tasks.slice(1).map((t) => t.id),
          }
        })
      ),
    }
  }

  // 3. same as the last recorded day (scaled to today's target)
  const prev = input.previous?.entries.filter((e) => e.hours > 0) ?? []
  if (prev.length) {
    const hours = allocate(prev.map((e) => e.hours), target)
    return {
      skip: null,
      targetHours: target,
      previousDate: input.previous!.workDate,
      rows: dropZero(
        prev.map((e, i) => ({
          projectId: e.projectId,
          taskId: e.taskId,
          hours: hours[i],
          reason: "previous" as const,
          commitCount: 0,
          commits: [],
          alternativeTaskIds: alternativesFor(e.projectId, e.taskId),
        }))
      ),
    }
  }

  // nothing to suggest: plan-less membership still gives a project to pick
  if (members.length) {
    const hours = allocate(members.map((m) => m.allocationPct), target)
    return {
      skip: null,
      targetHours: target,
      rows: dropZero(
        members.map((m, i) => ({
          projectId: m.projectId,
          taskId: null,
          hours: hours[i],
          reason: "plan" as const,
          commitCount: 0,
          commits: [],
          alternativeTaskIds: [],
        }))
      ),
    }
  }

  return { skip: null, targetHours: target, rows: [] }
}

function byEndDate(a: { endDate: string | null; taskCode?: string }, b: { endDate: string | null; taskCode?: string }) {
  return (a.endDate ?? "9999").localeCompare(b.endDate ?? "9999")
}
