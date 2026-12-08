import type { ParsedTask } from "./parse"

export type ExistingTask = {
  id: string
  taskCode: string
  title: string
  groupName: string | null
  startDate: string | null
  endDate: string | null
  status: string | null
  archived: boolean
}

export type TaskChange = {
  taskCode: string
  fields: { field: string; from: string | null; to: string | null }[]
}

export type PlanDiff = {
  added: ParsedTask[]
  changed: TaskChange[]
  /** in DB (active) but missing from the file → will be archived */
  removed: ExistingTask[]
  /** archived in DB and back in the file → will be restored */
  restored: string[]
  unchanged: number
}

const COMPARED: [keyof ExistingTask & keyof ParsedTask, string][] = [
  ["title", "title"],
  ["groupName", "group"],
  ["startDate", "start"],
  ["endDate", "end"],
  ["status", "status"],
]

export function diffPlan(existing: ExistingTask[], parsed: ParsedTask[]): PlanDiff {
  const byCode = new Map(existing.map((t) => [t.taskCode, t]))
  const inFile = new Set(parsed.map((t) => t.taskCode))

  const diff: PlanDiff = {
    added: [],
    changed: [],
    removed: [],
    restored: [],
    unchanged: 0,
  }

  for (const task of parsed) {
    const old = byCode.get(task.taskCode)
    if (!old) {
      diff.added.push(task)
      continue
    }
    if (old.archived) diff.restored.push(task.taskCode)
    const fields = COMPARED.flatMap(([key, label]) =>
      (old[key] ?? null) !== (task[key] ?? null)
        ? [{ field: label, from: (old[key] as string) ?? null, to: (task[key] as string) ?? null }]
        : []
    )
    if (fields.length) diff.changed.push({ taskCode: task.taskCode, fields })
    else if (!old.archived) diff.unchanged++
  }

  for (const old of existing) {
    if (!old.archived && !inFile.has(old.taskCode)) diff.removed.push(old)
  }
  return diff
}
