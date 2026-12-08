export const APP_ROLES = ["admin", "pm", "sa", "pg"] as const
export type AppRole = (typeof APP_ROLES)[number]

export const ROLE_LABEL: Record<AppRole, string> = {
  admin: "Admin",
  pm: "PM",
  sa: "SA",
  pg: "PG",
}

/**
 * UI-only visibility check. Real enforcement is RLS in the database; this just
 * hides menus a role can't use. `undefined` roles = visible to everyone.
 */
export function canSee(role: string | null | undefined, roles?: AppRole[]) {
  if (!roles) return true
  return !!role && roles.includes(role as AppRole)
}
