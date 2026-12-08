import "server-only"

import { cache } from "react"

import { createClient } from "@/lib/supabase/server"

export type SessionProfile = {
  id: string
  email: string
  fullName: string
  nickname: string | null
  role: string
  team: string | null
  /** true when the person is PM of at least one project */
  isProjectPm: boolean
}

/** Current signed-in user's profile, or null. Cached per request. */
export const getSessionProfile = cache(
  async (): Promise<SessionProfile | null> => {
    const supabase = await createClient()
    const { data: claims } = await supabase.auth.getClaims()
    const uid = claims?.claims?.sub
    if (!uid) return null

    const select = () =>
      supabase
        .from("profiles")
        .select("id, email, full_name, nickname, role, team, active")
        .eq("auth_user_id", uid)
        .maybeSingle()
    let { data } = await select()
    if (!data) {
      // first login (no DB trigger by rule): link/create the profile explicitly
      await supabase.rpc("ensure_my_profile")
      ;({ data } = await select())
    }

    if (!data || !data.active) return null
    const { count } = await supabase
      .from("project_members")
      .select("id", { count: "exact", head: true })
      .eq("profile_id", data.id)
      .eq("is_pm", true)
    return {
      id: data.id,
      email: data.email,
      fullName: data.full_name,
      nickname: data.nickname,
      role: data.role,
      team: data.team,
      isProjectPm: (count ?? 0) > 0,
    }
  }
)
