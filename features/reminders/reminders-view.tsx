"use client"

import { useState, useTransition } from "react"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import { MailIcon, RotateCwIcon } from "lucide-react"

import { formatThaiDate, formatThaiDateTime } from "@/lib/dates"
import { Badge } from "@/components/reui/badge"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { EmptyRow, Table, Td, Th } from "@/components/app/data-table"
import { PageTitle } from "@/components/app/page-title"

import { resendToday, sendTestToMe } from "./actions"


export function RemindersView({
  targets,
  log,
  today,
  skipReason,
}: {
  targets: { profileId: string; name: string; email: string; pending: string[] }[]
  log: { id: number; to_email: string; type: string; pending_days: number; status: string; attempts: number; error: string | null; sent_at: string }[]
  today: string
  skipReason: string | null
}) {
  const router = useRouter()
  const [pending, start] = useTransition()
  const due = targets.filter((t) => t.pending.length)
  const [asOf, setAsOf] = useState(today)

  const run = (fn: () => ReturnType<typeof sendTestToMe>) =>
    start(async () => {
      const res = await fn()
      if (!res.ok) toast.error(res.error)
      else toast.success(res.message)
      router.refresh()
    })

  return (
    <div className="flex flex-col gap-4">
      <PageTitle
        title="Email reminders"
        description="เมลเตือนกรอก timesheet 08:00 น. วันทำงาน (Supabase pg_cron → /api/cron/daily-reminder) ส่งถึง PM/SA/PG ที่เปิดรับเมลและมีวันค้างใน 5 วันทำงานล่าสุด"
        actions={
          <>
            <Input
              type="date"
              aria-label="จำลองเป็นเช้าวันที่"
              title="ส่งทดสอบเหมือนเป็นเช้าวันที่นี้"
              className="w-40"
              value={asOf}
              onChange={(e) => setAsOf(e.target.value)}
            />
            <Button variant="outline" disabled={pending} onClick={() => run(() => sendTestToMe(asOf === today ? undefined : asOf))}>
              <MailIcon /> ส่งทดสอบถึงตัวเอง
            </Button>
            <Button disabled={pending} onClick={() => run(resendToday)}>
              <RotateCwIcon /> ส่งซ้ำวันนี้
            </Button>
          </>
        }
      />
      {skipReason ? <p className="text-sm text-muted-foreground">วันนี้ ({formatThaiDate(today)}) {skipReason} — รอบอัตโนมัติจะไม่ส่ง</p> : null}

      <Card className="py-0">
        <CardHeader className="pt-4">
          <CardTitle>ผู้ที่จะได้รับเมลวันนี้ ({due.length} คน)</CardTitle>
        </CardHeader>
        <CardContent className="px-0">
          <Table>
            <thead>
              <tr>
                <Th>ชื่อ</Th>
                <Th>อีเมล</Th>
                <Th>วันค้าง</Th>
              </tr>
            </thead>
            <tbody>
              {due.length === 0 ? (
                <EmptyRow colSpan={3}>ไม่มีใครค้าง</EmptyRow>
              ) : (
                due.map((t) => (
                  <tr key={t.profileId}>
                    <Td className="font-medium">{t.name}</Td>
                    <Td className="text-muted-foreground">{t.email}</Td>
                    <Td className="text-xs">{t.pending.map((d) => formatThaiDate(d)).join(", ")}</Td>
                  </tr>
                ))
              )}
            </tbody>
          </Table>
        </CardContent>
      </Card>

      <Card className="py-0">
        <CardHeader className="pt-4">
          <CardTitle>ประวัติการส่ง (100 ล่าสุด)</CardTitle>
        </CardHeader>
        <CardContent className="px-0">
          <Table>
            <thead>
              <tr>
                <Th>เวลา</Th>
                <Th>ถึง</Th>
                <Th>ประเภท</Th>
                <Th className="text-right">วันค้าง</Th>
                <Th>สถานะ</Th>
              </tr>
            </thead>
            <tbody>
              {log.length === 0 ? (
                <EmptyRow colSpan={5}>ยังไม่เคยส่ง</EmptyRow>
              ) : (
                log.map((l) => (
                  <tr key={l.id}>
                    <Td className="whitespace-nowrap tabular-nums text-muted-foreground">{formatThaiDateTime(l.sent_at)}</Td>
                    <Td>{l.to_email}</Td>
                    <Td>{l.type === "test" ? "ทดสอบ" : "รายวัน"}</Td>
                    <Td className="text-right tabular-nums">{l.pending_days}</Td>
                    <Td>
                      {l.status === "sent" ? (
                        <Badge variant="success-light">ส่งแล้ว{l.attempts > 1 ? ` (ครั้งที่ ${l.attempts})` : ""}</Badge>
                      ) : (
                        <Badge variant="destructive-light" title={l.error ?? ""}>
                          ล้มเหลว
                        </Badge>
                      )}
                    </Td>
                  </tr>
                ))
              )}
            </tbody>
          </Table>
        </CardContent>
      </Card>
    </div>
  )
}
