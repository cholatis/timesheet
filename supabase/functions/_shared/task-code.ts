// Extract a plan task code (e.g. "6.1", "7.14") from a commit message or branch.
// Shared by the Edge Function (Deno) and the Next app/tests (Node). Pure TS.
//
// Default matches: "[6.1] login", "6.1: login", "#6.1", "feature/6.1-login",
// "fix(6.1) ...". Does not match version strings like "v1.2" or "1.2.3".

export const DEFAULT_TASK_CODE_PATTERN =
  String.raw`(?:^|[\s\[(#/_:-])(\d{1,3}\.\d{1,3})(?=$|[\s\]):,_/-])`

export function compileTaskPattern(pattern?: string | null): RegExp {
  const source = pattern?.trim() || DEFAULT_TASK_CODE_PATTERN
  try {
    const re = new RegExp(source)
    // Require exactly one capture group (the code); fall back otherwise.
    if (new RegExp(`${source}|`).exec("")!.length - 1 < 1) throw new Error("no group")
    return re
  } catch {
    return new RegExp(DEFAULT_TASK_CODE_PATTERN)
  }
}

export function extractTaskCode(
  re: RegExp,
  message: string | null | undefined,
  branch: string | null | undefined
): string | null {
  // First line of the message wins over the branch name.
  const firstLine = (message ?? "").split("\n")[0]
  for (const text of [firstLine, message ?? "", branch ?? ""]) {
    const m = re.exec(text)
    if (m?.[1]) return m[1]
  }
  return null
}

export function isMergeMessage(message: string | null | undefined): boolean {
  return /^Merge (branch|remote-tracking branch|pull request|tag|commit) /i.test(
    (message ?? "").trimStart()
  )
}
