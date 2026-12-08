"use server"

import { revalidatePath } from "next/cache"
import { z } from "zod"

import { dbError, zodError, type ActionResult } from "@/lib/actions"
import { writeAudit } from "@/lib/audit"
import { adminOrNull } from "@/lib/auth/guard"
import { remapGitEvents } from "@/lib/commits/remap"
import { createClient } from "@/lib/supabase/server"

const bindSchema = z
  .object({
    profile_ids: z.array(z.string().uuid()).min(1, "เลือกผู้ใช้"),
    shared: z.boolean(),
    provider: z.enum(["gitlab", "github"]),
    username: z.string().nullable(),
    external_id: z.string().nullable(),
  })
  .refine((v) => v.username || v.external_id, "ไม่มี username หรือ user ID ให้ผูก")
  .refine((v) => v.shared || v.profile_ids.length === 1, "บัญชีส่วนตัวผูกได้คนเดียว — ติ๊ก “บัญชีร่วม” ถ้าใช้หลายคน")

/**
 * Link an unknown GitLab/GitHub account.
 *  - personal: one person; its unowned push/merge events become theirs
 *  - shared (team account): several people; events stay unowned and each
 *    member picks the ones they did while filling the timesheet
 */
export async function bindGitAuthor(input: z.input<typeof bindSchema>): Promise<ActionResult> {
  const me = await adminOrNull()
  if (!me) return { ok: false, error: "ไม่มีสิทธิ์ทำรายการนี้" }
  const parsed = bindSchema.safeParse(input)
  if (!parsed.success) return zodError(parsed.error)
  const { profile_ids, shared, ...account } = parsed.data
  const supabase = await createClient()

  const { data, error } = await supabase
    .from("git_identities")
    .insert({ ...account, shared, profile_id: shared ? null : profile_ids[0] })
    .select("*")
    .single()
  if (error) return dbError(error)
  await writeAudit(me.id, [{ table: "git_identities", recordId: data.id, action: "insert", newValue: data }])

  if (shared) {
    const rows = profile_ids.map((profile_id) => ({ identity_id: data.id, profile_id }))
    const { error: mErr } = await supabase.from("git_identity_members").insert(rows)
    if (mErr) return dbError(mErr)
    await writeAudit(
      me.id,
      rows.map((r) => ({ table: "git_identity_members", recordId: data.id, action: "insert" as const, newValue: r }))
    )
  }

  const moved = await remapGitEvents({
    provider: account.provider,
    username: account.username,
    externalId: account.external_id,
    ...(shared ? { sharedIdentityId: data.id } : { profileId: profile_ids[0] }),
  })
  revalidatePath("/commits/unmapped")
  revalidatePath("/users")
  return {
    ok: true,
    message: shared
      ? `ผูกเป็นบัญชีร่วม ${profile_ids.length} คนแล้ว — push/merge ${moved} รายการรอให้แต่ละคนเลือกตอนกรอก timesheet`
      : `ผูกแล้ว — โอน push/merge ${moved} รายการ`,
  }
}
