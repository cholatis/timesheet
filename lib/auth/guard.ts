import "server-only"

import { notFound } from "next/navigation"

import { getSessionProfile } from "./session"

/** Page-level guard for admin pages (RLS still protects the data). */
export async function requireRole(...roles: string[]) {
  const me = await getSessionProfile()
  if (!me || !roles.includes(me.role)) notFound()
  return me
}

/** Admin, role PM, or PM of at least one project. */
export async function requireProjectManager() {
  const me = await getSessionProfile()
  if (!me || !(me.role === "admin" || me.role === "pm" || me.isProjectPm)) notFound()
  return me
}

/** For server actions that use the service client: returns the admin or null. */
export async function adminOrNull() {
  const me = await getSessionProfile()
  return me && me.role === "admin" ? me : null
}
