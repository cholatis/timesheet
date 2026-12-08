import type { Metadata } from "next"
import Link from "next/link"
import { redirect } from "next/navigation"
import { ChevronLeftIcon, ChevronRightIcon } from "lucide-react"

import { cn } from "@/lib/utils"
import { getSessionProfile } from "@/lib/auth/session"
import { addDays, dayOfWeek, eachDay, isWeekendDate, todayBangkok } from "@/lib/dates"
import { buttonVariants } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { loadRange } from "@/features/timesheet/history"
import { TimesheetViewsNav } from "@/features/timesheet/views-nav"

export const metadata: Metadata = { title: "Timesheet · Calendar" }

const monthFmt = new Intl.DateTimeFormat("th-TH", { month: "long", year: "numeric", timeZone: "UTC" })
const WEEKDAYS = ["จ", "อ", "พ", "พฤ", "ศ", "ส", "อา"]

type Status = "complete" | "partial" | "missing" | "leave" | "holiday" | "weekend" | "future"
const STYLE: Record<Status, string> = {
  complete: "bg-success/15 text-success-foreground",
  partial: "bg-warning/15 text-warning-foreground",
  missing: "bg-destructive/15 text-destructive",
  leave: "bg-info/15 text-info-foreground",
  holiday: "bg-muted text-muted-foreground",
  weekend: "text-muted-foreground",
  future: "",
}
const LEGEND: [Status, string][] = [
  ["complete", "ครบ 8 ชม."],
  ["partial", "ไม่ครบ"],
  ["missing", "ยังไม่กรอก"],
  ["leave", "ลา"],
  ["holiday", "วันหยุด"],
]

function shiftMonth(month: string, n: number) {
  const [y, m] = month.split("-").map(Number)
  const d = new Date(Date.UTC(y, m - 1 + n, 1))
  return d.toISOString().slice(0, 7)
}

export default async function MonthPage({ searchParams }: { searchParams: Promise<{ month?: string }> }) {
  const me = await getSessionProfile()
  if (!me) redirect("/login")
  const { month: raw } = await searchParams
  const month = raw && /^\d{4}-(0[1-9]|1[0-2])$/.test(raw) ? raw : todayBangkok().slice(0, 7)
  const first = `${month}-01`
  const last = addDays(`${shiftMonth(month, 1)}-01`, -1)
  const { entries, holidays, today } = await loadRange(me.id, first, last)

  const status = (d: string): Status => {
    const work = entries.filter((e) => e.work_date === d && e.entry_type === "work").reduce((s, e) => s + e.hours, 0)
    const leave = entries.filter((e) => e.work_date === d && e.entry_type === "leave").reduce((s, e) => s + e.hours, 0)
    if (holidays.has(d)) return work ? "complete" : "holiday"
    if (isWeekendDate(d)) return work ? "complete" : "weekend"
    if (leave >= 8) return "leave"
    if (work + leave >= 8) return "complete"
    if (work + leave > 0) return "partial"
    return d <= today ? "missing" : "future"
  }

  const days = eachDay(first, last)
  const lead = (dayOfWeek(first) + 6) % 7
  const missing = days.filter((d) => status(d) === "missing").length

  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-4">
      <TimesheetViewsNav active="month" date={first <= today && today <= last ? today : first} />
      <div className="flex items-center justify-between">
        <Link aria-label="เดือนก่อน" className={buttonVariants({ variant: "ghost", size: "icon" })} href={`/timesheet/month?month=${shiftMonth(month, -1)}`}>
          <ChevronLeftIcon />
        </Link>
        <div className="flex flex-col items-center">
          <h1 className="text-lg font-semibold">{monthFmt.format(new Date(`${first}T00:00:00Z`))}</h1>
          {missing ? <span className="text-xs text-destructive">ยังไม่กรอก {missing} วัน</span> : null}
        </div>
        <Link aria-label="เดือนถัดไป" className={buttonVariants({ variant: "ghost", size: "icon" })} href={`/timesheet/month?month=${shiftMonth(month, 1)}`}>
          <ChevronRightIcon />
        </Link>
      </div>
      <Card>
        <CardContent>
          <div className="grid grid-cols-7 gap-1 text-center text-xs text-muted-foreground">
            {WEEKDAYS.map((w) => (
              <div key={w} className="py-1">
                {w}
              </div>
            ))}
          </div>
          <div className="grid grid-cols-7 gap-1">
            {Array.from({ length: lead }, (_, i) => (
              <div key={`b${i}`} />
            ))}
            {days.map((d) => {
              const s = status(d)
              const hours = entries.filter((e) => e.work_date === d).reduce((a, e) => a + e.hours, 0)
              return (
                <Link
                  key={d}
                  href={`/timesheet?date=${d}`}
                  title={holidays.get(d)}
                  className={cn(
                    "flex aspect-square flex-col items-center justify-center rounded-lg text-sm transition-opacity hover:opacity-80",
                    STYLE[s],
                    d === today && "ring-2 ring-primary"
                  )}
                >
                  <span className="font-medium">{Number(d.slice(8))}</span>
                  {hours ? <span className="text-[10px] tabular-nums">{hours}h</span> : null}
                </Link>
              )
            })}
          </div>
          <div className="mt-4 flex flex-wrap gap-3 text-xs">
            {LEGEND.map(([s, label]) => (
              <span key={s} className="flex items-center gap-1.5">
                <span className={cn("size-3 rounded", STYLE[s])} />
                {label}
              </span>
            ))}
          </div>
        </CardContent>
      </Card>
    </div>
  )
}
