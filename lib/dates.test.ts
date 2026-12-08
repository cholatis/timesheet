import { describe, expect, it } from "vitest"

import { addDays, formatThaiDate, formatThaiDateTime, formatThaiMonth, isIsoDate, pendingDays, startOfWeek, todayBangkok, workingDays } from "./dates"

describe("dates", () => {
  it("today in Bangkok crosses midnight before UTC", () => {
    expect(todayBangkok(new Date("2026-11-18T17:30:00Z"))).toBe("2026-11-19")
    expect(todayBangkok(new Date("2026-11-18T16:59:00Z"))).toBe("2026-11-18")
  })
  it("validates ISO dates", () => {
    expect(isIsoDate("2026-02-28")).toBe(true)
    expect(isIsoDate("2026-02-30")).toBe(false)
    expect(isIsoDate("19/11/2026")).toBe(false)
  })
  it("week starts Monday", () => {
    expect(startOfWeek("2026-11-19")).toBe("2026-11-16")
    expect(startOfWeek("2026-11-22")).toBe("2026-11-16")
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01")
  })
  it("working days skip weekends and holidays", () => {
    expect(workingDays("2026-11-13", "2026-11-17", new Set(["2026-11-16"]))).toEqual(["2026-11-13", "2026-11-17"])
  })
  it("pending days: oldest first, lookback in working days, since bound", () => {
    const base = { today: "2026-11-19", holidays: new Set(["2026-11-17"]), recorded: new Set(["2026-11-18"]) }
    expect(pendingDays({ ...base, since: "2026-01-01", lookback: 5 })).toEqual(["2026-11-12", "2026-11-13", "2026-11-16", "2026-11-19"])
    expect(pendingDays({ ...base, since: "2026-11-16", lookback: 5 })).toEqual(["2026-11-16", "2026-11-19"])
    // a weekend push before `since` is ignored; inside the window it is pending (Sun 15 has none)
    expect(pendingDays({ ...base, since: "2026-11-16", lookback: 5, workedOff: new Set(["2026-11-14"]) })).toEqual([
      "2026-11-16",
      "2026-11-19",
    ])
    expect(pendingDays({ ...base, since: "2026-01-01", lookback: 5, workedOff: new Set(["2026-11-14"]) })).toEqual([
      "2026-11-12",
      "2026-11-13",
      "2026-11-14",
      "2026-11-16",
      "2026-11-19",
    ])
  })
})

describe("Thai formatters (no Intl, same on server and browser)", () => {
  it("formats dates, months and Bangkok timestamps", () => {
    expect(formatThaiDate("2026-11-17")).toBe("อ. 17 พ.ย. 69")
    expect(formatThaiDate("2027-01-03", { fullYear: true })).toBe("อา. 3 ม.ค. 2570")
    expect(formatThaiMonth("2026-12")).toBe("ธ.ค. 69")
    expect(formatThaiDateTime("2026-11-24T17:05:03Z")).toBe("25/11/69 00:05")
    expect(formatThaiDateTime("2026-11-24T03:05:03Z", { seconds: true })).toBe("24/11/69 10:05:03")
  })
})
