import ExcelJS from 'exceljs'
import { cellPosition, cellRange, columnName } from './request-print'
import type { QualityPrintConfig, QualityPrintData } from './quality-print'
import { copyPrintImageRange } from './request-print-excel.server'

const thin = { style: 'thin' } as const

export async function createM11TemplateWorkbook() {
  const book = new ExcelJS.Workbook()
  const sheet = book.addWorksheet('М-11', {
    pageSetup: {
      paperSize: 9,
      orientation: 'landscape',
      fitToPage: true,
      fitToWidth: 1,
      fitToHeight: 0,
      horizontalCentered: true,
      printTitlesRow: '6:8',
      margins: {
        left: 0.35,
        right: 0.35,
        top: 0.3,
        bottom: 0.55,
        header: 0.1,
        footer: 0.25,
      },
    },
    headerFooter: { oddFooter: '&CСтраница &P из &N' },
  })
  const last = 5
  sheet.columns = [6, 56, 14, 14, 31].map((width) => ({ width }))
  function cell(
    row: number,
    first: number,
    end: number,
    value: string | number | null,
    opts: {
      bottom?: number
      bold?: boolean
      size?: number
      align?: 'center' | 'left'
      border?: 'grid' | 'line'
    } = {},
  ) {
    if (first !== end || (opts.bottom && opts.bottom !== row))
      sheet.mergeCells(row, first, opts.bottom ?? row, end)
    const c = sheet.getCell(row, first)
    c.value = value
    c.font = {
      name: 'Times New Roman',
      size: opts.size ?? 11,
      bold: opts.bold ?? false,
    }
    c.alignment = {
      horizontal: opts.align ?? 'left',
      vertical: 'middle',
      wrapText: typeof value !== 'number',
      shrinkToFit: typeof value === 'number',
    }
    if (opts.border === 'grid')
      c.border = { top: thin, bottom: thin, left: thin, right: thin }
    if (opts.border === 'line') c.border = { bottom: thin }
  }
  const header = { align: 'center', bold: true, border: 'grid' } as const
  const line = { border: 'line' } as const
  cell(1, 1, 4, 'ТРЕБОВАНИЕ-НАКЛАДНАЯ № {значение}', { bold: true, size: 16 })
  cell(1, last, last, 'Форма № М-11', { align: 'center', bold: true })
  cell(2, 1, 2, 'от {значение}', line)
  cell(2, 3, 4, 'Организация   {значение}', line)
  cell(2, last, last, 'Форма по ОКУД   0315006', {
    border: 'grid',
    align: 'center',
  })
  cell(3, 1, 2, 'Затребовал   {значение}', line)
  cell(3, 3, 4, 'Разрешил   {значение}', line)
  cell(3, last, last, 'По ОКПО   {значение}', {
    border: 'grid',
    align: 'center',
  })
  cell(4, 1, 4, 'Через кого   {значение}', line)
  cell(6, 1, 1, '№ п/п', { ...header, bottom: 8 })
  cell(6, 2, 2, 'Материальные ценности', header)
  cell(7, 2, 2, 'Наименование', { ...header, bottom: 8 })
  cell(6, 3, 4, 'Количество', header)
  cell(7, 3, 3, 'Затребовано', header)
  cell(7, 4, 4, 'Отпущено', header)
  cell(8, 3, 3, 'Ед. изм.', header)
  cell(8, 4, 4, 'Ед. изм.', header)
  cell(6, last, last, 'Объект строительства', { ...header, bottom: 8 })
  for (let c = 1; c <= last; c++)
    cell(9, c, c, null, {
      border: 'grid',
      align: c === 2 || c === last ? 'left' : 'center',
    })
  cell(11, 1, 4, 'Отпустил   {значение}', line)
  cell(12, 1, 4, 'Получил   {значение}', line)
  ;[28, 23, 23, 23, 8, 17, 17, 17, 21, 8, 26, 26].forEach((height, i) => {
    sheet.getRow(i + 1).height = height
  })
  sheet.pageSetup.printArea = 'A1:E12'
  return Buffer.from(await book.xlsx.writeBuffer())
}

// Repeat each quantity column horizontally for the units present in this issue.
// Mapping the small template first lets the usual row renderer move signatures and images once.
export function expandM11Units(
  source: ExcelJS.Workbook,
  input: QualityPrintConfig,
  data: QualityPrintData,
) {
  const config = structuredClone(input)
  const table = config.tables[0]!
  const units = new Map<string, string>()
  const keys = data.materials.map((row) => {
    const label = String(row.unit ?? '').trim()
    const key = label.toLocaleLowerCase('ru').replace(/\.$/, '')
    if (!units.has(key)) units.set(key, label || 'Без единицы')
    return key
  })
  const headings = units.size ? [...units.values()] : ['Ед. изм.']
  const slot = new Map([...units.keys()].map((key, i) => [key, i]))
  const quantityKeys = ['requested', 'issued'] as const
  const columns = quantityKeys.map(
    (key) => cellPosition(table.columns[key] + '1').column,
  )
  const shift = (col: number) =>
    col + columns.filter((c) => c < col).length * (headings.length - 1)
  const right = (col: number) =>
    shift(col) + (columns.includes(col) ? headings.length - 1 : 0)
  const unitCells = new Set(config.fields.unitHeading)
  const mapped = new Set(Object.values(config.fields).flat())
  const original = source.worksheets[0]!
  const book = new ExcelJS.Workbook()
  const sheet = book.addWorksheet(original.name, {
    properties: structuredClone(original.properties),
    pageSetup: structuredClone(original.pageSetup),
    headerFooter: structuredClone(original.headerFooter),
  })
  original.columns.forEach((column, i) => {
    for (let c = shift(i + 1); c <= right(i + 1); c++) {
      const target = sheet.getColumn(c)
      target.width = column.width
      target.hidden = column.hidden ?? false
      target.style = structuredClone(column.style ?? {})
    }
  })
  original.eachRow({ includeEmpty: true }, (row) => {
    const target = sheet.getRow(row.number)
    target.hidden = row.hidden
    target.height = row.height
    row.eachCell({ includeEmpty: true }, (cell, col) => {
      const first = shift(col),
        last = right(col)
      const isUnit = unitCells.has(cell.address)
      for (let c = first; c <= last; c++) {
        const next = target.getCell(c)
        next.style = structuredClone(cell.style)
        if (isUnit) next.value = headings[c - first]!
        else if (
          c === first &&
          (!cell.isMerged || cell.master.address === cell.address)
        )
          next.value = structuredClone(cell.value)
      }
      if (
        first !== last &&
        !cell.isMerged &&
        !isUnit &&
        row.number !== table.row &&
        (cell.value !== null || mapped.has(cell.address))
      )
        sheet.mergeCellsWithoutStyle(row.number, first, row.number, last)
    })
  })
  for (const merge of original.model.merges) {
    const rect = cellRange(merge)
    sheet.mergeCellsWithoutStyle(
      rect.top,
      shift(rect.left),
      rect.bottom,
      right(rect.right),
    )
  }
  for (const image of original.getImages()) {
    const id = book.addImage(source.getImage(Number(image.imageId)))
    sheet.addImage(
      id,
      copyPrintImageRange(image.range, (row) => row, shift),
    )
  }
  for (const br of original.model.rowBreaks)
    sheet
      .getRow(br.id)
      .addPageBreak(shift(br.min + 1), Math.min(16384, right(br.max + 1)))
  delete config.fields.unitHeading
  for (const [key, addresses] of Object.entries(config.fields))
    config.fields[key] = addresses.map((address) => {
      const pos = cellPosition(address)
      return columnName(shift(pos.column)) + pos.row
    })
  const fields = { ...data.fields }
  headings.forEach((unit, i) => {
    const field = 'unitHeading' + i
    fields[field] = unit
    config.fields[field] = [...unitCells].map((address) => {
      const { column, row } = cellPosition(address)
      return columnName(shift(column) + i) + row
    })
  })
  const area = cellRange(config.printArea)
  config.printArea =
    columnName(shift(area.left)) +
    area.top +
    ':' +
    columnName(right(area.right)) +
    area.bottom
  for (const [key, col] of Object.entries({ ...table.columns })) {
    const start = shift(cellPosition(col + '1').column)
    if (key === 'requested' || key === 'issued') {
      delete table.columns[key]
      headings.forEach((_, i) => {
        table.columns[key + i] = columnName(start + i)
      })
    } else table.columns[key] = columnName(start)
  }
  const materials = data.materials.map((row, i) => {
    const index = slot.get(keys[i]!)!
    return {
      ...row,
      ['requested' + index]: row.requested ?? null,
      ['issued' + index]: row.issued ?? null,
    }
  })
  return { source: book, config, data: { ...data, fields, materials } }
}
