import Link from "next/link"

import { AuthLogo } from "./auth-logo"

// The left column shared by every auth flow: logo at top, a centered titled
// form block, and the terms footer. Page-specific fields go in `children`.
export function AuthFormPanel({
  title,
  subtitle,
  children,
}: {
  title: string
  subtitle?: React.ReactNode
  children: React.ReactNode
}) {
  return (
    <section className="flex min-w-0 flex-col px-6 py-6 sm:px-8 sm:py-8 min-h-svh lg:px-12 lg:py-8">
      <div className="mx-auto flex w-full max-w-[35rem] flex-1 flex-col">
        <div className="mt-6 flex justify-center lg:mt-12">
          <Link href="/login" aria-label="Timesheet">
            <AuthLogo />
          </Link>
        </div>

        <div className="flex flex-1 flex-col justify-center py-10">
          <div className="mx-auto flex w-full max-w-[22.5rem] flex-col gap-7">
            <div className="flex flex-col items-center gap-2 text-center">
              <h1 className="text-xl font-semibold tracking-tight">{title}</h1>
              {subtitle ? (
                <p className="text-sm text-muted-foreground">{subtitle}</p>
              ) : null}
            </div>

            {children}
          </div>
        </div>

        <p className="mx-auto text-center text-xs text-muted-foreground">
          สำหรับพนักงาน GEC เท่านั้น
        </p>
      </div>
    </section>
  )
}
