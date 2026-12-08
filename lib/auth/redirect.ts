/**
 * Only allow same-origin relative paths as a post-login target, so the `next`
 * parameter can't be abused as an open redirect.
 */
export function safeNextPath(next: string | null | undefined): string {
  if (!next) return "/"
  if (!next.startsWith("/") || next.startsWith("//") || next.startsWith("/\\"))
    return "/"
  return next
}
