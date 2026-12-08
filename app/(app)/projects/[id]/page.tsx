import type { Metadata } from "next"
import { notFound } from "next/navigation"

import { requireProjectManager } from "@/lib/auth/guard"
import { SUPABASE_URL } from "@/lib/env"
import { DEFAULT_PLAN_MAPPING, type PlanMapping } from "@/lib/excel-plan/parse"
import { createClient } from "@/lib/supabase/server"
import { ProjectDetail } from "@/features/projects/project-detail"

export const metadata: Metadata = { title: "Project" }

export default async function ProjectPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound()
  const me = await requireProjectManager()
  const isAdmin = me.role === "admin"
  const supabase = await createClient()

  const [{ data: project }, { data: members }, { data: people }, { data: repos }, { data: tasks }] =
    await Promise.all([
      supabase
        .from("projects")
        .select("id, code, name, customer, type, status, color, start_date, end_date, plan_mapping, task_code_pattern")
        .eq("id", id)
        .maybeSingle(),
      supabase
        .from("project_members")
        .select("id, profile_id, is_pm, allocation_pct, start_date, end_date, profiles(full_name, nickname, role)")
        .eq("project_id", id),
      supabase.from("profiles").select("id, full_name, nickname, team").eq("active", true).order("full_name"),
      supabase.from("project_repos").select("id, provider, base_url, repo_path, external_id").eq("project_id", id),
      supabase
        .from("project_tasks")
        .select("id, task_code, title, group_code, group_name, team, start_date, end_date, status, pct_complete, archived")
        .eq("project_id", id)
        .order("sort_order"),
    ])
  if (!project) notFound()

  const isPm = (members ?? []).some((m) => m.is_pm && m.profile_id === me.id)
  if (!isAdmin && !isPm) notFound()

  const { plan_mapping, ...row } = project
  const fn = `${SUPABASE_URL}/functions/v1/git-webhook`

  return (
    <ProjectDetail
      project={row}
      members={(members ?? [])
        .map((m) => ({
          id: m.id,
          profile_id: m.profile_id,
          is_pm: m.is_pm,
          allocation_pct: m.allocation_pct,
          start_date: m.start_date,
          end_date: m.end_date,
          full_name: m.profiles?.full_name ?? "?",
          nickname: m.profiles?.nickname ?? null,
          role: m.profiles?.role ?? "",
        }))
        .sort((a, b) => Number(b.is_pm) - Number(a.is_pm) || a.full_name.localeCompare(b.full_name))}
      people={people ?? []}
      repos={repos ?? []}
      tasks={tasks ?? []}
      mapping={(plan_mapping as unknown as PlanMapping | null) ?? DEFAULT_PLAN_MAPPING}
      isAdmin={isAdmin}
      isPm={isPm}
      webhook={
        isAdmin
          ? {
              gitlabUrl: `${fn}/gitlab`,
              githubUrl: `${fn}/github`,
              gitlabSecret: process.env.GITLAB_WEBHOOK_SECRET ?? null,
              githubSecret: process.env.GITHUB_WEBHOOK_SECRET ?? null,
            }
          : null
      }
    />
  )
}
