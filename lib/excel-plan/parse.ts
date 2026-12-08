// Parse a project "Master Plan" sheet into tasks. Pure logic: the workbook is
// read through a tiny `SheetReader` so it can be tested without Excel I/O.
//
// Row types (column `code`):
//   "1.1", "7.14", "2.10"  → task (kept as TEXT: "2.1" and "2.10" must not collide)
//   1, 2 (integer)          → workstream group header
//   "A1", "M1".., blank     → skipped

export type PlanColumn =
  | "code"
  | "group"
  | "title"
  | "status"
  | "team"
  | "start"
  | "end"
  | "pct"
  | "remark"

export type PlanMapping = {
  sheet: string
  headerRow: number
  firstDataRow: number
  /** Excel column letters */
  columns: Record<PlanColumn, string | null>
}

/** Layout of the OR Space Platform / MLOS master plan files. */
export const DEFAULT_PLAN_MAPPING: PlanMapping = {
  sheet: "Project Master Plan",
  headerRow: 9,
  firstDataRow: 10,
  columns: {
    code: "B",
    group: "C",
    title: "E",
    status: "F",
    team: "G",
    start: "H",
    end: "I",
    pct: "K",
    remark: "L",
  },
}

export type CellValue = string | number | boolean | Date | null

export type Cell = {
  /** cached/plain value (formula results already resolved) */
  value: CellValue
  /** text as displayed in Excel */
  text: string
}

export interface SheetReader {
  rowCount: number
  cell(row: number, column: string): Cell
}

export type ParsedTask = {
  taskCode: string
  title: string
  groupCode: string | null
  groupName: string | null
  team: string | null
  startDate: string | null
  endDate: string | null
  status: string | null
  pctComplete: number | null
  remark: string | null
  sortOrder: number
}

export type ParseWarning = { row: number; message: string }

export type ParseResult = {
  tasks: ParsedTask[]
  groups: { code: string; name: string }[]
  warnings: ParseWarning[]
}

const TASK_CODE = /^\d+\.\d+$/
const GROUP_CODE = /^\d+$/

/** Code as text. Numbers use the displayed text so 2.10 stays "2.10". */
export function codeText(cell: Cell): string {
  if (typeof cell.value === "number") {
    const shown = cell.text.trim()
    return shown || String(cell.value)
  }
  if (cell.value === null) return ""
  return String(cell.value).trim()
}

function str(cell: Cell): string | null {
  if (cell.value === null || cell.value === undefined) return null
  const s = (cell.text || String(cell.value)).trim()
  return s === "" ? null : s
}

/** yyyy-mm-dd from a date cell (Excel dates carry no zone: read as UTC). */
export function dateText(cell: Cell): string | null {
  const v = cell.value
  if (v instanceof Date && !Number.isNaN(v.getTime())) {
    return v.toISOString().slice(0, 10)
  }
  if (typeof v === "string") {
    const m = v.trim().match(/^(\d{4})-(\d{2})-(\d{2})/)
    if (m) return `${m[1]}-${m[2]}-${m[3]}`
  }
  return null
}

function pct(cell: Cell): number | null {
  const v = cell.value
  if (typeof v !== "number" || Number.isNaN(v)) return null
  // Sheets store 0..1 with a % format; accept 0..100 too.
  const n = v <= 1 ? v * 100 : v
  return Math.round(n * 100) / 100
}

export function parsePlan(
  sheet: SheetReader,
  mapping: PlanMapping = DEFAULT_PLAN_MAPPING
): ParseResult {
  const col = mapping.columns
  const get = (row: number, key: PlanColumn): Cell =>
    col[key] ? sheet.cell(row, col[key]!) : { value: null, text: "" }

  const tasks: ParsedTask[] = []
  const groups: { code: string; name: string }[] = []
  const warnings: ParseWarning[] = []
  const seen = new Map<string, number>()
  let currentGroup: { code: string; name: string } | null = null

  for (let row = mapping.firstDataRow; row <= sheet.rowCount; row++) {
    const code = codeText(get(row, "code"))
    if (!code) continue

    if (GROUP_CODE.test(code)) {
      currentGroup = { code, name: str(get(row, "group")) ?? code }
      groups.push(currentGroup)
      continue
    }
    if (!TASK_CODE.test(code)) continue // A1, M1.. and anything else

    const title = str(get(row, "title"))
    if (!title) {
      warnings.push({ row, message: `task ${code} has no title — skipped` })
      continue
    }
    if (seen.has(code)) {
      warnings.push({
        row,
        message: `duplicate task code ${code} (first at row ${seen.get(code)}) — skipped`,
      })
      continue
    }
    seen.set(code, row)

    const startDate = dateText(get(row, "start"))
    const endDate = dateText(get(row, "end"))
    if (startDate && endDate && endDate < startDate) {
      warnings.push({ row, message: `task ${code}: end date before start date` })
    }

    const groupCode = code.split(".")[0]
    tasks.push({
      taskCode: code,
      title,
      groupCode,
      groupName:
        str(get(row, "group")) ??
        (currentGroup?.code === groupCode ? currentGroup.name : null),
      team: str(get(row, "team")),
      startDate,
      endDate,
      status: str(get(row, "status")),
      pctComplete: pct(get(row, "pct")),
      remark: str(get(row, "remark")),
      sortOrder: tasks.length + 1,
    })
  }

  return { tasks, groups, warnings }
}
