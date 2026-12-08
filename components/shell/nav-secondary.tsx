"use client"

import Link from "next/link"
import { usePathname } from "next/navigation"

import {
  SidebarGroup,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
} from "@/components/ui/sidebar"

import { NAV_SECONDARY, type SecondaryItem } from "./data"

function SecondaryNavItem({ item }: { item: SecondaryItem }) {
  const pathname = usePathname()
  const isActive =
    item.href === "/"
      ? pathname === "/"
      : pathname === item.href || pathname.startsWith(item.href + "/")
  return (
    <SidebarMenuItem>
      {/* Sidebar */}
      <SidebarMenuButton
        size="sm"
        tooltip={item.label}
        isActive={isActive}
        render={<Link href={item.href} />}
        className="[&_svg]:size-3.5"
      >
        {item.icon}
        <span>{item.label}</span>
      </SidebarMenuButton>
    </SidebarMenuItem>
  )
}

export function NavSecondary() {
  return (
    <SidebarGroup>
      {/* Sidebar */}
      <SidebarMenu>
        {NAV_SECONDARY.map((item) => (
          <SecondaryNavItem key={item.id} item={item} />
        ))}
      </SidebarMenu>
    </SidebarGroup>
  )
}
