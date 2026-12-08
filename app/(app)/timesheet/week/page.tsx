import type { Metadata } from "next"
import Link from "next/link"
import { redirect } from "next/navigation"
import { ChevronLeftIcon, ChevronRightIcon } from "lucide-react"

import { cn } from "@/lib/utils"
import { getSessionProfile } from "@/lib/auth/session"
import { addDays, eachDay, formatThaiDate, isIsoDate, isWeekendDate, startOfWeek, todayBangkok } from "@/lib/dates"
import { buttonVariants } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Table, Td, Th } from "@/components/app/data-table"
import { loadRange } from "@/features/timesheet/history"
import { TimesheetViewsNav } from "@/features/timesheet/views-nav"

export const metadata: Metadata = { title: "Timesheet · Week" }

const dayFmt = new Intl.DateTimeFormat("th-TH", { weekday: "short", day: "numeric", timeZone: "UTC" })

export default async function WeekPage({ searchParams }: { searchParams: Promise<{ start?: string }> }) {
  const me = await getSessionProfile()
  if (!me) redirect("/login")
  const { start: raw } = await searchParams
  const start = startOfWeek(isIsoDate(raw) ? raw : todayBangkok())
  const days = eachDay(start, addDays(start, 6))
  const { entries, holidays, projects, today } = await loadRange(me.id, days[0], days[6])

  const cell = (projectId: string | null, day: string, type: "work" | "leave") =>
    entries
      .filter((e) => e.work_date === day && e.entry_type === type && (type === "leave" || e.project_id === projectId))
      .reduce((s, e) => s + e.hours, 0)
  const dayTotal = (day: string) => entries.filter((e) => e.work_date === day).reduce((s, e) => s + e.hours, 0)
  const hasLeave = entries.some((e) => e.entry_type === "leave")

  return (
    <div className="flex flex-col gap-4">
      <TimesheetViewsNav active="week" date={start} />
      <div className="flex items-center justify-between">
        <Link aria-label="สัปดาห์ก่อน" className={buttonVariants({ variant: "ghost", size: "icon" })} href={`/timesheet/week?start=${addDays(start, -7)}`}>
          <ChevronLeftIcon />
        </Link>
        <h1 className="text-lg font-semibold">
          {formatThaiDate(days[0])} – {formatThaiDate(days[6])}
        </h1>
        <Link aria-label="สัปดาห์ถัดไป" className={buttonVariants({ variant: "ghost", size: "icon" })} href={`/timesheet/week?start=${addDays(start, 7)}`}>
          <ChevronRightIcon />
        </Link>
      </div>
      <Card className="py-0">
        <CardContent className="px-0">
          <Table>
            <thead>
              <tr>
                <Th>โครงการ</Th>
                {days.map((d) => (
                  <Th key={d} className={cn("text-center", (isWeekendDate(d) || holidays.has(d)) && "bg-muted/50")}>
                    <Link href={`/timesheet?date=${d}`} className="hover:text-foreground hover:underline" title={holidays.get(d)}>
                      {dayFmt.format(new Date(`${d}T00:00:00Z`))}
                    </Link>
                  </Th>
                ))}
                <Th className="text-right">รวม</Th>
              </tr>
            </thead>
            <tbody>
              {projects.map((p) => (
                <tr key={p.id}>
                  <Td className="whitespace-nowrap">
                    <span className="mr-2 inline-block size-2.5 rounded-full" style={{ backgroundColor: p.color }} />
                    {p.code}
                  </Td>
                  {days.map((d) => {
                    const h = cell(p.id, d, "work")
                    return (
                      <Td key={d} className={cn("text-center tabular-nums", (isWeekendDate(d) || holidays.has(d)) && "bg-muted/50")}>
                        {h ? <Link href={`/timesheet?date=${d}`} className="hover:underline">{h}</Link> : ""}
                      </Td>
                    )
                  })}
                  <Td className="text-right font-medium tabular-nums">
                    {entries.filter((e) => e.project_id === p.id).reduce((s, e) => s + e.hours, 0)}
                  </Td>
                </tr>
              ))}
              {hasLeave ? (
                <tr>
                  <Td className="text-muted-foreground">ลา</Td>
                  {days.map((d) => (
                    <Td key={d} className="text-center text-muted-foreground tabular-nums">
                      {cell(null, d, "leave") || ""}
                    </Td>
                  ))}
                  <Td className="text-right tabular-nums">
                    {entries.filter((e) => e.entry_type === "leave").reduce((s, e) => s + e.hours, 0)}
                  </Td>
                </tr>
              ) : null}
              <tr className="font-medium">
                <Td>รวม</Td>
                {days.map((d) => {
                  const t = dayTotal(d)
                  const working = !isWeekendDate(d) && !holidays.has(d) && d <= today
                  return (
                    <Td
                      key={d}
                      className={cn(
                        "text-center tabular-nums",
                        working && t === 0 && "bg-destructive/10 text-destructive",
                        working && t > 0 && t < 8 && "bg-warning/10",
                        t >= 8 && "text-success-foreground"
                      )}
                    >
                      {working && t === 0 ? <Link href={`/timesheet?date=${d}`} className="hover:underline">กรอก</Link> : t || ""}
                    </Td>
                  )
                })}
                <Td className="text-right tabular-nums">{entries.reduce((s, e) => s + e.hours, 0)}</Td>
              </tr>
            </tbody>
          </Table>
        </CardContent>
      </Card>
      <p className="text-xs text-muted-foreground">คลิกวันที่หรือตัวเลขเพื่อแก้ไขวันนั้น — แก้ย้อนหลังได้ทุกวัน (มี audit log)</p>
    </div>
  )
}
