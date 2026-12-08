import "server-only"

// Microsoft Graph sendMail with an app-only token (client credentials).
// The Entra app needs the *application* permission Mail.Send (admin consent);
// IT can limit it to the sender mailbox with an Exchange application access policy.

type CachedToken = { value: string; expiresAt: number }
let token: CachedToken | null = null

function graphEnv() {
  const tenant = process.env.GRAPH_TENANT_ID
  const clientId = process.env.GRAPH_CLIENT_ID
  const secret = process.env.GRAPH_CLIENT_SECRET
  const sender = process.env.MAIL_FROM_ADDRESS
  if (!tenant || !clientId || !secret || !sender) {
    throw new Error("GRAPH_TENANT_ID / GRAPH_CLIENT_ID / GRAPH_CLIENT_SECRET / MAIL_FROM_ADDRESS not set")
  }
  return { tenant, clientId, secret, sender }
}

async function accessToken(): Promise<string> {
  if (token && token.expiresAt > Date.now() + 60_000) return token.value
  const { tenant, clientId, secret } = graphEnv()
  const res = await fetch(`https://login.microsoftonline.com/${tenant}/oauth2/v2.0/token`, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: clientId,
      client_secret: secret,
      scope: "https://graph.microsoft.com/.default",
      grant_type: "client_credentials",
    }),
    cache: "no-store",
  })
  const body = (await res.json().catch(() => ({}))) as { access_token?: string; expires_in?: number; error_description?: string }
  if (!res.ok || !body.access_token) {
    throw new Error(`Graph token failed (${res.status}): ${body.error_description?.split("\r\n")[0] ?? "no detail"}`)
  }
  token = { value: body.access_token, expiresAt: Date.now() + (body.expires_in ?? 3600) * 1000 }
  return token.value
}

export type MailMessage = { to: string; subject: string; html: string; text: string }

class GraphError extends Error {
  constructor(message: string, readonly retryAfterMs: number | null) {
    super(message)
  }
}

async function post(msg: MailMessage) {
  const { sender } = graphEnv()
  const res = await fetch(`https://graph.microsoft.com/v1.0/users/${encodeURIComponent(sender)}/sendMail`, {
    method: "POST",
    headers: { Authorization: `Bearer ${await accessToken()}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      message: {
        subject: msg.subject,
        body: { contentType: "HTML", content: msg.html },
        toRecipients: [{ emailAddress: { address: msg.to } }],
        // Exchange may show the mailbox's own display name instead of this one.
        from: { emailAddress: { name: process.env.MAIL_FROM_NAME ?? "Timesheet", address: sender } },
      },
      saveToSentItems: false,
    }),
    cache: "no-store",
  })
  if (res.status === 202) return
  if (res.status === 401) token = null
  const detail = (await res.json().catch(() => null)) as { error?: { code?: string; message?: string } } | null
  const retryAfter = Number(res.headers.get("retry-after"))
  throw new GraphError(
    `Graph sendMail ${res.status} ${detail?.error?.code ?? ""}: ${detail?.error?.message ?? res.statusText}`.trim(),
    res.status === 429 && retryAfter > 0 ? retryAfter * 1000 : null
  )
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

/** Send with retries (1s, 3s backoff; honours Retry-After on 429). Returns attempts used, throws the last error. */
export async function sendMail(msg: MailMessage, retries = 2): Promise<number> {
  let lastError: unknown
  for (let attempt = 1; attempt <= retries + 1; attempt++) {
    try {
      await post(msg)
      return attempt
    } catch (e) {
      lastError = e
      const wait = e instanceof GraphError && e.retryAfterMs ? Math.min(e.retryAfterMs, 30_000) : attempt === 1 ? 1000 : 3000
      if (attempt <= retries) await sleep(wait)
    }
  }
  throw lastError
}

export const pause = sleep
