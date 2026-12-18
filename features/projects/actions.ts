"use server"

import { revalidatePath } from "next/cache"
import { z } from "zod"

import {
  dbError,
  optionalDate,
  optionalText,
  zodError,
  type ActionResult,
} from "@/lib/actions"
import { diffPlan, type PlanDiff } from "@/lib/excel-plan/diff"
import {
  DEFAULT_PLAN_MAPPING,
  parsePlan,
  type ParseWarning,
  type PlanMapping,
} from "@/lib/excel-plan/parse"
import { openSheet } from "@/lib/excel-plan/read-xlsx"
import { nowIso, writeAudit } from "@/lib/audit"
import { getSessionProfile } from "@/lib/auth/session"
import { createClient } from "@/lib/supabase/server"

const whoId = async () => (await getSessionProfile())?.id ?? null

// ── Project ──

const projectSchema = z
  .object({
    code: z.string().trim().min(1, "กรุณากรอกรหัสโครงการ").max(40),
    name: z.string().trim().min(1, "กรุณากรอกชื่อโครงการ"),
    customer: optionalText,
    type: z.enum(["Project", "MA", "CR", "Internal"]),
    status: z.enum(["active", "closed"]),
    color: z.string().regex(/^#[0-9a-fA-F]{6}$/, "สีไม่ถูกต้อง"),
    start_date: optionalDate,
    end_date: optionalDate,
    task_code_pattern: optionalText.refine((v) => {
      if (!v) return true
      try {
        return new RegExp(`${v}|`).exec("")!.length > 1
      } catch {
        return false
      }
    }, "regex ไม่ถูกต้อง หรือไม่มี capture group ( ) สำหรับรหัส task"),
  })
  .refine((v) => !v.start_date || !v.end_date || v.end_date >= v.start_date, {
    message: "วันสิ้นสุดต้องไม่ก่อนวันเริ่ม",
    path: ["end_date"],
  })

export type ProjectInput = z.input<typeof projectSchema>

export async function saveProject(
  id: string | null,
  input: ProjectInput
): Promise<ActionResult<{ id: string }>> {
  const parsed = projectSchema.safeParse(input)
  if (!parsed.success) return zodError(parsed.error)
  const supabase = await createClient()
  const old = id ? (await supabase.from("projects").select("*").eq("id", id).single()).data : null
  const { data, error } = id
    ? await supabase.from("projects").update({ ...parsed.data, updated_at: nowIso() }).eq("id", id).select("*").single()
    : await supabase.from("projects").insert(parsed.data).select("*").single()
  if (error) return dbError(error)
  await writeAudit(await whoId(), [
    { table: "projects", recordId: data.id, action: id ? "update" : "insert", oldValue: old, newValue: data },
  ])
  revalidatePath("/projects")
  return { ok: true, data: { id: data.id }, message: "บันทึกโครงการแล้ว" }
}

// ── Members ──

const memberSchema = z
  .object({
    profile_id: z.string().uuid("เลือกผู้ใช้"),
    is_pm: z.boolean(),
    allocation_pct: z.coerce.number().min(0).max(100),
    start_date: optionalDate,
    end_date: optionalDate,
  })
  .refine((v) => !v.start_date || !v.end_date || v.end_date >= v.start_date, {
    message: "วันสิ้นสุดต้องไม่ก่อนวันเริ่ม",
    path: ["end_date"],
  })

export type MemberInput = z.input<typeof memberSchema>

export async function saveMember(
  projectId: string,
  memberId: string | null,
  input: MemberInput
): Promise<ActionResult> {
  const parsed = memberSchema.safeParse(input)
  if (!parsed.success) return zodError(parsed.error)
  const supabase = await createClient()
  const old = memberId
    ? (await supabase.from("project_members").select("*").eq("id", memberId).eq("project_id", projectId).single()).data
    : null
  const { data, error } = memberId
    ? await supabase
        .from("project_members")
        .update({ ...parsed.data, updated_at: nowIso() })
        .eq("id", memberId)
        .eq("project_id", projectId)
        .select("*")
    : await supabase
        .from("project_members")
        .insert({ ...parsed.data, project_id: projectId })
        .select("*")
  if (error) return dbError(error)
  // RLS hides rows it refuses (e.g. a PM touching a PM row) — report it
  if (!data?.length) return { ok: false, error: "ไม่มีสิทธิ์แก้สมาชิกคนนี้ (เฉพาะ Admin จัดการ PM)" }
  await writeAudit(await whoId(), [
    { table: "project_members", recordId: data[0].id, action: memberId ? "update" : "insert", oldValue: old, newValue: data[0] },
  ])
  revalidatePath(`/projects/${projectId}`)
  return { ok: true, message: "บันทึกสมาชิกแล้ว" }
}

export async function removeMember(projectId: string, memberId: string): Promise<ActionResult> {
  const supabase = await createClient()
  const { data, error } = await supabase
    .from("project_members")
    .delete()
    .eq("id", memberId)
    .eq("project_id", projectId)
    .select("*")
  if (error) return dbError(error)
  if (!data?.length) return { ok: false, error: "ไม่มีสิทธิ์ลบสมาชิกคนนี้ (เฉพาะ Admin จัดการ PM)" }
  await writeAudit(await whoId(), [{ table: "project_members", recordId: memberId, action: "delete", oldValue: data[0] }])
  revalidatePath(`/projects/${projectId}`)
  return { ok: true }
}

// ── Repos ──

const repoSchema = z.object({
  provider: z.enum(["gitlab", "github"]),
  base_url: z
    .string()
    .trim()
    .url("URL ไม่ถูกต้อง")
    .transform((v) => v.replace(/\/+$/, "")),
  repo_path: z
    .string()
    .trim()
    .min(1, "กรอก path ของ repo เช่น group/project")
    // accept a pasted repo URL too: https://github.com/org/repo(.git)
    .transform((v) =>
      v
        .replace(/^https?:\/\/[^/]+/i, "")
        .replace(/^\/+|\/+$/g, "")
        .replace(/\.git$/, "")
    )
    .refine((v) => v.includes("/"), "ใส่ path เต็มรวมเจ้าของ เช่น org/repo (GitHub) หรือ group/project (GitLab)"),
  external_id: optionalText,
})

export type RepoInput = z.input<typeof repoSchema>

export async function addRepo(projectId: string, input: RepoInput): Promise<ActionResult> {
  const parsed = repoSchema.safeParse(input)
  if (!parsed.success) return zodError(parsed.error)
  const supabase = await createClient()
  const { data, error } = await supabase
    .from("project_repos")
    .insert({ ...parsed.data, project_id: projectId })
    .select("*")
    .single()
  if (error) return dbError(error)
  await writeAudit(await whoId(), [{ table: "project_repos", recordId: data.id, action: "insert", newValue: data }])
  revalidatePath(`/projects/${projectId}`)
  return { ok: true, message: "ผูก repo แล้ว" }
}

export async function removeRepo(projectId: string, repoId: string): Promise<ActionResult> {
  const supabase = await createClient()
  const { data, error } = await supabase
    .from("project_repos")
    .delete()
    .eq("id", repoId)
    .eq("project_id", projectId)
    .select("*")
  if (error) return dbError(error)
  if (data?.[0]) {
    await writeAudit(await whoId(), [{ table: "project_repos", recordId: repoId, action: "delete", oldValue: data[0] }])
  }
  revalidatePath(`/projects/${projectId}`)
  return { ok: true }
}

export type BackfillResult = { fetched: number; pushes: number; merges: number; inserted: number }

/**
 * Called from the server: the browser cannot call the edge function directly
 * (no CORS preflight handling). The function itself checks the caller is an admin.
 */
export async function backfillRepo(input: {
  repoId: string
  since: string
  until: string
}): Promise<ActionResult<BackfillResult>> {
  const supabase = await createClient()
  const { data, error } = await supabase.functions.invoke("git-webhook/backfill", { body: input })
  if (error) {
    const detail = await (error as { context?: Response }).context?.json?.().catch(() => null)
    return { ok: false, error: `Backfill ไม่สำเร็จ: ${detail?.error ?? error.message}` }
  }
  return { ok: true, data: data as BackfillResult }
}

// ── Excel plan import ──

const col = z
  .string()
  .trim()
  .toUpperCase()
  .regex(/^[A-Z]{1,3}$/, "คอลัมน์ต้องเป็นตัวอักษร เช่น B")
const optCol = z
  .string()
  .trim()
  .toUpperCase()
  .transform((v) => (v === "" ? null : v))
  .refine((v) => v === null || /^[A-Z]{1,3}$/.test(v), "คอลัมน์ต้องเป็นตัวอักษร")
  .nullable()

const mappingSchema = z.object({
  sheet: z.string().trim().min(1),
  headerRow: z.coerce.number().int().min(1),
  firstDataRow: z.coerce.number().int().min(1),
  columns: z.object({
    code: col,
    title: col,
    group: optCol,
    status: optCol,
    team: optCol,
    start: optCol,
    end: optCol,
    pct: optCol,
    remark: optCol,
  }),
})

export async function savePlanMapping(
  projectId: string,
  mapping: PlanMapping
): Promise<ActionResult> {
  const parsed = mappingSchema.safeParse(mapping)
  if (!parsed.success) return zodError(parsed.error)
  const supabase = await createClient()
  // projects is admin-write; PMs keep using the mapping an admin set.
  const { data: old } = await supabase.from("projects").select("plan_mapping").eq("id", projectId).single()
  const { error } = await supabase
    .from("projects")
    .update({ plan_mapping: parsed.data, updated_at: nowIso() })
    .eq("id", projectId)
  if (error) return dbError(error)
  await writeAudit(await whoId(), [
    { table: "projects", recordId: projectId, action: "update", oldValue: old, newValue: { plan_mapping: parsed.data } },
  ])
  revalidatePath(`/projects/${projectId}`)
  return { ok: true, message: "บันทึก column mapping แล้ว" }
}

const MAX_BYTES = 5 * 1024 * 1024

async function parseUpload(projectId: string, form: FormData) {
  const file = form.get("file")
  if (!(file instanceof File) || file.size === 0) {
    return { error: "กรุณาเลือกไฟล์ .xlsx" } as const
  }
  if (file.size > MAX_BYTES) return { error: "ไฟล์ใหญ่เกิน 5 MB" } as const
  if (!file.name.toLowerCase().endsWith(".xlsx")) {
    return { error: "รองรับเฉพาะไฟล์ .xlsx" } as const
  }

  const supabase = await createClient()
  const { data: project, error } = await supabase
    .from("projects")
    .select("plan_mapping")
    .eq("id", projectId)
    .single()
  if (error) return { error: "ไม่พบโครงการ" } as const

  const mapping = mappingSchema.safeParse(project.plan_mapping).success
    ? (project.plan_mapping as unknown as PlanMapping)
    : DEFAULT_PLAN_MAPPING

  let opened
  try {
    opened = await openSheet(await file.arrayBuffer(), mapping.sheet)
  } catch {
    return { error: "อ่านไฟล์ Excel ไม่ได้" } as const
  }
  if (!opened.reader) {
    return {
      error: `ไม่พบ sheet "${mapping.sheet}" (มี: ${opened.sheetNames.join(", ")})`,
    } as const
  }
  const result = parsePlan(opened.reader, mapping)
  if (result.tasks.length === 0) {
    return { error: "ไม่พบ task ในไฟล์ — ตรวจ column mapping และแถวเริ่มต้น" } as const
  }

  const { data: existing, error: exErr } = await supabase
    .from("project_tasks")
    .select("id, task_code, title, group_name, start_date, end_date, status, archived")
    .eq("project_id", projectId)
  if (exErr) return { error: exErr.message } as const

  const diff = diffPlan(
    (existing ?? []).map((t) => ({
      id: t.id,
      taskCode: t.task_code,
      title: t.title,
      groupName: t.group_name,
      startDate: t.start_date,
      endDate: t.end_date,
      status: t.status,
      archived: t.archived,
    })),
    result.tasks
  )
  return { supabase, result, diff } as const
}

export type PlanPreview = {
  total: number
  warnings: ParseWarning[]
  diff: Pick<PlanDiff, "changed" | "restored" | "unchanged"> & {
    added: { taskCode: string; title: string; groupName: string | null; startDate: string | null; endDate: string | null }[]
    removed: { taskCode: string; title: string }[]
  }
}

export async function previewPlanImport(
  projectId: string,
  form: FormData
): Promise<ActionResult<PlanPreview>> {
  const r = await parseUpload(projectId, form)
  if ("error" in r) return { ok: false, error: r.error! }
  return {
    ok: true,
    data: {
      total: r.result.tasks.length,
      warnings: r.result.warnings,
      diff: {
        added: r.diff.added.map(({ taskCode, title, groupName, startDate, endDate }) => ({
          taskCode,
          title,
          groupName,
          startDate,
          endDate,
        })),
        changed: r.diff.changed,
        removed: r.diff.removed.map(({ taskCode, title }) => ({ taskCode, title })),
        restored: r.diff.restored,
        unchanged: r.diff.unchanged,
      },
    },
  }
}

/** Upsert by (project_id, task_code); tasks missing from the file are archived
 *  (never deleted — logged hours keep their task). */
export async function applyPlanImport(
  projectId: string,
  form: FormData
): Promise<ActionResult> {
  const r = await parseUpload(projectId, form)
  if ("error" in r) return { ok: false, error: r.error! }
  const { supabase, result, diff } = r

  const rows = result.tasks.map((t) => ({
    project_id: projectId,
    task_code: t.taskCode,
    title: t.title,
    group_code: t.groupCode,
    group_name: t.groupName,
    team: t.team,
    start_date: t.startDate,
    end_date: t.endDate,
    status: t.status,
    pct_complete: t.pctComplete,
    remark: t.remark,
    sort_order: t.sortOrder,
    archived: false,
    updated_at: nowIso(),
  }))
  const { data: before } = await supabase.from("project_tasks").select("*").eq("project_id", projectId)
  const { data: after, error } = await supabase
    .from("project_tasks")
    .upsert(rows, { onConflict: "project_id,task_code" })
    .select("*")
  if (error) return dbError(error)

  let archived: typeof after = []
  if (diff.removed.length) {
    const { data: arch, error: archErr } = await supabase
      .from("project_tasks")
      .update({ archived: true, updated_at: nowIso() })
      .eq("project_id", projectId)
      .in(
        "id",
        diff.removed.map((t) => t.id)
      )
      .select("*")
    if (archErr) return dbError(archErr)
    archived = arch ?? []
  }

  const old = new Map((before ?? []).map((t) => [t.id, t]))
  await writeAudit(
    await whoId(),
    [...(after ?? []), ...(archived ?? [])].map((t) => ({
      table: "project_tasks",
      recordId: t.id,
      action: old.has(t.id) ? ("update" as const) : ("insert" as const),
      oldValue: old.get(t.id) ?? null,
      newValue: t,
    }))
  )

  revalidatePath(`/projects/${projectId}`)
  return {
    ok: true,
    message: `นำเข้าแล้ว: ใหม่ ${diff.added.length}, เปลี่ยน ${diff.changed.length}, archive ${diff.removed.length}`,
  }
}
