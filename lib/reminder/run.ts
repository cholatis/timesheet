import "server-only"

import { addDays, isWeekendDate, pendingDays, todayBangkok } from "@/lib/dates"
import { getDraft } from "@/lib/draft/load"
import { gitWorkDays } from "@/lib/git/work-days"
import { pause, sendMail } from "@/lib/mail/send"
import { createAdminClient } from "@/lib/supabase/admin"

import { buildReminderEmail, type EmailDraftRow, type EmailGitEvent } from "./email"

/** Working days looked back for the reminder (Open Question #2). */
export const REMINDER_LOOKBACK = 5
const REMINDER_ROLES = ["pm", "sa", "pg"]

export type ReminderTarget = {
  profileId: string
  name: string
  email: string
  pending: string[]
}

/**
 * Who gets a reminder today: active PM/SA/PG (or an Admin with
 * `fills_timesheet`) with email on, and at least one
 * unfilled day: a working day among the last 5, or a weekend/holiday with
 * push/merge (Monday's mail covers Fri–Sun). Today itself is excluded (08:00).
 */
export async function findReminderTargets(today = todayBangkok(), onlyProfileId?: string) {
  const db = createAdminClient()
  const from = addDays(today, -20)
  const yesterday = addDays(today, -1)

  let peopleQ = db.from("profiles").select("id, full_name, nickname, email, created_at, role, active, notify_email")
  peopleQ = onlyProfileId
    ? peopleQ.eq("id", onlyProfileId)
    : peopleQ
        .eq("active", true)
        .eq("notify_email", true)
        .or(`role.in.(${REMINDER_ROLES.join(",")}),fills_timesheet.eq.true`)
  const [{ data: people }, { data: holidays }, { data: entries }] = await Promise.all([
    peopleQ,
    db.from("holidays").select("date").gte("date", from).lte("date", today),
    db.from("timesheet_entries").select("profile_id, work_date").gte("work_date", from).lte("work_date", yesterday),
  ])

  const holidaySet = new Set((holidays ?? []).map((h) => h.date))
  const recorded = new Map<string, Set<string>>()
  for (const e of entries ?? []) {
    if (!recorded.has(e.profile_id)) recorded.set(e.profile_id, new Set())
    recorded.get(e.profile_id)!.add(e.work_date)
  }

  const targets: ReminderTarget[] = await Promise.all(
    (people ?? []).map(async (p) => ({
      profileId: p.id,
      name: p.nickname || p.full_name,
      email: p.email,
      pending: pendingDays({
        today: yesterday,
        since: todayBangkok(new Date(p.created_at)),
        holidays: holidaySet,
        recorded: recorded.get(p.id) ?? new Set(),
        lookback: REMINDER_LOOKBACK,
        workedOff: await gitWorkDays(db, p.id, from, yesterday),
      }),
    }))
  )
  return { today, isHoliday: holidaySet.has(today), isWeekend: isWeekendDate(today), targets }
}

async function draftRows(profileId: string, date: string): Promise<EmailDraftRow[]> {
  const { draft, projects, tasks } = await getDraft(createAdminClient(), profileId, date)
  return draft.rows.map((r) => ({
    project: projects[r.projectId]?.code ?? "?",
    task: r.taskId && tasks[r.taskId] ? `${tasks[r.taskId].code} ${tasks[r.taskId].title}` : null,
    hours: r.hours,
    reason: r.reason,
    commitCount: r.commitCount,
  }))
}

/** Own push/merge on pending days, plus unclaimed ones of shared team accounts the person belongs to. */
async function gitEventsOn(profileId: string, dates: string[]): Promise<EmailGitEvent[]> {
  const db = createAdminClient()
  const { data: memberOf } = await db.from("git_identity_members").select("identity_id").eq("profile_id", profileId)
  const sharedIds = (memberOf ?? []).map((m) => m.identity_id)
  const [{ data: own }, { data: shared }] = await Promise.all([
    db
      .from("git_events")
      .select("work_date, kind, title, occurred_at, projects(code)")
      .eq("profile_id", profileId)
      .in("work_date", dates)
      .order("occurred_at")
      .limit(30),
    sharedIds.length
      ? db
          .from("git_events")
          .select("work_date, kind, title, occurred_at, projects(code)")
          .in("shared_identity_id", sharedIds)
          .is("profile_id", null)
          .in("work_date", dates)
          .order("occurred_at")
          .limit(30)
      : Promise.resolve({ data: [] as never[] }),
  ])
  return [
    ...(own ?? []).map((e) => ({ ...e, sharedAccount: false })),
    ...(shared ?? []).map((e) => ({ ...e, sharedAccount: true })),
  ]
    .sort((a, b) => a.occurred_at.localeCompare(b.occurred_at))
    .slice(0, 30)
    .map((e) => ({
      date: e.work_date!,
      kind: e.kind as "push" | "merge",
      project: e.projects?.code ?? "?",
      title: e.sharedAccount ? `(บัญชีร่วม — เลือกได้ถ้าเป็นงานของคุณ) ${e.title}` : e.title,
    }))
}

export type RunSummary = {
  today: string
  skipped?: "holiday" | "weekend"
  candidates: number
  sent: number
  failed: number
  alreadySent: number
  errors: { email: string; error: string }[]
}

/**
 * Send today's reminders. Idempotent per day: people already sent today are
 * skipped unless `force`. `onlyProfileId` + type "test" = "send test to me".
 */
export async function runDailyReminder(opts: {
  force?: boolean
  onlyProfileId?: string
  type?: "daily_reminder" | "test"
  appBaseUrl: string
  /** test only: pretend today is this date (YYYY-MM-DD) to preview a future morning's mail */
  asOf?: string
}): Promise<RunSummary> {
  const type = opts.type ?? "daily_reminder"
  const asOf = type === "test" ? opts.asOf : undefined
  const { today, isHoliday, isWeekend, targets } = await findReminderTargets(asOf, opts.onlyProfileId)
  const summary: RunSummary = { today, candidates: 0, sent: 0, failed: 0, alreadySent: 0, errors: [] }

  if (type === "daily_reminder" && !opts.force) {
    if (isWeekend) return { ...summary, skipped: "weekend" }
    if (isHoliday) return { ...summary, skipped: "holiday" }
  }

  const db = createAdminClient()
  let due = type === "test" ? targets : targets.filter((t) => t.pending.length > 0)
  summary.candidates = due.length

  if (type === "daily_reminder" && !opts.force) {
    const { data: done } = await db
      .from("email_log")
      .select("profile_id")
      .eq("run_date", today)
      .eq("type", "daily_reminder")
      .eq("status", "sent")
    const sentIds = new Set((done ?? []).map((d) => d.profile_id))
    summary.alreadySent = due.filter((t) => sentIds.has(t.profileId)).length
    due = due.filter((t) => !sentIds.has(t.profileId))
  }

  for (const t of due) {
    // a test mail still shows something useful when nothing is pending
    const pending = t.pending.length ? t.pending : [addDays(today, -1)]
    // draft from the latest working day (a weekend day only suggests its own push/merge)
    const latest = [...pending].reverse().find((d) => !isWeekendDate(d)) ?? pending[pending.length - 1]
    const mail = buildReminderEmail({
      name: t.name,
      pending,
      draftDate: latest,
      draft: await draftRows(t.profileId, latest),
      gitEvents: await gitEventsOn(t.profileId, pending),
      appBaseUrl: opts.appBaseUrl,
    })
    const subject = type === "test" ? `[ทดสอบ] ${mail.subject}` : mail.subject
    try {
      const attempts = await sendMail({ to: t.email, subject, html: mail.html, text: mail.text })
      summary.sent++
      await db.from("email_log").insert({
        profile_id: t.profileId, to_email: t.email, type, run_date: today,
        pending_days: t.pending.length, status: "sent", attempts,
      })
    } catch (e) {
      const error = e instanceof Error ? e.message : String(e)
      summary.failed++
      summary.errors.push({ email: t.email, error })
      await db.from("email_log").insert({
        profile_id: t.profileId, to_email: t.email, type, run_date: today,
        pending_days: t.pending.length, status: "failed", attempts: 3, error: error.slice(0, 1000),
      })
    }
    await pause(1000) // be gentle with Gmail
  }
  return summary
}
