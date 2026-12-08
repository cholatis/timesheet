import { describe, expect, it } from "vitest"

import { normalizeDate, parseHolidayCsv } from "./holidays-csv"

describe("normalizeDate", () => {
  it("accepts ISO, d/m/Y and Buddhist years", () => {
    expect(normalizeDate("2027-01-01")).toBe("2027-01-01")
    expect(normalizeDate("13/4/2027")).toBe("2027-04-13")
    expect(normalizeDate("05/12/2570")).toBe("2027-12-05")
  })
  it("rejects impossible dates", () => {
    expect(normalizeDate("2027-02-30")).toBeNull()
    expect(normalizeDate("hello")).toBeNull()
  })
})

describe("parseHolidayCsv", () => {
  it("skips header, handles quotes, reports bad lines and duplicates", () => {
    const res = parseHolidayCsv(
      ['date,name', '2027-01-01,วันขึ้นปีใหม่', '13/04/2027,"สงกรานต์, วันแรก"', 'x,bad', '2027-01-01,dup', '2027-05-01,'].join("\n")
    )
    expect(res.rows).toEqual([
      { date: "2027-01-01", name: "วันขึ้นปีใหม่" },
      { date: "2027-04-13", name: "สงกรานต์, วันแรก" },
    ])
    expect(res.errors.map((e) => e.line)).toEqual([4, 5, 6])
  })
})
