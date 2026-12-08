"use client"

import { useState, useTransition } from "react"
import { useRouter } from "next/navigation"
import { toast } from "sonner"

import { Badge } from "@/components/reui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Checkbox } from "@/components/ui/checkbox"
import { EmptyRow, Table, Td, Th } from "@/components/app/data-table"
import { NativeSelect } from "@/components/app/native-select"
import { PageTitle } from "@/components/app/page-title"

import { bindGitAuthor } from "./actions"

export type UnmappedAuthor = {
  key: string
  provider: "gitlab" | "github"
  externalId: string | null
  username: string | null
  name: string | null
  pushes: number
  merges: number
  lastDate: string
  projects: string[]
}

export function UnmappedView({
  authors,
  people,
}: {
  authors: UnmappedAuthor[]
  people: { id: string; full_name: string; email: string }[]
}) {
  return (
    <div className="flex flex-col gap-4">
      <PageTitle
        title="Unmapped git accounts"
        description="บัญชี GitLab/GitHub ที่ push หรือเปิด MR/PR แต่ยังไม่ได้ผูกกับผู้ใช้ — เลือกผู้ใช้แล้วกดผูก ระบบจะโอน push/merge ทั้งหมดของบัญชีนั้นให้ · บัญชีที่ทีมใช้ร่วมกันให้ติ๊ก “บัญชีร่วม” แล้วเลือกได้หลายคน"
      />
      <Card className="py-0">
        <CardContent className="px-0">
          <Table>
            <thead>
              <tr>
                <Th>บัญชี</Th>
                <Th>Provider</Th>
                <Th>โครงการ</Th>
                <Th className="text-right">Push</Th>
                <Th className="text-right">Merge</Th>
                <Th>ล่าสุด</Th>
                <Th>ผูกกับผู้ใช้</Th>
              </tr>
            </thead>
            <tbody>
              {authors.length === 0 ? (
                <EmptyRow colSpan={7}>ไม่มี push/merge ที่ยังไม่มีเจ้าของ</EmptyRow>
              ) : (
                authors.map((a) => <AuthorRow key={a.key} author={a} people={people} />)
              )}
            </tbody>
          </Table>
        </CardContent>
      </Card>
    </div>
  )
}

function AuthorRow({
  author: a,
  people,
}: {
  author: UnmappedAuthor
  people: { id: string; full_name: string; email: string }[]
}) {
  const router = useRouter()
  const [shared, setShared] = useState(false)
  const [profileId, setProfileId] = useState("")
  const [members, setMembers] = useState<string[]>([])
  const [pending, start] = useTransition()
  const chosen = shared ? members : profileId ? [profileId] : []

  return (
    <tr className="align-top">
      <Td>
        <div className="font-medium">{a.username ? `@${a.username}` : `user #${a.externalId}`}</div>
        <div className="text-xs text-muted-foreground">
          {a.name ?? ""}
          {a.username && a.externalId ? ` · id ${a.externalId}` : ""}
        </div>
      </Td>
      <Td>
        <Badge variant="outline">{a.provider}</Badge>
      </Td>
      <Td className="text-muted-foreground">{a.projects.join(", ")}</Td>
      <Td className="text-right tabular-nums">{a.pushes}</Td>
      <Td className="text-right tabular-nums">{a.merges}</Td>
      <Td className="whitespace-nowrap tabular-nums">{a.lastDate}</Td>
      <Td>
        <div className="flex min-w-72 flex-col gap-2">
          <label className="flex items-center gap-2 text-xs text-muted-foreground">
            <Checkbox checked={shared} onCheckedChange={(v) => setShared(v === true)} />
            บัญชีร่วม (หลายคนใช้ร่วมกัน — ให้แต่ละคนเลือกเองตอนกรอก timesheet)
          </label>
          <div className="flex gap-2">
            {shared ? (
              <div className="flex max-h-40 min-w-0 flex-1 flex-col gap-1 overflow-y-auto rounded-md border border-border p-2">
                {people.map((p) => (
                  <label key={p.id} className="flex items-center gap-2 text-sm">
                    <Checkbox
                      checked={members.includes(p.id)}
                      onCheckedChange={(v) =>
                        setMembers((m) => (v === true ? [...m, p.id] : m.filter((x) => x !== p.id)))
                      }
                    />
                    <span className="truncate">
                      {p.full_name} <span className="text-muted-foreground">({p.email})</span>
                    </span>
                  </label>
                ))}
              </div>
            ) : (
              <NativeSelect aria-label="ผู้ใช้" value={profileId} onChange={(e) => setProfileId(e.target.value)}>
                <option value="">— เลือก —</option>
                {people.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.full_name} ({p.email})
                  </option>
                ))}
              </NativeSelect>
            )}
            <Button
              size="sm"
              disabled={!chosen.length || pending}
              onClick={() =>
                start(async () => {
                  const res = await bindGitAuthor({
                    profile_ids: chosen,
                    shared,
                    provider: a.provider,
                    username: a.username,
                    external_id: a.externalId,
                  })
                  if (!res.ok) return void toast.error(res.error)
                  toast.success(res.message)
                  router.refresh()
                })
              }
            >
              {shared && members.length ? `ผูก ${members.length} คน` : "ผูก"}
            </Button>
          </div>
        </div>
      </Td>
    </tr>
  )
}
