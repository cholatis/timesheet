"use client"

import { useMemo, useState, useTransition } from "react"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import { PlusIcon, SearchIcon } from "lucide-react"

import { Badge } from "@/components/reui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Switch } from "@/components/ui/switch"
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet"
import { EmptyRow, Table, Td, Th } from "@/components/app/data-table"
import { FormField } from "@/components/app/form-field"
import { NativeSelect } from "@/components/app/native-select"
import { PageTitle } from "@/components/app/page-title"

import { createProfile, sendPasswordCode, updateProfile, type ProfileInput } from "./actions"
import { GitIdentities, type GitIdentity } from "./git-identities"

export type AdminUser = {
  id: string
  email: string
  full_name: string
  nickname: string | null
  emp_code: string | null
  team: string | null
  role: string
  active: boolean
  notify_email: boolean
  fills_timesheet: boolean
  linked: boolean
  git: GitIdentity[]
}

type Role = { code: string; name: string }

const EMPTY: ProfileInput & { email: string } = {
  email: "",
  full_name: "",
  nickname: "",
  emp_code: "",
  team: "",
  role: "pg",
  active: true,
  notify_email: true,
  fills_timesheet: false,
}

export function UsersAdmin({ users, roles }: { users: AdminUser[]; roles: Role[] }) {
  const router = useRouter()
  const [query, setQuery] = useState("")
  const [showInactive, setShowInactive] = useState(false)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [creating, setCreating] = useState(false)

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    return users.filter(
      (u) =>
        (showInactive || u.active) &&
        (!q ||
          [u.full_name, u.nickname, u.email, u.emp_code, u.team]
            .filter(Boolean)
            .some((v) => v!.toLowerCase().includes(q)))
    )
  }, [users, query, showInactive])

  const editing = users.find((u) => u.id === editingId) ?? null
  const roleName = (code: string) => roles.find((r) => r.code === code)?.name ?? code

  return (
    <div className="flex flex-col gap-4">
      <PageTitle
        title="Users"
        description="จัดการผู้ใช้ role ทีม รหัสพนักงาน และอีเมลที่ใช้ commit"
        actions={
          <Button onClick={() => setCreating(true)}>
            <PlusIcon /> เพิ่มผู้ใช้
          </Button>
        }
      />

      <div className="flex flex-wrap items-center gap-3">
        <div className="relative w-full max-w-xs">
          <SearchIcon className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            className="pl-8"
            placeholder="ค้นหาชื่อ อีเมล รหัส ทีม"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>
        <label className="flex items-center gap-2 text-sm text-muted-foreground">
          <Switch checked={showInactive} onCheckedChange={setShowInactive} />
          แสดงผู้ใช้ที่ปิดใช้งาน
        </label>
      </div>

      <Card className="py-0">
        <CardContent className="px-0">
          <Table>
            <thead>
              <tr>
                <Th>รหัส</Th>
                <Th>ชื่อ-สกุล</Th>
                <Th>ชื่อเล่น</Th>
                <Th>อีเมล</Th>
                <Th>ทีม</Th>
                <Th>Role</Th>
                <Th>สถานะ</Th>
              </tr>
            </thead>
            <tbody>
              {filtered.length === 0 ? (
                <EmptyRow colSpan={7}>ไม่พบผู้ใช้</EmptyRow>
              ) : (
                filtered.map((u) => (
                  <tr
                    key={u.id}
                    className="cursor-pointer hover:bg-muted/40"
                    onClick={() => setEditingId(u.id)}
                  >
                    <Td className="text-muted-foreground">{u.emp_code ?? "—"}</Td>
                    <Td className="font-medium">{u.full_name}</Td>
                    <Td>{u.nickname ?? ""}</Td>
                    <Td className="text-muted-foreground">{u.email}</Td>
                    <Td>{u.team ?? ""}</Td>
                    <Td>
                      <Badge variant={u.role === "admin" ? "primary-light" : "outline"}>
                        {roleName(u.role)}
                      </Badge>
                    </Td>
                    <Td>
                      {!u.active ? (
                        <Badge variant="destructive-light">ปิดใช้งาน</Badge>
                      ) : u.linked ? (
                        <Badge variant="success-light">ใช้งาน</Badge>
                      ) : (
                        <Badge variant="warning-light">ยังไม่มีบัญชี login</Badge>
                      )}
                    </Td>
                  </tr>
                ))
              )}
            </tbody>
          </Table>
        </CardContent>
      </Card>

      <Sheet open={!!editing} onOpenChange={(o) => !o && setEditingId(null)}>
        <SheetContent className="overflow-y-auto">
          {editing ? (
            <>
              <SheetHeader>
                <SheetTitle>{editing.full_name}</SheetTitle>
                <SheetDescription>{editing.email}</SheetDescription>
              </SheetHeader>
              <div className="flex flex-col gap-6 px-4 pb-6">
                <ProfileForm
                  key={editing.id}
                  roles={roles}
                  initial={editing}
                  onSubmit={(v) => updateProfile(editing.id, v)}
                  onDone={() => {
                    setEditingId(null)
                    router.refresh()
                  }}
                />
                <SendCode profileId={editing.id} linked={editing.linked} />
                <div className="flex flex-col gap-2">
                  <h3 className="text-sm font-medium">บัญชี GitLab / GitHub</h3>
                  <GitIdentities
                    profileId={editing.id}
                    items={editing.git}
                    onChanged={() => router.refresh()}
                  />
                </div>
              </div>
            </>
          ) : null}
        </SheetContent>
      </Sheet>

      <Sheet open={creating} onOpenChange={setCreating}>
        <SheetContent className="overflow-y-auto">
          <SheetHeader>
            <SheetTitle>เพิ่มผู้ใช้</SheetTitle>
            <SheetDescription>
              สร้างบัญชีให้ผู้ใช้ จากนั้นกด “ส่งรหัสตั้งรหัสผ่าน” ในหน้าแก้ไขผู้ใช้
            </SheetDescription>
          </SheetHeader>
          <div className="px-4 pb-6">
            <ProfileForm
              roles={roles}
              initial={EMPTY}
              withEmail
              onSubmit={(v) => createProfile(v as typeof EMPTY)}
              onDone={() => {
                setCreating(false)
                router.refresh()
              }}
            />
          </div>
        </SheetContent>
      </Sheet>
    </div>
  )
}

function SendCode({ profileId, linked }: { profileId: string; linked: boolean }) {
  const [pending, start] = useTransition()
  return (
    <div className="flex flex-col gap-2 rounded-lg border border-border p-3">
      <h3 className="text-sm font-medium">รหัสผ่าน</h3>
      <p className="text-xs text-muted-foreground">
        ส่งรหัส 6 หลักทางอีเมล ให้ผู้ใช้ตั้งรหัสผ่านเองที่หน้า “ตั้งรหัสผ่านครั้งแรก / ลืมรหัสผ่าน” (Admin ไม่เห็นรหัสผ่าน)
      </p>
      <Button
        variant="outline"
        size="sm"
        className="self-start"
        disabled={pending}
        onClick={() =>
          start(async () => {
            const res = await sendPasswordCode(profileId)
            if (!res.ok) return void toast.error(res.error)
            toast.success(res.message)
          })
        }
      >
        {linked ? "ส่งรหัสรีเซ็ตรหัสผ่าน" : "ส่งรหัสตั้งรหัสผ่าน"}
      </Button>
    </div>
  )
}

function ProfileForm({
  roles,
  initial,
  withEmail,
  onSubmit,
  onDone,
}: {
  roles: Role[]
  initial: Partial<AdminUser> & ProfileInput
  withEmail?: boolean
  onSubmit: (v: ProfileInput & { email?: string }) => Promise<{ ok: boolean; error?: string; message?: string }>
  onDone: () => void
}) {
  const [v, setV] = useState({
    email: initial.email ?? "",
    full_name: initial.full_name ?? "",
    nickname: initial.nickname ?? "",
    emp_code: initial.emp_code ?? "",
    team: initial.team ?? "",
    role: initial.role ?? "pg",
    active: initial.active ?? true,
    notify_email: initial.notify_email ?? true,
    fills_timesheet: initial.fills_timesheet ?? false,
  })
  const [pending, start] = useTransition()
  const set = <K extends keyof typeof v>(k: K, val: (typeof v)[K]) =>
    setV((prev) => ({ ...prev, [k]: val }))

  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault()
        start(async () => {
          const res = await onSubmit(v)
          if (!res.ok) return void toast.error(res.error)
          toast.success(res.message ?? "บันทึกแล้ว")
          onDone()
        })
      }}
    >
      {withEmail ? (
        <FormField label="อีเมลบริษัท" htmlFor="u-email">
          <Input id="u-email" type="email" required value={v.email} onChange={(e) => set("email", e.target.value)} />
        </FormField>
      ) : null}
      <FormField label="ชื่อ-สกุล" htmlFor="u-name">
        <Input id="u-name" required value={v.full_name} onChange={(e) => set("full_name", e.target.value)} />
      </FormField>
      <div className="grid grid-cols-2 gap-3">
        <FormField label="ชื่อเล่น" htmlFor="u-nick">
          <Input id="u-nick" value={v.nickname ?? ""} onChange={(e) => set("nickname", e.target.value)} />
        </FormField>
        <FormField label="รหัสพนักงาน" htmlFor="u-emp">
          <Input id="u-emp" value={v.emp_code ?? ""} onChange={(e) => set("emp_code", e.target.value)} />
        </FormField>
        <FormField label="ทีม" htmlFor="u-team">
          <Input id="u-team" value={v.team ?? ""} onChange={(e) => set("team", e.target.value)} />
        </FormField>
        <FormField label="Role" htmlFor="u-role">
          <NativeSelect id="u-role" value={v.role} onChange={(e) => set("role", e.target.value)}>
            {roles.map((r) => (
              <option key={r.code} value={r.code}>
                {r.name}
              </option>
            ))}
          </NativeSelect>
        </FormField>
      </div>
      <label className="flex items-center justify-between gap-3 text-sm">
        เปิดใช้งาน
        <Switch checked={v.active} onCheckedChange={(c) => set("active", c)} />
      </label>
      <label className="flex items-center justify-between gap-3 text-sm">
        รับเมลแจ้งเตือนตอนเช้า
        <Switch checked={v.notify_email} onCheckedChange={(c) => set("notify_email", c)} />
      </label>
      {v.role === "admin" ? (
        <label className="flex items-center justify-between gap-3 text-sm">
          <span>
            กรอก timesheet ด้วย
            <span className="block text-xs text-muted-foreground">Admin ได้เมลแจ้งเตือนเฉพาะเมื่อเปิดอันนี้</span>
          </span>
          <Switch checked={v.fills_timesheet} onCheckedChange={(c) => set("fills_timesheet", c)} />
        </label>
      ) : null}
      <Button type="submit" disabled={pending}>
        บันทึก
      </Button>
    </form>
  )
}
