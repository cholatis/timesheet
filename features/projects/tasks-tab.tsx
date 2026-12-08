"use client"

import { useMemo, useState } from "react"

import { Badge } from "@/components/reui/badge"
import { Switch } from "@/components/ui/switch"
import { EmptyRow, Table, Td, Th } from "@/components/app/data-table"

export type Task = {
  id: string
  task_code: string
  title: string
  group_code: string | null
  group_name: string | null
  team: string | null
  start_date: string | null
  end_date: string | null
  status: string | null
  pct_complete: number | null
  archived: boolean
}

export function TasksTab({ tasks }: { tasks: Task[] }) {
  const [showArchived, setShowArchived] = useState(false)
  const groups = useMemo(() => {
    const rows = tasks.filter((t) => showArchived || !t.archived)
    const map = new Map<string, { name: string; tasks: Task[] }>()
    for (const t of rows) {
      const key = t.group_code ?? "-"
      if (!map.has(key)) map.set(key, { name: t.group_name ?? "ไม่ระบุกลุ่ม", tasks: [] })
      map.get(key)!.tasks.push(t)
    }
    return [...map.entries()]
  }, [tasks, showArchived])

  const archivedCount = tasks.filter((t) => t.archived).length

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-muted-foreground">
          {tasks.length - archivedCount} task{archivedCount ? ` · archive ${archivedCount}` : ""}
        </p>
        <label className="flex items-center gap-2 text-sm text-muted-foreground">
          <Switch checked={showArchived} onCheckedChange={setShowArchived} />
          แสดง task ที่ archive
        </label>
      </div>
      <Table>
        <thead>
          <tr>
            <Th className="w-16">#</Th>
            <Th>Task</Th>
            <Th>Team</Th>
            <Th>เริ่ม</Th>
            <Th>สิ้นสุด</Th>
            <Th>สถานะ</Th>
          </tr>
        </thead>
        <tbody>
          {groups.length === 0 ? (
            <EmptyRow colSpan={6}>ยังไม่มี task — นำเข้าจากไฟล์ Excel แผนงาน</EmptyRow>
          ) : (
            groups.map(([code, g]) => (
              <GroupRows key={code} code={code} name={g.name} tasks={g.tasks} />
            ))
          )}
        </tbody>
      </Table>
    </div>
  )
}

function GroupRows({ code, name, tasks }: { code: string; name: string; tasks: Task[] }) {
  return (
    <>
      <tr className="bg-muted/40">
        <td colSpan={6} className="px-3 py-1.5 text-xs font-semibold">
          {code !== "-" ? `${code}. ` : ""}
          {name}
        </td>
      </tr>
      {tasks.map((t) => (
        <tr key={t.id} className={t.archived ? "opacity-50" : undefined}>
          <Td className="text-muted-foreground tabular-nums">{t.task_code}</Td>
          <Td>
            {t.title}
            {t.archived ? <Badge variant="outline" className="ml-2">archived</Badge> : null}
          </Td>
          <Td className="text-muted-foreground">{t.team ?? ""}</Td>
          <Td className="whitespace-nowrap tabular-nums">{t.start_date ?? ""}</Td>
          <Td className="whitespace-nowrap tabular-nums">{t.end_date ?? ""}</Td>
          <Td className="whitespace-nowrap text-muted-foreground">{t.status ?? ""}</Td>
        </tr>
      ))}
    </>
  )
}
