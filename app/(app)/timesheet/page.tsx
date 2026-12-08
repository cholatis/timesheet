import type { Metadata } from "next"
import { redirect } from "next/navigation"

import { getSessionProfile } from "@/lib/auth/session"
import { isIsoDate } from "@/lib/dates"
import { DayCard } from "@/features/timesheet/day-card"
import { loadDay, loadPending } from "@/features/timesheet/load"

export const metadata: Metadata = { title: "Timesheet" }

// /timesheet?date=YYYY-MM-DD — the morning email links here. Opening the page
// never saves anything; only the Save button does.
export default async function TimesheetPage({
  searchParams,
}: {
  searchParams: Promise<{ date?: string }>
}) {
  const me = await getSessionProfile()
  if (!me) redirect("/login")
  const { date } = await searchParams

  if (!isIsoDate(date)) {
    const { pending, today } = await loadPending(me)
    redirect(`/timesheet?date=${pending[0] ?? today}`)
  }

  const data = await loadDay(me, date)
  // key: reset the card's local state when the date changes
  return <DayCard key={date} data={data} />
}
