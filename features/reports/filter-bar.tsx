"use client"

import { useState } from "react"

import { formatThaiMonth } from "@/lib/dates"
import { cn } from "@/lib/utils"
import { NativeSelect } from "@/components/app/native-select"

import type { ReportFilters } from "./load"


function lastMonths(n: number, today: string) {
  const [y, m] = today.split("-").map(Number)
  return Array.from({ length: n }, (_, i) => new Date(Date.UTC(y, m - 1 - i, 1)).toISOString().slice(0, 7)).reverse()
}

function Chip({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={cn(
        "rounded-full border px-2.5 py-0.5 text-xs transition-colors",
        active ? "border-primary bg-primary text-primary-foreground" : "border-border hover:bg-muted"
      )}
    >
      {children}
    </button>
  )
}

export function FilterBar({
  filters,
  teams,
  projects,
  today,
  onChange,
  requireProject,
}: {
  filters: ReportFilters
  teams: string[]
  projects: { id: string; code: string; name: string }[]
  today: string
  onChange: (patch: Partial<ReportFilters>) => void
  requireProject: boolean
}) {
  // day strip: click start, then end (or drag across)
  const [anchor, setAnchor] = useState<number | null>(null)
  const [hover, setHover] = useState<number | null>(null)
  const lo = anchor !== null && hover !== null ? Math.min(anchor, hover) : filters.fromDay
  const hi = anchor !== null && hover !== null ? Math.max(anchor, hover) : filters.toDay

  const toggle = <T,>(list: T[], v: T) => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v])

  return (
    <div className="flex flex-col gap-3 rounded-xl border border-border p-3">
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="w-14 text-xs text-muted-foreground">เดือน</span>
        {lastMonths(12, today).map((m) => (
          <Chip
            key={m}
            active={filters.months.includes(m)}
            onClick={() => {
              const next = toggle(filters.months, m)
              if (next.length) onChange({ months: next })
            }}
          >
            {formatThaiMonth(m)}
          </Chip>
        ))}
      </div>

      <div className="flex items-center gap-2">
        <span className="w-14 shrink-0 text-xs text-muted-foreground">วันที่</span>
        <div
          className="grid flex-1 touch-none grid-cols-[repeat(31,minmax(0,1fr))] gap-px overflow-hidden rounded-md select-none"
          onPointerLeave={() => setHover(null)}
        >
          {Array.from({ length: 31 }, (_, i) => i + 1).map((d) => (
            <button
              key={d}
              type="button"
              aria-label={`วันที่ ${d}`}
              onPointerDown={() => {
                setAnchor(d)
                setHover(d)
              }}
              onPointerEnter={() => anchor !== null && setHover(d)}
              onPointerUp={() => {
                if (anchor === null) return
                onChange({ fromDay: Math.min(anchor, d), toDay: Math.max(anchor, d) })
                setAnchor(null)
                setHover(null)
              }}
              className={cn(
                "h-7 text-[10px] tabular-nums",
                d >= lo && d <= hi ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground hover:bg-muted/70"
              )}
            >
              {d}
            </button>
          ))}
        </div>
        {filters.fromDay !== 1 || filters.toDay !== 31 ? (
          <button type="button" className="text-xs text-muted-foreground underline" onClick={() => onChange({ fromDay: 1, toDay: 31 })}>
            ทั้งเดือน
          </button>
        ) : null}
      </div>

      <div className="flex flex-wrap items-center gap-3">
        {teams.length ? (
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="w-14 text-xs text-muted-foreground">ทีม</span>
            {teams.map((t) => (
              <Chip key={t} active={filters.teams.includes(t)} onClick={() => onChange({ teams: toggle(filters.teams, t) })}>
                {t}
              </Chip>
            ))}
          </div>
        ) : null}
        <div className="ml-auto w-64">
          <NativeSelect
            aria-label="โครงการ"
            value={filters.projectId ?? ""}
            onChange={(e) => onChange({ projectId: e.target.value || null })}
          >
            <option value="">{requireProject ? "— เลือกโครงการ —" : "ทุกโครงการ"}</option>
            {projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.code} · {p.name}
              </option>
            ))}
          </NativeSelect>
        </div>
      </div>
    </div>
  )
}
