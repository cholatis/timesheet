"use client"

import { useState } from "react"
import Link from "next/link"
import { Badge } from "@/components/reui/badge"

import { cn } from "@/lib/utils"
import {
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
} from "@/components/ui/sidebar"
import { PINNED_RESOURCES, type PinnedResource } from "./data"
import { ChevronDownIcon } from "lucide-react"

function ResourceDot({ color }: { color: string }) {
  return (
    <span
      className={cn("mr-1 ml-1.5 size-1.5 shrink-0 rounded-full", color)}
      aria-hidden="true"
    />
  )
}

function ResourceItem({ resource }: { resource: PinnedResource }) {
  return (
    <SidebarMenuItem>
      <SidebarMenuButton
        tooltip={
          resource.env ? `${resource.name} · ${resource.env}` : resource.name
        }
        // Favorites are shortcuts, not a location: they never take the active
        // highlight, even when you're on the page they point to.
        isActive={false}
        render={<Link href={resource.href} />}
      >
        <ResourceDot color={resource.color} />
        <span className="min-w-0 truncate">{resource.name}</span>
        {resource.env && (
          <Badge size="sm" variant="outline">
            {resource.env}
          </Badge>
        )}
      </SidebarMenuButton>
    </SidebarMenuItem>
  )
}

export function NavResources() {
  const [open, setOpen] = useState(true)

  return (
    <SidebarGroup className="group-data-[collapsible=icon]:hidden">
      <SidebarGroupLabel
        render={
          <button
            onClick={() => setOpen((prev) => !prev)}
            aria-expanded={open}
            aria-controls="pinned-resources-list"
          />
        }
        className="w-full cursor-pointer focus-visible:ring-2 focus-visible:ring-sidebar-ring focus-visible:outline-none"
      >
        Favorites
        <ChevronDownIcon
          className={cn(
            "ml-auto size-4 shrink-0 opacity-60 transition-transform duration-200",
            !open && "-rotate-90"
          )}
          aria-hidden="true"
        />
      </SidebarGroupLabel>

      {open && (
        <SidebarGroupContent id="pinned-resources-list">
          <SidebarMenu className="gap-0.25">
            {PINNED_RESOURCES.map((resource) => (
              <ResourceItem key={resource.id} resource={resource} />
            ))}
          </SidebarMenu>
        </SidebarGroupContent>
      )}
    </SidebarGroup>
  )
}
