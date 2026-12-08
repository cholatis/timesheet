import { type ReactNode } from "react"
import {
  ClockIcon,
  UsersIcon,
  FolderKanbanIcon,
  PieChartIcon,
  SettingsIcon,
  LifeBuoyIcon,
} from "lucide-react"

import type { AppRole } from "@/lib/auth/roles"

// ── Types ──

export type NavChild = {
  id: string
  label: string
  href: string
  roles?: AppRole[]
}

export type NavItem = {
  id: string
  label: string
  href?: string
  icon: ReactNode
  badge?: string | number
  children?: NavChild[]
  /** Roles that see this item (UI only — RLS enforces access). Omit = all. */
  roles?: AppRole[]
}

export type PinnedResource = {
  id: string
  name: string
  href: string
  color: string
  env?: string
}

export type SecondaryItem = {
  id: string
  label: string
  href: string
  icon: ReactNode
}

export type Workspace = {
  id: string
  name: string
  tier?: string
  imageUrl?: string
  /** Tailwind class for avatar/fallback background (e.g. bg-primary, bg-violet-500) */
  avatarClassName?: string
}

// ── Workspaces ──

export const WORKSPACES: Workspace[] = [
  {
    id: "timesheet",
    name: "Timesheet",
    tier: "GEC",
    avatarClassName: "bg-primary text-primary-foreground",
  },
]

// ── Nav Main ──
// Pages for later phases are listed as they land; keep this list in sync.

export const NAV_MAIN: NavItem[] = [
  {
    id: "timesheet",
    label: "Timesheet",
    href: "/timesheet",
    icon: <ClockIcon aria-hidden="true" />,
  },
  {
    id: "reports",
    label: "Reports",
    href: "/reports",
    icon: <PieChartIcon aria-hidden="true" />,
  },
  {
    id: "projects",
    label: "Projects",
    href: "/projects",
    icon: <FolderKanbanIcon aria-hidden="true" />,
    roles: ["admin", "pm"],
  },
  {
    id: "admin",
    label: "Admin",
    icon: <UsersIcon aria-hidden="true" />,
    roles: ["admin"],
    children: [
      { id: "all-users", label: "Users", href: "/users" },
      { id: "roles", label: "Roles", href: "/users/roles" },
      { id: "holidays", label: "Holidays", href: "/holidays" },
      { id: "unmapped", label: "Unmapped git accounts", href: "/commits/unmapped" },
      { id: "reminders", label: "Email reminders", href: "/reminders" },
      { id: "audit", label: "Audit Log", href: "/users/audit" },
    ],
  },
]

// ── Favorites (none yet) ──

export const PINNED_RESOURCES: PinnedResource[] = []

// ── Nav Secondary ──

export const NAV_SECONDARY: SecondaryItem[] = [
  {
    id: "settings",
    label: "Profile",
    href: "/account/profile",
    icon: <SettingsIcon aria-hidden="true" />,
  },
  {
    id: "help",
    label: "Help",
    href: "/help",
    icon: <LifeBuoyIcon aria-hidden="true" />,
  },
]
