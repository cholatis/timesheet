import { readFileSync } from "node:fs"
import path from "node:path"
import { describe, expect, it } from "vitest"

import { diffPlan, type ExistingTask } from "./diff"
import {
  codeText,
  DEFAULT_PLAN_MAPPING,
  parsePlan,
  type Cell,
  type SheetReader,
} from "./parse"
import { openSheet } from "./read-xlsx"

function fixture(name: string) {
  const buf = readFileSync(path.join(import.meta.dirname, "../../tests/fixtures", name))
  return buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength)
}

/** In-memory sheet: rows of { col: value } */
function memSheet(rows: Record<number, Record<string, Cell["value"]>>): SheetReader {
  const max = Math.max(...Object.keys(rows).map(Number))
  return {
    rowCount: max,
    cell(row, column) {
      const value = rows[row]?.[column] ?? null
      return { value, text: value === null ? "" : String(value) }
    },
  }
}

describe("codeText", () => {
  it("keeps the displayed text for numeric codes so 2.10 ≠ 2.1", () => {
    expect(codeText({ value: 2.1, text: "2.10" })).toBe("2.10")
    expect(codeText({ value: 2.1, text: "2.1" })).toBe("2.1")
    expect(codeText({ value: "7.14", text: "7.14" })).toBe("7.14")
  })
})

describe("parsePlan (synthetic)", () => {
  const sheet = memSheet({
    10: { B: "A1", C: "Overall" },
    11: { B: "M1", C: "งวด 1" },
    12: { B: 1, C: "Setup" },
    13: { B: "1.1", C: "Setup", E: "Kick-off", H: new Date("2026-10-09T00:00:00Z"), I: new Date("2026-10-09T00:00:00Z"), K: 1 },
    14: { B: "2.1", E: "No group col", K: 0.25 },
    15: { B: "2.10", E: "Ten" },
    16: { B: "2.11" },
    17: { B: "2.10", E: "Dup" },
  })
  const res = parsePlan(sheet, DEFAULT_PLAN_MAPPING)

  it("skips A1/M* rows and imports x.y tasks only", () => {
    expect(res.tasks.map((t) => t.taskCode)).toEqual(["1.1", "2.1", "2.10"])
  })
  it("reads dates as yyyy-mm-dd and % as 0..100", () => {
    expect(res.tasks[0]).toMatchObject({ startDate: "2026-10-09", endDate: "2026-10-09", pctComplete: 100 })
    expect(res.tasks[1].pctComplete).toBe(25)
  })
  it("falls back to the group header name", () => {
    expect(res.tasks[0].groupName).toBe("Setup")
    expect(res.tasks[0].groupCode).toBe("1")
  })
  it("warns on missing title and duplicate code", () => {
    expect(res.warnings.map((w) => w.row)).toEqual([16, 17])
  })
})

describe("parsePlan (real files)", () => {
  it("OR Space Platform: 12 groups, string codes, 2.10 present", async () => {
    const { reader } = await openSheet(fixture("or-space-plan.xlsx"), "Project Master Plan")
    const res = parsePlan(reader!)
    expect(res.groups).toHaveLength(12)
    expect(res.tasks.length).toBeGreaterThan(60)
    const codes = res.tasks.map((t) => t.taskCode)
    expect(codes).toContain("2.1")
    expect(codes).toContain("2.10")
    expect(new Set(codes).size).toBe(codes.length)
    const kickoff = res.tasks.find((t) => t.taskCode === "1.1")!
    expect(kickoff).toMatchObject({
      title: "Kick-off Meeting & Kick-off Presentation",
      groupName: "Project Management Setup",
      startDate: "2026-10-09",
      team: "Vendor/OR",
    })
    expect(res.warnings).toEqual([])
  })

  it("MLOS: same layout, column L is YouTrack (mapped as remark)", async () => {
    const { reader } = await openSheet(fixture("mlos-plan.xlsx"), "Project Master Plan")
    const res = parsePlan(reader!)
    expect(res.groups).toHaveLength(11)
    expect(res.tasks.length).toBeGreaterThan(50)
    expect(res.tasks.every((t) => /^\d+\.\d+$/.test(t.taskCode))).toBe(true)
  })

  it("reports missing sheet", async () => {
    const { reader, sheetNames } = await openSheet(fixture("or-space-plan.xlsx"), "Nope")
    expect(reader).toBeNull()
    expect(sheetNames).toContain("Project Master Plan")
  })
})

describe("diffPlan", () => {
  const existing: ExistingTask[] = [
    { id: "1", taskCode: "1.1", title: "A", groupName: "G", startDate: "2026-01-01", endDate: null, status: null, archived: false },
    { id: "2", taskCode: "1.2", title: "B", groupName: "G", startDate: null, endDate: null, status: null, archived: false },
    { id: "3", taskCode: "1.3", title: "C", groupName: "G", startDate: null, endDate: null, status: null, archived: true },
  ]
  const parsed = parsePlan(
    memSheet({
      10: { B: "1.1", C: "G", E: "A", H: new Date("2026-01-02T00:00:00Z") },
      11: { B: "1.3", C: "G", E: "C" },
      12: { B: "1.4", C: "G", E: "D" },
    })
  ).tasks

  const d = diffPlan(existing, parsed)
  it("finds added, changed, removed (archive) and restored", () => {
    expect(d.added.map((t) => t.taskCode)).toEqual(["1.4"])
    expect(d.changed).toEqual([
      { taskCode: "1.1", fields: [{ field: "start", from: "2026-01-01", to: "2026-01-02" }] },
    ])
    expect(d.removed.map((t) => t.taskCode)).toEqual(["1.2"])
    expect(d.restored).toEqual(["1.3"])
  })
})
