import type { Metadata } from "next"

import { requireRole } from "@/lib/auth/guard"
import { createClient } from "@/lib/supabase/server"
import { UsersAdmin, type AdminUser } from "@/features/users/users-admin"

export const metadata: Metadata = { title: "Users" }

export default async function UsersPage() {
  await requireRole("admin")
  const supabase = await createClient()
  const [{ data: profiles }, { data: roles }, { data: git }, { data: sharedMembers }] = await Promise.all([
    supabase
      .from("profiles")
      .select("id, email, full_name, nickname, emp_code, team, role, active, notify_email, fills_timesheet, auth_user_id")
      .order("full_name"),
    supabase.from("roles").select("code, name").order("sort_order"),
    supabase.from("git_identities").select("id, profile_id, provider, username, external_id, shared").order("created_at"),
    supabase.from("git_identity_members").select("profile_id, identity_id"),
  ])
  const byId = new Map((git ?? []).map((g) => [g.id, g]))

  const users: AdminUser[] = (profiles ?? []).map(({ auth_user_id, ...p }) => ({
    ...p,
    linked: !!auth_user_id,
    git: [
      ...(git ?? []).filter((g) => g.profile_id === p.id),
      ...(sharedMembers ?? [])
        .filter((m) => m.profile_id === p.id)
        .map((m) => byId.get(m.identity_id))
        .filter((g) => !!g),
    ],
  }))

  return <UsersAdmin users={users} roles={roles ?? []} />
}
