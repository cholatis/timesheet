// Date helpers on plain "YYYY-MM-DD" strings. The business day is Thai time.
import { APP_TIMEZONE } from "@/lib/env"

const DAY = 86_400_000

export function todayBangkok(now: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: APP_TIMEZONE }).format(now)
}

export function isIsoDate(s: string | null | undefined): s is string {
  if (!s || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false
  const d = new Date(`${s}T00:00:00Z`)
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s
}

export function addDays(date: string, n: number): string {
  return new Date(Date.parse(`${date}T00:00:00Z`) + n * DAY).toISOString().slice(0, 10)
}

export function dayOfWeek(date: string): number {
  return new Date(`${date}T00:00:00Z`).getUTCDay()
}

export function isWeekendDate(date: string): boolean {
  const d = dayOfWeek(date)
  return d === 0 || d === 6
}

/** Monday of the week containing `date`. */
export function startOfWeek(date: string): string {
  return addDays(date, -((dayOfWeek(date) + 6) % 7))
}

export function eachDay(from: string, to: string): string[] {
  const out: string[] = []
  for (let d = from; d <= to; d = addDays(d, 1)) out.push(d)
  return out
}

export function workingDays(from: string, to: string, holidays: Set<string>): string[] {
  return eachDay(from, to).filter((d) => !isWeekendDate(d) && !holidays.has(d))
}

/**
 * Working days up to `today` with no entry at all, oldest first, looking back
 * at most `lookback` working days and never before `since`.
 */
export function pendingDays(opts: {
  today: string
  since: string
  holidays: Set<string>
  recorded: Set<string>
  lookback: number
  /** weekend/holiday days with git work (push/merge): pending too until filled */
  workedOff?: Set<string>
}): string[] {
  const out: string[] = []
  let seen = 0
  for (let d = opts.today; d >= opts.since && seen < opts.lookback; d = addDays(d, -1)) {
    if (isWeekendDate(d) || opts.holidays.has(d)) {
      if (opts.workedOff?.has(d) && !opts.recorded.has(d)) out.push(d)
      continue
    }
    seen++
    if (!opts.recorded.has(d)) out.push(d)
  }
  return out.reverse()
}

// Thai labels are built by hand, not with Intl: Node and browsers ship different ICU
// data (e.g. weekday "อ." vs "อังคาร"), which breaks hydration of client components.
const TH_WEEKDAY = ["อา.", "จ.", "อ.", "พ.", "พฤ.", "ศ.", "ส."]
const TH_MONTH = ["ม.ค.", "ก.พ.", "มี.ค.", "เม.ย.", "พ.ค.", "มิ.ย.", "ก.ค.", "ส.ค.", "ก.ย.", "ต.ค.", "พ.ย.", "ธ.ค."]
const BANGKOK_OFFSET_MS = 7 * 3600_000 // no DST
const pad = (n: number) => String(n).padStart(2, "0")
const beYear = (y: number, digits: 2 | 4) => (digits === 2 ? pad((y + 543) % 100) : String(y + 543))

/** "2026-11-17" → "อ. 17 พ.ย. 69" (fullYear: "อ. 17 พ.ย. 2569") */
export function formatThaiDate(date: string, opts: { fullYear?: boolean } = {}): string {
  const d = new Date(`${date}T00:00:00Z`)
  return `${TH_WEEKDAY[d.getUTCDay()]} ${d.getUTCDate()} ${TH_MONTH[d.getUTCMonth()]} ${beYear(d.getUTCFullYear(), opts.fullYear ? 4 : 2)}`
}

/** "2026-11" → "พ.ย. 69" */
export function formatThaiMonth(month: string): string {
  const [y, m] = month.split("-").map(Number)
  return `${TH_MONTH[m - 1]} ${beYear(y, 2)}`
}

/** ISO timestamp → Bangkok "24/11/69 10:05" (seconds: "24/11/69 10:05:03") */
export function formatThaiDateTime(iso: string, opts: { seconds?: boolean } = {}): string {
  const d = new Date(new Date(iso).getTime() + BANGKOK_OFFSET_MS)
  const time = `${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}${opts.seconds ? `:${pad(d.getUTCSeconds())}` : ""}`
  return `${d.getUTCDate()}/${d.getUTCMonth() + 1}/${beYear(d.getUTCFullYear(), 2)} ${time}`
}
