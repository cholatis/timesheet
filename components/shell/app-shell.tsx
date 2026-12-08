"use client"

// App shell, relocated from ReUI block app-shell-1. Engineering adaptation only:
// this is the client boundary for the interactive sidebar, and the block's demo
// content area now renders the routed page as {children}. The shell chrome
// (sidebar, header, breadcrumb) is the block's design, unchanged.

import { cn } from "@/lib/utils"
import {
  SidebarInset,
  SidebarProvider,
  SidebarTrigger,
} from "@/components/ui/sidebar"

import { AppSidebar } from "./app-sidebar"
import { Breadcrumbs } from "./breadcrumbs"
import { PAGE_HEADER_ACTIONS_ID } from "./page-header-actions"

export function AppShell({ children }: { children: React.ReactNode }) {
  return (
    <SidebarProvider
      className={cn(
        "[--sidebar:color-mix(in_oklab,var(--color-sidebar)_60%,transparent)]",
        "[--sidebar-border:transparent]",
        "[--sidebar-width:250px]",
        "[--sidebar-accent:color-mix(in_oklab,var(--color-primary)_5%,transparent)]",
        "[--sidebar-accent-foreground:var(--color-primary)]"
      )}
    >
      {/* Sidebar */}
      <AppSidebar />
      {/* min-w-0 lets the inset shrink below its content's intrinsic width so a
          wide child (e.g. a data-grid) scrolls inside its own scroll area
          instead of pushing the whole page into horizontal scroll. */}
      <SidebarInset className="min-w-0">
        <header className="flex h-16 shrink-0 items-center transition-[width,height] ease-linear group-has-data-[collapsible=icon]/sidebar-wrapper:h-16">
          {/* Same container as the content below (max-w-(--container-app) + px-6), so the
              breadcrumb and the page actions sit on the content's edges
              instead of running full-bleed to the viewport. */}
          <div className="mx-auto flex w-full max-w-(--container-app) min-w-0 items-center justify-between gap-2 px-6">
            <div className="flex min-w-0 items-center gap-2">
              <SidebarTrigger className="-ml-1 md:hidden" />
              <Breadcrumbs />
            </div>
            {/* Page-specific actions portal here (see page-header-actions). */}
            <div
              id={PAGE_HEADER_ACTIONS_ID}
              className="flex shrink-0 items-center gap-2"
            />
          </div>
        </header>
        {/* Grid (min-w-0 track) keeps every routed page constrained to the
            inset width; data-grid pages then scroll internally and never widen
            the page. See references/ui-ux-standards.md (data-grid pages). */}
        <div className="mx-auto grid w-full max-w-(--container-app) min-w-0 flex-1 auto-rows-min grid-cols-1 gap-4 px-6 pt-0 pb-6">
          {children}
        </div>
      </SidebarInset>
    </SidebarProvider>
  )
}
