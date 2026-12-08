import { Suspense } from "react"
import type { Metadata } from "next"

import { AuthShell } from "@/features/auth/auth-shell"
import { LoginView } from "@/features/auth/login-view"

export const metadata: Metadata = {
  title: "Log in",
}

export default function LoginPage() {
  return (
    <AuthShell>
      <Suspense>
        <LoginView />
      </Suspense>
    </AuthShell>
  )
}
