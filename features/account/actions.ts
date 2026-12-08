"use server"

import { revalidatePath } from "next/cache"
import { z } from "zod"

import { dbError, optionalText, zodError, type ActionResult } from "@/lib/actions"
import { nowIso, writeAudit } from "@/lib/audit"
import { getSessionProfile } from "@/lib/auth/session"
import { createClient } from "@/lib/supabase/server"

const selfSchema = z.object({
  nickname: optionalText,
  notify_email: z.boolean(),
})

/** Users can change only nickname / notify_email (column grants enforce it). */
export async function updateMyProfile(input: z.input<typeof selfSchema>): Promise<ActionResult> {
  const parsed = selfSchema.safeParse(input)
  if (!parsed.success) return zodError(parsed.error)
  const me = await getSessionProfile()
  if (!me) return { ok: false, error: "กรุณาเข้าสู่ระบบ" }
  const supabase = await createClient()
  const { data: old } = await supabase.from("profiles").select("nickname, notify_email").eq("id", me.id).single()
  const { error } = await supabase
    .from("profiles")
    .update({ ...parsed.data, updated_at: nowIso() })
    .eq("id", me.id)
  if (error) return dbError(error)
  await writeAudit(me.id, [{ table: "profiles", recordId: me.id, action: "update", oldValue: old, newValue: parsed.data }])
  revalidatePath("/", "layout")
  return { ok: true, message: "บันทึกแล้ว" }
}
