"use client"

// Portals a page's toolbar into the app shell header's right-side actions slot.
// The shell header lives in the layout, so a page uses this to mount its own
// actions in the shared header without the layout knowing about them.

import { createPortal } from "react-dom"

import { useMounted } from "@/hooks/use-mounted"

export const PAGE_HEADER_ACTIONS_ID = "page-header-actions"

export function PageHeaderActions({ children }: { children: React.ReactNode }) {
  const mounted = useMounted()
  if (!mounted) return null
  const slot = document.getElementById(PAGE_HEADER_ACTIONS_ID)
  return slot ? createPortal(children, slot) : null
}
