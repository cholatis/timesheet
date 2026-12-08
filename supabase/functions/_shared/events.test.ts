import { createHmac } from "node:crypto"
import { describe, expect, it } from "vitest"

import {
  parseGithubMerge,
  parseGithubPush,
  parseGitlabMerge,
  parseGitlabPush,
  taskCodesOf,
  tokenSecretNames,
  verifyGithubSignature,
  verifyGitlabToken,
} from "./events.ts"
import { compileTaskPattern, extractTaskCode, isMergeMessage } from "./task-code.ts"

describe("extractTaskCode (default pattern)", () => {
  const re = compileTaskPattern(null)
  it.each([
    ["[6.1] add login", null, "6.1"],
    ["6.1: add login", null, "6.1"],
    ["fix #7.14 null check", null, "7.14"],
    ["fix(2.10) typo", null, "2.10"],
    ["add login", "feature/6.1-login", "6.1"],
    ["add login", "6.1_login", "6.1"],
    ["bump v1.2 deps", null, null],
    ["release 1.2.3", null, null],
    ["no code here", "main", null],
  ])("%s / %s → %s", (msg, branch, expected) => {
    expect(extractTaskCode(re, msg, branch)).toBe(expected)
  })
  it("message beats branch", () => {
    expect(extractTaskCode(re, "[3.2] x", "feature/6.1-y")).toBe("3.2")
  })
  it("custom pattern with one group; invalid falls back to default", () => {
    expect(extractTaskCode(compileTaskPattern(String.raw`TASK-(\d+\.\d+)`), "TASK-4.4 done", null)).toBe("4.4")
    expect(extractTaskCode(compileTaskPattern("(["), "[6.1] x", null)).toBe("6.1")
    expect(extractTaskCode(compileTaskPattern(String.raw`\d+\.\d+`), "[6.1] x", null)).toBe("6.1")
  })
})

describe("isMergeMessage", () => {
  it("detects merge commits", () => {
    expect(isMergeMessage("Merge branch 'dev' into main")).toBe(true)
    expect(isMergeMessage("Merge pull request #12 from a/b")).toBe(true)
    expect(isMergeMessage("Merged logic for x")).toBe(false)
  })
})

const NOW = "2026-11-24T03:00:00.000Z"

describe("parseGitlabPush", () => {
  const body = {
    object_kind: "push",
    before: "0000000000000000000000000000000000000000",
    after: "abc",
    ref: "refs/heads/feature/6.1-login",
    user_id: 42,
    user_username: "somchai",
    user_name: "Somchai",
    project_id: 15,
    project: { web_url: "https://git.example.com/grp/app", path_with_namespace: "grp/app" },
    total_commits_count: 25,
    commits: [
      { id: "def", message: "[7.2] y", url: "u1", author: { email: "fake@ex.com" } },
      { id: "abc", message: "[6.1] x", url: "u2", author: { email: "someone-else@ex.com" } },
    ],
  }
  it("credits the pusher, not the commit author", () => {
    const e = parseGitlabPush(body, NOW)!
    expect(e).toMatchObject({
      provider: "gitlab",
      kind: "push",
      key: "push:feature/6.1-login:abc",
      baseUrl: "https://git.example.com",
      repoPath: "grp/app",
      repoExternalId: "15",
      actor: { id: "42", username: "somchai", name: "Somchai" },
      occurredAt: NOW,
      title: "[6.1] x",
      commitCount: 25,
      url: "u2",
    })
    expect(taskCodesOf(e)).toEqual(["7.2", "6.1"])
  })
  it("skips branch delete, tags, empty pushes and the MR merge push", () => {
    expect(parseGitlabPush({ ...body, after: "0000000000000000000000000000000000000000" }, NOW)).toBeNull()
    expect(parseGitlabPush({ ...body, ref: "refs/tags/v1" }, NOW)).toBeNull()
    expect(parseGitlabPush({ ...body, total_commits_count: 0, commits: [] }, NOW)).toBeNull()
    expect(
      parseGitlabPush({ ...body, commits: [{ id: "abc", message: "Merge branch 'feature/6.1' into 'main'" }] }, NOW)
    ).toBeNull()
    expect(parseGitlabPush({ object_kind: "tag_push" }, NOW)).toBeNull()
  })
})

describe("parseGitlabMerge", () => {
  const body = {
    object_kind: "merge_request",
    user: { id: 7, username: "lead" },
    project: { id: 15, web_url: "https://git.example.com/grp/app", path_with_namespace: "grp/app" },
    object_attributes: {
      action: "merge",
      iid: 31,
      author_id: 42,
      title: "Login form",
      source_branch: "feature/6.1-login",
      target_branch: "main",
      url: "https://git.example.com/grp/app/-/merge_requests/31",
    },
  }
  it("credits the MR author (by id), keeps who merged", () => {
    const e = parseGitlabMerge(body, NOW)!
    expect(e).toMatchObject({ kind: "merge", key: "merge:31", actor: { id: "42", username: null }, mergedBy: "lead" })
    expect(taskCodesOf(e)).toEqual(["6.1"])
  })
  it("ignores other MR actions", () => {
    expect(parseGitlabMerge({ ...body, object_attributes: { ...body.object_attributes, action: "open" } }, NOW)).toBeNull()
  })
})

describe("GitHub", () => {
  const repository = { id: 9, full_name: "org/repo", html_url: "https://github.com/org/repo" }
  it("push: distinct commits only, credited to sender", () => {
    const e = parseGithubPush(
      {
        ref: "refs/heads/main",
        after: "b",
        compare: "https://github.com/org/repo/compare/a...b",
        repository,
        sender: { id: 5, login: "nok" },
        head_commit: { message: "fix 3.4 bug" },
        commits: [
          { id: "1", distinct: true, message: "fix 3.4 bug" },
          { id: "2", distinct: false, message: "old" },
        ],
      },
      NOW
    )!
    expect(e).toMatchObject({ key: "push:main:b", actor: { id: "5", username: "nok" }, commitCount: 1 })
    expect(taskCodesOf(e)).toEqual(["3.4"])
  })
  it("push of already known commits only is skipped", () => {
    expect(
      parseGithubPush(
        { ref: "refs/heads/main", after: "b", repository, commits: [{ id: "1", distinct: false, message: "x" }] },
        NOW
      )
    ).toBeNull()
  })
  it("merged PR credited to its author", () => {
    const e = parseGithubMerge({
      action: "closed",
      repository,
      pull_request: {
        merged: true,
        number: 12,
        title: "[2.1] report",
        user: { id: 5, login: "nok" },
        merged_by: { login: "lead" },
        merged_at: "2026-11-24T08:00:00Z",
        head: { ref: "feature/x" },
        base: { ref: "main" },
        html_url: "https://github.com/org/repo/pull/12",
        commits: 4,
      },
    })!
    expect(e).toMatchObject({ kind: "merge", key: "merge:12", actor: { username: "nok" }, mergedBy: "lead", occurredAt: "2026-11-24T08:00:00Z" })
    expect(parseGithubMerge({ action: "closed", repository, pull_request: { merged: false } })).toBeNull()
  })
})

describe("secrets", () => {
  it("gitlab token", () => {
    expect(verifyGitlabToken("s3cret", "s3cret")).toBe(true)
    expect(verifyGitlabToken("nope", "s3cret")).toBe(false)
    expect(verifyGitlabToken(null, "s3cret")).toBe(false)
  })
  it("github signature", async () => {
    const body = '{"a":1}'
    const sig = "sha256=" + createHmac("sha256", "k").update(body).digest("hex")
    expect(await verifyGithubSignature(body, sig, "k")).toBe(true)
    expect(await verifyGithubSignature(body + " ", sig, "k")).toBe(false)
    expect(await verifyGithubSignature(body, null, "k")).toBe(false)
  })
})

describe("tokenSecretNames", () => {
  it("tries the per-owner secret before the shared one", () => {
    expect(tokenSecretNames("github", "gec-core-leasing-org/coreleasing-hub")).toEqual([
      "GITHUB_API_TOKEN_GEC_CORE_LEASING_ORG",
      "GITHUB_API_TOKEN",
    ])
  })
  it("uses the GitLab top-level group", () => {
    expect(tokenSecretNames("gitlab", "gec-oneproject/sub/ttm-new-vms")).toEqual([
      "GITLAB_API_TOKEN_GEC_ONEPROJECT",
      "GITLAB_API_TOKEN",
    ])
  })
  it("falls back to the shared secret when there is no owner", () => {
    expect(tokenSecretNames("github", "")).toEqual(["GITHUB_API_TOKEN"])
  })
})
