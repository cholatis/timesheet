"use client"

import { createContext, useContext } from "react"

import type { SessionProfile } from "@/lib/auth/session"

const SessionContext = createContext<SessionProfile | null>(null)

export function SessionProvider({
  profile,
  children,
}: {
  profile: SessionProfile
  children: React.ReactNode
}) {
  return (
    <SessionContext.Provider value={profile}>{children}</SessionContext.Provider>
  )
}

export function useSessionProfile() {
  const profile = useContext(SessionContext)
  if (!profile) throw new Error("useSessionProfile outside SessionProvider")
  return profile
}
