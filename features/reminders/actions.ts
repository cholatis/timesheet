"use server"

import { headers } from "next/headers"
import { revalidatePath } from "next/cache"

import type { ActionResult } from "@/lib/actions"
import { adminOrNull } from "@/lib/auth/guard"
import { isIsoDate } from "@/lib/dates"
import { runDailyReminder, type RunSummary } from "@/lib/reminder/run"

async function baseUrl() {
  if (process.env.APP_BASE_URL) return process.env.APP_BASE_URL
  const h = await headers()
  return `${h.get("x-forwarded-proto") ?? "http"}://${h.get("host")}`
}

function describe(s: RunSummary) {
  if (s.skipped) return `วันนี้เป็น${s.skipped === "holiday" ? "วันหยุด" : "วันเสาร์-อาทิตย์"} — ไม่ส่ง`
  return `ส่ง ${s.sent} · ล้มเหลว ${s.failed}${s.alreadySent ? ` · ส่งไปแล้ววันนี้ ${s.alreadySent}` : ""}`
}

/** Test mail to the admin. `asOf` previews the mail of another morning (e.g. tomorrow). */
export async function sendTestToMe(asOf?: string): Promise<ActionResult<RunSummary>> {
  const me = await adminOrNull()
  if (!me) return { ok: false, error: "ไม่มีสิทธิ์ทำรายการนี้" }
  if (asOf && !isIsoDate(asOf)) return { ok: false, error: "วันที่ไม่ถูกต้อง" }
  const s = await runDailyReminder({ type: "test", onlyProfileId: me.id, asOf, appBaseUrl: await baseUrl() })
  revalidatePath("/reminders")
  if (s.failed) return { ok: false, error: `ส่งไม่สำเร็จ: ${s.errors[0]?.error}` }
  return { ok: true, data: s, message: `ส่งเมลทดสอบไปที่ ${me.email} แล้ว` }
}

/** Re-run today's reminder for everyone with pending days (even if already sent). */
export async function resendToday(): Promise<ActionResult<RunSummary>> {
  const me = await adminOrNull()
  if (!me) return { ok: false, error: "ไม่มีสิทธิ์ทำรายการนี้" }
  const s = await runDailyReminder({ force: true, appBaseUrl: await baseUrl() })
  revalidatePath("/reminders")
  if (s.failed) return { ok: false, error: describe(s) }
  return { ok: true, data: s, message: describe(s) }
}
