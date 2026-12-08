"use client"

import { useRef, useState, useTransition } from "react"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import { FileSpreadsheetIcon } from "lucide-react"

import { Badge } from "@/components/reui/badge"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { FormField } from "@/components/app/form-field"
import type { PlanColumn, PlanMapping } from "@/lib/excel-plan/parse"

import { applyPlanImport, previewPlanImport, savePlanMapping, type PlanPreview } from "./actions"

const COLUMN_LABELS: Record<PlanColumn, string> = {
  code: "# (รหัส)",
  group: "Workstream",
  title: "Key Tasks",
  status: "Actual Status",
  team: "Team",
  start: "Start Date",
  end: "End Date",
  pct: "% Complete",
  remark: "Remark",
}

export function ImportTab({
  projectId,
  mapping,
  canEditMapping,
}: {
  projectId: string
  mapping: PlanMapping
  canEditMapping: boolean
}) {
  const router = useRouter()
  const fileRef = useRef<HTMLInputElement>(null)
  const [file, setFile] = useState<File | null>(null)
  const [preview, setPreview] = useState<PlanPreview | null>(null)
  const [pending, start] = useTransition()

  function form() {
    const fd = new FormData()
    fd.set("file", file!)
    return fd
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-3">
        <p className="text-sm text-muted-foreground">
          อัปโหลดไฟล์ Master Plan (.xlsx) — นำเข้าเฉพาะแถวรหัส <code>x.y</code>; task ที่หายจากไฟล์จะถูก archive
          (ชั่วโมงที่บันทึกไว้ไม่หาย)
        </p>
        <div className="flex flex-wrap items-center gap-2">
          <input
            ref={fileRef}
            type="file"
            accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
            className="hidden"
            onChange={(e) => {
              setFile(e.target.files?.[0] ?? null)
              setPreview(null)
            }}
          />
          <Button variant="outline" onClick={() => fileRef.current?.click()}>
            <FileSpreadsheetIcon /> เลือกไฟล์
          </Button>
          <span className="text-sm text-muted-foreground">{file?.name ?? "ยังไม่ได้เลือกไฟล์"}</span>
          <Button
            disabled={!file || pending}
            onClick={() =>
              start(async () => {
                const res = await previewPlanImport(projectId, form())
                if (!res.ok) return void toast.error(res.error)
                setPreview(res.data!)
              })
            }
          >
            ตรวจสอบก่อนนำเข้า
          </Button>
        </div>
      </div>

      {preview ? (
        <div className="flex flex-col gap-4 rounded-lg border border-border p-4">
          <div className="flex flex-wrap gap-2 text-sm">
            <Badge variant="outline">ในไฟล์ {preview.total}</Badge>
            <Badge variant="success-light">ใหม่ {preview.diff.added.length}</Badge>
            <Badge variant="info-light">เปลี่ยน {preview.diff.changed.length}</Badge>
            <Badge variant="warning-light">หายจากไฟล์ (archive) {preview.diff.removed.length}</Badge>
            {preview.diff.restored.length ? (
              <Badge variant="primary-light">กลับมา {preview.diff.restored.length}</Badge>
            ) : null}
            <Badge variant="outline">ไม่เปลี่ยน {preview.diff.unchanged}</Badge>
          </div>

          {preview.warnings.length ? (
            <Section title="คำเตือน">
              {preview.warnings.map((w, i) => (
                <li key={i}>
                  แถว {w.row}: {w.message}
                </li>
              ))}
            </Section>
          ) : null}
          {preview.diff.added.length ? (
            <Section title="Task ใหม่">
              {preview.diff.added.map((t) => (
                <li key={t.taskCode}>
                  <span className="tabular-nums text-muted-foreground">{t.taskCode}</span> {t.title}{" "}
                  <span className="text-muted-foreground">
                    ({t.startDate ?? "?"} – {t.endDate ?? "?"})
                  </span>
                </li>
              ))}
            </Section>
          ) : null}
          {preview.diff.changed.length ? (
            <Section title="เปลี่ยนแปลง">
              {preview.diff.changed.map((c) => (
                <li key={c.taskCode}>
                  <span className="tabular-nums text-muted-foreground">{c.taskCode}</span>{" "}
                  {c.fields.map((f) => `${f.field}: ${f.from ?? "–"} → ${f.to ?? "–"}`).join(", ")}
                </li>
              ))}
            </Section>
          ) : null}
          {preview.diff.removed.length ? (
            <Section title="หายจากไฟล์ → archive">
              {preview.diff.removed.map((t) => (
                <li key={t.taskCode}>
                  <span className="tabular-nums text-muted-foreground">{t.taskCode}</span> {t.title}
                </li>
              ))}
            </Section>
          ) : null}

          <div className="flex gap-2">
            <Button
              disabled={pending}
              onClick={() =>
                start(async () => {
                  const res = await applyPlanImport(projectId, form())
                  if (!res.ok) return void toast.error(res.error)
                  toast.success(res.message)
                  setPreview(null)
                  setFile(null)
                  if (fileRef.current) fileRef.current.value = ""
                  router.refresh()
                })
              }
            >
              ยืนยันนำเข้า
            </Button>
            <Button variant="ghost" onClick={() => setPreview(null)}>
              ยกเลิก
            </Button>
          </div>
        </div>
      ) : null}

      <MappingEditor projectId={projectId} mapping={mapping} canEdit={canEditMapping} />
    </div>
  )
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-1">
      <h4 className="text-sm font-medium">{title}</h4>
      <ul className="max-h-56 overflow-y-auto text-sm">{children}</ul>
    </div>
  )
}

function MappingEditor({
  projectId,
  mapping,
  canEdit,
}: {
  projectId: string
  mapping: PlanMapping
  canEdit: boolean
}) {
  const [m, setM] = useState(mapping)
  const [pending, start] = useTransition()

  return (
    <details className="rounded-lg border border-border p-4">
      <summary className="cursor-pointer text-sm font-medium">Column mapping (layout ของไฟล์)</summary>
      <form
        className="mt-4 flex flex-col gap-4"
        onSubmit={(e) => {
          e.preventDefault()
          start(async () => {
            const res = await savePlanMapping(projectId, m)
            if (!res.ok) return void toast.error(res.error)
            toast.success(res.message)
          })
        }}
      >
        <fieldset disabled={!canEdit || pending} className="flex flex-col gap-4">
          <div className="grid grid-cols-3 gap-3">
            <FormField label="Sheet" htmlFor="map-sheet">
              <Input id="map-sheet" value={m.sheet} onChange={(e) => setM({ ...m, sheet: e.target.value })} />
            </FormField>
            <FormField label="แถว header" htmlFor="map-header">
              <Input id="map-header" type="number" min={1} value={m.headerRow} onChange={(e) => setM({ ...m, headerRow: Number(e.target.value) })} />
            </FormField>
            <FormField label="แถวแรกของข้อมูล" htmlFor="map-first">
              <Input id="map-first" type="number" min={1} value={m.firstDataRow} onChange={(e) => setM({ ...m, firstDataRow: Number(e.target.value) })} />
            </FormField>
          </div>
          <div className="grid grid-cols-3 gap-3 sm:grid-cols-5">
            {(Object.keys(COLUMN_LABELS) as PlanColumn[]).map((k) => (
              <FormField key={k} label={COLUMN_LABELS[k]} htmlFor={`map-${k}`}>
                <Input
                  id={`map-${k}`}
                  className="uppercase"
                  maxLength={3}
                  required={k === "code" || k === "title"}
                  value={m.columns[k] ?? ""}
                  onChange={(e) => setM({ ...m, columns: { ...m.columns, [k]: e.target.value || null } })}
                />
              </FormField>
            ))}
          </div>
          {canEdit ? (
            <Button type="submit" variant="outline" className="self-start">
              บันทึก mapping
            </Button>
          ) : (
            <p className="text-xs text-muted-foreground">เฉพาะ Admin แก้ mapping ได้</p>
          )}
        </fieldset>
      </form>
    </details>
  )
}
