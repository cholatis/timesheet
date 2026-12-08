"use client"

// Email + password sign-in (Supabase Auth). Accounts are created by an Admin;
// first-time users set their password with an emailed 6-digit code.
// `next` keeps the page the user was heading to (e.g. a link from the email).

import { useState } from "react"
import Link from "next/link"
import { useSearchParams } from "next/navigation"
import { EyeIcon, EyeOffIcon, Loader2Icon } from "lucide-react"

import { useMounted } from "@/hooks/use-mounted"
import { safeNextPath } from "@/lib/auth/redirect"
import { createClient } from "@/lib/supabase/client"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { InputGroup, InputGroupAddon, InputGroupButton, InputGroupInput } from "@/components/ui/input-group"
import { FormField } from "@/components/app/form-field"

import { AuthFormPanel } from "./components/auth-form-panel"

export function LoginView() {
  // buttons stay disabled until hydrated: a tap before JS loads would do nothing
  const mounted = useMounted()
  const params = useSearchParams()
  const next = safeNextPath(params.get("next"))
  // Uncontrolled inputs: values typed (or autofilled) before hydration survive.
  const [show, setShow] = useState(false)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const form = new FormData(e.currentTarget)
    const email = String(form.get("email") ?? "")
    const password = String(form.get("password") ?? "")
    setPending(true)
    setError(null)
    const supabase = createClient()
    const { error } = await supabase.auth.signInWithPassword({ email: email.trim().toLowerCase(), password })
    if (error) {
      setPending(false)
      setError(error.message === "Invalid login credentials" ? "อีเมลหรือรหัสผ่านไม่ถูกต้อง" : error.message)
      return
    }
    await supabase.rpc("ensure_my_profile")
    window.location.assign(next)
  }

  return (
    <AuthFormPanel title="เข้าสู่ระบบ Timesheet">
      <form className="flex flex-col gap-4" onSubmit={submit}>
        <FormField label="อีเมลบริษัท" htmlFor="login-email">
          <Input
            id="login-email"
            name="email"
            type="email"
            autoComplete="username"
            required
            defaultValue={params.get("email") ?? ""}
          />
        </FormField>
        <FormField label="รหัสผ่าน" htmlFor="login-password">
          <InputGroup className="w-full">
            <InputGroupInput
              id="login-password"
              name="password"
              type={show ? "text" : "password"}
              autoComplete="current-password"
              required
            />
            <InputGroupAddon align="inline-end">
              <InputGroupButton
                size="icon-xs"
                aria-label={show ? "ซ่อนรหัสผ่าน" : "แสดงรหัสผ่าน"}
                onClick={() => setShow((s) => !s)}
              >
                {show ? <EyeOffIcon /> : <EyeIcon />}
              </InputGroupButton>
            </InputGroupAddon>
          </InputGroup>
        </FormField>

        {error ? (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        ) : null}

        <Button type="submit" size="lg" disabled={!mounted || pending}>
          {pending ? <Loader2Icon className="size-4 animate-spin" aria-hidden="true" /> : null}
          เข้าสู่ระบบ
        </Button>
        <Link
          href={`/forgot-password?next=${encodeURIComponent(next)}`}
          className="text-center text-sm text-muted-foreground hover:text-foreground hover:underline"
        >
          ตั้งรหัสผ่านครั้งแรก / ลืมรหัสผ่าน
        </Link>
      </form>
    </AuthFormPanel>
  )
}
