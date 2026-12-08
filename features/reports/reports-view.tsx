"use client"

import Link from "next/link"
import { usePathname, useRouter } from "next/navigation"
import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from "recharts"
import { AlertTriangleIcon, DownloadIcon } from "lucide-react"

import { cn } from "@/lib/utils"
import { formatThaiDate } from "@/lib/dates"
import {
  toCsv,
  type AllocationRow,
  type DailyRow,
  type ProjectEffort,
  type ProjectSlice,
  type RProject,
  type SummaryRow,
  type VsRow,
} from "@/lib/reports/aggregate"
import { Badge } from "@/components/reui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { EmptyRow, Table, Td, Th } from "@/components/app/data-table"
import { PageTitle } from "@/components/app/page-title"

import { FilterBar } from "./filter-bar"
import type { ReportFilters, ReportTab } from "./load"

const TABS: { id: ReportTab; label: string }[] = [
  { id: "summary", label: "สรุปชั่วโมง" },
  { id: "allocation", label: "Allocation" },
  { id: "project", label: "โครงการ & Task" },
  { id: "commits", label: "Timesheet vs Git" },
]

export type ReportsData = {
  filters: ReportFilters
  today: string
  teams: string[]
  projects: RProject[]
  projectOptions: RProject[]
  periodLabel: string
  summary: SummaryRow[]
  slices: ProjectSlice[]
  daily: { name: string; rows: DailyRow[] } | null
  allocation: AllocationRow[]
  effort: ProjectEffort | null
  vs: VsRow[]
}

function download(name: string, csv: string) {
  const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }))
  const a = Object.assign(document.createElement("a"), { href: url, download: name })
  a.click()
  URL.revokeObjectURL(url)
}

function ExportButton({ onClick }: { onClick: () => void }) {
  return (
    <Button variant="outline" size="sm" onClick={onClick}>
      <DownloadIcon /> Export CSV
    </Button>
  )
}

export function ReportsView({ data }: { data: ReportsData }) {
  const router = useRouter()
  const pathname = usePathname()
  const f = data.filters
  const projectById = new Map(data.projects.map((p) => [p.id, p]))

  const go = (patch: Partial<ReportFilters>) => {
    const n = { ...f, ...patch }
    const qs = new URLSearchParams()
    qs.set("tab", n.tab)
    qs.set("months", n.months.join(","))
    if (n.fromDay !== 1) qs.set("from", String(n.fromDay))
    if (n.toDay !== 31) qs.set("to", String(n.toDay))
    if (n.teams.length) qs.set("teams", n.teams.join(","))
    if (n.projectId) qs.set("project", n.projectId)
    if (n.personId) qs.set("person", n.personId)
    if (n.unit !== "pct") qs.set("unit", n.unit)
    router.push(`${pathname}?${qs}`)
  }
  const fileBase = `timesheet-${f.tab}-${f.months.join("_")}`

  return (
    <div className="flex flex-col gap-4">
      <PageTitle title="Reports" description={`ช่วง ${data.periodLabel} — ข้อมูลที่เห็นจำกัดตามสิทธิ์ของคุณ`} />
      <nav className="flex flex-wrap gap-1 border-b border-border" aria-label="รายงาน">
        {TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            aria-current={f.tab === t.id ? "page" : undefined}
            onClick={() => go({ tab: t.id, personId: null })}
            className={cn(
              "-mb-px border-b-2 px-3 py-2 text-sm font-medium",
              f.tab === t.id ? "border-primary text-foreground" : "border-transparent text-muted-foreground hover:text-foreground"
            )}
          >
            {t.label}
          </button>
        ))}
      </nav>
      <FilterBar
        filters={f}
        teams={data.teams}
        projects={data.projectOptions}
        today={data.today}
        onChange={go}
        requireProject={f.tab === "project"}
      />

      {f.tab === "summary" ? (
        <SummaryReport data={data} projectById={projectById} onPerson={(id) => go({ personId: id })} exportCsv={() =>
          download(`${fileBase}.csv`, toCsv(
            ["รหัสพนักงาน", "ชื่อ-สกุล", "ชื่อเล่น", "ทีม", "ชั่วโมงทำงาน", "ชั่วโมงลา", "ชั่วโมงที่ควรมี", "วันที่ไม่ได้กรอก"],
            data.summary.map((r) => [r.person.empCode, r.person.fullName, r.person.nickname, r.person.team, r.workHours, r.leaveHours, r.expectedHours, r.missingDays.join(" ")])
          ))
        } />
      ) : null}

      {f.tab === "allocation" ? (
        <AllocationReport data={data} unit={f.unit} onUnit={(unit) => go({ unit })} exportCsv={() => {
          const cols = data.projects.filter((p) => data.allocation.some((r) => r.cells[p.id]))
          download(`${fileBase}.csv`, toCsv(
            ["ชื่อ", "ทีม", "รวมชั่วโมง", ...cols.flatMap((p) => [`${p.code} ชม.`, `${p.code} %`, `${p.code} แผน %`])],
            data.allocation.map((r) => [r.person.fullName, r.person.team, r.total, ...cols.flatMap((p) => {
              const c = r.cells[p.id]
              return [c?.hours ?? 0, c?.pct ?? 0, c?.plannedPct ?? ""]
            })])
          ))
        }} />
      ) : null}

      {f.tab === "project" ? (
        <ProjectReport effort={data.effort} exportCsv={() =>
          data.effort &&
          download(`${fileBase}.csv`, toCsv(
            ["กลุ่ม", "รหัส task", "task", "ชั่วโมง", "จำนวนคน", "วันแรก", "วันล่าสุด", "เริ่มตามแผน", "สิ้นสุดตามแผน", "หมายเหตุ"],
            data.effort.groups.flatMap((g) => g.tasks.map((t) => [g.name, t.task.code, t.task.title, t.hours, t.people, t.first, t.last, t.task.startDate, t.task.endDate, t.flags.join(" ")]))
          ))
        } />
      ) : null}

      {f.tab === "commits" ? (
        <CommitsReport rows={data.vs} projectById={projectById} exportCsv={() =>
          download(`${fileBase}.csv`, toCsv(
            ["ชื่อ", "วันที่", "โครงการ", "ชั่วโมง", "push/merge", "สถานะ"],
            data.vs.map((r) => [r.person.fullName, r.date, projectById.get(r.projectId)?.code, r.hours, r.commits, r.flag ?? ""])
          ))
        } />
      ) : null}
    </div>
  )
}

// ── Report 1 ────────────────────────────────────────────────────────────────

function SummaryReport({
  data,
  projectById,
  onPerson,
  exportCsv,
}: {
  data: ReportsData
  projectById: Map<string, RProject>
  onPerson: (id: string) => void
  exportCsv: () => void
}) {
  const total = data.slices.reduce((s, x) => s + x.hours, 0)
  return (
    <div className="grid gap-4 lg:grid-cols-[1fr_20rem]">
      <Card className="py-0">
        <CardHeader className="flex flex-row items-center justify-between pt-4">
          <CardTitle>ชั่วโมงรายคน</CardTitle>
          <ExportButton onClick={exportCsv} />
        </CardHeader>
        <CardContent className="px-0">
          <Table>
            <thead>
              <tr>
                <Th>รหัส</Th>
                <Th>ชื่อ-สกุล</Th>
                <Th>ชื่อเล่น</Th>
                <Th>ทีม</Th>
                <Th className="text-right">ชั่วโมง</Th>
                <Th className="text-right">ควรมี</Th>
              </tr>
            </thead>
            <tbody>
              {data.summary.length === 0 ? (
                <EmptyRow colSpan={6}>ไม่มีข้อมูล</EmptyRow>
              ) : (
                [...data.summary]
                  .sort((a, b) => b.workHours - a.workHours)
                  .map((r) => (
                    <tr key={r.person.id} className="hover:bg-muted/40">
                      <Td className="text-muted-foreground">{r.person.empCode ?? ""}</Td>
                      <Td>
                        <button type="button" className="font-medium hover:underline" onClick={() => onPerson(r.person.id)}>
                          {r.person.fullName}
                        </button>
                      </Td>
                      <Td>{r.person.nickname ?? ""}</Td>
                      <Td>{r.person.team ?? ""}</Td>
                      <Td className="text-right tabular-nums">
                        <span className="inline-flex items-center gap-1">
                          {r.warn ? (
                            <AlertTriangleIcon
                              className="size-3.5 text-warning"
                              aria-label={`ขาด ${Math.max(0, r.expectedHours - r.workHours)} ชม., ไม่ได้กรอก ${r.missingDays.length} วัน`}
                            />
                          ) : null}
                          {r.workHours}
                        </span>
                      </Td>
                      <Td className="text-right tabular-nums text-muted-foreground">
                        {r.expectedHours}
                        {r.leaveHours ? <span className="block text-[10px]">ลา {r.leaveHours}</span> : null}
                      </Td>
                    </tr>
                  ))
              )}
            </tbody>
          </Table>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>ชั่วโมงตามโครงการ</CardTitle>
        </CardHeader>
        <CardContent>
          {data.slices.length === 0 ? (
            <p className="text-sm text-muted-foreground">ไม่มีข้อมูล</p>
          ) : (
            <>
              <div className="relative h-56">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie data={data.slices} dataKey="hours" nameKey="project.code" innerRadius="58%" outerRadius="90%" paddingAngle={1} stroke="var(--background)">
                      {data.slices.map((s) => (
                        <Cell key={s.project.id} fill={s.project.color} />
                      ))}
                    </Pie>
                    <Tooltip formatter={(v, _n, item) => [`${v} ชม. (${(item.payload as ProjectSlice).pct}%)`, (item.payload as ProjectSlice).project.code]} />
                  </PieChart>
                </ResponsiveContainer>
                <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
                  <span className="text-2xl font-semibold tabular-nums">{total}</span>
                  <span className="text-xs text-muted-foreground">ชม.</span>
                </div>
              </div>
              <ul className="mt-3 flex flex-col gap-1 text-sm">
                {data.slices.map((s) => (
                  <li key={s.project.id} className="flex items-center gap-2">
                    <span className="size-2.5 rounded-full" style={{ backgroundColor: s.project.color }} />
                    <span className="min-w-0 flex-1 truncate">{s.project.code}</span>
                    <span className="tabular-nums">
                      {s.hours} ({s.pct}%)
                    </span>
                  </li>
                ))}
              </ul>
            </>
          )}
        </CardContent>
      </Card>

      {data.daily ? (
        <Card className="py-0 lg:col-span-2">
          <CardHeader className="pt-4">
            <CardTitle>รายวัน — {data.daily.name}</CardTitle>
          </CardHeader>
          <CardContent className="px-0">
            <Table>
              <thead>
                <tr>
                  <Th>วันที่</Th>
                  <Th>โครงการ</Th>
                  <Th className="text-right">ทำงาน</Th>
                  <Th className="text-right">ลา</Th>
                  <Th>สถานะ</Th>
                </tr>
              </thead>
              <tbody>
                {data.daily.rows
                  .filter((r) => r.status !== "future")
                  .map((r) => (
                    <tr key={r.date} className={r.status === "off" ? "text-muted-foreground" : undefined}>
                      <Td className="whitespace-nowrap">{formatThaiDate(r.date)}</Td>
                      <Td className="text-xs">
                        {Object.entries(r.byProject)
                          .map(([id, h]) => `${projectById.get(id)?.code ?? "?"} ${h}`)
                          .join(", ")}
                      </Td>
                      <Td className="text-right tabular-nums">{r.work || ""}</Td>
                      <Td className="text-right tabular-nums">{r.leave || ""}</Td>
                      <Td>
                        {r.status === "missing" ? <Badge variant="destructive-light">ไม่ได้กรอก</Badge> : null}
                        {r.status === "short" ? <Badge variant="warning-light">ไม่ครบ</Badge> : null}
                      </Td>
                    </tr>
                  ))}
              </tbody>
            </Table>
          </CardContent>
        </Card>
      ) : null}
    </div>
  )
}

// ── Report 2 ────────────────────────────────────────────────────────────────

function AllocationReport({
  data,
  unit,
  onUnit,
  exportCsv,
}: {
  data: ReportsData
  unit: "pct" | "hours"
  onUnit: (u: "pct" | "hours") => void
  exportCsv: () => void
}) {
  const cols = data.projects.filter((p) => data.allocation.some((r) => r.cells[p.id]))
  return (
    <Card className="py-0">
      <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2 pt-4">
        <CardTitle>คน × โครงการ</CardTitle>
        <div className="flex items-center gap-2">
          <div className="flex rounded-lg bg-muted p-0.5 text-xs">
            {(["pct", "hours"] as const).map((u) => (
              <button
                key={u}
                type="button"
                aria-pressed={unit === u}
                onClick={() => onUnit(u)}
                className={cn("rounded-md px-2 py-1", unit === u && "bg-background shadow-sm")}
              >
                {u === "pct" ? "%" : "ชั่วโมง"}
              </button>
            ))}
          </div>
          <ExportButton onClick={exportCsv} />
        </div>
      </CardHeader>
      <CardContent className="px-0">
        <Table>
          <thead>
            <tr>
              <Th>ชื่อ</Th>
              {cols.map((p) => (
                <Th key={p.id} className="text-center">
                  <span className="mr-1 inline-block size-2 rounded-full" style={{ backgroundColor: p.color }} />
                  {p.code}
                </Th>
              ))}
              <Th className="text-right">รวม ชม.</Th>
            </tr>
          </thead>
          <tbody>
            {data.allocation.length === 0 ? (
              <EmptyRow colSpan={cols.length + 2}>ไม่มีข้อมูล</EmptyRow>
            ) : (
              data.allocation.map((r) => (
                <tr key={r.person.id}>
                  <Td className="font-medium whitespace-nowrap">{r.person.fullName}</Td>
                  {cols.map((p) => {
                    const c = r.cells[p.id]
                    return (
                      <Td
                        key={p.id}
                        className={cn("text-center tabular-nums", c?.flag && "bg-destructive/10 text-destructive")}
                        title={
                          c?.flag === "not_member"
                            ? "กรอกโครงการที่ไม่ได้เป็นสมาชิก"
                            : c?.plannedPct !== null && c?.plannedPct !== undefined
                              ? `แผน ${c.plannedPct}%`
                              : undefined
                        }
                      >
                        {c ? (
                          <span className="inline-flex items-center gap-1">
                            {c.flag ? <AlertTriangleIcon className="size-3" aria-hidden="true" /> : null}
                            {unit === "pct" ? `${c.pct}%` : c.hours}
                            {c.plannedPct !== null ? <span className="text-[10px] text-muted-foreground">/{c.plannedPct}</span> : null}
                          </span>
                        ) : (
                          ""
                        )}
                      </Td>
                    )
                  })}
                  <Td className="text-right tabular-nums">{r.total}</Td>
                </tr>
              ))
            )}
          </tbody>
        </Table>
        <p className="px-4 py-3 text-xs text-muted-foreground">
          ตัวเลข /n = allocation ตามแผน · สีแดง = ต่างจากแผนเกิน 20 จุด หรือกรอกโครงการที่ไม่ได้เป็นสมาชิก
        </p>
      </CardContent>
    </Card>
  )
}

// ── Report 3 ────────────────────────────────────────────────────────────────

const FLAG_LABEL = {
  before_start: "ลงเวลาก่อนเริ่มตามแผน",
  after_end: "ลงเวลาหลังสิ้นสุดตามแผน",
  no_hours: "ถึงช่วงแผนแล้วแต่ยังไม่มีใครลงเวลา",
}

function ProjectReport({ effort, exportCsv }: { effort: ProjectEffort | null; exportCsv: () => void }) {
  if (!effort) return <p className="text-sm text-muted-foreground">เลือกโครงการเพื่อดูชั่วโมงต่อ task</p>
  return (
    <Card className="py-0">
      <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2 pt-4">
        <div className="flex flex-wrap gap-2 text-sm">
          <Badge variant="outline">รวม {effort.totalHours} ชม.</Badge>
          <Badge variant="outline">{effort.people} คน</Badge>
          {effort.first ? (
            <Badge variant="outline">
              {formatThaiDate(effort.first)} – {formatThaiDate(effort.last!)}
            </Badge>
          ) : null}
          {effort.unassignedHours ? <Badge variant="warning-light">ไม่ระบุ task {effort.unassignedHours} ชม.</Badge> : null}
        </div>
        <ExportButton onClick={exportCsv} />
      </CardHeader>
      <CardContent className="px-0">
        <Table>
          <thead>
            <tr>
              <Th className="w-16">#</Th>
              <Th>Task</Th>
              <Th className="text-right">ชม.</Th>
              <Th className="text-right">คน</Th>
              <Th>ลงเวลา</Th>
              <Th>แผน</Th>
            </tr>
          </thead>
          <tbody>
            {effort.groups.map((g) => (
              <GroupRows key={g.code ?? "-"} group={g} />
            ))}
          </tbody>
        </Table>
      </CardContent>
    </Card>
  )
}

function GroupRows({ group: g }: { group: ProjectEffort["groups"][number] }) {
  return (
    <>
      <tr className="bg-muted/40">
        <td colSpan={2} className="px-3 py-1.5 text-xs font-semibold">
          {g.code ? `${g.code}. ` : ""}
          {g.name}
        </td>
        <td className="px-3 py-1.5 text-right text-xs font-semibold tabular-nums">{g.hours}</td>
        <td colSpan={3} />
      </tr>
      {g.tasks.map((t) => (
        <tr key={t.task.id}>
          <Td className="text-muted-foreground tabular-nums">{t.task.code}</Td>
          <Td>
            {t.task.title}
            {t.flags.map((f) => (
              <Badge key={f} variant={f === "no_hours" ? "warning-light" : "destructive-light"} className="ml-2">
                {FLAG_LABEL[f]}
              </Badge>
            ))}
          </Td>
          <Td className="text-right tabular-nums">{t.hours || ""}</Td>
          <Td className="text-right tabular-nums">{t.people || ""}</Td>
          <Td className="text-xs whitespace-nowrap tabular-nums">{t.first ? `${t.first} – ${t.last}` : ""}</Td>
          <Td className="text-xs whitespace-nowrap text-muted-foreground tabular-nums">
            {t.task.startDate ?? "?"} – {t.task.endDate ?? "?"}
          </Td>
        </tr>
      ))}
    </>
  )
}

// ── Report 4 ────────────────────────────────────────────────────────────────

function CommitsReport({
  rows,
  projectById,
  exportCsv,
}: {
  rows: VsRow[]
  projectById: Map<string, RProject>
  exportCsv: () => void
}) {
  const flagged = rows.filter((r) => r.flag)
  return (
    <Card className="py-0">
      <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2 pt-4">
        <CardTitle>
          ชั่วโมงที่กรอก vs push/merge <span className="text-sm font-normal text-muted-foreground">(ไม่ตรงกัน {flagged.length} รายการ)</span>
        </CardTitle>
        <ExportButton onClick={exportCsv} />
      </CardHeader>
      <CardContent className="px-0">
        <Table>
          <thead>
            <tr>
              <Th>ชื่อ</Th>
              <Th>วันที่</Th>
              <Th>โครงการ</Th>
              <Th className="text-right">ชม.</Th>
              <Th className="text-right">Push/Merge</Th>
              <Th />
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 ? (
              <EmptyRow colSpan={6}>ไม่มีข้อมูล</EmptyRow>
            ) : (
              rows.map((r) => (
                <tr key={`${r.person.id}|${r.date}|${r.projectId}`} className={r.flag ? "bg-warning/5" : undefined}>
                  <Td className="whitespace-nowrap">{r.person.fullName}</Td>
                  <Td className="whitespace-nowrap">
                    <Link href={`/timesheet?date=${r.date}`} className="hover:underline">
                      {formatThaiDate(r.date)}
                    </Link>
                  </Td>
                  <Td>{projectById.get(r.projectId)?.code ?? "?"}</Td>
                  <Td className="text-right tabular-nums">{r.hours || ""}</Td>
                  <Td className="text-right tabular-nums">
                    {r.commits ? (
                      r.urls[0] ? (
                        <a href={r.urls[0]} target="_blank" rel="noreferrer" className="hover:underline">
                          {r.commits}
                        </a>
                      ) : (
                        r.commits
                      )
                    ) : (
                      ""
                    )}
                  </Td>
                  <Td>
                    {r.flag === "commit_no_hours" ? <Badge variant="warning-light">มี push/merge แต่ไม่ได้ลงชั่วโมง</Badge> : null}
                    {r.flag === "hours_no_commit" ? <Badge variant="info-light">ลงชั่วโมงแต่ไม่มี push/merge</Badge> : null}
                  </Td>
                </tr>
              ))
            )}
          </tbody>
        </Table>
      </CardContent>
    </Card>
  )
}
