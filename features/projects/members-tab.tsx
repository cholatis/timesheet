"use client"

import { useState, useTransition } from "react"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import { PencilIcon, PlusIcon, Trash2Icon } from "lucide-react"

import { Badge } from "@/components/reui/badge"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Switch } from "@/components/ui/switch"
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet"
import { EmptyRow, Table, Td, Th } from "@/components/app/data-table"
import { FormField } from "@/components/app/form-field"
import { NativeSelect } from "@/components/app/native-select"

import { removeMember, saveMember } from "./actions"

export type Member = {
  id: string
  profile_id: string
  full_name: string
  nickname: string | null
  role: string
  is_pm: boolean
  allocation_pct: number
  start_date: string | null
  end_date: string | null
}
export type PersonOption = { id: string; full_name: string; nickname: string | null; team: string | null }

export function MembersTab({
  projectId,
  members,
  people,
  canEdit,
  canAssignPm,
}: {
  projectId: string
  members: Member[]
  people: PersonOption[]
  canEdit: boolean
  canAssignPm: boolean
}) {
  const router = useRouter()
  const [editing, setEditing] = useState<Member | "new" | null>(null)
  const [pending, start] = useTransition()
  const total = members.reduce((s, m) => s + Number(m.allocation_pct), 0)

  function remove(m: Member) {
    start(async () => {
      const res = await removeMember(projectId, m.id)
      if (!res.ok) return void toast.error(res.error)
      router.refresh()
    })
  }

  const available = people.filter((p) => !members.some((m) => m.profile_id === p.id))

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center justify-between gap-2">
        <p className="text-sm text-muted-foreground">
          {members.length} คน · allocation รวม {total}%
        </p>
        {canEdit ? (
          <Button size="sm" onClick={() => setEditing("new")}>
            <PlusIcon /> เพิ่มสมาชิก
          </Button>
        ) : null}
      </div>
      <Table>
        <thead>
          <tr>
            <Th>ชื่อ</Th>
            <Th>Role</Th>
            <Th className="text-right">Allocation</Th>
            <Th>ช่วงเวลา</Th>
            <Th />
          </tr>
        </thead>
        <tbody>
          {members.length === 0 ? (
            <EmptyRow colSpan={5}>ยังไม่มีสมาชิก</EmptyRow>
          ) : (
            members.map((m) => (
              <tr key={m.id}>
                <Td className="font-medium">
                  {m.full_name}
                  {m.nickname ? <span className="text-muted-foreground"> ({m.nickname})</span> : null}
                  {m.is_pm ? <Badge variant="primary-light" className="ml-2">PM</Badge> : null}
                </Td>
                <Td className="uppercase">{m.role}</Td>
                <Td className="text-right tabular-nums">{Number(m.allocation_pct)}%</Td>
                <Td className="whitespace-nowrap text-muted-foreground tabular-nums">
                  {m.start_date || m.end_date ? `${m.start_date ?? "…"} – ${m.end_date ?? "…"}` : "ตลอดโครงการ"}
                </Td>
                <Td className="text-right whitespace-nowrap">
                  {canEdit ? (
                    <>
                      <Button variant="ghost" size="icon-sm" aria-label="แก้ไข" onClick={() => setEditing(m)}>
                        <PencilIcon />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon-sm"
                        aria-label="ลบ"
                        disabled={pending || (m.is_pm && !canAssignPm)}
                        onClick={() => remove(m)}
                      >
                        <Trash2Icon />
                      </Button>
                    </>
                  ) : null}
                </Td>
              </tr>
            ))
          )}
        </tbody>
      </Table>

      <Sheet open={editing !== null} onOpenChange={(o) => !o && setEditing(null)}>
        <SheetContent className="overflow-y-auto">
          <SheetHeader>
            <SheetTitle>{editing === "new" ? "เพิ่มสมาชิก" : "แก้ไขสมาชิก"}</SheetTitle>
          </SheetHeader>
          <div className="px-4 pb-6">
            {editing ? (
              <MemberForm
                key={editing === "new" ? "new" : editing.id}
                projectId={projectId}
                member={editing === "new" ? null : editing}
                people={editing === "new" ? available : people}
                canAssignPm={canAssignPm}
                onDone={() => {
                  setEditing(null)
                  router.refresh()
                }}
              />
            ) : null}
          </div>
        </SheetContent>
      </Sheet>
    </div>
  )
}

function MemberForm({
  projectId,
  member,
  people,
  canAssignPm,
  onDone,
}: {
  projectId: string
  member: Member | null
  people: PersonOption[]
  canAssignPm: boolean
  onDone: () => void
}) {
  const [v, setV] = useState({
    profile_id: member?.profile_id ?? "",
    is_pm: member?.is_pm ?? false,
    allocation_pct: String(member?.allocation_pct ?? 100),
    start_date: member?.start_date ?? "",
    end_date: member?.end_date ?? "",
  })
  const [pending, start] = useTransition()
  const set = <K extends keyof typeof v>(k: K, val: (typeof v)[K]) => setV((p) => ({ ...p, [k]: val }))

  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault()
        start(async () => {
          const res = await saveMember(projectId, member?.id ?? null, v)
          if (!res.ok) return void toast.error(res.error)
          toast.success(res.message)
          onDone()
        })
      }}
    >
      <FormField label="ผู้ใช้" htmlFor="m-person">
        <NativeSelect
          id="m-person"
          required
          disabled={!!member}
          value={v.profile_id}
          onChange={(e) => set("profile_id", e.target.value)}
        >
          <option value="">— เลือก —</option>
          {people.map((p) => (
            <option key={p.id} value={p.id}>
              {p.full_name}
              {p.nickname ? ` (${p.nickname})` : ""}
              {p.team ? ` · ${p.team}` : ""}
            </option>
          ))}
        </NativeSelect>
      </FormField>
      <FormField label="Allocation (%)" htmlFor="m-alloc" hint="สัดส่วนเวลาที่วางแผนให้โครงการนี้ — ใช้ทำค่าแนะนำและเทียบใน report">
        <Input
          id="m-alloc"
          type="number"
          min={0}
          max={100}
          step={5}
          value={v.allocation_pct}
          onChange={(e) => set("allocation_pct", e.target.value)}
        />
      </FormField>
      <div className="grid grid-cols-2 gap-3">
        <FormField label="เริ่ม" htmlFor="m-start">
          <Input id="m-start" type="date" value={v.start_date} onChange={(e) => set("start_date", e.target.value)} />
        </FormField>
        <FormField label="สิ้นสุด" htmlFor="m-end">
          <Input id="m-end" type="date" value={v.end_date} onChange={(e) => set("end_date", e.target.value)} />
        </FormField>
      </div>
      <label className="flex items-center justify-between gap-3 text-sm">
        <span>
          เป็น PM ของโครงการ
          {!canAssignPm ? <span className="block text-xs text-muted-foreground">เฉพาะ Admin ตั้งได้</span> : null}
        </span>
        <Switch checked={v.is_pm} disabled={!canAssignPm} onCheckedChange={(c) => set("is_pm", c)} />
      </label>
      <Button type="submit" disabled={pending}>
        บันทึก
      </Button>
    </form>
  )
}
