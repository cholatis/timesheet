export type ProjectRow = {
  id: string
  code: string
  name: string
  customer: string | null
  type: string
  status: string
  color: string
  start_date: string | null
  end_date: string | null
  task_code_pattern?: string | null
}

export const PROJECT_TYPES = ["Project", "MA", "CR", "Internal"] as const
