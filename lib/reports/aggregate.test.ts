import { describe, expect, it } from "vitest"

import {
  allocationMatrix,
  hoursByProject,
  hoursSummary,
  periodDates,
  personDaily,
  projectEffort,
  timesheetVsCommits,
  toCsv,
  type Period,
  type REntry,
  type RPerson,
  type RProject,
  type RTask,
} from "./aggregate"

const person = (id: string, role = "pg", since = "2026-01-01"): RPerson => ({
  id,
  empCode: id.toUpperCase(),
  fullName: `Name ${id}`,
  nickname: null,
  team: "T1",
  role,
  since,
})
const P1: RProject = { id: "p1", code: "P1", name: "One", color: "#111111" }
const P2: RProject = { id: "p2", code: "P2", name: "Two", color: "#222222" }
const work = (profileId: string, workDate: string, projectId: string, hours: number, taskId: string | null = null): REntry => ({
  profileId,
  workDate,
  entryType: "work",
  projectId,
  taskId,
  hours,
})
const leave = (profileId: string, workDate: string, hours: number): REntry => ({
  profileId,
  workDate,
  entryType: "leave",
  projectId: null,
  taskId: null,
  hours,
})

// Mon 16 – Fri 20 Nov 2026, holiday on Wed 18, "today" = Thu 19
const period: Period = {
  dates: periodDates(["2026-11"], 16, 20),
  today: "2026-11-19",
  holidays: new Set(["2026-11-18"]),
}

describe("periodDates", () => {
  it("clips the day range to each month", () => {
    expect(periodDates(["2026-02", "2026-01"], 28, 31)).toEqual([
      "2026-01-28", "2026-01-29", "2026-01-30", "2026-01-31", "2026-02-28",
    ])
  })
})

describe("hoursSummary", () => {
  const a = person("a")
  const b = person("b", "pg", "2026-11-19")
  const entries = [work("a", "2026-11-16", "p1", 8), leave("a", "2026-11-17", 4), work("a", "2026-11-17", "p2", 4)]
  const [ra, rb] = hoursSummary([a, b], entries, period)

  it("expected = working days so far × 8 − leave", () => {
    // Mon, Tue, Thu (Wed holiday, Fri future) = 3 days = 24h − 4h leave
    expect(ra).toMatchObject({ workHours: 12, leaveHours: 4, expectedHours: 20, missingDays: ["2026-11-19"], warn: true })
  })
  it("starts counting from the person's first day", () => {
    expect(rb).toMatchObject({ expectedHours: 8, missingDays: ["2026-11-19"] })
  })
  it("donut slices with %", () => {
    expect(hoursByProject(entries, [P1, P2], period).map((s) => [s.project.code, s.hours, s.pct])).toEqual([
      ["P1", 8, 66.7],
      ["P2", 4, 33.3],
    ])
  })
  it("daily status", () => {
    expect(personDaily(a, entries, period).map((d) => d.status)).toEqual(["ok", "ok", "off", "missing", "future"])
  })
})

describe("allocationMatrix", () => {
  const a = person("a")
  const rows = allocationMatrix(
    [a],
    [P1, P2],
    [work("a", "2026-11-16", "p1", 8), work("a", "2026-11-17", "p2", 8)],
    [{ projectId: "p1", profileId: "a", allocationPct: 80, startDate: null, endDate: null }],
    period
  )
  it("compares actual % with allocation and flags non-members", () => {
    expect(rows[0].cells.p1).toEqual({ hours: 8, pct: 50, plannedPct: 80, flag: "under" })
    expect(rows[0].cells.p2).toEqual({ hours: 8, pct: 50, plannedPct: null, flag: "not_member" })
  })
})

describe("projectEffort", () => {
  const tasks: RTask[] = [
    { id: "t1", projectId: "p1", code: "1.1", title: "early", groupCode: "1", groupName: "G1", startDate: "2026-11-17", endDate: "2026-11-30" },
    { id: "t2", projectId: "p1", code: "1.2", title: "late", groupCode: "1", groupName: "G1", startDate: "2026-11-01", endDate: "2026-11-16" },
    { id: "t3", projectId: "p1", code: "2.1", title: "idle", groupCode: "2", groupName: "G2", startDate: "2026-11-10", endDate: "2026-11-25" },
    { id: "t4", projectId: "p1", code: "2.2", title: "future", groupCode: "2", groupName: "G2", startDate: "2026-12-01", endDate: "2026-12-10" },
  ]
  const r = projectEffort(
    "p1",
    tasks,
    [work("a", "2026-11-16", "p1", 4, "t1"), work("b", "2026-11-17", "p1", 2, "t2"), work("a", "2026-11-17", "p1", 2)],
    period
  )
  it("totals, people, unassigned hours", () => {
    expect(r).toMatchObject({ totalHours: 8, people: 2, unassignedHours: 2, first: "2026-11-16", last: "2026-11-17" })
    expect(r.groups.map((g) => [g.name, g.hours])).toEqual([["G1", 6], ["G2", 0]])
  })
  it("flags plan mismatches", () => {
    const f = Object.fromEntries(r.groups.flatMap((g) => g.tasks).map((t) => [t.task.code, t.flags]))
    expect(f).toEqual({ "1.1": ["before_start"], "1.2": ["after_end"], "2.1": ["no_hours"], "2.2": [] })
  })
})

describe("timesheetVsCommits", () => {
  const rows = timesheetVsCommits(
    [person("a", "pg"), person("m", "pm")],
    [work("a", "2026-11-16", "p1", 8), work("m", "2026-11-16", "p1", 8)],
    [{ profileId: "a", workDate: "2026-11-17", projectId: "p2", count: 3, urls: ["u"] }],
    period
  )
  it("flags both directions; hours-without-commit only for PG/SA", () => {
    expect(rows.map((r) => [r.person.id, r.date, r.projectId, r.hours, r.commits, r.flag])).toEqual([
      ["a", "2026-11-16", "p1", 8, 0, "hours_no_commit"],
      ["a", "2026-11-17", "p2", 0, 3, "commit_no_hours"],
      ["m", "2026-11-16", "p1", 8, 0, null],
    ])
  })
})

describe("toCsv", () => {
  it("quotes and adds a BOM", () => {
    expect(toCsv(["a", "b"], [["x,y", 'say "hi"'], [1, null]])).toBe('﻿a,b\r\n"x,y","say ""hi"""\r\n1,')
  })
})
