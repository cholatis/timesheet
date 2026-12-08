"use client"

// Sonner's toast host. Several features already call `toast(...)` (billing,
// users, dashboard export, the deal sheet), but sonner only renders where this
// is mounted - it lives once in the root layout. Colors come from the app's
// own tokens so toasts inherit the theme instead of sonner's defaults.

import { useTheme } from "next-themes"
import { Toaster as SonnerToaster } from "sonner"

function Toaster({ ...props }: React.ComponentProps<typeof SonnerToaster>) {
  const { resolvedTheme } = useTheme()

  return (
    <SonnerToaster
      theme={resolvedTheme === "dark" ? "dark" : "light"}
      className="toaster group"
      style={
        {
          "--normal-bg": "var(--popover)",
          "--normal-text": "var(--popover-foreground)",
          "--normal-border": "var(--border)",
        } as React.CSSProperties
      }
      {...props}
    />
  )
}

export { Toaster }
