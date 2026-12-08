import type { Metadata } from "next"

import { requireRole } from "@/lib/auth/guard"
import { findReminderTargets } from "@/lib/reminder/run"
import { createClient } from "@/lib/supabase/server"
import { RemindersView } from "@/features/reminders/reminders-view"

export const metadata: Metadata = { title: "Email reminders" }

export default async function RemindersPage() {
  await requireRole("admin")
  const supabase = await createClient()
  const [{ today, isHoliday, isWeekend, targets }, { data: log }] = await Promise.all([
    findReminderTargets(),
    supabase
      .from("email_log")
      .select("id, to_email, type, pending_days, status, attempts, error, sent_at")
      .order("sent_at", { ascending: false })
      .limit(100),
  ])
  return (
    <RemindersView
      targets={targets}
      log={log ?? []}
      today={today}
      skipReason={isHoliday ? "เป็นวันหยุด" : isWeekend ? "เป็นวันเสาร์-อาทิตย์" : null}
    />
  )
}
