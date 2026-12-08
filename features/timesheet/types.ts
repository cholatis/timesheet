import type { DraftReason } from "@/lib/draft/engine"

export const LEAVE_TYPES = [
  { value: "vacation", label: "ลาพักร้อน" },
  { value: "sick", label: "ลาป่วย" },
  { value: "personal", label: "ลากิจ" },
  { value: "other", label: "อื่นๆ" },
] as const
export type LeaveType = (typeof LEAVE_TYPES)[number]["value"]

export type EntryRow = {
  key: string
  id?: string
  entryType: "work" | "leave"
  projectId: string | null
  taskId: string | null
  leaveType: LeaveType | null
  hours: number
  note: string
  checked: boolean
  source: "manual" | "accepted_draft"
  reason?: DraftReason | null
  commitCount?: number
  commits?: { sha: string; message: string; url: string | null }[]
}

export type TaskOption = {
  id: string
  code: string
  title: string
  groupName: string | null
  activeOnDate: boolean
}

export type ProjectOption = {
  id: string
  code: string
  name: string
  color: string
  member: boolean
  tasks: TaskOption[]
}

/** Push/merge by a shared team git account that day: the person claims the ones they did. */
export type SharedGitEvent = {
  id: string
  kind: "push" | "merge"
  title: string
  url: string | null
  account: string
  projectId: string
  /** first task named in the event that exists in the plan */
  taskId: string | null
  /** claimed by this person (others' claims are not visible) */
  claimed: boolean
}

export type DayData = {
  date: string
  today: string
  saved: boolean
  skip: "weekend" | "holiday" | "leave" | null
  holidayName: string | null
  rows: EntryRow[]
  previous: { date: string; rows: EntryRow[] } | null
  projects: ProjectOption[]
  pending: string[]
  shared: SharedGitEvent[]
}
