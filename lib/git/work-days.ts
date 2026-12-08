import type { SupabaseClient } from "@supabase/supabase-js"

import type { Database } from "@/lib/supabase/database.types"

/**
 * Days in [from, to] with git work for a person: their own push/merge events,
 * plus unclaimed events of shared team accounts they belong to. Used to make
 * weekend/holiday days with work show up as days to fill.
 * Works with the user's RLS client or the service client.
 */
export async function gitWorkDays(
  db: SupabaseClient<Database>,
  profileId: string,
  from: string,
  to: string
): Promise<Set<string>> {
  const { data: memberOf } = await db.from("git_identity_members").select("identity_id").eq("profile_id", profileId)
  const sharedIds = (memberOf ?? []).map((m) => m.identity_id)
  const [{ data: own }, { data: shared }] = await Promise.all([
    db.from("git_events").select("work_date").eq("profile_id", profileId).gte("work_date", from).lte("work_date", to),
    sharedIds.length
      ? db
          .from("git_events")
          .select("work_date")
          .in("shared_identity_id", sharedIds)
          .is("profile_id", null)
          .gte("work_date", from)
          .lte("work_date", to)
      : Promise.resolve({ data: [] as { work_date: string | null }[] }),
  ])
  return new Set([...(own ?? []), ...(shared ?? [])].map((e) => e.work_date).filter((d): d is string => !!d))
}
