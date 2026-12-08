import "server-only"

import { addDays, pendingDays, todayBangkok } from "@/lib/dates"
import { getDraft } from "@/lib/draft/load"
import { gitWorkDays } from "@/lib/git/work-days"
import type { SessionProfile } from "@/lib/auth/session"
import { createClient } from "@/lib/supabase/server"

import type { DayData, EntryRow, LeaveType, ProjectOption, SharedGitEvent } from "./types"

/** How far back the entry screen looks for unfilled days (working days). */
export const PENDING_LOOKBACK = 10

let seq = 0
const key = () => `r${++seq}`

export async function loadPending(me: SessionProfile & { createdAt?: string }) {
  const supabase = await createClient()
  const today = todayBangkok()
  const from = addDays(today, -31)
  const [{ data: holidays }, { data: entries }, { data: profile }, workedOff] = await Promise.all([
    supabase.from("holidays").select("date").gte("date", from).lte("date", today),
    supabase.from("timesheet_entries").select("work_date").eq("profile_id", me.id).gte("work_date", from),
    supabase.from("profiles").select("created_at").eq("id", me.id).single(),
    gitWorkDays(supabase, me.id, from, today),
  ])
  const since = profile?.created_at ? todayBangkok(new Date(profile.created_at)) : from
  return {
    today,
    pending: pendingDays({
      today,
      since,
      holidays: new Set((holidays ?? []).map((h) => h.date)),
      recorded: new Set((entries ?? []).map((e) => e.work_date)),
      lookback: PENDING_LOOKBACK,
      workedOff,
    }),
  }
}

export async function loadDay(me: SessionProfile, date: string): Promise<DayData> {
  const supabase = await createClient()
  const { today, pending } = await loadPending(me)

  const [{ data: saved }, draftCtx, { data: holiday }, { data: members }, { data: prevDay }, { data: sharedEvents }] = await Promise.all([
    supabase
      .from("timesheet_entries")
      .select("id, entry_type, project_id, task_id, leave_type, hours, note, source")
      .eq("profile_id", me.id)
      .eq("work_date", date)
      .order("created_at"),
    getDraft(supabase, me.id, date),
    supabase.from("holidays").select("name").eq("date", date).maybeSingle(),
    supabase
      .from("project_members")
      .select("project_id, start_date, end_date, projects(status)")
      .eq("profile_id", me.id),
    supabase
      .from("timesheet_entries")
      .select("work_date")
      .eq("profile_id", me.id)
      .eq("entry_type", "work")
      .lt("work_date", date)
      .order("work_date", { ascending: false })
      .limit(1)
      .maybeSingle(),
    // shared team accounts: unclaimed events (RLS: members only) + the ones I claimed
    supabase
      .from("git_events")
      .select("id, kind, title, url, project_id, task_codes, profile_id, git_identities!git_events_shared_identity_id_fkey(username)")
      .not("shared_identity_id", "is", null)
      .eq("work_date", date)
      .or(`profile_id.is.null,and(profile_id.eq.${me.id},claimed_at.not.is.null)`)
      .order("occurred_at"),
  ])

  const { draft } = draftCtx
  const savedRows: EntryRow[] = (saved ?? []).map((e) => ({
    key: key(),
    id: e.id,
    entryType: e.entry_type as "work" | "leave",
    projectId: e.project_id,
    taskId: e.task_id,
    leaveType: e.leave_type as LeaveType | null,
    hours: Number(e.hours),
    note: e.note ?? "",
    checked: true,
    source: e.source as EntryRow["source"],
  }))
  // leave already recorded stays; draft fills the remaining work hours
  const draftRows: EntryRow[] = draft.rows.map((r) => ({
    key: key(),
    entryType: "work",
    projectId: r.projectId,
    taskId: r.taskId,
    leaveType: null,
    hours: r.hours,
    note: "",
    checked: true,
    source: "accepted_draft",
    reason: r.reason,
    commitCount: r.commitCount,
    commits: r.commits.map((c) => ({ sha: c.sha, message: c.message, url: c.url })),
  }))

  let previous: DayData["previous"] = null
  if (prevDay?.work_date) {
    const { data } = await supabase
      .from("timesheet_entries")
      .select("project_id, task_id, hours, note")
      .eq("profile_id", me.id)
      .eq("work_date", prevDay.work_date)
      .eq("entry_type", "work")
    previous = {
      date: prevDay.work_date,
      rows: (data ?? []).map((e) => ({
        key: key(),
        entryType: "work",
        projectId: e.project_id,
        taskId: e.task_id,
        leaveType: null,
        hours: Number(e.hours),
        note: "",
        checked: true,
        source: "accepted_draft",
        reason: "previous",
      })),
    }
  }

  // Projects for the picker: active memberships + anything already referenced.
  const memberIds = new Set(
    (members ?? [])
      .filter(
        (m) =>
          m.projects?.status === "active" &&
          (!m.start_date || m.start_date <= date) &&
          (!m.end_date || m.end_date >= date)
      )
      .map((m) => m.project_id)
  )
  const ids = new Set<string>(memberIds)
  for (const r of [...savedRows, ...draftRows, ...(previous?.rows ?? [])]) if (r.projectId) ids.add(r.projectId)
  for (const e of sharedEvents ?? []) ids.add(e.project_id)

  let projects: ProjectOption[] = []
  if (ids.size) {
    const [{ data: proj }, { data: tasks }] = await Promise.all([
      supabase.from("projects").select("id, code, name, color").in("id", [...ids]).order("code"),
      supabase
        .from("project_tasks")
        .select("id, project_id, task_code, title, group_name, start_date, end_date, sort_order")
        .in("project_id", [...ids])
        .eq("archived", false)
        .order("sort_order"),
    ])
    projects = (proj ?? []).map((p) => ({
      ...p,
      member: memberIds.has(p.id),
      tasks: (tasks ?? [])
        .filter((t) => t.project_id === p.id)
        .map((t) => ({
          id: t.id,
          code: t.task_code,
          title: t.title,
          groupName: t.group_name,
          activeOnDate: (!t.start_date || t.start_date <= date) && (!t.end_date || t.end_date >= date),
        })),
    }))
  }

  const shared: SharedGitEvent[] = (sharedEvents ?? []).map((e) => {
    const tasks = projects.find((p) => p.id === e.project_id)?.tasks ?? []
    const code = e.task_codes.find((c) => tasks.some((t) => t.code === c))
    return {
      id: e.id,
      kind: e.kind as SharedGitEvent["kind"],
      title: e.title,
      url: e.url,
      account: e.git_identities?.username ?? "บัญชีร่วม",
      projectId: e.project_id,
      taskId: tasks.find((t) => t.code === code)?.id ?? null,
      claimed: e.profile_id === me.id,
    }
  })

  const isSaved = savedRows.some((r) => r.entryType === "work") || draft.skip === "leave"
  return {
    date,
    today,
    saved: savedRows.length > 0,
    skip: draft.skip,
    holidayName: holiday?.name ?? null,
    rows: isSaved ? savedRows : [...savedRows, ...draftRows],
    previous,
    projects,
    pending,
    shared,
  }
}
