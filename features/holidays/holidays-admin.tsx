"use client"

import { useMemo, useRef, useState, useTransition } from "react"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import { Trash2Icon, UploadIcon } from "lucide-react"

import { formatThaiDate } from "@/lib/dates"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { EmptyRow, Table, Td, Th } from "@/components/app/data-table"
import { NativeSelect } from "@/components/app/native-select"
import { PageTitle } from "@/components/app/page-title"

import { deleteHoliday, importHolidays, saveHoliday } from "./actions"


export function HolidaysAdmin({ holidays }: { holidays: { date: string; name: string }[] }) {
  const router = useRouter()
  const fileRef = useRef<HTMLInputElement>(null)
  const years = useMemo(() => {
    const set = new Set(holidays.map((h) => h.date.slice(0, 4)))
    set.add(String(new Date().getFullYear()))
    return [...set].sort()
  }, [holidays])
  const [year, setYear] = useState(String(new Date().getFullYear()))
  const [v, setV] = useState({ date: "", name: "" })
  const [pending, start] = useTransition()
  const rows = holidays.filter((h) => h.date.startsWith(year))

  return (
    <div className="flex flex-col gap-4">
      <PageTitle
        title="Holidays"
        description="วันหยุดบริษัท — ใช้ตัดวันทำงานในค่าแนะนำ เมลเตือน และชั่วโมงที่ควรมีใน report"
        actions={
          <>
            <input
              ref={fileRef}
              type="file"
              accept=".csv,text/csv"
              className="hidden"
              onChange={async (e) => {
                const f = e.target.files?.[0]
                e.target.value = ""
                if (!f) return
                const text = await f.text()
                start(async () => {
                  const res = await importHolidays(text)
                  if (!res.ok) return void toast.error(res.error)
                  toast.success(res.message)
                  router.refresh()
                })
              }}
            />
            <Button variant="outline" disabled={pending} onClick={() => fileRef.current?.click()}>
              <UploadIcon /> Import CSV
            </Button>
          </>
        }
      />
      <p className="text-xs text-muted-foreground">
        รูปแบบ CSV: <code>date,name</code> ต่อบรรทัด เช่น <code>2027-01-01,วันขึ้นปีใหม่</code> หรือ{" "}
        <code>13/04/2570,สงกรานต์</code> — วันที่ซ้ำจะถูกเขียนทับ
      </p>

      <form
        className="flex flex-wrap items-end gap-2"
        onSubmit={(e) => {
          e.preventDefault()
          start(async () => {
            const res = await saveHoliday(v)
            if (!res.ok) return void toast.error(res.error)
            setV({ date: "", name: "" })
            router.refresh()
          })
        }}
      >
        <Input type="date" aria-label="วันที่" required className="w-40" value={v.date} onChange={(e) => setV({ ...v, date: e.target.value })} />
        <Input aria-label="ชื่อวันหยุด" placeholder="ชื่อวันหยุด" required className="w-64" value={v.name} onChange={(e) => setV({ ...v, name: e.target.value })} />
        <Button type="submit" disabled={pending}>
          เพิ่ม
        </Button>
        <div className="ml-auto w-28">
          <NativeSelect aria-label="ปี" value={year} onChange={(e) => setYear(e.target.value)}>
            {years.map((y) => (
              <option key={y}>{y}</option>
            ))}
          </NativeSelect>
        </div>
      </form>

      <Card className="py-0">
        <CardContent className="px-0">
          <Table>
            <thead>
              <tr>
                <Th>วันที่</Th>
                <Th>ชื่อ</Th>
                <Th />
              </tr>
            </thead>
            <tbody>
              {rows.length === 0 ? (
                <EmptyRow colSpan={3}>ยังไม่มีวันหยุดปี {year}</EmptyRow>
              ) : (
                rows.map((h) => (
                  <tr key={h.date}>
                    <Td className="whitespace-nowrap tabular-nums">{formatThaiDate(h.date, { fullYear: true })}</Td>
                    <Td>{h.name}</Td>
                    <Td className="text-right">
                      <Button
                        variant="ghost"
                        size="icon-sm"
                        aria-label="ลบ"
                        disabled={pending}
                        onClick={() =>
                          start(async () => {
                            const res = await deleteHoliday(h.date)
                            if (!res.ok) return void toast.error(res.error)
                            router.refresh()
                          })
                        }
                      >
                        <Trash2Icon />
                      </Button>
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
