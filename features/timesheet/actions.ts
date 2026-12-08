"use server"

import { revalidatePath } from "next/cache"
import { z } from "zod"

import { dbError, zodError, type ActionResult } from "@/lib/actions"
import { isIsoDate, todayBangkok } from "@/lib/dates"
import { createClient } from "@/lib/supabase/server"

const half = z
  .number()
  .positive("ชั่วโมงต้องมากกว่า 0")
  .max(24)
  .refine((h) => Number.isInteger(h * 2), "ชั่วโมงต้องเป็นหน่วย 0.5")

const entrySchema = z.discriminatedUnion("entryType", [
  z.object({
    id: z.string().uuid().optional(),
    entryType: z.literal("work"),
    projectId: z.string().uuid("เลือกโครงการ"),
    taskId: z.string().uuid().nullable(),
    hours: half,
    note: z.string().max(500).default(""),
    source: z.enum(["manual", "accepted_draft"]),
  }),
  z.object({
    id: z.string().uuid().optional(),
    entryType: z.literal("leave"),
    leaveType: z.enum(["vacation", "sick", "personal", "other"], "เลือกประเภทการลา"),
    hours: half,
    note: z.string().max(500).default(""),
    source: z.enum(["manual", "accepted_draft"]),
  }),
])

const daySchema = z.object({
  date: z.string().refine(isIsoDate, "วันที่ไม่ถูกต้อง"),
  entries: z
    .array(entrySchema)
    .refine((rows) => rows.reduce((s, r) => s + r.hours, 0) <= 24, "รวมเกิน 24 ชม."),
})

export type SaveDayInput = z.input<typeof daySchema>

/** Replace the signed-in user's entries for one day (atomic, audited). */
export async function saveDay(input: SaveDayInput): Promise<ActionResult> {
  const parsed = daySchema.safeParse(input)
  if (!parsed.success) return zodError(parsed.error)
  const { date, entries } = parsed.data
  if (date > todayBangkok() && entries.some((e) => e.entryType === "work")) {
    return { ok: false, error: "บันทึกชั่วโมงทำงานล่วงหน้าไม่ได้ (บันทึกวันลาล่วงหน้าได้)" }
  }

  const supabase = await createClient()
  const { error } = await supabase.rpc("save_timesheet_day", {
    p_work_date: date,
    p_entries: entries.map((e) =>
      e.entryType === "work"
        ? { id: e.id ?? "", entry_type: "work", project_id: e.projectId, task_id: e.taskId ?? "", hours: e.hours, note: e.note, source: e.source }
        : { id: e.id ?? "", entry_type: "leave", leave_type: e.leaveType, hours: e.hours, note: e.note, source: e.source }
    ),
  })
  if (error) return dbError(error)
  revalidatePath("/timesheet", "layout")
  return { ok: true, message: "บันทึกแล้ว" }
}

/** Take a push/merge of a shared team git account as mine (one person per event). */
export async function claimSharedGitEvent(eventId: string): Promise<ActionResult> {
  if (!z.string().uuid().safeParse(eventId).success) return { ok: false, error: "รายการไม่ถูกต้อง" }
  const supabase = await createClient()
  const { data, error } = await supabase.rpc("claim_git_event", { p_event_id: eventId })
  if (error) return { ok: false, error: error.message }
  if (!data) return { ok: false, error: "มีคนเลือกรายการนี้ไปแล้ว หรือคุณไม่ได้อยู่ในบัญชีร่วมนี้" }
  return { ok: true }
}

export async function unclaimSharedGitEvent(eventId: string): Promise<ActionResult> {
  if (!z.string().uuid().safeParse(eventId).success) return { ok: false, error: "รายการไม่ถูกต้อง" }
  const supabase = await createClient()
  const { data, error } = await supabase.rpc("unclaim_git_event", { p_event_id: eventId })
  if (error) return { ok: false, error: error.message }
  if (!data) return { ok: false, error: "คืนรายการไม่ได้" }
  return { ok: true }
}
