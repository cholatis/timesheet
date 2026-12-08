// Parse a holiday list: one "date,name" per line. Accepts YYYY-MM-DD,
// DD/MM/YYYY and Buddhist-era years (>2400 → minus 543). Header line optional.

export type HolidayRow = { date: string; name: string }
export type HolidayCsvResult = { rows: HolidayRow[]; errors: { line: number; message: string }[] }

function splitCsvLine(line: string): string[] {
  const out: string[] = []
  let cur = ""
  let quoted = false
  for (let i = 0; i < line.length; i++) {
    const ch = line[i]
    if (ch === '"') {
      if (quoted && line[i + 1] === '"') {
        cur += '"'
        i++
      } else quoted = !quoted
    } else if (ch === "," && !quoted) {
      out.push(cur)
      cur = ""
    } else cur += ch
  }
  out.push(cur)
  return out.map((s) => s.trim())
}

export function normalizeDate(raw: string): string | null {
  const s = raw.trim()
  let y: number, m: number, d: number
  let match = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/)
  if (match) [y, m, d] = [Number(match[1]), Number(match[2]), Number(match[3])]
  else if ((match = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/)))
    [d, m, y] = [Number(match[1]), Number(match[2]), Number(match[3])]
  else return null
  if (y > 2400) y -= 543
  const dt = new Date(Date.UTC(y, m - 1, d))
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== m - 1 || dt.getUTCDate() !== d) return null
  return dt.toISOString().slice(0, 10)
}

export function parseHolidayCsv(text: string): HolidayCsvResult {
  const rows: HolidayRow[] = []
  const errors: HolidayCsvResult["errors"] = []
  const seen = new Set<string>()
  text
    .replace(/^﻿/, "")
    .split(/\r?\n/)
    .forEach((line, i) => {
      if (!line.trim()) return
      const [rawDate = "", ...rest] = splitCsvLine(line)
      const name = rest.join(",").trim()
      const date = normalizeDate(rawDate)
      if (!date) {
        if (i === 0) return // header
        errors.push({ line: i + 1, message: `วันที่ไม่ถูกต้อง: "${rawDate}"` })
        return
      }
      if (!name) return void errors.push({ line: i + 1, message: "ไม่มีชื่อวันหยุด" })
      if (seen.has(date)) return void errors.push({ line: i + 1, message: `วันที่ซ้ำ ${date}` })
      seen.add(date)
      rows.push({ date, name })
    })
  return { rows, errors }
}
