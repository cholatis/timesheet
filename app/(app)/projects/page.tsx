import type { Metadata } from "next"

import { requireProjectManager } from "@/lib/auth/guard"
import { createClient } from "@/lib/supabase/server"
import { ProjectsList, type ProjectListItem } from "@/features/projects/projects-list"

export const metadata: Metadata = { title: "Projects" }

export default async function ProjectsPage() {
  const me = await requireProjectManager()
  const isAdmin = me.role === "admin"
  const supabase = await createClient()

  const [{ data: projects }, { data: members }, { data: tasks }] = await Promise.all([
    supabase
      .from("projects")
      .select("id, code, name, customer, type, status, color, start_date, end_date")
      .order("code"),
    supabase.from("project_members").select("project_id, profile_id, is_pm"),
    supabase.from("project_tasks").select("project_id").eq("archived", false),
  ])

  const items: ProjectListItem[] = (projects ?? [])
    .map((p) => ({
      ...p,
      members: (members ?? []).filter((m) => m.project_id === p.id).length,
      tasks: (tasks ?? []).filter((t) => t.project_id === p.id).length,
      myPm: (members ?? []).some((m) => m.project_id === p.id && m.is_pm && m.profile_id === me.id),
    }))
    .filter((p) => isAdmin || p.myPm)

  return <ProjectsList projects={items} isAdmin={isAdmin} />
}
