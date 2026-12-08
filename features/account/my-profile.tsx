"use client"

import { useState, useTransition } from "react"
import { useRouter } from "next/navigation"
import { toast } from "sonner"

import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Switch } from "@/components/ui/switch"
import { FormField } from "@/components/app/form-field"
import { PageTitle } from "@/components/app/page-title"
import { GitIdentities, type GitIdentity } from "@/features/users/git-identities"

import { updateMyProfile } from "./actions"

export type MyProfileData = {
  id: string
  email: string
  full_name: string
  nickname: string | null
  emp_code: string | null
  team: string | null
  role: string
  notify_email: boolean
  projects: { code: string; name: string; is_pm: boolean; allocation_pct: number }[]
  git: GitIdentity[]
}

function Info({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-0.5">
      <span className="text-xs text-muted-foreground">{label}</span>
      <span className="text-sm">{value || "—"}</span>
    </div>
  )
}

export function MyProfile({ me }: { me: MyProfileData }) {
  const router = useRouter()
  const [nickname, setNickname] = useState(me.nickname ?? "")
  const [notify, setNotify] = useState(me.notify_email)
  const [pending, start] = useTransition()

  return (
    <div className="flex max-w-3xl flex-col gap-4">
      <PageTitle title="Profile" description="ข้อมูลของคุณ — ชื่อ ทีม role แก้ได้โดย Admin" />

      <Card>
        <CardHeader>
          <CardTitle>{me.full_name}</CardTitle>
          <CardDescription>{me.email}</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-5">
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
            <Info label="รหัสพนักงาน" value={me.emp_code} />
            <Info label="ทีม" value={me.team} />
            <Info label="Role" value={me.role.toUpperCase()} />
          </div>
          <form
            className="flex flex-col gap-4"
            onSubmit={(e) => {
              e.preventDefault()
              start(async () => {
                const res = await updateMyProfile({ nickname, notify_email: notify })
                if (!res.ok) return void toast.error(res.error)
                toast.success(res.message)
                router.refresh()
              })
            }}
          >
            <FormField label="ชื่อเล่น" htmlFor="me-nick">
              <Input id="me-nick" className="max-w-xs" value={nickname} onChange={(e) => setNickname(e.target.value)} />
            </FormField>
            <label className="flex max-w-md items-center justify-between gap-3 text-sm">
              <span>
                รับเมลแจ้งเตือนตอนเช้า
                <span className="block text-xs text-muted-foreground">เมื่อมีวันที่ยังไม่ได้กรอก timesheet</span>
              </span>
              <Switch checked={notify} onCheckedChange={setNotify} />
            </label>
            <Button type="submit" className="self-start" disabled={pending}>
              บันทึก
            </Button>
          </form>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>บัญชี GitLab / GitHub</CardTitle>
          <CardDescription>
            push และ MR/PR ที่ merge แล้วจากบัญชีเหล่านี้ใช้เป็นค่าแนะนำของคุณ ถ้าไม่ครบหรือไม่ถูก แจ้ง Admin ให้แก้
          </CardDescription>
        </CardHeader>
        <CardContent>
          <GitIdentities profileId={me.id} items={me.git} readOnly />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>โครงการของฉัน</CardTitle>
        </CardHeader>
        <CardContent>
          {me.projects.length === 0 ? (
            <p className="text-sm text-muted-foreground">ยังไม่ได้เป็นสมาชิกโครงการใด</p>
          ) : (
            <ul className="flex flex-col gap-1.5 text-sm">
              {me.projects.map((p) => (
                <li key={p.code} className="flex items-center justify-between gap-3">
                  <span>
                    <span className="text-muted-foreground">{p.code}</span> {p.name}
                    {p.is_pm ? <span className="ml-2 text-xs text-primary">PM</span> : null}
                  </span>
                  <span className="tabular-nums text-muted-foreground">{Number(p.allocation_pct)}%</span>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
