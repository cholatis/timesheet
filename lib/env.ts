// Central place for env access. Public values are inlined by Next at build time.
export const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL!
export const SUPABASE_PUBLISHABLE_KEY =
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!

/** All work_date cut-offs use Thai time. */
export const APP_TIMEZONE = "Asia/Bangkok"
