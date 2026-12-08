"use client"

import { useState, useTransition } from "react"
import { toast } from "sonner"

import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { FormField } from "@/components/app/form-field"
import { NativeSelect } from "@/components/app/native-select"

import { saveProject } from "./actions"
import { PROJECT_TYPES, type ProjectRow } from "./types"

/** Distinct, readable on light and dark — used by donut charts. */
export const PROJECT_COLORS = [
  "#6366f1", "#0ea5e9", "#10b981", "#f59e0b", "#ef4444",
  "#8b5cf6", "#14b8a6", "#f97316", "#ec4899", "#64748b",
]

export function ProjectForm({
  project,
  readOnly,
  onSaved,
}: {
  project: ProjectRow | null
  readOnly?: boolean
  onSaved?: (id: string) => void
}) {
  const [v, setV] = useState({
    code: project?.code ?? "",
    name: project?.name ?? "",
    customer: project?.customer ?? "",
    type: (project?.type ?? "Project") as (typeof PROJECT_TYPES)[number],
    status: (project?.status ?? "active") as "active" | "closed",
    color: project?.color ?? PROJECT_COLORS[0],
    start_date: project?.start_date ?? "",
    end_date: project?.end_date ?? "",
    task_code_pattern: project?.task_code_pattern ?? "",
  })
  const [pending, start] = useTransition()
  const set = <K extends keyof typeof v>(k: K, val: (typeof v)[K]) =>
    setV((p) => ({ ...p, [k]: val }))

  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault()
        start(async () => {
          const res = await saveProject(project?.id ?? null, v)
          if (!res.ok) return void toast.error(res.error)
          toast.success(res.message)
          onSaved?.(res.data!.id)
        })
      }}
    >
      <fieldset disabled={readOnly || pending} className="flex flex-col gap-4">
        <div className="grid grid-cols-[8rem_1fr] gap-3">
          <FormField label="รหัส" htmlFor="p-code">
            <Input id="p-code" required value={v.code} onChange={(e) => set("code", e.target.value)} />
          </FormField>
          <FormField label="ชื่อโครงการ" htmlFor="p-name">
            <Input id="p-name" required value={v.name} onChange={(e) => set("name", e.target.value)} />
          </FormField>
        </div>
        <FormField label="ลูกค้า" htmlFor="p-cust">
          <Input id="p-cust" value={v.customer} onChange={(e) => set("customer", e.target.value)} />
        </FormField>
        <div className="grid grid-cols-2 gap-3">
          <FormField label="ประเภท" htmlFor="p-type">
            <NativeSelect id="p-type" value={v.type} onChange={(e) => set("type", e.target.value as typeof v.type)}>
              {PROJECT_TYPES.map((t) => (
                <option key={t}>{t}</option>
              ))}
            </NativeSelect>
          </FormField>
          <FormField label="สถานะ" htmlFor="p-status">
            <NativeSelect id="p-status" value={v.status} onChange={(e) => set("status", e.target.value as typeof v.status)}>
              <option value="active">Active</option>
              <option value="closed">Closed</option>
            </NativeSelect>
          </FormField>
          <FormField label="วันเริ่ม" htmlFor="p-start">
            <Input id="p-start" type="date" value={v.start_date} onChange={(e) => set("start_date", e.target.value)} />
          </FormField>
          <FormField label="วันสิ้นสุด" htmlFor="p-end">
            <Input id="p-end" type="date" value={v.end_date} onChange={(e) => set("end_date", e.target.value)} />
          </FormField>
        </div>
        <FormField label="สี (ใช้ใน chart)">
          <div className="flex flex-wrap items-center gap-2">
            {PROJECT_COLORS.map((c) => (
              <button
                key={c}
                type="button"
                aria-label={c}
                aria-pressed={v.color === c}
                onClick={() => set("color", c)}
                className="size-7 rounded-full ring-offset-2 ring-offset-background aria-pressed:ring-2 aria-pressed:ring-foreground"
                style={{ backgroundColor: c }}
              />
            ))}
            <input
              type="color"
              aria-label="สีอื่น"
              value={v.color}
              onChange={(e) => set("color", e.target.value)}
              className="size-7 cursor-pointer rounded-full border border-border bg-transparent"
            />
          </div>
        </FormField>
        <FormField
          label="รูปแบบรหัส task ใน commit (regex)"
          htmlFor="p-pattern"
          hint="เว้นว่าง = ค่าเริ่มต้น จับ [6.1], 6.1:, #6.1, feature/6.1-login — ถ้ากำหนดเองต้องมี ( ) หนึ่งกลุ่มครอบรหัส"
        >
          <Input
            id="p-pattern"
            className="font-mono text-xs"
            placeholder="ค่าเริ่มต้น"
            value={v.task_code_pattern}
            onChange={(e) => set("task_code_pattern", e.target.value)}
          />
        </FormField>
        {!readOnly ? (
          <Button type="submit" disabled={pending}>
            บันทึก
          </Button>
        ) : null}
      </fieldset>
    </form>
  )
}
