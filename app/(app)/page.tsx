import { redirect } from "next/navigation"

// Home = today's timesheet card (the most common task). Reports live at /reports.
export default function HomePage() {
  redirect("/timesheet")
}
