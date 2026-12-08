import { describe, expect, it } from "vitest"

import { allocate, computeDraft, type DraftInput, type Membership, type PlanTask } from "./engine"

const WED = "2026-11-18"
const SAT = "2026-11-21"

const member = (projectId: string, allocationPct: number, extra: Partial<Membership> = {}): Membership => ({
  projectId,
  allocationPct,
  startDate: null,
  endDate: null,
  projectActive: true,
  projectStart: null,
  projectEnd: null,
  ...extra,
})
const task = (id: string, projectId: string, start: string, end: string): PlanTask => ({
  id,
  projectId,
  taskCode: id,
  title: id,
  startDate: start,
  endDate: end,
})
const commit = (sha: string, projectId: string, taskId: string | null = null) => ({
  sha,
  projectId,
  taskId,
  message: sha,
  url: null,
})

const base: DraftInput = {
  workDate: WED,
  isHoliday: false,
  leaveHours: 0,
  commits: [],
  memberships: [],
  planTasks: [],
  previous: null,
}

const sum = (rows: { hours: number }[]) => rows.reduce((a, r) => a + r.hours, 0)

describe("allocate", () => {
  it("splits in 0.5 steps and sums exactly", () => {
    expect(allocate([1, 1, 1], 8)).toEqual([3, 2.5, 2.5])
    expect(allocate([2, 1], 8)).toEqual([5.5, 2.5])
    expect(allocate([70, 30], 4)).toEqual([3, 1])
    expect(allocate([3, 3, 1, 1, 1, 1, 1], 8).reduce((a, b) => a + b, 0)).toBe(8)
  })
  it("handles empty / zero weights", () => {
    expect(allocate([], 8)).toEqual([])
    expect(allocate([0, 0], 8)).toEqual([0, 0])
  })
})

describe("skips", () => {
  it("weekend", () => expect(computeDraft({ ...base, workDate: SAT }).skip).toBe("weekend"))
  it("holiday", () => expect(computeDraft({ ...base, isHoliday: true }).skip).toBe("holiday"))
  it("weekend with push/merge suggests that work", () => {
    const d = computeDraft({ ...base, workDate: SAT, commits: [commit("a", "P1")] })
    expect(d.skip).toBeNull()
    expect(d.rows.map((r) => [r.projectId, r.reason])).toEqual([["P1", "commit"]])
  })
  it("full-day leave", () => expect(computeDraft({ ...base, leaveHours: 8 }).skip).toBe("leave"))
})

describe("1 — commits", () => {
  const input: DraftInput = {
    ...base,
    commits: [commit("a", "P1", "t1"), commit("b", "P1", "t1"), commit("c", "P2")],
    memberships: [member("P1", 50), member("P2", 50)],
    planTasks: [task("t1", "P1", "2026-11-01", "2026-11-30"), task("t2", "P1", "2026-11-01", "2026-11-20")],
  }
  const d = computeDraft(input)
  it("splits 8h by commit count per (project, task)", () => {
    expect(d.skip).toBeNull()
    expect(d.rows.map((r) => [r.projectId, r.taskId, r.hours, r.reason, r.commitCount])).toEqual([
      ["P1", "t1", 5.5, "commit", 2],
      ["P2", null, 2.5, "commit", 1],
    ])
    expect(sum(d.rows)).toBe(8)
  })
  it("attaches commits and alternative tasks", () => {
    expect(d.rows[0].commits.map((c) => c.sha)).toEqual(["a", "b"])
    expect(d.rows[0].alternativeTaskIds).toEqual(["t2"])
  })
  it("commits beat plan and previous day", () => {
    expect(d.rows.every((r) => r.reason === "commit")).toBe(true)
  })
})

describe("2 — plan", () => {
  const input: DraftInput = {
    ...base,
    memberships: [member("P1", 60), member("P2", 40), member("P3", 100, { endDate: "2026-11-01" })],
    planTasks: [
      task("late", "P1", "2026-11-01", "2026-12-31"),
      task("soon", "P1", "2026-11-10", "2026-11-20"),
      task("p2", "P2", "2026-11-18", "2026-11-18"),
      task("past", "P2", "2026-10-01", "2026-10-31"),
      task("p3", "P3", "2026-11-01", "2026-11-30"),
    ],
  }
  const d = computeDraft(input)
  it("uses active tasks of member projects, split by allocation", () => {
    expect(d.rows.map((r) => [r.projectId, r.taskId, r.hours, r.reason])).toEqual([
      ["P1", "soon", 5, "plan"],
      ["P2", "p2", 3, "plan"],
    ])
  })
  it("offers other active tasks as alternatives", () => {
    expect(d.rows[0].alternativeTaskIds).toEqual(["late"])
  })
  it("ignores closed projects and ended memberships", () => {
    const closed = computeDraft({ ...input, memberships: [member("P1", 60, { projectActive: false }), member("P2", 40)] })
    expect(closed.rows.map((r) => [r.projectId, r.hours])).toEqual([["P2", 8]])
  })
})

describe("3 — previous day", () => {
  const input: DraftInput = {
    ...base,
    memberships: [member("P1", 100)],
    planTasks: [],
    previous: {
      workDate: "2026-11-17",
      entries: [
        { projectId: "P1", taskId: "t1", hours: 6 },
        { projectId: "P2", taskId: null, hours: 2 },
      ],
    },
  }
  it("copies the last recorded day", () => {
    const d = computeDraft(input)
    expect(d.skip).toBeNull()
    if (d.skip === null) expect(d.previousDate).toBe("2026-11-17")
    expect(d.rows.map((r) => [r.projectId, r.taskId, r.hours, r.reason])).toEqual([
      ["P1", "t1", 6, "previous"],
      ["P2", null, 2, "previous"],
    ])
  })
  it("falls back to member projects without tasks when nothing else", () => {
    const d = computeDraft({ ...input, previous: null })
    expect(d.rows.map((r) => [r.projectId, r.taskId, r.hours, r.reason])).toEqual([["P1", null, 8, "plan"]])
  })
  it("returns no rows for a brand-new person", () => {
    expect(computeDraft(base).rows).toEqual([])
  })
})

describe("half-day leave", () => {
  it("draft totals 4h (commits)", () => {
    const d = computeDraft({ ...base, leaveHours: 4, commits: [commit("a", "P1"), commit("b", "P2"), commit("c", "P2")] })
    expect(d.targetHours).toBe(4)
    expect(d.rows.map((r) => [r.projectId, r.hours])).toEqual([
      ["P2", 2.5],
      ["P1", 1.5],
    ])
  })
  it("draft totals 4h (previous day scaled)", () => {
    const d = computeDraft({
      ...base,
      leaveHours: 4,
      previous: { workDate: "2026-11-17", entries: [{ projectId: "P1", taskId: null, hours: 8 }] },
    })
    expect(d.rows.map((r) => r.hours)).toEqual([4])
  })
})
