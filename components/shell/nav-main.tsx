"use client"

import { useState } from "react"
import Link from "next/link"
import { usePathname } from "next/navigation"
import { Badge } from "@/components/reui/badge"

import { cn } from "@/lib/utils"
import {
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarMenu,
  SidebarMenuBadge,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarMenuSub,
  SidebarMenuSubButton,
  SidebarMenuSubItem,
} from "@/components/ui/sidebar"
import { canSee } from "@/lib/auth/roles"
import { NAV_MAIN, type NavChild, type NavItem } from "./data"
import { useSessionProfile } from "./session-context"
import { ChevronRightIcon } from "lucide-react"

/** Active when the pathname matches the href (exact for "/", prefix otherwise). */
function isNavActive(pathname: string, href?: string) {
  if (!href) return false
  if (href === "/") return pathname === "/"
  return pathname === href || pathname.startsWith(href + "/")
}

function NavSubItem({ child }: { child: NavChild }) {
  const pathname = usePathname()
  return (
    <SidebarMenuSubItem>
      {/* Sidebar */}
      <SidebarMenuSubButton
        render={<Link href={child.href} />}
        isActive={pathname === child.href}
      >
        {child.label}
      </SidebarMenuSubButton>
    </SidebarMenuSubItem>
  )
}

function NavSubMenu({ id, items }: { id: string; items: NavChild[] }) {
  return (
    <SidebarMenuSub id={`subnav-${id}`}>
      {items.map((child) => (
        <NavSubItem key={child.id} child={child} />
      ))}
    </SidebarMenuSub>
  )
}

// ── CollapsibleNavItem ──
// Isolated component so only this item re-renders on open/close toggle.

function CollapsibleNavItem({
  item,
}: {
  item: NavItem & { children: NavChild[] }
}) {
  const pathname = usePathname()
  const [open, setOpen] = useState(() =>
    item.children.some((c) => isNavActive(pathname, c.href))
  )

  return (
    <SidebarMenuItem>
      {/* Sidebar */}
      <SidebarMenuButton
        tooltip={item.label}
        isActive={item.children.some((c) => isNavActive(pathname, c.href))}
        onClick={() => setOpen((prev) => !prev)}
        aria-expanded={open}
        aria-controls={`subnav-${item.id}`}
      >
        {item.icon}
        <span>{item.label}</span>
        <ChevronRightIcon
          className={cn(
            "ml-auto size-4 shrink-0 opacity-60 transition-transform duration-200 group-data-[collapsible=icon]:hidden",
            open && "rotate-90"
          )}
          aria-hidden="true"
        />
      </SidebarMenuButton>

      {open && <NavSubMenu id={item.id} items={item.children} />}
    </SidebarMenuItem>
  )
}

function LeafNavItem({ item }: { item: NavItem }) {
  const pathname = usePathname()
  return (
    <SidebarMenuItem>
      {/* Sidebar */}
      <SidebarMenuButton
        tooltip={item.label}
        isActive={isNavActive(pathname, item.href)}
        render={<Link href={item.href ?? "#"} />}
      >
        {item.icon}
        <span>{item.label}</span>
        {item.badge !== undefined && (
          <SidebarMenuBadge>
            <Badge variant="success-light" size="sm">
              {item.badge}
            </Badge>
          </SidebarMenuBadge>
        )}
      </SidebarMenuButton>
    </SidebarMenuItem>
  )
}

export function NavMain() {
  const { role: baseRole, isProjectPm } = useSessionProfile()
  // A project PM (is_pm on any project) gets PM menus even if their role is SA/PG.
  const role = baseRole !== "admin" && isProjectPm ? "pm" : baseRole
  // Hide menus the role can't use (security itself is enforced by RLS).
  const items = NAV_MAIN.filter((item) => canSee(role, item.roles)).map(
    (item) =>
      item.children
        ? {
            ...item,
            children: item.children.filter((c) => canSee(role, c.roles)),
          }
        : item
  )

  return (
    <SidebarGroup>
      {/* Sidebar */}
      <SidebarGroupLabel>Menu</SidebarGroupLabel>
      <SidebarGroupContent>
        <SidebarMenu className="gap-1!">
          {items.map((item) =>
            item.children ? (
              <CollapsibleNavItem
                key={item.id}
                item={item as NavItem & { children: NavChild[] }}
              />
            ) : (
              <LeafNavItem key={item.id} item={item} />
            )
          )}
        </SidebarMenu>
      </SidebarGroupContent>
    </SidebarGroup>
  )
}
