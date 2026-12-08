"use client"

import { useMemo, useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { PlusIcon } from "lucide-react"

import { Badge } from "@/components/reui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Switch } from "@/components/ui/switch"
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet"
import { EmptyRow, Table, Td, Th } from "@/components/app/data-table"
import { PageTitle } from "@/components/app/page-title"

import { ProjectForm } from "./project-form"
import type { ProjectRow } from "./types"

export type ProjectListItem = ProjectRow & { members: number; tasks: number; myPm: boolean }

export function ProjectsList({ projects, isAdmin }: { projects: ProjectListItem[]; isAdmin: boolean }) {
  const router = useRouter()
  const [creating, setCreating] = useState(false)
  const [showClosed, setShowClosed] = useState(false)
  const rows = useMemo(
    () => projects.filter((p) => showClosed || p.status === "active"),
    [projects, showClosed]
  )

  return (
    <div className="flex flex-col gap-4">
      <PageTitle
        title="Projects"
        description={isAdmin ? "โครงการทั้งหมด" : "โครงการที่คุณเป็น PM"}
        actions={
          isAdmin ? (
            <Button onClick={() => setCreating(true)}>
              <PlusIcon /> เพิ่มโครงการ
            </Button>
          ) : null
        }
      />
      <label className="flex items-center gap-2 text-sm text-muted-foreground">
        <Switch checked={showClosed} onCheckedChange={setShowClosed} />
        แสดงโครงการที่ปิดแล้ว
      </label>
      <Card className="py-0">
        <CardContent className="px-0">
          <Table>
            <thead>
              <tr>
                <Th>รหัส</Th>
                <Th>ชื่อโครงการ</Th>
                <Th>ลูกค้า</Th>
                <Th>ประเภท</Th>
                <Th>ช่วงเวลา</Th>
                <Th className="text-right">สมาชิก</Th>
                <Th className="text-right">Task</Th>
                <Th>สถานะ</Th>
              </tr>
            </thead>
            <tbody>
              {rows.length === 0 ? (
                <EmptyRow colSpan={8}>ยังไม่มีโครงการ</EmptyRow>
              ) : (
                rows.map((p) => (
                  <tr key={p.id} className="hover:bg-muted/40">
                    <Td className="font-medium">
                      <Link href={`/projects/${p.id}`} className="flex items-center gap-2 hover:underline">
                        <span className="size-2.5 shrink-0 rounded-full" style={{ backgroundColor: p.color }} />
                        {p.code}
                      </Link>
                    </Td>
                    <Td>
                      <Link href={`/projects/${p.id}`} className="hover:underline">
                        {p.name}
                      </Link>
                    </Td>
                    <Td className="text-muted-foreground">{p.customer ?? ""}</Td>
                    <Td>{p.type}</Td>
                    <Td className="whitespace-nowrap text-muted-foreground tabular-nums">
                      {p.start_date ?? "?"} – {p.end_date ?? "?"}
                    </Td>
                    <Td className="text-right tabular-nums">{p.members}</Td>
                    <Td className="text-right tabular-nums">{p.tasks}</Td>
                    <Td>
                      <Badge variant={p.status === "active" ? "success-light" : "outline"}>
                        {p.status === "active" ? "Active" : "Closed"}
                      </Badge>
                    </Td>
                  </tr>
                ))
              )}
            </tbody>
          </Table>
        </CardContent>
      </Card>

      <Sheet open={creating} onOpenChange={setCreating}>
        <SheetContent className="overflow-y-auto">
          <SheetHeader>
            <SheetTitle>เพิ่มโครงการ</SheetTitle>
          </SheetHeader>
          <div className="px-4 pb-6">
            <ProjectForm
              project={null}
              onSaved={(id) => {
                setCreating(false)
                router.push(`/projects/${id}`)
              }}
            />
          </div>
        </SheetContent>
      </Sheet>
    </div>
  )
}
