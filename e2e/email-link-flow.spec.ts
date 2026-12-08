import { expect, test } from "@playwright/test"

import { createTestUser, deleteTestUser, select, type TestUser } from "./support"

// The morning email links to /timesheet?date=<oldest pending day>.
// Open it signed out → log in → land on that day → Save → next pending card.
let user: TestUser

test.beforeEach(async ({}, info) => {
  user = await createTestUser(info.project.name)
  expect(user.pending.length, "needs at least two pending working days").toBeGreaterThanOrEqual(2)
})
test.afterEach(async () => {
  if (user) await deleteTestUser(user)
})

test("email link → login → save → next card", async ({ page }) => {
  const [first, second] = user.pending

  // 1. link from the email while signed out → login keeps the target
  await page.goto(`/timesheet?date=${first}`)
  await expect(page).toHaveURL(/\/login\?next=/)

  // 2. log in
  await page.getByLabel("อีเมลบริษัท").fill(user.email)
  await page.getByLabel("รหัสผ่าน", { exact: true }).fill(user.password)
  await page.getByRole("button", { name: "เข้าสู่ระบบ" }).click()
  await expect(page).toHaveURL(new RegExp(`/timesheet\\?date=${first}`))

  // 3. the card is pre-filled from the plan (draft, not saved yet)
  await expect(page.getByText("ยังไม่บันทึก")).toBeVisible()
  await expect(page.getByText("📅 ตามแผน")).toBeVisible()
  await expect(page.getByText(/รวม\s*8\s*\/ 8 ชม\./)).toBeVisible()

  // opening the page saved nothing
  expect(await select("timesheet_entries", "id", { profile_id: user.profileId })).toHaveLength(0)

  // 4. one tap on Save → next pending day
  await page.getByRole("button", { name: /^บันทึก/ }).click()
  await expect(page).toHaveURL(new RegExp(`/timesheet\\?date=${second}`))

  const saved = await select("timesheet_entries", "work_date,entry_type,project_id,task_id,hours,source", { profile_id: user.profileId })
  expect(saved).toEqual([
    { work_date: first, entry_type: "work", project_id: user.projectId, task_id: user.taskId, hours: 8, source: "accepted_draft" },
  ])

  // audited by save_timesheet_day()
  const audit = await select<{ action: string }>("audit_log", "action", { changed_by: user.profileId })
  expect(audit.map((a) => a.action)).toEqual(["insert"])
})

test("half-day leave shortcut keeps the day at 8h", async ({ page }) => {
  const [first, second] = user.pending
  await page.goto(`/login?next=${encodeURIComponent(`/timesheet?date=${first}`)}`)
  await page.getByLabel("อีเมลบริษัท").fill(user.email)
  await page.getByLabel("รหัสผ่าน", { exact: true }).fill(user.password)
  await page.getByRole("button", { name: "เข้าสู่ระบบ" }).click()
  await expect(page).toHaveURL(new RegExp(`date=${first}`))

  await page.getByRole("button", { name: "ลาครึ่งวัน" }).click()
  await expect(page.getByLabel("ประเภทการลา")).toBeVisible()
  await expect(page.getByLabel("ชั่วโมง")).toHaveCount(2)
  await expect(page.getByText(/รวม\s*8\s*\/ 8 ชม\./)).toBeVisible()
  await page.getByRole("button", { name: /^บันทึก/ }).click()
  await expect(page).toHaveURL(new RegExp(`date=${second}`))

  const data = await select("timesheet_entries", "entry_type,hours", { profile_id: user.profileId }, "entry_type")
  expect(data).toEqual([
    { entry_type: "leave", hours: 4 },
    { entry_type: "work", hours: 4 },
  ])
})
