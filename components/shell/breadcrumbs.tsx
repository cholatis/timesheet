"use client"

import { Fragment } from "react"
import Link from "next/link"
import { usePathname } from "next/navigation"

import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@/components/ui/breadcrumb"
import { NAV_MAIN, NAV_SECONDARY } from "./data"

type Crumb = { label: string; href?: string }

const ROOT: Crumb = { label: "Dashboard", href: "/" }

function titleCase(segment: string) {
  return segment
    .split("-")
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ")
}

/** Build the breadcrumb trail from the sidebar nav structure for a pathname. */
function buildTrail(pathname: string): Crumb[] {
  if (pathname === "/") return [{ label: "Dashboard" }]

  for (const item of NAV_MAIN) {
    if (item.children) {
      const child = item.children.find((c) => c.href === pathname)
      if (child) return [ROOT, { label: item.label }, { label: child.label }]
    }
    if (
      item.href &&
      item.href !== "/" &&
      (pathname === item.href || pathname.startsWith(item.href + "/"))
    ) {
      return [ROOT, { label: item.label }]
    }
  }

  for (const item of NAV_SECONDARY) {
    if (pathname === item.href || pathname.startsWith(item.href + "/")) {
      const rest = pathname.slice(item.href.length).split("/").filter(Boolean)
      if (rest.length) {
        return [
          ROOT,
          { label: item.label, href: item.href },
          { label: titleCase(rest[rest.length - 1]) },
        ]
      }
      return [ROOT, { label: item.label }]
    }
  }

  const segments = pathname.split("/").filter(Boolean)
  return [ROOT, { label: titleCase(segments[segments.length - 1] ?? "") }]
}

export function Breadcrumbs() {
  const pathname = usePathname()
  const trail = buildTrail(pathname)

  return (
    <Breadcrumb>
      <BreadcrumbList>
        {trail.map((crumb, index) => {
          const isLast = index === trail.length - 1
          const rootHidden = index === 0 && trail.length > 1
          return (
            <Fragment key={`${crumb.label}-${index}`}>
              <BreadcrumbItem
                className={rootHidden ? "hidden md:block" : undefined}
              >
                {isLast ? (
                  <BreadcrumbPage>{crumb.label}</BreadcrumbPage>
                ) : crumb.href ? (
                  <BreadcrumbLink render={<Link href={crumb.href} />}>
                    {crumb.label}
                  </BreadcrumbLink>
                ) : (
                  <span>{crumb.label}</span>
                )}
              </BreadcrumbItem>
              {!isLast && (
                <BreadcrumbSeparator
                  className={rootHidden ? "hidden md:block" : undefined}
                />
              )}
            </Fragment>
          )
        })}
      </BreadcrumbList>
    </Breadcrumb>
  )
}
