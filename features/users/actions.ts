"use server"

import { revalidatePath } from "next/cache"
import { z } from "zod"

import { dbError, optionalText, zodError, type ActionResult } from "@/lib/actions"
import { nowIso, writeAudit } from "@/lib/audit"
import { adminOrNull } from "@/lib/auth/guard"
import { remapGitEvents } from "@/lib/commits/remap"
import { createAdminClient } from "@/lib/supabase/admin"
import { createClient } from "@/lib/supabase/server"

const NOT_ADMIN: ActionResult<never> = { ok: false, error: "ไม่มีสิทธิ์ทำรายการนี้" }

/**
 * Make sure a Supabase Auth account exists for this profile and is linked.
 * Accounts are only created here (sign-up is disabled) — no password yet; the
 * person sets one with an emailed 6-digit code.
 */
async function ensureAuthAccount(profile: { id: string; email: string; auth_user_id: string | null }) {
  const db = createAdminClient()
  if (profile.auth_user_id) return profile.auth_user_id
  const { data, error } = await db.auth.admin.createUser({ email: profile.email, email_confirm: true })
  let uid = data.user?.id
  if (error) {
    // already registered (e.g. created earlier): find and link it
    const { data: list } = await db.auth.admin.listUsers({ perPage: 1000 })
    uid = list?.users.find((u) => u.email?.toLowerCase() === profile.email.toLowerCase())?.id
    if (!uid) throw new Error(error.message)
  }
  await db.from("profiles").update({ auth_user_id: uid, updated_at: nowIso() }).eq("id", profile.id)
  return uid!
}

const profileSchema = z.object({
  full_name: z.string().trim().min(1, "กรุณากรอกชื่อ"),
  nickname: optionalText,
  emp_code: optionalText,
  team: optionalText,
  role: z.string().min(1),
  active: z.boolean(),
  notify_email: z.boolean(),
  fills_timesheet: z.boolean().default(false),
})

export type ProfileInput = z.input<typeof profileSchema>

/** Admin edit. Users can't change these columns themselves (column grants), so
 *  this runs with the service client after an explicit admin check. */
export async function updateProfile(id: string, input: ProfileInput): Promise<ActionResult> {
  const me = await adminOrNull()
  if (!me) return NOT_ADMIN
  const parsed = profileSchema.safeParse(input)
  if (!parsed.success) return zodError(parsed.error)
  const db = createAdminClient()
  const { data: old } = await db.from("profiles").select("*").eq("id", id).single()
  if (!old) return { ok: false, error: "ไม่พบผู้ใช้" }
  const { data: updated, error } = await db
    .from("profiles")
    .update({ ...parsed.data, updated_at: nowIso() })
    .eq("id", id)
    .select("*")
    .single()
  if (error) return dbError(error)
  await writeAudit(me.id, [{ table: "profiles", recordId: id, action: "update", oldValue: old, newValue: updated }])
  revalidatePath("/users")
  return { ok: true, message: "บันทึกแล้ว" }
}

const createSchema = profileSchema.extend({
  email: z.string().trim().toLowerCase().email("อีเมลไม่ถูกต้อง"),
})

/** Pre-create a profile; it is linked on first Microsoft login (ensure_my_profile). */
export async function createProfile(input: z.input<typeof createSchema>): Promise<ActionResult> {
  const me = await adminOrNull()
  if (!me) return NOT_ADMIN
  const parsed = createSchema.safeParse(input)
  if (!parsed.success) return zodError(parsed.error)
  const db = createAdminClient()
  const { data, error } = await db.from("profiles").insert(parsed.data).select("*").single()
  if (error) return dbError(error)
  await writeAudit(me.id, [{ table: "profiles", recordId: data.id, action: "insert", newValue: data }])
  try {
    await ensureAuthAccount(data)
  } catch (e) {
    return { ok: false, error: `สร้างผู้ใช้แล้ว แต่สร้างบัญชี login ไม่สำเร็จ: ${e instanceof Error ? e.message : e}` }
  }
  revalidatePath("/users")
  return { ok: true, message: "เพิ่มผู้ใช้แล้ว — กด “ส่งรหัสตั้งรหัสผ่าน” เพื่อให้ผู้ใช้ตั้งรหัสผ่าน" }
}

const gitSchema = z.object({
  profile_id: z.string().uuid(),
  provider: z.enum(["gitlab", "github"]),
  username: z
    .string()
    .trim()
    .min(1, "กรอก username")
    .transform((v) => v.replace(/^@/, "")),
})

/**
 * Admin only: link a GitLab/GitHub account to a person. Pushes and merged
 * MR/PRs by that account become their work evidence, so people cannot claim
 * accounts themselves. Old unowned events are re-mapped.
 */
export async function addGitIdentity(input: z.input<typeof gitSchema>): Promise<ActionResult> {
  const me = await adminOrNull()
  if (!me) return NOT_ADMIN
  const parsed = gitSchema.safeParse(input)
  if (!parsed.success) return zodError(parsed.error)
  const supabase = await createClient()

  // A team (shared) account with this username already exists: add the person to it.
  const { data: shared } = await supabase
    .from("git_identities")
    .select("id")
    .eq("provider", parsed.data.provider)
    .ilike("username", parsed.data.username.replace(/[%_\\]/g, "\\$&"))
    .eq("shared", true)
    .maybeSingle()
  if (shared) {
    const row = { identity_id: shared.id, profile_id: parsed.data.profile_id }
    const { error } = await supabase.from("git_identity_members").insert(row)
    if (error) return dbError(error)
    await writeAudit(me.id, [{ table: "git_identity_members", recordId: shared.id, action: "insert", newValue: row }])
    revalidatePath("/users")
    return { ok: true, message: "เพิ่มเข้าบัญชีร่วมแล้ว — push/merge ของบัญชีนี้จะให้เลือกตอนกรอก timesheet" }
  }

  const { data, error } = await supabase.from("git_identities").insert(parsed.data).select("*").single()
  if (error) return dbError(error)
  await writeAudit(me.id, [{ table: "git_identities", recordId: data.id, action: "insert", newValue: data }])
  const moved = await remapGitEvents({
    profileId: parsed.data.profile_id,
    provider: data.provider as "gitlab" | "github",
    username: data.username,
  })
  revalidatePath("/users")
  revalidatePath("/account/profile")
  revalidatePath("/commits/unmapped")
  return { ok: true, message: moved ? `เพิ่มแล้ว — ผูก push/merge เดิม ${moved} รายการ` : "เพิ่มบัญชี git แล้ว" }
}

/** Removes a personal account, or only this person's membership of a shared account. */
export async function removeGitIdentity(id: string, opts?: { sharedMemberOf?: string }): Promise<ActionResult> {
  const me = await adminOrNull()
  if (!me) return NOT_ADMIN
  const supabase = await createClient()
  if (opts?.sharedMemberOf) {
    const { data, error } = await supabase
      .from("git_identity_members")
      .delete()
      .eq("identity_id", id)
      .eq("profile_id", opts.sharedMemberOf)
      .select("*")
    if (error) return dbError(error)
    if (data?.[0]) {
      await writeAudit(me.id, [{ table: "git_identity_members", recordId: id, action: "delete", oldValue: data[0] }])
    }
    revalidatePath("/users")
    return { ok: true }
  }
  const { data, error } = await supabase.from("git_identities").delete().eq("id", id).select("*")
  if (error) return dbError(error)
  if (data?.[0]) {
    await writeAudit(me.id, [{ table: "git_identities", recordId: id, action: "delete", oldValue: data[0] }])
  }
  revalidatePath("/users")
  revalidatePath("/account/profile")
  return { ok: true }
}

/** Admin: email the person a 6-digit code to set (or reset) their password. */
export async function sendPasswordCode(profileId: string): Promise<ActionResult> {
  const me = await adminOrNull()
  if (!me) return NOT_ADMIN
  const db = createAdminClient()
  const { data: p } = await db.from("profiles").select("id, email, auth_user_id, active").eq("id", profileId).single()
  if (!p) return { ok: false, error: "ไม่พบผู้ใช้" }
  if (!p.active) return { ok: false, error: "ผู้ใช้ถูกปิดใช้งาน" }
  try {
    await ensureAuthAccount(p)
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : String(e) }
  }
  // Supabase Auth sends the recovery mail (template shows {{ .Token }}) via its own SMTP (Gmail)
  const { error } = await (await createClient()).auth.resetPasswordForEmail(p.email)
  if (error) return { ok: false, error: error.message }
  return { ok: true, message: `ส่งรหัสไปที่ ${p.email} แล้ว — ให้ผู้ใช้ไปที่หน้า “ตั้งรหัสผ่านครั้งแรก”` }
}
