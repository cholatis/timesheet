"use server"

import { revalidatePath } from "next/cache"
import { z } from "zod"

import { dbError, zodError, type ActionResult } from "@/lib/actions"
import { parseHolidayCsv } from "@/lib/holidays-csv"
import { writeAudit } from "@/lib/audit"
import { getSessionProfile } from "@/lib/auth/session"
import { createClient } from "@/lib/supabase/server"

const holidaySchema = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "เลือกวันที่"),
  name: z.string().trim().min(1, "กรอกชื่อวันหยุด"),
})

export async function saveHoliday(input: z.input<typeof holidaySchema>): Promise<ActionResult> {
  const parsed = holidaySchema.safeParse(input)
  if (!parsed.success) return zodError(parsed.error)
  const supabase = await createClient()
  const { data: old } = await supabase.from("holidays").select("*").eq("date", parsed.data.date).maybeSingle()
  const { error } = await supabase.from("holidays").upsert(parsed.data)
  if (error) return dbError(error)
  await writeAudit((await getSessionProfile())?.id ?? null, [
    { table: "holidays", recordId: parsed.data.date, action: old ? "update" : "insert", oldValue: old, newValue: parsed.data },
  ])
  revalidatePath("/holidays")
  return { ok: true, message: "บันทึกแล้ว" }
}

export async function deleteHoliday(date: string): Promise<ActionResult> {
  const supabase = await createClient()
  const { data, error } = await supabase.from("holidays").delete().eq("date", date).select("*")
  if (error) return dbError(error)
  if (data?.[0]) {
    await writeAudit((await getSessionProfile())?.id ?? null, [
      { table: "holidays", recordId: date, action: "delete", oldValue: data[0] },
    ])
  }
  revalidatePath("/holidays")
  return { ok: true }
}

export async function importHolidays(csv: string): Promise<ActionResult> {
  const { rows, errors } = parseHolidayCsv(csv)
  if (errors.length) {
    return {
      ok: false,
      error: errors
        .slice(0, 5)
        .map((e) => `บรรทัด ${e.line}: ${e.message}`)
        .join(" · "),
    }
  }
  if (!rows.length) return { ok: false, error: "ไม่พบข้อมูลวันหยุด" }
  const supabase = await createClient()
  const { data: before } = await supabase.from("holidays").select("*").in("date", rows.map((r) => r.date))
  const { error } = await supabase.from("holidays").upsert(rows)
  if (error) return dbError(error)
  const old = new Map((before ?? []).map((h) => [h.date, h]))
  await writeAudit(
    (await getSessionProfile())?.id ?? null,
    rows.map((r) => ({
      table: "holidays",
      recordId: r.date,
      action: old.has(r.date) ? ("update" as const) : ("insert" as const),
      oldValue: old.get(r.date) ?? null,
      newValue: r,
    }))
  )
  revalidatePath("/holidays")
  return { ok: true, message: `นำเข้า ${rows.length} วัน` }
}
