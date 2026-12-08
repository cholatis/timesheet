import type { Metadata } from "next"

import { Card, CardContent } from "@/components/ui/card"
import { Table, Td, Th } from "@/components/app/data-table"
import { PageTitle } from "@/components/app/page-title"
import { requireRole } from "@/lib/auth/guard"
import { createClient } from "@/lib/supabase/server"

export const metadata: Metadata = { title: "Roles" }

const PERMISSIONS: Record<string, string> = {
  admin: "ทุกอย่าง: master data, user/role, report ทุกคนทุกโครงการ",
  pm: "กรอกของตัวเอง, report ของโครงการที่เป็น PM, จัดการสมาชิก/แผน task ของโครงการตัวเอง",
  sa: "กรอกและดูของตัวเอง",
  pg: "กรอกและดูของตัวเอง",
}

export default async function RolesPage() {
  await requireRole("admin")
  const supabase = await createClient()
  const [{ data: roles }, { data: counts }] = await Promise.all([
    supabase.from("roles").select("code, name").order("sort_order"),
    supabase.from("profiles").select("role").eq("active", true),
  ])
  return (
    <div className="flex flex-col gap-4">
      <PageTitle
        title="Roles"
        description="สิทธิ์จริงบังคับด้วย Row Level Security ในฐานข้อมูล — PM ได้สิทธิ์ต่อโครงการผ่านการตั้งเป็น PM ในหน้าโครงการ"
      />
      <Card className="py-0">
        <CardContent className="px-0">
          <Table>
            <thead>
              <tr>
                <Th>Role</Th>
                <Th>สิทธิ์</Th>
                <Th className="text-right">ผู้ใช้</Th>
              </tr>
            </thead>
            <tbody>
              {(roles ?? []).map((r) => (
                <tr key={r.code}>
                  <Td className="font-medium">{r.name}</Td>
                  <Td className="text-muted-foreground">{PERMISSIONS[r.code] ?? "—"}</Td>
                  <Td className="text-right tabular-nums">
                    {(counts ?? []).filter((c) => c.role === r.code).length}
                  </Td>
                </tr>
              ))}
            </tbody>
          </Table>
        </CardContent>
      </Card>
    </div>
  )
}
