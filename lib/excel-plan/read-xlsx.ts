import ExcelJS from "exceljs"

import type { Cell, CellValue, SheetReader } from "./parse"

function plainValue(raw: ExcelJS.CellValue): CellValue {
  if (raw === null || raw === undefined) return null
  if (raw instanceof Date) return raw
  if (typeof raw === "object") {
    // formula → cached result; rich text → joined text; hyperlink → text
    if ("result" in raw) return plainValue(raw.result as ExcelJS.CellValue)
    if ("richText" in raw) return raw.richText.map((r) => r.text).join("")
    if ("text" in raw) return String(raw.text)
    if ("error" in raw) return null
    return null
  }
  return raw as CellValue
}

/** Open an .xlsx buffer and return a reader for one sheet (or null). */
export async function openSheet(
  data: ArrayBuffer,
  sheetName: string
): Promise<{ reader: SheetReader | null; sheetNames: string[] }> {
  const wb = new ExcelJS.Workbook()
  await wb.xlsx.load(data)
  const sheetNames = wb.worksheets.map((w) => w.name)
  const ws = wb.getWorksheet(sheetName) ?? null
  if (!ws) return { reader: null, sheetNames }

  const reader: SheetReader = {
    rowCount: ws.rowCount,
    cell(row, column): Cell {
      const c = ws.getRow(row).getCell(column)
      const value = plainValue(c.value)
      let text = ""
      try {
        text = c.text ?? ""
      } catch {
        text = value === null ? "" : String(value)
      }
      return { value, text }
    },
  }
  return { reader, sheetNames }
}
