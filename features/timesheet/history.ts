import "server-only"

import { todayBangkok } from "@/lib/dates"
import { createClient } from "@/lib/supabase/server"

export type HistoryEntry = {
  work_date: string
  entry_type: string
  project_id: string | null
  leave_type: string | null
  hours: number
}

/** Own entries + holidays + project labels for a date range. */
export async function loadRange(profileId: string, from: string, to: string) {
  const supabase = await createClient()
  const [{ data: entries }, { data: holidays }] = await Promise.all([
    supabase
      .from("timesheet_entries")
      .select("work_date, entry_type, project_id, leave_type, hours")
      .eq("profile_id", profileId)
      .gte("work_date", from)
      .lte("work_date", to),
    supabase.from("holidays").select("date, name").gte("date", from).lte("date", to),
  ])
  const ids = [...new Set((entries ?? []).map((e) => e.project_id).filter(Boolean))] as string[]
  const { data: projects } = ids.length
    ? await supabase.from("projects").select("id, code, name, color").in("id", ids).order("code")
    : { data: [] as { id: string; code: string; name: string; color: string }[] }

  return {
    today: todayBangkok(),
    entries: (entries ?? []).map((e) => ({ ...e, hours: Number(e.hours) })) as HistoryEntry[],
    holidays: new Map((holidays ?? []).map((h) => [h.date, h.name])),
    projects: projects ?? [],
  }
}
