// Morning reminder email (HTML + text). Pure, so it can be unit-tested.
// ⚠ Links only OPEN the entry page. Nothing is ever saved by a GET: mail
// scanners pre-open every link in an email.

import { formatThaiDate } from "@/lib/dates"

export type EmailDraftRow = {
  project: string
  task: string | null
  hours: number
  reason: "commit" | "plan" | "previous"
  commitCount: number
}

/** A push / merged MR-PR of the person on one of the pending days. Shown as text, not a link. */
export type EmailGitEvent = {
  date: string
  kind: "push" | "merge"
  project: string
  title: string
}

export type ReminderInput = {
  name: string
  pending: string[] // oldest first
  draftDate: string | null // latest pending day
  draft: EmailDraftRow[]
  gitEvents?: EmailGitEvent[]
  appBaseUrl: string
}

const KIND = { push: "push", merge: "merge" } as const

const REASON = {
  commit: (n: number) => `push/merge ${n} ครั้ง`,
  plan: () => "ตามแผน",
  previous: () => "เหมือนวันก่อน",
}

export function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!)
}

export function entryUrl(base: string, date: string) {
  return `${base.replace(/\/+$/, "")}/timesheet?date=${date}`
}

export function buildReminderEmail(input: ReminderInput) {
  const n = input.pending.length
  const latest = input.pending[n - 1]
  const first = input.pending[0]
  const subject = `Timesheet ${formatThaiDate(latest)} ยังไม่ได้กรอก (ค้าง ${n} วัน)`
  const url = entryUrl(input.appBaseUrl, first)

  const draftText = input.draft.length
    ? input.draft
        .map((r) => `- ${r.project}${r.task ? ` / ${r.task}` : ""}: ${r.hours} ชม. (${REASON[r.reason](r.commitCount)})`)
        .join("\n")
    : "- ยังไม่มีค่าแนะนำ"

  const git = (input.gitEvents ?? []).filter((e) => input.pending.includes(e.date))
  const gitText = git.map((e) => `- ${formatThaiDate(e.date)} ${KIND[e.kind]} ${e.project}: ${e.title}`)

  const text = [
    `สวัสดี ${input.name}`,
    "",
    `คุณยังไม่ได้กรอก timesheet ${n} วัน:`,
    ...input.pending.map((d) => `- ${formatThaiDate(d)}`),
    "",
    input.draftDate ? `ค่าแนะนำสำหรับ ${formatThaiDate(input.draftDate)}:` : "",
    input.draftDate ? draftText : "",
    "",
    ...(gitText.length ? ["งานใน git วันที่ค้าง:", ...gitText, ""] : []),
    `กรอก timesheet: ${url}`,
    "",
    "ค่าแนะนำยังไม่ถูกบันทึกจนกว่าคุณจะกดบันทึกในระบบ",
  ]
    .filter((l, i, a) => !(l === "" && a[i - 1] === ""))
    .join("\n")

  const rows = input.draft
    .map(
      (r) => `<tr>
  <td style="padding:6px 0;border-bottom:1px solid #eee">${escapeHtml(r.project)}${
        r.task ? `<br><span style="color:#666;font-size:12px">${escapeHtml(r.task)}</span>` : ""
      }</td>
  <td style="padding:6px 0;border-bottom:1px solid #eee;text-align:right;white-space:nowrap">${r.hours} ชม.</td>
  <td style="padding:6px 0 6px 8px;border-bottom:1px solid #eee;color:#666;font-size:12px;white-space:nowrap">${REASON[r.reason](r.commitCount)}</td>
</tr>`
    )
    .join("")

  const html = `<!doctype html>
<html lang="th"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${escapeHtml(subject)}</title></head>
<body style="margin:0;padding:0;background:#f5f5f7;font-family:-apple-system,Segoe UI,Tahoma,sans-serif;color:#111">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f5f5f7;padding:16px 0">
<tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:480px;background:#fff;border-radius:12px;padding:24px">
<tr><td>
  <p style="margin:0 0 12px;font-size:16px">สวัสดี ${escapeHtml(input.name)}</p>
  <p style="margin:0 0 8px;font-size:15px">คุณยังไม่ได้กรอก timesheet <b>${n} วัน</b></p>
  <p style="margin:0 0 16px;color:#555;font-size:14px">${input.pending.map((d) => escapeHtml(formatThaiDate(d))).join(" · ")}</p>
  ${
    input.draftDate
      ? `<p style="margin:16px 0 4px;font-size:14px;font-weight:600">ค่าแนะนำ ${escapeHtml(formatThaiDate(input.draftDate))}</p>
  ${
    input.draft.length
      ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="font-size:14px">${rows}</table>`
      : `<p style="margin:0;color:#666;font-size:14px">ยังไม่มีค่าแนะนำ</p>`
  }`
      : ""
  }
  ${
    git.length
      ? `<p style="margin:16px 0 4px;font-size:14px;font-weight:600">งานใน git วันที่ค้าง</p>
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="font-size:13px">${git
    .map(
      (e) => `<tr>
  <td style="padding:4px 8px 4px 0;border-bottom:1px solid #eee;color:#666;white-space:nowrap;vertical-align:top">${escapeHtml(formatThaiDate(e.date))}</td>
  <td style="padding:4px 8px 4px 0;border-bottom:1px solid #eee;white-space:nowrap;vertical-align:top"><span style="display:inline-block;padding:0 6px;border-radius:4px;background:${e.kind === "merge" ? "#ede9fe;color:#5b21b6" : "#e0f2fe;color:#075985"}">${KIND[e.kind]}</span></td>
  <td style="padding:4px 0;border-bottom:1px solid #eee">${escapeHtml(e.project)} · ${escapeHtml(e.title)}</td>
</tr>`
    )
    .join("")}</table>`
      : ""
  }
  <p style="margin:24px 0 8px;text-align:center">
    <a href="${escapeHtml(url)}" style="display:inline-block;background:#4f46e5;color:#fff;text-decoration:none;padding:12px 28px;border-radius:8px;font-size:16px;font-weight:600">กรอก timesheet</a>
  </p>
  <p style="margin:16px 0 0;color:#888;font-size:12px;text-align:center">ค่าแนะนำยังไม่ถูกบันทึกจนกว่าคุณจะกดบันทึกในระบบ<br>ปิดเมลแจ้งเตือนได้ที่หน้า Profile</p>
</td></tr></table>
</td></tr></table>
</body></html>`

  return { subject, text, html, url }
}
