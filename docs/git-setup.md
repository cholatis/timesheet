# Connecting GitHub / GitLab to Timesheet

Git activity is only used as **suggestions** for the daily timesheet and for the
"Timesheet vs Git" report. Nothing is counted until the person saves their entry.

**What counts as work** (since 2026-11-24):

| Event | Credited to | Day |
|---|---|---|
| **Push** with new commits to a branch | the GitLab/GitHub account that pushed | day of the push (Bangkok time) |
| **MR / PR merged** | the account that opened the MR/PR (who merged is kept for reference) | day of the merge |

People are matched by their **GitLab/GitHub username or user ID**, linked by an
Admin in **Users → (person) → บัญชี GitLab / GitHub**. The email inside commits is
**not** used: anyone can set it in their git config. Not counted: tag pushes,
branch deletions, pushes with no new commits, and the push that the merge itself
creates (head commit is a merge commit; it is credited through the merge event).
A fast-forward merge without a merge commit shows up as a push by whoever merged.

**Shared (team) accounts.** When several people push with one account (a team
service account or a shared token), an Admin links it in **Unmapped git
accounts** with **บัญชีร่วม** ticked and picks the people (later: Users → person
→ add the same username to add someone). Its push/merge events belong to nobody
until a member clicks **ของฉัน** on the day screen; one person per event, and the
claimer can give it back. Unclaimed events are listed in each member's reminder
email. Prefer personal accounts: a shared account cannot prove who did the work.

```
GitHub / GitLab ──push + MR/PR webhooks──▶ Supabase Edge Function `git-webhook` ──▶ git_events table
Timesheet (Admin) ──Backfill button──▶ git-webhook/backfill ──REST API──▶ GitHub / GitLab
```

Webhook endpoints (project `uoqkghibjmcpwvbcsewx`):

| Provider | Payload URL |
|---|---|
| GitHub | `https://uoqkghibjmcpwvbcsewx.supabase.co/functions/v1/git-webhook/github` |
| GitLab | `https://uoqkghibjmcpwvbcsewx.supabase.co/functions/v1/git-webhook/gitlab` |

The webhook secrets are shown to Admins in **Projects → (project) → Repos**.

---

## GitHub

### 1. Register the repo in Timesheet (Admin)

Projects → choose project → **Repos** → Provider `GitHub`, Base URL
`https://github.com` (or your GitHub Enterprise URL), path `org/repo`.
Project ID is optional (the numeric repository id).

### 2. Webhook — one per repo, or one per organization

Repo: **Settings → Webhooks → Add webhook**
(or Organization: **Settings → Webhooks** to cover every repo in the org — repos
not registered in Timesheet are ignored).

| Field | Value |
|---|---|
| Payload URL | `…/git-webhook/github` (above) |
| Content type | `application/json` |
| Secret | GitHub secret from the Repos tab |
| SSL verification | Enable |
| Which events | **Let me select individual events** → **Pushes** and **Pull requests** |
| Active | ✓ |

After saving, GitHub sends a `ping`; **Recent Deliveries** should show `200 {"pong":true}`.

Needs: repo or organization **Admin** permission on GitHub.

### 3. Token for backfill (optional, needed for private repos / history)

Create a **fine-grained personal access token** (or a GitHub App) owned by the
organization. Where to find it: profile picture (top right) → **Settings** →
**Developer settings** (bottom of the left menu) → **Personal access tokens** →
**Fine-grained tokens** → **Generate new token**, or open
<https://github.com/settings/personal-access-tokens/new>. (Not under the repo's or
the organization's Settings.) If the organization is missing from *Resource owner*,
an org owner must allow fine-grained tokens: Organization → Settings →
**Personal access tokens** → Settings → allow access via fine-grained tokens.

- Resource owner: the organization
- Repository access: *Only select repositories* → the project repos
- Permissions: **Contents: Read-only** and **Pull requests: Read-only** (Metadata: Read-only is added automatically)
- Expiration: set one and put it in the renewal calendar

Store it in Supabase: **Dashboard → Edge Functions → Secrets**.

A fine-grained token covers **one resource owner** (one organization or one
user), so create one token per owner and name the secret after the owner:

| Secret name | Used for |
|---|---|
| `GITHUB_API_TOKEN_<OWNER>` | repos under that owner. Owner upper-cased, `-`/`.` → `_`: `gec-core-leasing-org/…` → `GITHUB_API_TOKEN_GEC_CORE_LEASING_ORG` |
| `GITHUB_API_TOKEN` | fallback for any owner without its own secret |

When a new repo under an existing owner is registered, edit that owner's token
(Fine-grained tokens → token → Edit → Repository access) and add the repo; the
secret value does not change. A backfill error ending in "check the token in
Supabase secret …" names the secret it looked for.

### 4. Developers

- Send your GitHub username to the Admin, who links it in **Users**. You can see
  the linked accounts in **Profile**.
- Put the task code in the commit message, branch or PR title: `[6.1] login form`,
  `6.1: fix`, `feature/6.1-login`.
- Backfill: GitHub keeps push history for about **90 days / 300 events** only;
  merged PRs can be backfilled further back.

---

## GitLab (gitlab.com or self-hosted)

### 1. Register the repo in Timesheet (Admin)

Repos tab → Provider `GitLab`, Base URL `https://gitlab.com` (or your server, e.g.
`https://gitlab.company.local`), path `group/subgroup/project`, Project ID = the
numeric project id (Settings → General). The Project ID makes matching robust to
renames.

### 2. Webhook

Project: **Settings → Webhooks → Add new webhook**
(Group webhooks need GitLab Premium.)

| Field | Value |
|---|---|
| URL | `…/git-webhook/gitlab` (above) |
| Secret token | GitLab secret from the Repos tab |
| Trigger | **Push events** — All branches, and **Merge request events** |
| SSL verification | Enable |

Use **Test → Push events**; the response should be `200`. (A test push for a
repo not registered in Timesheet returns `202 ignored`.)

Needs: **Maintainer** role on the project.

Self-hosted only: the GitLab server must be able to reach `*.supabase.co` over
HTTPS (outbound). If an admin restricted outbound requests (Admin → Settings →
Network → Outbound requests), allow this host. If the server has no internet
access at all, webhooks cannot work — tell us and we will add a polling agent.

### 3. Token (recommended)

Merge request webhooks carry only the author's numeric user id. The function
matches it to a person once that person has pushed at least once (the id is
learned from the push), or immediately with this token (it looks up the
username). Backfill also uses the API.

Create a **Project or Group access token**: role **Reporter**, scope **`read_api`**,
with an expiry date. Store it in Supabase as **`GITLAB_API_TOKEN`**, or per
top-level group as `GITLAB_API_TOKEN_<GROUP>` (same naming rule as GitHub, e.g.
`gec-oneproject/…` → `GITLAB_API_TOKEN_GEC_ONEPROJECT`). The per-group secret
wins; the plain one is the fallback.

### 4. Developers

Send your GitLab username to the Admin. Same task-code rules as GitHub (MR title
or source branch for merges).

---

## Checklist to send back

- [ ] Provider and base URL of each repo (GitHub / gitlab.com / self-hosted URL)
- [ ] Repo path (`org/repo`) and, for GitLab, the numeric Project ID → per Timesheet project
- [ ] Webhooks created (Recent Deliveries / Test shows 200)
- [ ] `GITHUB_API_TOKEN` and/or `GITLAB_API_TOKEN` stored in Supabase secrets, with expiry dates
- [ ] GitLab / GitHub username of every developer → linked by Admin in Users
