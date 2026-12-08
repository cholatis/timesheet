// git-webhook — receives GitLab/GitHub push + merge webhooks and admin backfill requests.
//
//   POST /git-webhook/gitlab    header X-Gitlab-Token        = GITLAB_WEBHOOK_SECRET
//                               events: Push Hook, Merge Request Hook
//   POST /git-webhook/github    header X-Hub-Signature-256   = HMAC(GITHUB_WEBHOOK_SECRET)
//                               events: push, pull_request
//   POST /git-webhook/backfill  Authorization: Bearer <admin user JWT>
//                               body { repoId, since: "YYYY-MM-DD", until: "YYYY-MM-DD" }
//
// Evidence of work = a push (credited to who pushed) or a merged MR/PR
// (credited to who opened it), matched to people by GitLab/GitHub user id or
// username in git_identities. Commit author emails are not used: anyone can
// set them. Deployed with verify_jwt = false: webhooks carry no Supabase JWT,
// so each route authenticates itself. Rows are written with the service role.
// No DB triggers (project rule): mapping and task-code validation happen here.
import { createClient, type SupabaseClient } from "npm:@supabase/supabase-js@2"

import {
  parseGithubMerge,
  parseGithubPush,
  parseGitlabMerge,
  parseGitlabPush,
  taskCodesOf,
  tokenSecretNames,
  verifyGithubSignature,
  verifyGitlabToken,
  type Actor,
  type GitEvent,
  type Provider,
} from "../_shared/events.ts"
import { isMergeMessage } from "../_shared/task-code.ts"

const env = (k: string) => Deno.env.get(k) ?? ""
const db: SupabaseClient = createClient(env("SUPABASE_URL"), env("SUPABASE_SERVICE_ROLE_KEY"), {
  auth: { persistSession: false },
})

function json(status: number, body: unknown) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  })
}

type Repo = {
  id: string
  project_id: string
  provider: Provider
  base_url: string
  repo_path: string
  external_id: string | null
  projects: { task_code_pattern: string | null } | null
}

const REPO_COLS = "id, project_id, provider, base_url, repo_path, external_id, projects(task_code_pattern)"

async function findRepo(e: GitEvent): Promise<Repo | null> {
  const { data } = await db
    .from("project_repos")
    .select(REPO_COLS)
    .eq("provider", e.provider)
    .ilike("repo_path", e.repoPath)
  const rows = (data ?? []) as unknown as Repo[]
  return (
    rows.find((r) => e.repoExternalId && r.external_id === e.repoExternalId) ??
    rows.find((r) => r.base_url.toLowerCase() === e.baseUrl.toLowerCase()) ??
    null
  )
}

// ── provider APIs (backfill + GitLab user lookup) ───────────────────────────

function gitlabApi(repo: Repo) {
  const id = encodeURIComponent(repo.external_id ?? repo.repo_path)
  return `${repo.base_url}/api/v4/projects/${id}`
}

/** Per-owner token (GITHUB_API_TOKEN_<ORG> / GITLAB_API_TOKEN_<GROUP>), else the shared one. */
function apiToken(provider: Provider, repoPath: string): string {
  for (const name of tokenSecretNames(provider, repoPath)) {
    const v = env(name)
    if (v) return v
  }
  return ""
}

/** 401/403/404 from a private repo usually means no token or a token for another owner. */
function authHint(status: number, provider: Provider, repo: Repo): string {
  if (![401, 403, 404].includes(status)) return ""
  const [own, shared] = tokenSecretNames(provider, repo.repo_path)
  return ` — check the token in Supabase secret ${own} (or ${shared}) can read ${repo.repo_path}`
}

function gitlabHeaders(repo: Repo): HeadersInit {
  const token = apiToken("gitlab", repo.repo_path)
  return token ? { "PRIVATE-TOKEN": token } : {}
}

/** GitLab MR webhooks carry the author's id only; look up the username when we can. */
async function gitlabUser(repo: Repo, id: string): Promise<Actor | null> {
  if (!apiToken("gitlab", repo.repo_path)) return null
  const res = await fetch(`${repo.base_url}/api/v4/users/${encodeURIComponent(id)}`, { headers: gitlabHeaders(repo) })
  if (!res.ok) return null
  const u = await res.json()
  return { id, username: u.username ?? null, name: u.name ?? null }
}

async function gitlabPaged(repo: Repo, url: string, maxPages = 50): Promise<Json[]> {
  const out: Json[] = []
  for (let page = 1; page <= maxPages; page++) {
    const res = await fetch(`${url}&per_page=100&page=${page}`, { headers: gitlabHeaders(repo) })
    if (!res.ok) throw new Error(`gitlab ${new URL(url).pathname} ${res.status}${authHint(res.status, "gitlab", repo)}`)
    const rows = await res.json()
    out.push(...rows)
    if (rows.length < 100) break
  }
  return out
}

// deno-lint-ignore no-explicit-any
type Json = any

function dayBefore(d: string) {
  return new Date(Date.parse(`${d}T00:00:00Z`) - 86400_000).toISOString().slice(0, 10)
}
function dayAfter(d: string) {
  return new Date(Date.parse(`${d}T00:00:00Z`) + 86400_000).toISOString().slice(0, 10)
}

async function gitlabBackfill(repo: Repo, since: string, until: string, from: string, to: string): Promise<GitEvent[]> {
  const base = { provider: "gitlab" as const, baseUrl: repo.base_url, repoPath: repo.repo_path, repoExternalId: repo.external_id }
  const inRange = (t: string) => t >= from && t <= to

  // `after` / `before` on the events API are exclusive dates
  const pushes = await gitlabPaged(repo, `${gitlabApi(repo)}/events?action=pushed&after=${dayBefore(since)}&before=${dayAfter(until)}`)
  const out: GitEvent[] = []
  for (const ev of pushes) {
    const p = ev.push_data
    const at = new Date(ev.created_at).toISOString()
    if (!p || p.ref_type !== "branch" || p.action === "removed" || !p.commit_to || !inRange(at)) continue
    if (!(p.commit_count > 0) || isMergeMessage(p.commit_title)) continue
    out.push({
      ...base,
      kind: "push",
      key: `push:${p.ref}:${p.commit_to}`,
      actor: { id: ev.author_id != null ? String(ev.author_id) : null, username: ev.author_username ?? null, name: ev.author?.name ?? null },
      mergedBy: null,
      occurredAt: at,
      branch: p.ref,
      sourceBranch: null,
      title: p.commit_title ?? "",
      commitCount: p.commit_count,
      texts: [p.commit_title ?? ""],
      url: null,
    })
  }

  const mrs = await gitlabPaged(
    repo,
    `${gitlabApi(repo)}/merge_requests?state=merged&scope=all&updated_after=${encodeURIComponent(from)}`
  )
  for (const mr of mrs) {
    const at = mr.merged_at ? new Date(mr.merged_at).toISOString() : null
    if (!at || !inRange(at)) continue
    out.push({
      ...base,
      kind: "merge",
      key: `merge:${mr.iid}`,
      actor: { id: mr.author?.id != null ? String(mr.author.id) : null, username: mr.author?.username ?? null, name: mr.author?.name ?? null },
      mergedBy: mr.merge_user?.username ?? mr.merged_by?.username ?? null,
      occurredAt: at,
      branch: mr.target_branch ?? null,
      sourceBranch: mr.source_branch ?? null,
      title: mr.title ?? "",
      commitCount: 0,
      texts: [mr.title ?? ""],
      url: mr.web_url ?? null,
    })
  }
  return out
}

function githubApiBase(repo: Repo) {
  return /^https?:\/\/(www\.)?github\.com$/i.test(repo.base_url)
    ? "https://api.github.com"
    : `${repo.base_url}/api/v3`
}

function githubHeaders(repo: Repo): HeadersInit {
  const token = apiToken("github", repo.repo_path)
  return {
    Accept: "application/vnd.github+json",
    "X-GitHub-Api-Version": "2022-11-28",
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  }
}

/** Merged PRs in range, plus pushes from the repo events feed (GitHub keeps only ~90 days / 300 events). */
async function githubBackfill(repo: Repo, from: string, to: string): Promise<GitEvent[]> {
  const api = `${githubApiBase(repo)}/repos/${repo.repo_path}`
  const base = { provider: "github" as const, baseUrl: repo.base_url, repoPath: repo.repo_path, repoExternalId: repo.external_id }
  const inRange = (t: string) => t >= from && t <= to
  const out: GitEvent[] = []

  for (let page = 1; page <= 30; page++) {
    const res = await fetch(`${api}/pulls?state=closed&sort=updated&direction=desc&per_page=100&page=${page}`, {
      headers: githubHeaders(repo),
    })
    if (!res.ok) throw new Error(`github pulls ${res.status}${authHint(res.status, "github", repo)}`)
    const rows: Json[] = await res.json()
    for (const pr of rows) {
      const at = pr.merged_at ? new Date(pr.merged_at).toISOString() : null
      if (!at || !inRange(at)) continue
      out.push({
        ...base,
        kind: "merge",
        key: `merge:${pr.number}`,
        actor: { id: pr.user?.id != null ? String(pr.user.id) : null, username: pr.user?.login ?? null, name: null },
        mergedBy: null,
        occurredAt: at,
        branch: pr.base?.ref ?? null,
        sourceBranch: pr.head?.ref ?? null,
        title: pr.title ?? "",
        commitCount: 0,
        texts: [pr.title ?? ""],
        url: pr.html_url ?? null,
      })
    }
    if (rows.length < 100 || rows.some((pr) => pr.updated_at && new Date(pr.updated_at).toISOString() < from)) break
  }

  for (let page = 1; page <= 3; page++) {
    const res = await fetch(`${api}/events?per_page=100&page=${page}`, { headers: githubHeaders(repo) })
    if (!res.ok) break
    const rows: Json[] = await res.json()
    for (const ev of rows) {
      if (ev.type !== "PushEvent") continue
      const at = new Date(ev.created_at).toISOString()
      const p = ev.payload ?? {}
      const branch = typeof p.ref === "string" && p.ref.startsWith("refs/heads/") ? p.ref.slice(11) : null
      const commits: Json[] = p.commits ?? []
      const count = Number(p.distinct_size ?? p.size ?? commits.length)
      const headMessage = commits[commits.length - 1]?.message ?? ""
      if (!branch || !p.head || !inRange(at) || !(count > 0) || isMergeMessage(headMessage)) continue
      out.push({
        ...base,
        kind: "push",
        key: `push:${branch}:${p.head}`,
        actor: { id: ev.actor?.id != null ? String(ev.actor.id) : null, username: ev.actor?.login ?? null, name: null },
        mergedBy: null,
        occurredAt: at,
        branch,
        sourceBranch: null,
        title: String(headMessage).split("\n")[0],
        commitCount: count,
        texts: commits.map((c) => String(c.message ?? "")).filter((m) => !isMergeMessage(m)),
        url: p.before ? `${repo.base_url}/${repo.repo_path}/compare/${p.before}...${p.head}` : null,
      })
    }
    if (rows.length < 100) break
  }
  return out
}

// ── people / task resolution (done here, not in DB triggers) ───────────────

async function resolver(repo: Repo) {
  const [{ data: ids }, { data: tasks }] = await Promise.all([
    db.from("git_identities").select("id, profile_id, username, external_id, shared").eq("provider", repo.provider),
    db.from("project_tasks").select("task_code").eq("project_id", repo.project_id),
  ])
  type Ident = { id: string; profile_id: string | null; username: string | null; external_id: string | null; shared: boolean }
  const byExt = new Map<string, Ident>()
  const byUser = new Map<string, Ident>()
  for (const g of (ids ?? []) as Ident[]) {
    if (g.external_id) byExt.set(g.external_id, g)
    if (g.username) byUser.set(g.username.toLowerCase(), g)
  }
  const codes = new Set((tasks ?? []).map((t) => t.task_code))
  const learned = new Set<string>()

  return {
    /** Owner of an event: a person, or a shared team account whose members claim it later. */
    async ownerOf(actor: Actor): Promise<{ profile_id: string | null; shared_identity_id: string | null }> {
      const hit = (actor.id && byExt.get(actor.id)) || (actor.username && byUser.get(actor.username.toLowerCase())) || null
      if (!hit) return { profile_id: null, shared_identity_id: null }
      // remember the stable user id so a later username rename still matches
      if (actor.id && !hit.external_id && !learned.has(hit.id)) {
        learned.add(hit.id)
        const { error } = await db.from("git_identities").update({ external_id: actor.id }).eq("id", hit.id)
        if (!error) hit.external_id = actor.id
      }
      return hit.shared
        ? { profile_id: null, shared_identity_id: hit.id }
        : { profile_id: hit.profile_id, shared_identity_id: null }
    },
    validTasks: (list: string[]) => list.filter((c) => codes.has(c)),
  }
}

// ── storage ────────────────────────────────────────────────────────────────

async function store(repo: Repo, events: GitEvent[], source: "webhook" | "backfill") {
  if (!events.length) return { inserted: 0 }
  const resolve = await resolver(repo)
  const pattern = repo.projects?.task_code_pattern
  const rows = []
  for (const e of events) {
    let actor = e.actor
    if (e.provider === "gitlab" && !actor.username && actor.id) {
      actor = (await gitlabUser(repo, actor.id)) ?? actor
    }
    rows.push({
      kind: e.kind,
      external_key: e.key,
      project_repo_id: repo.id,
      project_id: repo.project_id,
      ...(await resolve.ownerOf(actor)),
      actor_external_id: actor.id,
      actor_username: actor.username,
      actor_name: actor.name,
      merged_by_username: e.mergedBy,
      occurred_at: e.occurredAt,
      branch: e.branch,
      source_branch: e.sourceBranch,
      title: e.title.slice(0, 500),
      commit_count: e.commitCount,
      task_codes: resolve.validTasks(taskCodesOf(e, pattern)),
      url: e.url,
      source,
    })
  }
  // Idempotent: a redelivered webhook or a backfill of the same push/merge is ignored.
  const { data, error } = await db
    .from("git_events")
    .upsert(rows, { onConflict: "project_repo_id,external_key", ignoreDuplicates: true })
    .select("id")
  if (error) throw new Error(error.message)
  return { inserted: data?.length ?? 0 }
}

// ── handlers ───────────────────────────────────────────────────────────────

async function handleEvent(e: GitEvent | null, ignored: string) {
  if (!e) return json(202, { ignored })
  const repo = await findRepo(e)
  if (!repo) return json(202, { ignored: "repository is not registered in Timesheet" })
  const result = await store(repo, [e], "webhook")
  return json(200, { repo: repo.repo_path, kind: e.kind, key: e.key, ...result })
}

async function handleBackfill(req: Request) {
  const jwt = req.headers.get("Authorization")?.replace(/^Bearer\s+/i, "")
  if (!jwt) return json(401, { error: "missing token" })
  const { data: userData, error: userErr } = await db.auth.getUser(jwt)
  if (userErr || !userData.user) return json(401, { error: "invalid token" })
  const { data: me } = await db
    .from("profiles")
    .select("role, active")
    .eq("auth_user_id", userData.user.id)
    .maybeSingle()
  if (!me?.active || me.role !== "admin") return json(403, { error: "admin only" })

  const { repoId, since, until } = await req.json().catch(() => ({}))
  const day = /^\d{4}-\d{2}-\d{2}$/
  if (typeof repoId !== "string" || !day.test(since) || !day.test(until) || since > until) {
    return json(400, { error: "repoId, since, until (YYYY-MM-DD) required" })
  }
  const { data: repo } = await db.from("project_repos").select(REPO_COLS).eq("id", repoId).maybeSingle()
  if (!repo) return json(404, { error: "repo not found" })

  // Thai day boundaries, as UTC ISO strings for comparison.
  const from = new Date(`${since}T00:00:00+07:00`).toISOString()
  const to = new Date(`${until}T23:59:59+07:00`).toISOString()
  const r = repo as unknown as Repo
  const events = r.provider === "gitlab"
    ? await gitlabBackfill(r, since, until, from, to)
    : await githubBackfill(r, from, to)
  const result = await store(r, events, "backfill")
  return json(200, {
    fetched: events.length,
    pushes: events.filter((e) => e.kind === "push").length,
    merges: events.filter((e) => e.kind === "merge").length,
    ...result,
  })
}

Deno.serve(async (req) => {
  if (req.method !== "POST") return json(405, { error: "POST only" })
  const route = new URL(req.url).pathname.split("/").filter(Boolean).pop()
  const now = new Date().toISOString()

  try {
    if (route === "gitlab") {
      if (!verifyGitlabToken(req.headers.get("X-Gitlab-Token"), env("GITLAB_WEBHOOK_SECRET"))) {
        return json(401, { error: "invalid token" })
      }
      const event = req.headers.get("X-Gitlab-Event")
      if (event === "Push Hook") return await handleEvent(parseGitlabPush(await req.json(), now), "push without own work")
      if (event === "Merge Request Hook") return await handleEvent(parseGitlabMerge(await req.json(), now), "MR not merged")
      return json(202, { ignored: event })
    }

    if (route === "github") {
      const raw = await req.text()
      if (!(await verifyGithubSignature(raw, req.headers.get("X-Hub-Signature-256"), env("GITHUB_WEBHOOK_SECRET")))) {
        return json(401, { error: "invalid signature" })
      }
      const event = req.headers.get("X-GitHub-Event")
      if (event === "ping") return json(200, { pong: true })
      if (event === "push") return await handleEvent(parseGithubPush(JSON.parse(raw), now), "push without own work")
      if (event === "pull_request") return await handleEvent(parseGithubMerge(JSON.parse(raw)), "PR not merged")
      return json(202, { ignored: event })
    }

    if (route === "backfill") return await handleBackfill(req)
    return json(404, { error: "unknown route" })
  } catch (e) {
    console.error(e)
    return json(500, { error: e instanceof Error ? e.message : "error" })
  }
})
