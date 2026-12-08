import { timingSafeEqual } from "node:crypto"

/** Constant-time compare for secrets in headers. */
export function safeEqualStr(a: string, b: string): boolean {
  const x = Buffer.from(a)
  const y = Buffer.from(b)
  return x.length === y.length && timingSafeEqual(x, y)
}
