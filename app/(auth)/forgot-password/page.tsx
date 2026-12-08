import { Suspense } from "react"
import type { Metadata } from "next"

import { AuthShell } from "@/features/auth/auth-shell"
import { SetPasswordView } from "@/features/auth/set-password-view"

export const metadata: Metadata = { title: "ตั้งรหัสผ่าน" }

export default function ForgotPasswordPage() {
  return (
    <AuthShell>
      <Suspense>
        <SetPasswordView />
      </Suspense>
    </AuthShell>
  )
}
