import "server-only"

import type { PostgrestError } from "@supabase/supabase-js"
import { z } from "zod"

export type ActionResult<T = undefined> =
  | { ok: true; data?: T; message?: string }
  | { ok: false; error: string }

const PG_MESSAGES: Record<string, string> = {
  "23505": "ข้อมูลซ้ำกับที่มีอยู่แล้ว",
  "23503": "อ้างอิงข้อมูลที่ไม่มีอยู่ หรือข้อมูลถูกใช้งานอยู่",
  "23514": "ข้อมูลไม่ผ่านเงื่อนไขที่กำหนด",
  "42501": "ไม่มีสิทธิ์ทำรายการนี้",
}

export function dbError(error: PostgrestError | null): ActionResult<never> {
  const msg = (error && PG_MESSAGES[error.code]) || error?.message || "เกิดข้อผิดพลาด"
  return { ok: false, error: msg }
}

export function zodError(error: z.ZodError): ActionResult<never> {
  const first = error.issues[0]
  return {
    ok: false,
    error: first ? `${first.path.join(".") || "ข้อมูล"}: ${first.message}` : "ข้อมูลไม่ถูกต้อง",
  }
}

/** "" → null for optional text inputs */
export const optionalText = z
  .string()
  .trim()
  .transform((v) => (v === "" ? null : v))
  .nullable()
  .optional()

export const optionalDate = z
  .string()
  .trim()
  .refine((v) => v === "" || /^\d{4}-\d{2}-\d{2}$/.test(v), "รูปแบบวันที่ไม่ถูกต้อง")
  .transform((v) => (v === "" ? null : v))
  .nullable()
  .optional()
