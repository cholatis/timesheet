import type { Metadata } from "next"

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { PageTitle } from "@/components/app/page-title"

export const metadata: Metadata = { title: "คู่มือ" }

function Step({ n, title, children }: { n: number; title: string; children: React.ReactNode }) {
  return (
    <li className="flex gap-3">
      <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-primary text-xs font-semibold text-primary-foreground">
        {n}
      </span>
      <div className="flex flex-col gap-1">
        <span className="font-medium">{title}</span>
        <div className="text-sm text-muted-foreground">{children}</div>
      </div>
    </li>
  )
}

// One-page user guide (Phase 8 rollout). Keep it short: fill in < 30 seconds a day.
export default function HelpPage() {
  return (
    <div className="flex max-w-3xl flex-col gap-4">
      <PageTitle title="คู่มือ" description="กรอก timesheet วันละไม่เกิน 30 วินาที" />

      <Card>
        <CardHeader>
          <CardTitle>กรอก timesheet ทุกวัน</CardTitle>
        </CardHeader>
        <CardContent>
          <ol className="flex flex-col gap-4">
            <Step n={1} title="เปิดจากเมลตอนเช้า หรือเมนู Timesheet">
              เมลเตือน 08:00 น. วันทำงาน เมื่อมีวันที่ยังไม่กรอก — กดปุ่ม “กรอก timesheet” ระบบพาไปวันที่ค้างเก่าที่สุด
              (การเปิดลิงก์ไม่บันทึกอะไร)
            </Step>
            <Step n={2} title="ตรวจค่าแนะนำ">
              ระบบเติมให้ล่วงหน้า: 💡 จาก push / MR ที่ merge วันนั้น · 📅 จาก task ตามแผนของโครงการ · ↺ เหมือนวันก่อน แก้ชั่วโมงได้ด้วยปุ่ม
              1 / 2 / 4 / 8 หรือพิมพ์ (หน่วย 0.5 ชม.) เอาติ๊กออกถ้าไม่ใช่
            </Step>
            <Step n={3} title="ลา หรือ ทำเหมือนเมื่อวาน">
              ใช้ปุ่ม “ลาทั้งวัน” / “ลาครึ่งวัน” / “เหมือนวันก่อน” แล้วเลือกประเภทการลา
            </Step>
            <Step n={4} title="กดบันทึก">
              แถบรวมเป็นสีเขียวเมื่อครบ 8 ชม. กดบันทึกครั้งเดียว ระบบไปวันค้างถัดไปให้เอง — ค่าแนะนำไม่ถูกนับจนกว่าจะกดบันทึก
            </Step>
          </ol>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>ใส่รหัส task ใน commit / branch / MR</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-3 text-sm">
          <p className="text-muted-foreground">
            ใช้รหัส task จากแผนงานของโครงการ (เช่น <code>6.1</code>) เพื่อให้ค่าแนะนำแม่นขึ้น ระบบอ่านได้จากข้อความ commit ที่ push, ชื่อ branch และชื่อ MR/PR
          </p>
          <ul className="grid gap-1 font-mono text-xs sm:grid-cols-2">
            <li>[6.1] เพิ่มหน้า login</li>
            <li>6.1: แก้ validation</li>
            <li>fix #7.14 null check</li>
            <li>feature/6.1-login</li>
          </ul>
          <p className="text-muted-foreground">
            ระบบนับงานจากบัญชี GitLab/GitHub ที่ push หรือเปิด MR/PR (ไม่ใช่อีเมลใน commit) — ดูบัญชีที่ผูกไว้ได้ที่หน้า Profile
            ถ้าไม่ครบให้แจ้ง Admin
          </p>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>คำถามที่พบบ่อย</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-3 text-sm">
          <div>
            <p className="font-medium">แก้ย้อนหลังได้ไหม</p>
            <p className="text-muted-foreground">ได้ทุกวัน ผ่านหน้ารายวัน รายสัปดาห์ หรือปฏิทิน ทุกการแก้ไขถูกบันทึกประวัติ</p>
          </div>
          <div>
            <p className="font-medium">ลืมรหัสผ่าน</p>
            <p className="text-muted-foreground">หน้าเข้าสู่ระบบ → “ตั้งรหัสผ่านครั้งแรก / ลืมรหัสผ่าน” รับรหัส 6 หลักทางเมล</p>
          </div>
          <div>
            <p className="font-medium">ไม่เห็นโครงการที่ทำ</p>
            <p className="text-muted-foreground">แจ้ง PM ของโครงการหรือ Admin ให้เพิ่มเป็นสมาชิก</p>
          </div>
          <div>
            <p className="font-medium">ไม่อยากได้เมลเตือน</p>
            <p className="text-muted-foreground">หน้า Profile → ปิด “รับเมลแจ้งเตือนตอนเช้า”</p>
          </div>
        </CardContent>
      </Card>
    </div>
  )
}
