"use client"

// next-themes provider. Enables the class-based dark mode the ReUI blocks and
// the shell's theme toggle rely on (globals.css uses `.dark` variants).

import { ThemeProvider as NextThemesProvider } from "next-themes"

export function ThemeProvider({
  children,
  ...props
}: React.ComponentProps<typeof NextThemesProvider>) {
  return <NextThemesProvider {...props}>{children}</NextThemesProvider>
}
