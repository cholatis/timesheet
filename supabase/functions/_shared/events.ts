// Normalise GitLab / GitHub webhook payloads into work events + verify secrets. Pure TS.
//
// Evidence of work is a *push* (credited to the account that pushed) or a
// *merged MR/PR* (credited to the account that opened it). Both identities come
// from the authenticated GitLab/GitHub account, not from the commit author
// email, which anyone can set in their git config.

import { compileTaskPattern, extractTaskCode, isMergeMessage } from "./task-code.ts"

export type Provider = "gitlab" | "github"
export type EventKind = "push" | "merge"

export type Actor = {
  /** provider user id (stable across renames) */
  id: string | null
  username: string | null
  name: string | null
}

export type GitEvent = {
  provider: Provider
  /** e.g. https://gitlab.com */
  baseUrl: string
  /** e.g. group/sub/project */
  repoPath: string
  repoExternalId: string | null
  kind: EventKind
  /** unique per repo; the same push/merge from webhook and backfill collapses */
  key: string
  actor: Actor
  mergedBy: string | null
  occurredAt: string
  /** push: pushed branch, merge: target branch */
  branch: string | null
  sourceBranch: string | null
  title: string
  commitCount: number
  /** commit messages (push) or MR title (merge), searched for task codes */
  texts: string[]
  url: string | null
}

const ZERO_SHA = /^0+$/

function branchFromRef(ref: unknown): string | null {
  if (typeof ref !== "string") return null
  return ref.startsWith("refs/heads/") ? ref.slice("refs/heads/".length) : null
}

function originOf(url: unknown): string {
  try {
    return new URL(String(url)).origin
  } catch {
    return ""
  }
}

const str = (v: unknown): string | null => (v === null || v === undefined || v === "" ? null : String(v))
const firstLine = (s: unknown) => String(s ?? "").split("\n")[0].trim()

// deno-lint-ignore no-explicit-any
type Json = any

/**
 * Pushes that carry no own work are skipped:
 *  - branch deletion / tag push / no new commits
 *  - the head commit is a merge commit (the MR merge itself; credited via the merge event)
 */
function pushIsWork(after: string | null, commitCount: number, headMessage: string | null) {
  return !!after && commitCount > 0 && !isMergeMessage(headMessage)
}

/** GitLab "Push Hook". `now` = time the webhook arrived (the push time). */
export function parseGitlabPush(body: Json, now: string): GitEvent | null {
  if (body?.object_kind !== "push") return null
  const branch = branchFromRef(body.ref)
  const after = body.after && !ZERO_SHA.test(body.after) ? String(body.after) : null
  const before = body.before && !ZERO_SHA.test(body.before) ? String(body.before) : null
  const commits: Json[] = body.commits ?? []
  const head = commits.find((c) => c.id === after) ?? commits[commits.length - 1]
  const total = Number(body.total_commits_count ?? commits.length)
  if (!branch || !pushIsWork(after, total, head?.message ?? null)) return null
  const project = body.project ?? {}
  const own = commits.filter((c) => !isMergeMessage(c.message))
  return {
    provider: "gitlab",
    baseUrl: originOf(project.web_url),
    repoPath: String(project.path_with_namespace ?? ""),
    repoExternalId: str(body.project_id),
    kind: "push",
    key: `push:${branch}:${after}`,
    actor: { id: str(body.user_id), username: str(body.user_username), name: str(body.user_name) },
    mergedBy: null,
    occurredAt: now,
    branch,
    sourceBranch: null,
    title: firstLine(head?.message),
    commitCount: total,
    texts: own.map((c) => String(c.message ?? "")),
    url: before && project.web_url ? `${project.web_url}/-/compare/${before}...${after}` : (head?.url ?? null),
  }
}

/** GitLab "Merge Request Hook", only when the MR was merged. Author is known by id only. */
export function parseGitlabMerge(body: Json, now: string): GitEvent | null {
  const mr = body?.object_attributes
  if (body?.object_kind !== "merge_request" || mr?.action !== "merge") return null
  const project = body.project ?? {}
  return {
    provider: "gitlab",
    baseUrl: originOf(project.web_url),
    repoPath: String(project.path_with_namespace ?? ""),
    repoExternalId: str(project.id),
    kind: "merge",
    key: `merge:${mr.iid}`,
    actor: { id: str(mr.author_id), username: null, name: null },
    mergedBy: str(body.user?.username),
    occurredAt: now,
    branch: str(mr.target_branch),
    sourceBranch: str(mr.source_branch),
    title: firstLine(mr.title),
    commitCount: 0,
    texts: [String(mr.title ?? "")],
    url: str(mr.url),
  }
}

/** GitHub "push". The pusher is `sender` (the authenticated account). */
export function parseGithubPush(body: Json, now: string): GitEvent | null {
  if (!body?.repository || !Array.isArray(body.commits) || body.deleted) return null
  const branch = branchFromRef(body.ref)
  const after = body.after && !ZERO_SHA.test(body.after) ? String(body.after) : null
  // distinct = first time this commit reaches the repo (not a re-push of known commits)
  const commits: Json[] = body.commits.filter((c: Json) => c.distinct !== false)
  const headMessage = body.head_commit?.message ?? commits[commits.length - 1]?.message ?? null
  if (!branch || !pushIsWork(after, commits.length, headMessage)) return null
  const own = commits.filter((c) => !isMergeMessage(c.message))
  return {
    provider: "github",
    baseUrl: originOf(body.repository.html_url),
    repoPath: String(body.repository.full_name ?? ""),
    repoExternalId: str(body.repository.id),
    kind: "push",
    key: `push:${branch}:${after}`,
    actor: {
      id: str(body.sender?.id),
      username: str(body.sender?.login ?? body.pusher?.name),
      name: null,
    },
    mergedBy: null,
    occurredAt: now,
    branch,
    sourceBranch: null,
    title: firstLine(headMessage),
    commitCount: commits.length,
    texts: own.map((c) => String(c.message ?? "")),
    url: str(body.compare),
  }
}

/** GitHub "pull_request" closed + merged. Credited to the PR author. */
export function parseGithubMerge(body: Json): GitEvent | null {
  const pr = body?.pull_request
  if (body?.action !== "closed" || !pr?.merged || !body.repository) return null
  return {
    provider: "github",
    baseUrl: originOf(body.repository.html_url),
    repoPath: String(body.repository.full_name ?? ""),
    repoExternalId: str(body.repository.id),
    kind: "merge",
    key: `merge:${pr.number}`,
    actor: { id: str(pr.user?.id), username: str(pr.user?.login), name: null },
    mergedBy: str(pr.merged_by?.login),
    occurredAt: String(pr.merged_at),
    branch: str(pr.base?.ref),
    sourceBranch: str(pr.head?.ref),
    title: firstLine(pr.title),
    commitCount: Number(pr.commits ?? 0),
    texts: [String(pr.title ?? "")],
    url: str(pr.html_url),
  }
}

/** Distinct task codes found in the event's messages and branch names. */
export function taskCodesOf(e: GitEvent, pattern?: string | null): string[] {
  const re = compileTaskPattern(pattern)
  const out = new Set<string>()
  for (const t of e.texts) {
    const c = extractTaskCode(re, t, null)
    if (c) out.add(c)
  }
  for (const b of [e.sourceBranch, e.branch]) {
    const c = extractTaskCode(re, null, b)
    if (c) out.add(c)
  }
  return [...out]
}

/** Constant-time string compare. */
export function safeEqual(a: string, b: string): boolean {
  const enc = new TextEncoder()
  const x = enc.encode(a)
  const y = enc.encode(b)
  let diff = x.length ^ y.length
  for (let i = 0; i < Math.max(x.length, y.length); i++) diff |= (x[i] ?? 0) ^ (y[i] ?? 0)
  return diff === 0
}

export function verifyGitlabToken(header: string | null, secret: string): boolean {
  return !!header && !!secret && safeEqual(header, secret)
}

export async function verifyGithubSignature(
  rawBody: string,
  header: string | null,
  secret: string
): Promise<boolean> {
  if (!header?.startsWith("sha256=") || !secret) return false
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  )
  const sig = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(rawBody))
  const hex = Array.from(new Uint8Array(sig), (b) => b.toString(16).padStart(2, "0")).join("")
  return safeEqual(header, `sha256=${hex}`)
}

/**
 * Secret names to try for a repo's API token, most specific first.
 * A token is scoped to one GitHub organization / GitLab top-level group, so each
 * owner can have its own: GITHUB_API_TOKEN_<OWNER> (owner upper-cased, every
 * non-alphanumeric run turned into "_"), then the shared GITHUB_API_TOKEN.
 */
export function tokenSecretNames(provider: Provider, repoPath: string): string[] {
  const base = provider === "github" ? "GITHUB_API_TOKEN" : "GITLAB_API_TOKEN"
  const owner = repoPath.split("/")[0]?.toUpperCase().replace(/[^A-Z0-9]+/g, "_").replace(/^_+|_+$/g, "")
  return owner ? [`${base}_${owner}`, base] : [base]
}
