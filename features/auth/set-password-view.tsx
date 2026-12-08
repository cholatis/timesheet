"use client"

// Set / reset password with a 6-digit code sent by email (no clickable link:
// mail scanners would consume it). Step 1 requests the code, step 2 verifies
// it and saves the new password.

import { useState } from "react"
import { useSearchParams } from "next/navigation"
import { Loader2Icon } from "lucide-react"

import { useMounted } from "@/hooks/use-mounted"
import { safeNextPath } from "@/lib/auth/redirect"
import { createClient } from "@/lib/supabase/client"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { FormField } from "@/components/app/form-field"

import { AuthFormPanel } from "./components/auth-form-panel"

const PASSWORD_RULE = /^(?=.*[A-Za-z])(?=.*\d).{8,}$/

export function SetPasswordView() {
  // buttons stay disabled until hydrated: a tap before JS loads would do nothing
  const mounted = useMounted()
  const params = useSearchParams()
  const next = safeNextPath(params.get("next"))
  const [step, setStep] = useState<"email" | "code">("email")
  const [email, setEmail] = useState(params.get("email") ?? "")
  const [code, setCode] = useState("")
  const [password, setPassword] = useState("")
  const [confirm, setConfirm] = useState("")
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [info, setInfo] = useState<string | null>(null)

  async function requestCode(e: React.FormEvent) {
    e.preventDefault()
    setPending(true)
    setError(null)
    const { error } = await createClient().auth.resetPasswordForEmail(email.trim().toLowerCase())
    setPending(false)
    if (error) return setError(error.message)
    setInfo(`ถ้าอีเมลนี้มีบัญชีในระบบ จะได้รับรหัส 6 หลักภายใน 1–2 นาที (ดูในกล่อง Spam ด้วย)`)
    setStep("code")
  }

  async function save(e: React.FormEvent) {
    e.preventDefault()
    setError(null)
    if (!PASSWORD_RULE.test(password)) return setError("รหัสผ่านอย่างน้อย 8 ตัว มีทั้งตัวอักษรและตัวเลข")
    if (password !== confirm) return setError("รหัสผ่านทั้งสองช่องไม่ตรงกัน")
    setPending(true)
    const supabase = createClient()
    const { error: otpError } = await supabase.auth.verifyOtp({
      email: email.trim().toLowerCase(),
      token: code.trim(),
      type: "recovery",
    })
    if (otpError) {
      setPending(false)
      return setError("รหัสไม่ถูกต้องหรือหมดอายุ — ขอรหัสใหม่ได้")
    }
    const { error: pwError } = await supabase.auth.updateUser({ password })
    if (pwError) {
      setPending(false)
      return setError(pwError.message)
    }
    await supabase.rpc("ensure_my_profile")
    window.location.assign(next)
  }

  return (
    <AuthFormPanel title="ตั้งรหัสผ่าน" subtitle="สำหรับเข้าใช้ครั้งแรก หรือเมื่อลืมรหัสผ่าน">
      {step === "email" ? (
        <form className="flex flex-col gap-4" onSubmit={requestCode}>
          <FormField label="อีเมลบริษัท" htmlFor="sp-email">
            <Input id="sp-email" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
          </FormField>
          {error ? <p role="alert" className="text-sm text-destructive">{error}</p> : null}
          <Button type="submit" size="lg" disabled={!mounted || pending}>
            {pending ? <Loader2Icon className="size-4 animate-spin" aria-hidden="true" /> : null}
            ส่งรหัสทางอีเมล
          </Button>
        </form>
      ) : (
        <form className="flex flex-col gap-4" onSubmit={save}>
          {info ? <p className="text-sm text-muted-foreground">{info}</p> : null}
          <FormField label="รหัส 6 หลักจากอีเมล" htmlFor="sp-code">
            <Input
              id="sp-code"
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
              required
              className="text-center text-lg tracking-[0.5em] tabular-nums"
              value={code}
              onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
            />
          </FormField>
          <FormField label="รหัสผ่านใหม่" htmlFor="sp-pw" hint="อย่างน้อย 8 ตัว มีทั้งตัวอักษรและตัวเลข">
            <Input id="sp-pw" type="password" autoComplete="new-password" required value={password} onChange={(e) => setPassword(e.target.value)} />
          </FormField>
          <FormField label="ยืนยันรหัสผ่านใหม่" htmlFor="sp-pw2">
            <Input id="sp-pw2" type="password" autoComplete="new-password" required value={confirm} onChange={(e) => setConfirm(e.target.value)} />
          </FormField>
          {error ? <p role="alert" className="text-sm text-destructive">{error}</p> : null}
          <Button type="submit" size="lg" disabled={!mounted || pending || code.length !== 6}>
            {pending ? <Loader2Icon className="size-4 animate-spin" aria-hidden="true" /> : null}
            บันทึกรหัสผ่านและเข้าสู่ระบบ
          </Button>
          <button type="button" className="text-sm text-muted-foreground hover:underline" onClick={() => setStep("email")}>
            ขอรหัสใหม่
          </button>
        </form>
      )}
    </AuthFormPanel>
  )
}
