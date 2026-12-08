"use client"

import Link from "next/link"
import { useTheme } from "next-themes"

import { useMounted } from "@/hooks/use-mounted"
import { createClient } from "@/lib/supabase/client"
import { cn } from "@/lib/utils"
import { ROLE_LABEL, type AppRole } from "@/lib/auth/roles"
import { Avatar, AvatarFallback } from "@/components/ui/avatar"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuLinkItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import {
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  useSidebar,
} from "@/components/ui/sidebar"
import {
  SunIcon,
  MoonIcon,
  MonitorIcon,
  UserIcon,
  LifeBuoyIcon,
  PaletteIcon,
  LogOutIcon,
  MoreHorizontalIcon,
} from "lucide-react"

import { useSessionProfile } from "./session-context"

function initials(name: string) {
  const parts = name.trim().split(/\s+/)
  return ((parts[0]?.[0] ?? "") + (parts[1]?.[0] ?? "")).toUpperCase() || "?"
}

// ── Constants ──

const THEMES = [
  {
    value: "light",
    label: "Light",
    icon: <SunIcon className="size-3.5" aria-hidden="true" />,
  },
  {
    value: "dark",
    label: "Dark",
    icon: <MoonIcon className="size-3.5" aria-hidden="true" />,
  },
  {
    value: "system",
    label: "System",
    icon: <MonitorIcon className="size-3.5" aria-hidden="true" />,
  },
]

// ── Theme Toggle ──

function ThemeSegmentedToggle() {
  const { theme, setTheme } = useTheme()
  const mounted = useMounted()

  const currentTheme = mounted ? (theme ?? "system") : "system"

  return (
    <div
      role="radiogroup"
      aria-label="Theme"
      className="inline-flex items-center gap-0.5 rounded-full bg-muted/60 p-0.5"
    >
      {THEMES.map(({ value, label, icon }) => {
        const isActive = currentTheme === value
        return (
          <Button
            key={value}
            type="button"
            role="radio"
            aria-checked={isActive}
            aria-label={label}
            variant="ghost"
            size="icon-xs"
            onClick={() => setTheme(value)}
            className={cn(
              "rounded-full",
              isActive
                ? "bg-background text-foreground shadow-sm"
                : "text-muted-foreground hover:text-foreground"
            )}
          >
            {icon}
          </Button>
        )
      })}
    </div>
  )
}

// ── Menu Sections ──

function UserMenuHeader() {
  const me = useSessionProfile()
  return (
    <DropdownMenuLabel className="flex items-center gap-2.5 py-2">
      <Avatar className="size-8 rounded-md">
        <AvatarFallback>{initials(me.fullName)}</AvatarFallback>
      </Avatar>
      <div className="flex min-w-0 flex-col">
        <span className="text-sm font-semibold text-foreground">
          {me.nickname || me.fullName}
        </span>
        <span className="truncate text-xs font-normal text-muted-foreground">
          {ROLE_LABEL[me.role as AppRole] ?? me.role} · {me.email}
        </span>
      </div>
    </DropdownMenuLabel>
  )
}

function UserMenuAccount() {
  return (
    <DropdownMenuGroup>
      <DropdownMenuLinkItem
        closeOnClick
        render={<Link href="/account/profile" />}
      >
        <UserIcon aria-hidden="true" />
        Profile
      </DropdownMenuLinkItem>
      <DropdownMenuLinkItem closeOnClick render={<Link href="/help" />}>
        <LifeBuoyIcon aria-hidden="true" />
        Help
      </DropdownMenuLinkItem>
    </DropdownMenuGroup>
  )
}

function UserMenuTheme() {
  return (
    <DropdownMenuGroup>
      {/* Row */}
      <DropdownMenuItem className="cursor-default focus:bg-transparent!">
        <PaletteIcon aria-hidden="true" />
        Theme
        <div className="ml-auto">
          <ThemeSegmentedToggle />
        </div>
      </DropdownMenuItem>
    </DropdownMenuGroup>
  )
}

async function signOut() {
  await createClient().auth.signOut()
  window.location.assign("/login")
}

function UserMenuContent() {
  const { isMobile } = useSidebar()

  return (
    <DropdownMenuContent
      side={isMobile ? "top" : "right"}
      align="end"
      sideOffset={8}
      className="w-60"
    >
      {/* List */}
      <DropdownMenuGroup>
        <UserMenuHeader />
        <DropdownMenuSeparator />
        <UserMenuAccount />
        <DropdownMenuSeparator />
        <UserMenuTheme />
        <DropdownMenuSeparator />
        <DropdownMenuItem onClick={signOut}>
          <LogOutIcon aria-hidden="true" />
          Sign out
        </DropdownMenuItem>
      </DropdownMenuGroup>
    </DropdownMenuContent>
  )
}

// ── Nav User ──

export function NavUser() {
  const me = useSessionProfile()
  return (
    <SidebarMenu>
      {/* Sidebar */}
      <SidebarMenuItem>
        <DropdownMenu>
          <DropdownMenuTrigger
            className="h-auto shrink-0 border border-border bg-background p-1.5 text-sm shadow-sm shadow-black/5 group-data-[collapsible=icon]:justify-center"
            render={<SidebarMenuButton size="lg" aria-label="Open user menu" />}
          >
            <Avatar className="size-6 transition-all duration-300 ease-in-out in-data-[state=collapsed]:size-7!">
              <AvatarFallback>{initials(me.fullName)}</AvatarFallback>
            </Avatar>
            <div className="grid min-w-0 flex-1 text-left text-sm leading-tight group-data-[collapsible=icon]:hidden">
              <span className="truncate font-semibold">
                {me.nickname || me.fullName}
              </span>
            </div>
            <MoreHorizontalIcon
              className="mr-1 ml-auto size-4 shrink-0 opacity-50 group-data-[collapsible=icon]:hidden"
              aria-hidden="true"
            />
          </DropdownMenuTrigger>

          <UserMenuContent />
        </DropdownMenu>
      </SidebarMenuItem>
    </SidebarMenu>
  )
}
