import Link from "next/link"

import { cn } from "@/lib/utils"

export function TimesheetViewsNav({ active, date }: { active: "day" | "week" | "month"; date: string }) {
  const items = [
    { id: "day", label: "รายวัน", href: `/timesheet?date=${date}` },
    { id: "week", label: "รายสัปดาห์", href: `/timesheet/week?start=${date}` },
    { id: "month", label: "ปฏิทิน", href: `/timesheet/month?month=${date.slice(0, 7)}` },
  ] as const
  return (
    <nav aria-label="มุมมอง" className="mx-auto flex w-fit gap-1 rounded-lg bg-muted p-1">
      {items.map((i) => (
        <Link
          key={i.id}
          href={i.href}
          aria-current={active === i.id ? "page" : undefined}
          className={cn(
            "rounded-md px-3 py-1 text-sm",
            active === i.id ? "bg-background font-medium shadow-sm" : "text-muted-foreground hover:text-foreground"
          )}
        >
          {i.label}
        </Link>
      ))}
    </nav>
  )
}
