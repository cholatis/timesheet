"use client"

import { useMemo, useState, useTransition } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import {
  CalendarDaysIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  CopyIcon,
  GitCommitHorizontalIcon,
  PlusIcon,
  Trash2Icon,
} from "lucide-react"

import { useMounted } from "@/hooks/use-mounted"
import { cn } from "@/lib/utils"
import { addDays, formatThaiDate } from "@/lib/dates"
import { allocate } from "@/lib/draft/engine"
import { Badge } from "@/components/reui/badge"
import { Button, buttonVariants } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Checkbox } from "@/components/ui/checkbox"
import { Input } from "@/components/ui/input"
import { NativeSelect } from "@/components/app/native-select"

import { claimSharedGitEvent, saveDay, unclaimSharedGitEvent } from "./actions"
import { TimesheetViewsNav } from "./views-nav"
import { LEAVE_TYPES, type DayData, type EntryRow, type LeaveType, type ProjectOption, type SharedGitEvent } from "./types"

const DAY_HOURS = 8
const QUICK_HOURS = [1, 2, 4, 8]

let seq = 0
const newKey = () => `n${++seq}`

const REASON: Record<string, { label: string; className: string }> = {
  commit: { label: "💡 push/merge", className: "border-info/20 bg-info/10 text-info-foreground" },
  plan: { label: "📅 ตามแผน", className: "border-success/20 bg-success/10 text-success-foreground" },
  previous: { label: "↺ เหมือนวันก่อน", className: "border-border bg-muted text-muted-foreground" },
}

export function DayCard({ data }: { data: DayData }) {
  // buttons stay disabled until hydrated: a tap before JS loads would do nothing
  const mounted = useMounted()
  const router = useRouter()
  const [rows, setRows] = useState<EntryRow[]>(data.rows)
  const [pending, start] = useTransition()
  const projects = useMemo(() => new Map(data.projects.map((p) => [p.id, p])), [data.projects])

  const total = rows.filter((r) => r.checked).reduce((s, r) => s + (Number(r.hours) || 0), 0)
  const status = total === DAY_HOURS ? "ok" : total < DAY_HOURS ? "short" : "over"
  const others = data.pending.filter((d) => d !== data.date)
  const nextPending = data.pending.find((d) => d > data.date) ?? others[0] ?? null

  const [shared, setShared] = useState<SharedGitEvent[]>(data.shared)
  const [claiming, startClaim] = useTransition()

  /** Claim a shared-account push/merge and add a row for it (hours are the person's call). */
  function claim(e: SharedGitEvent) {
    startClaim(async () => {
      const res = await claimSharedGitEvent(e.id)
      if (!res.ok) {
        toast.error(res.error)
        return void router.refresh()
      }
      setShared((list) => list.map((x) => (x.id === e.id ? { ...x, claimed: true } : x)))
      const commit = { sha: e.id, message: `${e.kind}: ${e.title}`, url: e.url }
      setRows((rs) => {
        const same = rs.find((r) => r.entryType === "work" && r.projectId === e.projectId && r.taskId === e.taskId)
        if (same) {
          return rs.map((r) =>
            r === same
              ? { ...r, checked: true, commitCount: (r.commitCount ?? 0) + 1, commits: [...(r.commits ?? []), commit] }
              : r
          )
        }
        const used = rs.filter((r) => r.checked).reduce((sum, r) => sum + (Number(r.hours) || 0), 0)
        return [
          ...rs,
          {
            key: newKey(),
            entryType: "work",
            projectId: e.projectId,
            taskId: e.taskId,
            leaveType: null,
            hours: Math.max(0.5, DAY_HOURS - used),
            note: "",
            checked: true,
            source: "manual",
            reason: "commit",
            commitCount: 1,
            commits: [commit],
          },
        ]
      })
      toast.success("เลือกเป็นงานของคุณแล้ว — ตรวจชั่วโมงก่อนบันทึก")
    })
  }

  function unclaim(e: SharedGitEvent) {
    startClaim(async () => {
      const res = await unclaimSharedGitEvent(e.id)
      if (!res.ok) return void toast.error(res.error)
      setShared((list) => list.map((x) => (x.id === e.id ? { ...x, claimed: false } : x)))
      toast.success("คืนรายการแล้ว — คนอื่นในทีมเลือกได้")
    })
  }

  const update = (key: string, patch: Partial<EntryRow>) =>
    setRows((rs) => rs.map((r) => (r.key === key ? { ...r, ...patch } : r)))

  function addWork() {
    const first = data.projects.find((p) => p.member) ?? data.projects[0]
    setRows((rs) => [
      ...rs,
      {
        key: newKey(),
        entryType: "work",
        projectId: first?.id ?? null,
        taskId: null,
        leaveType: null,
        hours: Math.max(0.5, DAY_HOURS - total),
        note: "",
        checked: true,
        source: "manual",
      },
    ])
  }

  function leave(hours: number) {
    const leaveRow: EntryRow = {
      key: newKey(),
      entryType: "leave",
      projectId: null,
      taskId: null,
      leaveType: (rows.find((r) => r.entryType === "leave")?.leaveType ?? "vacation") as LeaveType,
      hours,
      note: "",
      checked: true,
      source: "manual",
    }
    const work = rows.filter((r) => r.entryType === "work" && r.checked)
    if (hours >= DAY_HOURS || !work.length) return setRows([leaveRow])
    const scaled = allocate(work.map((r) => r.hours), DAY_HOURS - hours)
    setRows([leaveRow, ...work.map((r, i) => ({ ...r, hours: scaled[i] })).filter((r) => r.hours > 0)])
  }

  function sameAsPrevious() {
    if (!data.previous) return
    const leaveRows = rows.filter((r) => r.entryType === "leave" && r.checked)
    setRows([...leaveRows, ...data.previous.rows.map((r) => ({ ...r, key: newKey() }))])
  }

  function save() {
    const chosen = rows.filter((r) => r.checked && r.hours > 0)
    if (chosen.some((r) => r.entryType === "work" && !r.projectId)) return void toast.error("เลือกโครงการให้ครบทุกแถว")
    start(async () => {
      const res = await saveDay({
        date: data.date,
        entries: chosen.map((r) =>
          r.entryType === "work"
            ? { id: r.id, entryType: "work", projectId: r.projectId!, taskId: r.taskId, hours: Number(r.hours), note: r.note, source: r.source }
            : { id: r.id, entryType: "leave", leaveType: r.leaveType ?? "vacation", hours: Number(r.hours), note: r.note, source: r.source }
        ),
      })
      if (!res.ok) return void toast.error(res.error)
      if (nextPending) {
        toast.success(`บันทึก ${formatThaiDate(data.date)} แล้ว — ไปวันถัดไป`)
        router.push(`/timesheet?date=${nextPending}`)
      } else {
        toast.success("บันทึกแล้ว — ไม่มีวันค้าง 🎉")
        router.refresh()
      }
    })
  }

  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-3">
      <TimesheetViewsNav active="day" date={data.date} />
      {/* Day navigation + pending counter */}
      <div className="flex items-center justify-between gap-2">
        <Link
          aria-label="วันก่อน"
          className={buttonVariants({ variant: "ghost", size: "icon" })}
          href={`/timesheet?date=${addDays(data.date, -1)}`}
        >
          <ChevronLeftIcon />
        </Link>
        <div className="flex flex-col items-center">
          <h1 className="text-lg font-semibold">{formatThaiDate(data.date)}</h1>
          {data.pending.length ? (
            <span className="text-xs text-warning-foreground">ค้างกรอก {data.pending.length} วัน</span>
          ) : (
            <span className="text-xs text-muted-foreground">ไม่มีวันค้าง</span>
          )}
        </div>
        {data.date < data.today ? (
          <Link
            aria-label="วันถัดไป"
            className={buttonVariants({ variant: "ghost", size: "icon" })}
            href={`/timesheet?date=${addDays(data.date, 1)}`}
          >
            <ChevronRightIcon />
          </Link>
        ) : (
          <span className="size-8" />
        )}
      </div>

      {others.length ? (
        <div className="flex flex-wrap justify-center gap-1.5">
          {data.pending.map((d) => (
            <Link
              key={d}
              href={`/timesheet?date=${d}`}
              className={cn(
                "rounded-full border px-2.5 py-0.5 text-xs",
                d === data.date ? "border-primary bg-primary text-primary-foreground" : "border-warning/30 bg-warning/10"
              )}
            >
              {formatThaiDate(d).replace(/\s\d+$/, "")}
            </Link>
          ))}
        </div>
      ) : null}

      {data.skip === "weekend" || data.skip === "holiday" ? (
        <p className="rounded-lg border border-dashed border-border p-3 text-center text-sm text-muted-foreground">
          {data.skip === "holiday" ? `วันหยุด: ${data.holidayName}` : "วันเสาร์-อาทิตย์"} — ไม่ต้องกรอก (กรอกได้ถ้าทำงาน)
        </p>
      ) : null}

      <Card className="gap-0 py-0">
        <CardContent className="flex flex-col gap-0 px-0">
          {/* Total bar */}
          <div
            className={cn(
              "flex items-center justify-between gap-3 rounded-t-xl px-4 py-3 text-sm font-medium",
              status === "ok" && "bg-success/10 text-success-foreground",
              status === "short" && "bg-warning/10 text-warning-foreground",
              status === "over" && "bg-destructive/10 text-destructive"
            )}
          >
            <span>
              รวม <span className="text-lg tabular-nums">{total}</span> / {DAY_HOURS} ชม.
            </span>
            {data.saved ? <Badge variant="success-light">บันทึกแล้ว</Badge> : <Badge variant="warning-light">ยังไม่บันทึก</Badge>}
          </div>

          {/* Day shortcuts */}
          <div className="flex flex-wrap gap-2 border-b border-border px-4 py-3">
            <Button variant="outline" size="sm" disabled={!mounted || !data.previous} onClick={sameAsPrevious}>
              <CopyIcon /> เหมือนวันก่อน
            </Button>
            <Button variant="outline" size="sm" disabled={!mounted} onClick={() => leave(DAY_HOURS)}>
              ลาทั้งวัน
            </Button>
            <Button variant="outline" size="sm" disabled={!mounted} onClick={() => leave(DAY_HOURS / 2)}>
              ลาครึ่งวัน
            </Button>
          </div>

          {rows.length === 0 ? (
            <p className="px-4 py-6 text-center text-sm text-muted-foreground">
              ไม่มีค่าแนะนำ — กด “เพิ่มแถว” เพื่อเลือกโครงการ
            </p>
          ) : (
            <ul className="divide-y divide-border">
              {rows.map((r) => (
                <RowEditor
                  key={r.key}
                  row={r}
                  project={r.projectId ? projects.get(r.projectId) : undefined}
                  projects={data.projects}
                  onChange={(patch) => update(r.key, patch)}
                  onRemove={() => setRows((rs) => rs.filter((x) => x.key !== r.key))}
                />
              ))}
            </ul>
          )}

          <div className="flex items-center justify-between gap-2 border-t border-border px-4 py-3">
            <Button variant="ghost" size="sm" onClick={addWork} disabled={!mounted || !data.projects.length}>
              <PlusIcon /> เพิ่มแถว
            </Button>
            <Link href={`/timesheet/week?start=${data.date}`} className="flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground">
              <CalendarDaysIcon className="size-3.5" /> ดูรายสัปดาห์
            </Link>
          </div>
        </CardContent>
      </Card>

      {shared.length ? (
        <Card className="gap-0 py-0">
          <CardContent className="flex flex-col gap-2 px-4 py-3">
            <div>
              <h2 className="text-sm font-medium">push/merge จากบัญชีร่วมของทีม</h2>
              <p className="text-xs text-muted-foreground">
                บัญชีนี้หลายคนใช้ร่วมกัน — กด “ของฉัน” เฉพาะรายการที่คุณทำ (เลือกได้คนเดียวต่อรายการ)
              </p>
            </div>
            <ul className="flex flex-col divide-y divide-border">
              {shared.map((e) => {
                const p = projects.get(e.projectId)
                return (
                  <li key={e.id} className="flex items-center gap-2 py-2 text-sm">
                    <Badge variant="outline">{e.kind}</Badge>
                    <div className="min-w-0 flex-1">
                      <div className="truncate">
                        {e.url ? (
                          <a href={e.url} target="_blank" rel="noreferrer" className="hover:underline">
                            {e.title}
                          </a>
                        ) : (
                          e.title
                        )}
                      </div>
                      <div className="truncate text-xs text-muted-foreground">
                        {p?.code ?? "?"} · @{e.account}
                      </div>
                    </div>
                    {e.claimed ? (
                      <Button size="sm" variant="ghost" disabled={!mounted || claiming} onClick={() => unclaim(e)}>
                        ✓ ของฉัน · คืน
                      </Button>
                    ) : (
                      <Button size="sm" variant="outline" disabled={!mounted || claiming} onClick={() => claim(e)}>
                        ของฉัน
                      </Button>
                    )}
                  </li>
                )
              })}
            </ul>
          </CardContent>
        </Card>
      ) : null}

      <Button size="lg" className="h-12 text-base" disabled={!mounted || pending} onClick={save}>
        {pending ? "กำลังบันทึก…" : nextPending ? "บันทึก แล้วไปวันถัดไป" : "บันทึก"}
      </Button>
      {!data.projects.length ? (
        <p className="text-center text-xs text-muted-foreground">
          คุณยังไม่ได้เป็นสมาชิกโครงการใด — ติดต่อ PM หรือ Admin
        </p>
      ) : null}
    </div>
  )
}

function RowEditor({
  row,
  project,
  projects,
  onChange,
  onRemove,
}: {
  row: EntryRow
  project: ProjectOption | undefined
  projects: ProjectOption[]
  onChange: (patch: Partial<EntryRow>) => void
  onRemove: () => void
}) {
  const [showCommits, setShowCommits] = useState(false)
  const activeTasks = project?.tasks.filter((t) => t.activeOnDate) ?? []
  const otherTasks = project?.tasks.filter((t) => !t.activeOnDate) ?? []

  return (
    <li className={cn("flex flex-col gap-2 px-4 py-3", !row.checked && "opacity-50")}>
      <div className="flex items-start gap-3">
        <Checkbox
          className="mt-2"
          aria-label="ใช้แถวนี้"
          checked={row.checked}
          onCheckedChange={(c) => onChange({ checked: !!c })}
        />
        <div className="flex min-w-0 flex-1 flex-col gap-2">
          {row.entryType === "work" ? (
            <>
              <div className="flex items-center gap-2">
                {project ? <span className="size-2.5 shrink-0 rounded-full" style={{ backgroundColor: project.color }} /> : null}
                <NativeSelect
                  aria-label="โครงการ"
                  value={row.projectId ?? ""}
                  onChange={(e) => onChange({ projectId: e.target.value || null, taskId: null, source: "manual" })}
                >
                  <option value="">— เลือกโครงการ —</option>
                  {projects.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.code} · {p.name}
                      {p.member ? "" : " (ไม่ได้เป็นสมาชิก)"}
                    </option>
                  ))}
                </NativeSelect>
              </div>
              {project?.tasks.length ? (
                <NativeSelect
                  aria-label="Task"
                  value={row.taskId ?? ""}
                  onChange={(e) => onChange({ taskId: e.target.value || null })}
                >
                  <option value="">— ไม่ระบุ task —</option>
                  {activeTasks.length ? (
                    <optgroup label="อยู่ในช่วงแผนวันนี้">
                      {activeTasks.map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.code} {t.title}
                        </option>
                      ))}
                    </optgroup>
                  ) : null}
                  {otherTasks.length ? (
                    <optgroup label="task อื่น">
                      {otherTasks.map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.code} {t.title}
                        </option>
                      ))}
                    </optgroup>
                  ) : null}
                </NativeSelect>
              ) : null}
            </>
          ) : (
            <NativeSelect
              aria-label="ประเภทการลา"
              value={row.leaveType ?? "vacation"}
              onChange={(e) => onChange({ leaveType: e.target.value as LeaveType })}
            >
              {LEAVE_TYPES.map((l) => (
                <option key={l.value} value={l.value}>
                  {l.label}
                </option>
              ))}
            </NativeSelect>
          )}

          <div className="flex flex-wrap items-center gap-1.5">
            <Input
              aria-label="ชั่วโมง"
              type="number"
              inputMode="decimal"
              min={0.5}
              max={24}
              step={0.5}
              className="w-20 text-right tabular-nums"
              value={row.hours}
              onChange={(e) => onChange({ hours: Number(e.target.value) })}
            />
            <span className="text-xs text-muted-foreground">ชม.</span>
            {QUICK_HOURS.map((h) => (
              <Button
                key={h}
                type="button"
                size="xs"
                variant={row.hours === h ? "default" : "outline"}
                onClick={() => onChange({ hours: h })}
              >
                {h}
              </Button>
            ))}
            {row.reason ? (
              <span className={cn("ml-auto rounded-md border px-1.5 py-0.5 text-[11px]", REASON[row.reason].className)}>
                {row.reason === "commit" ? `💡 push/merge ${row.commitCount} ครั้ง` : REASON[row.reason].label}
              </span>
            ) : null}
          </div>

          <Input
            aria-label="หมายเหตุ"
            placeholder="หมายเหตุ (ไม่บังคับ)"
            className="text-xs"
            value={row.note}
            onChange={(e) => onChange({ note: e.target.value })}
          />

          {row.commits?.length ? (
            <div>
              <button
                type="button"
                className="flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground"
                onClick={() => setShowCommits((s) => !s)}
              >
                <GitCommitHorizontalIcon className="size-3.5" />
                {showCommits ? "ซ่อน push/merge" : `ดู push/merge (${row.commits.length})`}
              </button>
              {showCommits ? (
                <ul className="mt-1 flex flex-col gap-0.5 text-xs">
                  {row.commits.map((c) => (
                    <li key={c.sha} className="truncate">
                      {c.url ? (
                        <a href={c.url} target="_blank" rel="noreferrer" className="hover:underline">
                          {c.message}
                        </a>
                      ) : (
                        c.message
                      )}
                    </li>
                  ))}
                </ul>
              ) : null}
            </div>
          ) : null}
        </div>
        <Button variant="ghost" size="icon-sm" aria-label="ลบแถว" onClick={onRemove}>
          <Trash2Icon />
        </Button>
      </div>
    </li>
  )
}
