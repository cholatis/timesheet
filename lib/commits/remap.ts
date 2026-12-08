import "server-only"

import { createAdminClient } from "@/lib/supabase/admin"

/**
 * Hand unowned push/merge events to their account once it is linked (by
 * username or provider user id). Replaces the former DB trigger.
 *  - personal account: events become the person's (`profileId`)
 *  - shared account: events stay unowned but point at the account
 *    (`sharedIdentityId`) so its members can claim them
 */
export async function remapGitEvents(
  opts: {
    provider: "gitlab" | "github"
    username?: string | null
    externalId?: string | null
  } & ({ profileId: string; sharedIdentityId?: never } | { sharedIdentityId: string; profileId?: never })
): Promise<number> {
  const db = createAdminClient()
  const { data: repos } = await db.from("project_repos").select("id").eq("provider", opts.provider)
  const repoIds = (repos ?? []).map((r) => r.id)
  if (!repoIds.length) return 0

  const patch = opts.profileId ? { profile_id: opts.profileId } : { shared_identity_id: opts.sharedIdentityId! }
  let moved = 0
  for (const [col, value, exact] of [
    ["actor_external_id", opts.externalId, true],
    ["actor_username", opts.username, false],
  ] as const) {
    if (!value) continue
    const base = db
      .from("git_events")
      .update(patch)
      .is("profile_id", null)
      .is("shared_identity_id", null)
      .in("project_repo_id", repoIds)
    const q = exact ? base.eq(col, value) : base.ilike(col, value.replace(/[%_\\]/g, "\\$&"))
    const { data, error } = await q.select("id")
    if (error) console.error("remap failed", error.message)
    moved += data?.length ?? 0
  }
  return moved
}
