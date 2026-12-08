import type { Metadata } from "next"

import { requireRole } from "@/lib/auth/guard"
import { createClient } from "@/lib/supabase/server"
import { HolidaysAdmin } from "@/features/holidays/holidays-admin"

export const metadata: Metadata = { title: "Holidays" }

export default async function HolidaysPage() {
  await requireRole("admin")
  const supabase = await createClient()
  const { data } = await supabase.from("holidays").select("date, name").order("date")
  return <HolidaysAdmin holidays={data ?? []} />
}
