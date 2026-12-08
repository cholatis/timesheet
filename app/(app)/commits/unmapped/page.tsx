import type { Metadata } from "next"

import { requireRole } from "@/lib/auth/guard"
import { createClient } from "@/lib/supabase/server"
import { UnmappedView, type UnmappedAuthor } from "@/features/commits/unmapped-view"

export const metadata: Metadata = { title: "Unmapped git accounts" }

export default async function UnmappedGitAccountsPage() {
  await requireRole("admin")
  const supabase = await createClient()
  const [{ data: events }, { data: people }] = await Promise.all([
    supabase
      .from("git_events")
      .select("kind, actor_external_id, actor_username, actor_name, work_date, project_repos(provider), projects(code)")
      .is("profile_id", null)
      .is("shared_identity_id", null) // shared-account events wait for a member to claim them
      .order("work_date", { ascending: false })
      .limit(5000),
    supabase.from("profiles").select("id, full_name, email").eq("active", true).order("full_name"),
  ])

  const map = new Map<string, UnmappedAuthor>()
  for (const e of events ?? []) {
    const provider = (e.project_repos?.provider ?? "gitlab") as "gitlab" | "github"
    const who = e.actor_external_id ? `id:${e.actor_external_id}` : `u:${(e.actor_username ?? "").toLowerCase()}`
    const key = `${provider}|${who}`
    let a = map.get(key)
    if (!a) {
      a = {
        key,
        provider,
        externalId: e.actor_external_id,
        username: e.actor_username,
        name: e.actor_name,
        pushes: 0,
        merges: 0,
        lastDate: e.work_date ?? "",
        projects: [],
      }
      map.set(key, a)
    }
    a.username ??= e.actor_username
    a.name ??= e.actor_name
    if (e.kind === "merge") a.merges++
    else a.pushes++
    if (e.projects?.code && !a.projects.includes(e.projects.code)) a.projects.push(e.projects.code)
  }

  return (
    <UnmappedView
      authors={[...map.values()].sort((x, y) => y.pushes + y.merges - (x.pushes + x.merges))}
      people={people ?? []}
    />
  )
}
