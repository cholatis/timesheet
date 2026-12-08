import type { SupabaseClient } from "@supabase/supabase-js"

import type { Database } from "@/lib/supabase/database.types"

import { computeDraft, type Draft, type DraftCommit } from "./engine"

type Client = SupabaseClient<Database>

export type DraftContext = {
  draft: Draft
  /** lookup tables so the UI can label rows */
  projects: Record<string, { code: string; name: string; color: string }>
  tasks: Record<string, { code: string; title: string; groupName: string | null }>
}

/**
 * Live draft for one person/day. Nothing is written. Works with the user's
 * RLS client (own data) or the service client (email job).
 */
export async function getDraft(
  supabase: Client,
  profileId: string,
  workDate: string
): Promise<DraftContext> {
  const [holiday, entries, commits, members, previousDay] = await Promise.all([
    supabase.from("holidays").select("date").eq("date", workDate).maybeSingle(),
    supabase
      .from("timesheet_entries")
      .select("entry_type, hours")
      .eq("profile_id", profileId)
      .eq("work_date", workDate),
    // work evidence: own pushes and own merged MR/PRs that day
    supabase
      .from("git_events")
      .select("id, kind, project_id, title, url, task_codes")
      .eq("profile_id", profileId)
      .eq("work_date", workDate)
      .order("occurred_at"),
    supabase
      .from("project_members")
      .select("project_id, allocation_pct, start_date, end_date, projects(code, name, color, status, start_date, end_date)")
      .eq("profile_id", profileId),
    supabase
      .from("timesheet_entries")
      .select("work_date")
      .eq("profile_id", profileId)
      .eq("entry_type", "work")
      .lt("work_date", workDate)
      .order("work_date", { ascending: false })
      .limit(1)
      .maybeSingle(),
  ])

  const commitRows = commits.data ?? []
  const projectIds = new Set<string>([
    ...(members.data ?? []).map((m) => m.project_id),
    ...commitRows.map((c) => c.project_id),
  ])

  let previous: { workDate: string; entries: { projectId: string; taskId: string | null; hours: number }[] } | null =
    null
  if (previousDay.data?.work_date) {
    const { data } = await supabase
      .from("timesheet_entries")
      .select("project_id, task_id, hours")
      .eq("profile_id", profileId)
      .eq("entry_type", "work")
      .eq("work_date", previousDay.data.work_date)
    previous = {
      workDate: previousDay.data.work_date,
      entries: (data ?? []).map((e) => ({ projectId: e.project_id!, taskId: e.task_id, hours: Number(e.hours) })),
    }
    previous.entries.forEach((e) => projectIds.add(e.projectId))
  }

  const [tasksRes, projectsRes] = await Promise.all([
    projectIds.size
      ? supabase
          .from("project_tasks")
          .select("id, project_id, task_code, title, group_name, start_date, end_date")
          .in("project_id", [...projectIds])
          .eq("archived", false)
      : Promise.resolve({ data: [] as never[] }),
    projectIds.size
      ? supabase.from("projects").select("id, code, name, color").in("id", [...projectIds])
      : Promise.resolve({ data: [] as never[] }),
  ])
  const tasks = tasksRes.data ?? []
  const taskByCode = new Map(tasks.map((t) => [`${t.project_id}|${t.task_code}`, t.id]))

  // One engine "commit" per (event, task): an event naming two tasks counts for both.
  const draftCommits: DraftCommit[] = commitRows.flatMap((c) => {
    const taskIds = c.task_codes
      .map((code) => taskByCode.get(`${c.project_id}|${code}`))
      .filter((id): id is string => !!id)
    const label = `${c.kind === "merge" ? "merge" : "push"}: ${c.title}`
    return (taskIds.length ? taskIds : [null]).map((taskId, i) => ({
      sha: `${c.id}:${i}`,
      projectId: c.project_id,
      taskId,
      message: label,
      url: c.url,
    }))
  })

  const draft = computeDraft({
    workDate,
    isHoliday: !!holiday.data,
    leaveHours: (entries.data ?? [])
      .filter((e) => e.entry_type === "leave")
      .reduce((s, e) => s + Number(e.hours), 0),
    commits: draftCommits,
    memberships: (members.data ?? []).map((m) => ({
      projectId: m.project_id,
      allocationPct: Number(m.allocation_pct),
      startDate: m.start_date,
      endDate: m.end_date,
      projectActive: m.projects?.status === "active",
      projectStart: m.projects?.start_date ?? null,
      projectEnd: m.projects?.end_date ?? null,
    })),
    planTasks: tasks.map((t) => ({
      id: t.id,
      projectId: t.project_id,
      taskCode: t.task_code,
      title: t.title,
      startDate: t.start_date,
      endDate: t.end_date,
    })),
    previous,
  })

  return {
    draft,
    projects: Object.fromEntries((projectsRes.data ?? []).map((p) => [p.id, { code: p.code, name: p.name, color: p.color }])),
    tasks: Object.fromEntries(tasks.map((t) => [t.id, { code: t.task_code, title: t.title, groupName: t.group_name }])),
  }
}
