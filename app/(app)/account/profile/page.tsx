import type { Metadata } from "next"
import { redirect } from "next/navigation"

import { getSessionProfile } from "@/lib/auth/session"
import { createClient } from "@/lib/supabase/server"
import { MyProfile } from "@/features/account/my-profile"

export const metadata: Metadata = { title: "Profile" }

export default async function ProfilePage() {
  const session = await getSessionProfile()
  if (!session) redirect("/login")
  const supabase = await createClient()
  const [{ data: me }, { data: git }, { data: members }] = await Promise.all([
    supabase
      .from("profiles")
      .select("id, email, full_name, nickname, emp_code, team, role, notify_email")
      .eq("id", session.id)
      .single(),
    // own accounts + shared team accounts the person belongs to
    supabase
      .from("git_identities")
      .select("id, provider, username, external_id, shared, git_identity_members(profile_id)")
      .or(`profile_id.eq.${session.id},shared.eq.true`),
    supabase
      .from("project_members")
      .select("is_pm, allocation_pct, projects(code, name, status)")
      .eq("profile_id", session.id),
  ])
  if (!me) redirect("/login")

  return (
    <MyProfile
      me={{
        ...me,
        git: (git ?? [])
          .filter((g) => !g.shared || g.git_identity_members.some((m) => m.profile_id === session.id))
          .map(({ git_identity_members: _m, ...g }) => g),
        projects: (members ?? [])
          .filter((m) => m.projects?.status === "active")
          .map((m) => ({
            code: m.projects!.code,
            name: m.projects!.name,
            is_pm: m.is_pm,
            allocation_pct: m.allocation_pct,
          })),
      }}
    />
  )
}
