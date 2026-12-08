import type { Metadata } from "next"
import { redirect } from "next/navigation"

import { getSessionProfile } from "@/lib/auth/session"
import { formatThaiDate } from "@/lib/dates"
import {
  allocationMatrix,
  hoursByProject,
  hoursSummary,
  personDaily,
  projectEffort,
  timesheetVsCommits,
} from "@/lib/reports/aggregate"
import { loadReportData, parseFilters } from "@/features/reports/load"
import { ReportsView } from "@/features/reports/reports-view"

export const metadata: Metadata = { title: "Reports" }

// Visibility comes from RLS (own rows / PM's projects / admin all) plus the
// people list in loadReportData. Calculations are in lib/reports/aggregate.ts.
export default async function ReportsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | undefined>>
}) {
  const me = await getSessionProfile()
  if (!me) redirect("/login")
  const filters = parseFilters(await searchParams)
  const d = await loadReportData(me, filters)
  const p = d.period
  const person = filters.personId ? d.people.find((x) => x.id === filters.personId) : undefined

  return (
    <ReportsView
      data={{
        filters,
        today: p.today,
        teams: d.teams,
        projects: d.projects,
        projectOptions: d.projectOptions,
        periodLabel: p.dates.length ? `${formatThaiDate(p.dates[0])} – ${formatThaiDate(p.dates[p.dates.length - 1])}` : "-",
        summary: filters.tab === "summary" ? hoursSummary(d.people, d.entries, p) : [],
        slices: filters.tab === "summary" ? hoursByProject(d.entries, d.projects, p) : [],
        daily: person ? { name: person.fullName, rows: personDaily(person, d.entries, p) } : null,
        allocation: filters.tab === "allocation" ? allocationMatrix(d.people, d.projects, d.entries, d.members, p) : [],
        effort: filters.tab === "project" && filters.projectId ? projectEffort(filters.projectId, d.tasks, d.entries, p) : null,
        vs: filters.tab === "commits" ? timesheetVsCommits(d.people, d.entries, d.commits, p) : [],
      }}
    />
  )
}
