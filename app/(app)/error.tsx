"use client"

import { useEffect } from "react"

import { Button } from "@/components/ui/button"

export default function AppError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error(error)
  }, [error])
  return (
    <div className="mx-auto flex max-w-md flex-col items-center gap-3 py-16 text-center">
      <h1 className="text-lg font-semibold">เกิดข้อผิดพลาด</h1>
      <p className="text-sm text-muted-foreground">
        ข้อมูลที่กรอกยังไม่ถูกบันทึกถ้ายังไม่ได้กดบันทึก ลองใหม่อีกครั้ง ถ้ายังเป็นอยู่แจ้งผู้ดูแลระบบพร้อมรหัสนี้
      </p>
      {error.digest ? <code className="rounded bg-muted px-2 py-1 text-xs">{error.digest}</code> : null}
      <Button onClick={reset}>ลองใหม่</Button>
    </div>
  )
}
