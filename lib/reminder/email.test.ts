import { describe, expect, it } from "vitest"

import { buildReminderEmail } from "./email"

describe("buildReminderEmail", () => {
  const mail = buildReminderEmail({
    name: "สมชาย <b>",
    pending: ["2026-11-17", "2026-11-18"],
    draftDate: "2026-11-18",
    draft: [
      { project: "ORSP", task: "6.1 Login", hours: 6, reason: "commit", commitCount: 3 },
      { project: "MLOS", task: null, hours: 2, reason: "plan", commitCount: 0 },
    ],
    gitEvents: [
      { date: "2026-11-17", kind: "push", project: "ORSP", title: "[6.1] login form" },
      { date: "2026-11-18", kind: "merge", project: "ORSP", title: "Login <page>" },
      { date: "2026-11-19", kind: "push", project: "ORSP", title: "not pending" },
    ],
    appBaseUrl: "https://ts.example.com/",
  })

  it("subject names the latest day and the count", () => {
    expect(mail.subject).toMatch(/^Timesheet .*18.* ยังไม่ได้กรอก \(ค้าง 2 วัน\)$/)
  })
  it("button opens the oldest pending day — and nothing else is a link", () => {
    expect(mail.url).toBe("https://ts.example.com/timesheet?date=2026-11-17")
    const hrefs = [...mail.html.matchAll(/href="([^"]+)"/g)].map((m) => m[1])
    expect(hrefs).toEqual(["https://ts.example.com/timesheet?date=2026-11-17"])
    expect(mail.html).not.toMatch(/save|confirm|accept/i)
  })
  it("escapes names and includes the draft in html and text", () => {
    expect(mail.html).toContain("สมชาย &lt;b&gt;")
    expect(mail.html).toContain("push/merge 3 ครั้ง")
    expect(mail.text).toContain("- ORSP / 6.1 Login: 6 ชม. (push/merge 3 ครั้ง)")
    expect(mail.text).toContain("- MLOS: 2 ชม. (ตามแผน)")
  })
  it("lists push / merge of pending days as text only", () => {
    expect(mail.text).toMatch(/- .*17.* push ORSP: \[6\.1\] login form/)
    expect(mail.text).toMatch(/- .*18.* merge ORSP: Login <page>/)
    expect(mail.text).not.toContain("not pending")
    expect(mail.html).toContain("Login &lt;page&gt;")
  })
})
