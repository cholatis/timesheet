import { NextResponse, type NextRequest } from "next/server"

import { safeEqualStr } from "@/lib/auth/secret"
import { runDailyReminder } from "@/lib/reminder/run"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"
export const maxDuration = 300

// Called by Supabase pg_cron (08:00 ICT, Mon–Fri) with
// `Authorization: Bearer <CRON_SECRET>`. Also accepts Vercel Cron's GET.
async function handle(req: NextRequest) {
  const secret = process.env.CRON_SECRET
  const auth = req.headers.get("authorization") ?? ""
  if (!secret || !safeEqualStr(auth, `Bearer ${secret}`)) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 })
  }
  const appBaseUrl = process.env.APP_BASE_URL ?? req.nextUrl.origin
  const summary = await runDailyReminder({ appBaseUrl })
  console.log("[daily-reminder]", JSON.stringify(summary))
  return NextResponse.json(summary)
}

export const GET = handle
export const POST = handle
