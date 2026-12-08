import { AppShell } from "@/components/shell/app-shell"
import { SessionProvider } from "@/components/shell/session-context"
import { getSessionProfile } from "@/lib/auth/session"
import { NoAccess } from "@/features/auth/no-access"

// The signed-in area. The proxy already guarantees a session; here we also
// require an active profile (inactive users see a no-access screen).
export default async function AppLayout({
  children,
}: {
  children: React.ReactNode
}) {
  const profile = await getSessionProfile()
  if (!profile) return <NoAccess />

  return (
    <SessionProvider profile={profile}>
      <AppShell>{children}</AppShell>
    </SessionProvider>
  )
}
