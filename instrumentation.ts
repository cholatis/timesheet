import type { Instrumentation } from "next"

// Server errors → one structured JSON line in the platform logs (Vercel Logs).
// To add Sentry later: install @sentry/nextjs and call captureRequestError here.
export const onRequestError: Instrumentation.onRequestError = async (error, request, context) => {
  const err = error as Error & { digest?: string }
  console.error(
    JSON.stringify({
      level: "error",
      source: "next",
      message: err.message,
      digest: err.digest,
      path: request.path,
      method: request.method,
      routeType: context.routeType,
      routePath: context.routePath,
      stack: err.stack?.split("\n").slice(0, 6).join("\n"),
      at: new Date().toISOString(),
    })
  )
}
