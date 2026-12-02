import ExcelJS from 'exceljs'
import * as XLSX from 'xlsx'
import { localDateInputValue, normalizeCalendarDate } from './calendar-date'

import type { ImportRowInput, SubobjectMaterialMetric } from './types'

type WorkbookMaterialType = {
  description?: string
  name: string
}
function workbookCalendarDate(value: string | undefined) {
  const normalized = normalizeCalendarDate(value ?? '')
  return normalized ? new Date(`${normalized}T00:00:00.000Z`) : (value ?? '')
}
export type MaterialRequestTemplateLine = {
  orderCode?: string | null
  materialType?: string
  alternativeUnit?: string | null
  alternativeUnitFactor?: number | null
  lineId: string
  material?: string | null
  materialId?: string | null
  normativeDocument?: string | null
  plannedQuantity: number
  projectMaterialName?: string | null
  requestBalance: number
  unit: string
}
export type MaterialRequestImportRowInput = {
  orderCode?: string
  altQuantity: number | null
  altUnit: string
  materialId: string
  note: string
  plannedQuantity: number | null
  projectLineId: string
  projectMaterialName: string
  quantity: number | null
  requestBalance: number | null
  rowNumber: number
  unit: string
}
export type MaterialReceiptTemplateLine = {
  orderCode?: string | null
  appNumber?: string
  appDate?: string
  m15Number?: string
  m15Date?: string
  altUnit?: string | null
  altUnitFactor?: number | null
  date?: string
  materialId?: string | null
  projectLineId: string
  projectMaterialName: string
  receivedQuantity: number
  requestId: string
  requestQuantity: number
  requestRest: number
  unit: string
}
export type MaterialReceiptImportRowInput = {
  orderCode?: string
  appNumber: string
  appDate: string
  m15Number: string
  m15Date: string
  actualName: string
  altQuantity: number | null
  altUnit: string
  certificate: string
  customerArvk: string
  date: string
  factoryNumber: string
  heatBatch: string
  manufacturer: string
  materialId: string
  note: string
  projectLineId: string
  projectMaterialName: string
  qualityDocument: string
  quantity: number | null
  receivedQuantity: number | null
  requestId: string
  requestQuantity: number | null
  requestRest: number | null
  rowNumber: number
  technicalDecision: string
  unit: string
}
type WorksheetWithRangeValidations = ExcelJS.Worksheet & {
  dataValidations: {
    add: (range: string, validation: ExcelJS.DataValidation) => void
  }
}

const fixedExportHeaders = [
  'Тип материала',
  'Наименование по проекту',
  'Номер партии',
  'Нормативный документ',
  'Ед. изм.',
  'Состав',
  'Масса единицы',
  'Альтернативная единица',
  'Альтернативных единиц на 1 основную',
]

const headerMap: Partial<Record<string, keyof ImportRowInput>> = {
  проект: 'project',
  шифр: 'cipher',
  титул: 'title',
  категория: 'category',
  тип_материала: 'materialType',
  тип: 'materialType',
  id_материала: 'materialId',
  идентификатор_материала: 'materialId',
  код_материала: 'materialId',
  номер_партии: 'orderCode',
  код_заказа: 'orderCode',
  id: 'materialId',
  наименование_по_проекту: 'projectMaterialName',
  проектное_наименование: 'projectMaterialName',
  наименование_проекта: 'projectMaterialName',
  материал: 'material',
  состав_элемента: 'material',
  'материал_/_сплав': 'material',
  сплав: 'material',
  состав: 'material',
  марка_материала: 'material',
  номенклатура: 'material',
  номер_изм: 'changeNumber',
  изм: 'changeNumber',
  изменение: 'changeNumber',
  нормативный_документ: 'normativeDocument',
  нормативный: 'normativeDocument',
  документ: 'normativeDocument',
  нд: 'normativeDocument',
  единица: 'unit',
  ед: 'unit',
  ед_изм: 'unit',
  масса_единицы: 'unitWeight',
  масса_ед: 'unitWeight',
  вес_единицы: 'unitWeight',
  вес_ед: 'unitWeight',
  альтернативная_ед_изм: 'alternativeUnit',
  альт_ед: 'alternativeUnit',
  альтернативная_единица: 'alternativeUnit',
  альтернативная_единица_измерения: 'alternativeUnit',
  альтернативных_единиц_на_1_основную: 'alternativeUnitFactor',
  коэффициент_пересчета: 'alternativeUnitFactor',
  коэффициент_пересчёта: 'alternativeUnitFactor',
  количество: 'quantity',
  колво: 'quantity',
  примечание: 'notes',
}
const requestHeaderMap: Partial<
  Record<string, keyof Omit<MaterialRequestImportRowInput, 'rowNumber'>>
> = {
  номер_партии: 'orderCode',
  код_заказа: 'orderCode',
  id_позиции: 'projectLineId',
  id_строки: 'projectLineId',
  служебный_id: 'projectLineId',
  id_материала: 'materialId',
  id: 'materialId',
  наименование_по_проекту: 'projectMaterialName',
  тмц: 'projectMaterialName',
  всего_по_проекту: 'plannedQuantity',
  количество_по_проекту: 'plannedQuantity',
  остаток_к_заявке: 'requestBalance',
  количество_по_заявке: 'quantity',
  кол_во_по_заявке: 'quantity',
  единица_измерения_проекта: 'unit',
  единица_проекта: 'unit',
  еи_проекта: 'unit',
  количество_в_альтернативной_единице: 'altQuantity',
  альтернативное_количество: 'altQuantity',
  альтернативная_единица_измерения: 'altUnit',
  единица_альтернативная: 'altUnit',
  примечание: 'note',
}
const receiptHeaderMap: Partial<
  Record<string, keyof Omit<MaterialReceiptImportRowInput, 'rowNumber'>>
> = {
  номер_партии: 'orderCode',
  код_заказа: 'orderCode',
  id_позиции: 'projectLineId',
  служебный_id: 'projectLineId',
  id_заявки: 'requestId',
  id_материала: 'materialId',
  id: 'materialId',
  наименование_по_проекту: 'projectMaterialName',
  количество_по_заявке: 'requestQuantity',
  уже_получено: 'receivedQuantity',
  остаток_к_получению: 'requestRest',
  единица_измерения_проекта: 'unit',
  единица_проекта: 'unit',
  наименование_тмц_по_факту_поступления: 'actualName',
  фактическое_наименование_тмц: 'actualName',
  поступило: 'quantity',
  поступило_в_альтернативной_единице: 'altQuantity',
  альтернативная_единица_измерения: 'altUnit',
  дата_поступления: 'date',
  номер_апп: 'appNumber',
  дата_апп: 'appDate',
  номер_м_15: 'm15Number',
  дата_м_15: 'm15Date',
  заводской_номер: 'factoryNumber',
  завод_изготовитель: 'manufacturer',
  изготовитель: 'manufacturer',
  производитель: 'manufacturer',
  партия_плавки: 'heatBatch',
  плавка: 'heatBatch',
  арвк_заказчика: 'customerArvk',
  документ_качества: 'qualityDocument',
  паспорт_сертификат: 'certificate',
  'паспорт_/_сертификат': 'certificate',
  техническое_решение_согласование: 'technicalDecision',
  тех_решение: 'technicalDecision',
  примечание: 'note',
}

function projectImportField(header: string) {
  return headerMap[
    header
      .trim()
      .toLocaleLowerCase('ru')
      .replace(/[.\s-]+/g, '_')
      .replace(/^_+|_+$/g, '')
  ]
}

// Preserve displayed order codes and keep Excel errors visible during weight validation.
function prepareImportCells(sheet: XLSX.WorkSheet, headerRow?: number) {
  if (!sheet['!ref']) return
  const { s, e } = XLSX.utils.decode_range(sheet['!ref'])
  const first = headerRow ?? s.r
  for (let c = s.c; c <= e.c; c++) {
    const column = XLSX.utils.encode_col(c)
    const header = XLSX.utils.format_cell(sheet[`${column}${first + 1}`])
    const field = projectImportField(header)
    if (field !== 'unitWeight' && field !== 'orderCode') continue
    for (let r = first + 1; r <= e.r; r++) {
      const address = `${column}${r + 1}`
      const cell: XLSX.CellObject | undefined = sheet[address]
      if (field === 'orderCode' && cell?.t === 'n') {
        sheet[address] = { t: 's', v: XLSX.utils.format_cell(cell) }
      } else if (field === 'unitWeight' && cell?.t === 'e') {
        sheet[address] = { t: 's', v: cell.w || 'Ошибка Excel' }
      }
    }
  }
}

export function parseProjectMaterialsWorkbook(buffer: ArrayBuffer) {
  const workbook = XLSX.read(buffer, { type: 'array' })
  const sheetName = workbook.SheetNames[0]

  if (!sheetName) {
    return []
  }

  const sheet = workbook.Sheets[sheetName]
  if (!sheet) throw new Error('Лист Excel не найден')
  prepareImportCells(sheet)
  const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, {
    defval: '',
  })

  return rows.flatMap((row) => {
    if (
      Object.values(row).every((value) => String(value ?? '').trim() === '')
    ) {
      return []
    }

    const parsed: ImportRowInput = {}
    const cipherEntries: Array<[string, number]> = []

    for (const [rawHeader, value] of Object.entries(row)) {
      const field = projectImportField(rawHeader)

      if (field === 'quantity') {
        parsed.quantity = value as string | number
      } else if (field === 'unitWeight' || field === 'alternativeUnitFactor') {
        parsed[field] = value as string | number
      } else if (field) {
        parsed[field] = String(value)
      } else if (String(value).trim() !== '') {
        const quantity = parseWorkbookNumber(value)

        if (quantity !== null) {
          cipherEntries.push([rawHeader.trim(), quantity])
        }
      }
    }

    if (cipherEntries.length === 0 && parsed.quantity === undefined) {
      return []
    }

    if (cipherEntries.length <= 1) {
      const [cipher, quantity] = cipherEntries[0] ?? []
      return [
        {
          ...parsed,
          cipher: parsed.cipher ?? cipher,
          quantity: parsed.quantity ?? quantity,
        },
      ]
    }

    return cipherEntries.map(([cipher, quantity]) => ({
      ...parsed,
      cipher,
      quantity,
    }))
  })
}

export async function createProjectMaterialsTemplateWorkbook(
  ciphers: Array<string>,
  materialTypes: Array<WorkbookMaterialType>,
) {
  const quantityHeaders = ciphers.length > 0 ? ciphers : ['Шифр', 'Количество']

  return createWorkbook(
    [
      Object.fromEntries(
        [...fixedExportHeaders, ...quantityHeaders].map((header) => [
          header,
          '',
        ]),
      ),
    ],
    materialTypes,
  )
}

export async function createProjectMaterialsExportWorkbook(
  lines: Array<SubobjectMaterialMetric>,
  ciphers: Array<string>,
  materialTypes: Array<WorkbookMaterialType>,
) {
  const rows = buildExportRows(lines, ciphers)

  return createWorkbook(
    rows.length > 0
      ? rows
      : [
          Object.fromEntries(
            [...fixedExportHeaders, ...ciphers].map((header) => [header, '']),
          ),
        ],
    materialTypes,
  )
}

export async function createMaterialRequestTemplateWorkbook({
  cipher,
  lines,
  materialType,
}: {
  cipher: string
  lines: Array<MaterialRequestTemplateLine>
  materialType: string
}) {
  const workbook = new ExcelJS.Workbook()
  workbook.calcProperties.fullCalcOnLoad = true
  workbook.creator = 'Материалы'
  workbook.created = new Date()
  workbook.modified = new Date()

  const worksheet = workbook.addWorksheet('Заявка', {
    views: [{ state: 'frozen', ySplit: 5 }],
  })

  worksheet.mergeCells('A1:N1')
  worksheet.getCell('A1').value = 'Шаблон заявки на получение'
  worksheet.getCell('A1').font = { bold: true, size: 15 }
  worksheet.getCell('A2').value = 'Шифр проекта'
  worksheet.getCell('B2').value = cipher
  worksheet.getCell('A3').value = 'Типы материала'
  worksheet.getCell('B3').value = materialType || 'Не выбран'
  worksheet.getCell('A4').value =
    'Заполните количество по заявке и примечание. Альтернативные значения рассчитываются по коэффициенту материала. Изменять единицу и коэффициент можно только в проектной базе.'
  worksheet.mergeCells('A4:N4')

  const columns = [
    { header: 'ID позиции', key: 'projectLineId', width: 18, locked: true },
    { header: 'ID материала', key: 'materialId', width: 16, locked: true },
    {
      header: 'Наименование по проекту',
      key: 'projectMaterialName',
      width: 56,
      locked: true,
    },
    {
      header: 'Нормативный документ',
      key: 'normativeDocument',
      width: 28,
      locked: true,
    },
    { header: 'Состав', key: 'material', width: 20, locked: true },
    {
      header: 'Всего по проекту',
      key: 'plannedQuantity',
      width: 16,
      locked: true,
    },
    {
      header: 'Остаток к заявке',
      key: 'requestBalance',
      width: 16,
      locked: true,
    },
    {
      header: 'Количество по заявке',
      key: 'quantity',
      width: 20,
      locked: false,
    },
    {
      header: 'Единица измерения проекта',
      key: 'unit',
      width: 22,
      locked: true,
    },
    {
      header: 'Количество в альтернативной единице',
      key: 'altQuantity',
      width: 28,
      locked: true,
    },
    {
      header: 'Альтернативная единица измерения',
      key: 'altUnit',
      width: 30,
      locked: true,
    },
    { header: 'Примечание', key: 'note', width: 34, locked: false },
    { header: 'Тип материала', key: 'materialType', width: 34, locked: true },
    { header: 'Номер партии', key: 'orderCode', width: 22, locked: true },
  ]

  worksheet.columns = columns.map((column) => ({
    key: column.key,
    width: column.width,
  }))

  worksheet.getRow(5).values = columns.map((column) => column.header)
  worksheet.getRow(5).height = 28

  for (const line of lines) {
    const rowNumber = worksheet.rowCount + 1
    const factor = line.alternativeUnitFactor
    worksheet.addRow({
      altQuantity:
        line.alternativeUnit?.trim() &&
        factor != null &&
        Number.isFinite(factor) &&
        factor > 0
          ? { formula: `IF(H${rowNumber}="","",H${rowNumber}*${factor})` }
          : '',
      altUnit: line.alternativeUnit ?? '',
      material: line.material ?? '',
      materialId: line.materialId ?? '',
      orderCode: line.orderCode ?? '',
      normativeDocument: line.normativeDocument ?? '',
      note: '',
      plannedQuantity: line.plannedQuantity,
      projectLineId: line.lineId,
      materialType: line.materialType ?? materialType,
      projectMaterialName: line.projectMaterialName ?? '',
      quantity: '',
      requestBalance: line.requestBalance,
      unit: line.unit,
    })
  }

  worksheet.eachRow((row, rowNumber) => {
    row.eachCell((cell, columnNumber) => {
      const isHeader = rowNumber <= 5
      const column = columns[columnNumber - 1]
      const locked = isHeader || column?.locked
      cell.protection = { locked: Boolean(locked) }

      cell.alignment = { vertical: 'middle', wrapText: true }
      cell.border = {
        bottom: { style: 'thin', color: { argb: 'FFE2E8F0' } },
        left: { style: 'thin', color: { argb: 'FFE2E8F0' } },
        right: { style: 'thin', color: { argb: 'FFE2E8F0' } },
        top: { style: 'thin', color: { argb: 'FFE2E8F0' } },
      }

      if (rowNumber === 5) {
        cell.font = { bold: true, color: { argb: 'FF334155' } }
        cell.fill = {
          fgColor: { argb: 'FFF1F5F9' },
          pattern: 'solid',
          type: 'pattern',
        }
      } else if (locked) {
        cell.fill = {
          fgColor: { argb: 'FFF3F4F6' },
          pattern: 'solid',
          type: 'pattern',
        }
        cell.font = { color: { argb: 'FF64748B' } }
      } else {
        cell.fill = {
          fgColor: { argb: 'FFFFFFFF' },
          pattern: 'solid',
          type: 'pattern',
        }
      }
    })
  })

  worksheet.getCell('A4').font = { color: { argb: 'FF64748B' }, size: 11 }
  worksheet.getCell('A4').fill = {
    fgColor: { argb: 'FFF8FAFC' },
    pattern: 'solid',
    type: 'pattern',
  }

  worksheet.autoFilter = {
    from: 'A5',
    to: { row: worksheet.rowCount, column: columns.length },
  }
  await worksheet.protect('', {
    autoFilter: true,
    selectLockedCells: true,
    selectUnlockedCells: true,
  })
  const buffer = await workbook.xlsx.writeBuffer()
  return buffer
}

export function parseMaterialRequestWorkbook(buffer: ArrayBuffer) {
  const workbook = XLSX.read(buffer, { type: 'array' })
  const sheetName = workbook.SheetNames[0]

  if (!sheetName) {
    return []
  }

  const sheet = workbook.Sheets[sheetName]
  if (!sheet) throw new Error('Лист Excel не найден')
  prepareImportCells(sheet, 4)
  const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, {
    defval: '',
    range: 4,
  })

  return rows.map((row, index) => {
    const parsed: MaterialRequestImportRowInput = {
      altQuantity: null,
      altUnit: '',
      materialId: '',
      note: '',
      plannedQuantity: null,
      projectLineId: '',
      projectMaterialName: '',
      quantity: null,
      requestBalance: null,
      rowNumber: index + 6,
      unit: '',
    }

    for (const [rawHeader, value] of Object.entries(row)) {
      const field = requestHeaderMap[normalizeWorkbookHeader(rawHeader)]

      if (!field) {
        continue
      }

      if (
        field === 'altQuantity' ||
        field === 'plannedQuantity' ||
        field === 'quantity' ||
        field === 'requestBalance'
      ) {
        parsed[field] = parseWorkbookOptionalNumber(value)
      } else {
        parsed[field] = String(value).trim()
      }
    }

    return parsed
  })
}

export async function createMaterialReceiptTemplateWorkbook({
  requestNumber,
  lines,
}: {
  requestNumber: string
  lines: Array<MaterialReceiptTemplateLine>
}) {
  const workbook = new ExcelJS.Workbook()
  workbook.calcProperties.fullCalcOnLoad = true
  workbook.creator = 'Материалы'
  workbook.created = new Date()
  workbook.modified = new Date()

  const worksheet = workbook.addWorksheet('Получение', {
    views: [{ state: 'frozen', ySplit: 5 }],
  })

  worksheet.mergeCells('A1:X1')
  worksheet.getCell('A1').value = 'Шаблон получения по заявке'
  worksheet.getCell('A1').font = { bold: true, size: 15 }
  worksheet.getCell('A2').value = 'Заявка'
  worksheet.getCell('B2').value = requestNumber
  worksheet.getCell('A4').value =
    'Серые колонки заполняются из заявки и не редактируются. Заполните фактическое поступление, документы и сведения о замене. Проверьте дату: по умолчанию указана дата из формы или сегодняшний день. Альтернативные значения рассчитываются автоматически по коэффициенту материала.'
  worksheet.mergeCells('A4:X4')

  const columns = [
    { header: 'ID позиции', key: 'projectLineId', width: 18, locked: true },
    { header: 'ID заявки', key: 'requestId', width: 24, locked: true },
    { header: 'ID материала', key: 'materialId', width: 16, locked: true },
    {
      header: 'Наименование по проекту',
      key: 'projectMaterialName',
      width: 56,
      locked: true,
    },
    {
      header: 'Количество по заявке',
      key: 'requestQuantity',
      width: 20,
      locked: true,
    },
    {
      header: 'Уже получено',
      key: 'receivedQuantity',
      width: 16,
      locked: true,
    },
    {
      header: 'Остаток к получению',
      key: 'requestRest',
      width: 18,
      locked: true,
    },
    {
      header: 'Единица измерения проекта',
      key: 'unit',
      width: 22,
      locked: true,
    },
    {
      header: 'Наименование ТМЦ по факту поступления',
      key: 'actualName',
      width: 56,
      locked: false,
    },
    { header: 'Поступило', key: 'quantity', width: 16, locked: false },
    {
      header: 'Поступило в альтернативной единице',
      key: 'altQuantity',
      width: 28,
      locked: true,
    },
    {
      header: 'Альтернативная единица измерения',
      key: 'altUnit',
      width: 30,
      locked: true,
    },
    { header: 'Дата поступления', key: 'date', width: 18, locked: false },
    { header: 'Номер АПП', key: 'appNumber', width: 24, locked: false },
    { header: 'Дата АПП', key: 'appDate', width: 18, locked: false },
    {
      header: 'Заводской номер',
      key: 'factoryNumber',
      width: 22,
      locked: false,
    },
    {
      header: 'Завод-изготовитель',
      key: 'manufacturer',
      width: 26,
      locked: false,
    },
    {
      header: 'Партия плавки',
      key: 'heatBatch',
      width: 22,
      locked: false,
    },
    { header: 'АРВК заказчика', key: 'customerArvk', width: 22, locked: false },
    {
      header: 'Документ качества',
      key: 'qualityDocument',
      width: 28,
      locked: false,
    },
    {
      header: 'Паспорт / сертификат',
      key: 'certificate',
      width: 28,
      locked: false,
    },
    {
      header: 'Техническое решение / согласование',
      key: 'technicalDecision',
      width: 34,
      locked: false,
    },
    { header: 'Примечание', key: 'note', width: 34, locked: false },
    { header: 'Номер партии', key: 'orderCode', width: 22, locked: true },
  ]

  worksheet.columns = columns.map((column) => ({
    key: column.key,
    width: column.width,
  }))

  worksheet.getRow(5).values = columns.map((column) => column.header)
  worksheet.getRow(5).height = 28

  for (const line of lines) {
    const rowNumber = worksheet.rowCount + 1
    const factor = line.altUnitFactor
    worksheet.addRow({
      actualName: line.projectMaterialName,
      altQuantity:
        line.altUnit?.trim() &&
        factor != null &&
        Number.isFinite(factor) &&
        factor > 0
          ? { formula: `IF(J${rowNumber}="","",J${rowNumber}*${factor})` }
          : '',
      altUnit: line.altUnit ?? '',
      certificate: '',
      customerArvk: '',
      date: new Date(
        `${normalizeCalendarDate(line.date ?? '') ?? localDateInputValue()}T00:00:00.000Z`,
      ),
      factoryNumber: '',
      heatBatch: '',
      appNumber: line.appNumber ?? '',
      appDate: workbookCalendarDate(line.appDate),
      m15Number: line.m15Number ?? '',
      m15Date: workbookCalendarDate(line.m15Date),
      manufacturer: '',
      materialId: line.materialId ?? '',
      orderCode: line.orderCode ?? '',
      note: '',
      projectLineId: line.projectLineId,
      projectMaterialName: line.projectMaterialName,
      qualityDocument: '',
      quantity: '',
      receivedQuantity: line.receivedQuantity,
      requestId: line.requestId,
      requestQuantity: line.requestQuantity,
      requestRest: line.requestRest,
      technicalDecision: '',
      unit: line.unit,
    })
  }

  worksheet.eachRow((row, rowNumber) => {
    row.eachCell((cell, columnNumber) => {
      const isHeader = rowNumber <= 5
      const column = columns[columnNumber - 1]
      const locked = isHeader || column?.locked
      cell.protection = { locked: Boolean(locked) }

      cell.alignment = { vertical: 'middle', wrapText: true }
      if (
        !isHeader &&
        ['date', 'appDate', 'm15Date'].includes(column?.key ?? '')
      )
        cell.numFmt = 'dd-mm-yy'
      cell.border = {
        bottom: { style: 'thin', color: { argb: 'FFE2E8F0' } },
        left: { style: 'thin', color: { argb: 'FFE2E8F0' } },
        right: { style: 'thin', color: { argb: 'FFE2E8F0' } },
        top: { style: 'thin', color: { argb: 'FFE2E8F0' } },
      }

      if (rowNumber === 5) {
        cell.font = { bold: true, color: { argb: 'FF334155' } }
        cell.fill = {
          fgColor: { argb: 'FFF1F5F9' },
          pattern: 'solid',
          type: 'pattern',
        }
      } else if (locked) {
        cell.fill = {
          fgColor: { argb: 'FFF3F4F6' },
          pattern: 'solid',
          type: 'pattern',
        }
        cell.font = { color: { argb: 'FF64748B' } }
      } else {
        cell.fill = {
          fgColor: { argb: 'FFFFFFFF' },
          pattern: 'solid',
          type: 'pattern',
        }
      }
    })
  })

  worksheet.getCell('A4').font = { color: { argb: 'FF64748B' }, size: 11 }
  worksheet.getCell('A4').fill = {
    fgColor: { argb: 'FFF8FAFC' },
    pattern: 'solid',
    type: 'pattern',
  }

  worksheet.autoFilter = {
    from: 'A5',
    to: { row: worksheet.rowCount, column: columns.length },
  }
  await worksheet.protect('', {
    autoFilter: true,
    selectLockedCells: true,
    selectUnlockedCells: true,
  })
  const buffer = await workbook.xlsx.writeBuffer()
  return buffer
}

export function parseMaterialReceiptWorkbook(buffer: ArrayBuffer) {
  const workbook = XLSX.read(buffer, { type: 'array' })
  const sheetName = workbook.SheetNames[0]

  if (!sheetName) {
    return []
  }

  const sheet = workbook.Sheets[sheetName]
  if (!sheet) throw new Error('Лист Excel не найден')
  prepareImportCells(sheet, 4)
  const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, {
    defval: '',
    range: 4,
  })

  return rows.map((row, index) => {
    const parsed: MaterialReceiptImportRowInput = {
      actualName: '',
      altQuantity: null,
      altUnit: '',
      certificate: '',
      customerArvk: '',
      date: '',
      factoryNumber: '',
      heatBatch: '',
      appNumber: '',
      appDate: '',
      m15Number: '',
      m15Date: '',
      manufacturer: '',
      materialId: '',
      note: '',
      projectLineId: '',
      projectMaterialName: '',
      qualityDocument: '',
      quantity: null,
      receivedQuantity: null,
      requestId: '',
      requestQuantity: null,
      requestRest: null,
      rowNumber: index + 6,
      technicalDecision: '',
      unit: '',
    }

    for (const [rawHeader, value] of Object.entries(row)) {
      const field = receiptHeaderMap[normalizeWorkbookHeader(rawHeader)]

      if (!field) {
        continue
      }

      if (
        field === 'altQuantity' ||
        field === 'quantity' ||
        field === 'receivedQuantity' ||
        field === 'requestQuantity' ||
        field === 'requestRest'
      ) {
        parsed[field] = parseWorkbookOptionalNumber(value)
      } else if (
        field === 'date' ||
        field === 'appDate' ||
        field === 'm15Date'
      ) {
        parsed[field] = parseReceiptWorkbookDate(
          value,
          workbook.Workbook?.WBProps?.date1904 ?? false,
        )
      } else {
        parsed[field] = String(value).trim()
      }
    }

    return parsed
  })
}

function parseReceiptWorkbookDate(value: unknown, date1904: boolean): string {
  const text = String(value ?? '').trim()
  if (typeof value === 'number' && Number.isFinite(value)) {
    const parts = XLSX.SSF.parse_date_code(value, { date1904 }) as {
      y: number
      m: number
      d: number
    } | null
    if (parts) {
      const date = normalizeCalendarDate(`${parts.y}-${parts.m}-${parts.d}`)
      if (date) return date
    }
  }
  // Keep invalid input visible so the import can explain it, rather than
  // silently replacing an entered date with today's date.
  return normalizeCalendarDate(text) ?? text
}

function buildExportRows(
  lines: Array<SubobjectMaterialMetric>,
  ciphers: Array<string>,
) {
  const groups = new Map<string, Record<string, string | number>>()

  for (const line of lines) {
    const key = JSON.stringify([
      line.materialType ?? line.category,
      line.orderCode ?? '',
      line.materialId ?? '',
      line.projectMaterialName ?? '',
      line.normativeDocument ?? '',
      line.unit,
      line.material,
      line.unitWeight ?? '',
      line.alternativeUnit ?? '',
      line.alternativeUnitFactor ?? '',
    ])
    const row =
      groups.get(key) ??
      ({
        'Тип материала': line.materialType ?? line.category,
        'Наименование по проекту': line.projectMaterialName ?? '',
        'Номер партии': line.orderCode ?? '',
        'Нормативный документ': line.normativeDocument ?? '',
        'Ед. изм.': line.unit,
        Состав: line.material,
        'Масса единицы': line.unitWeight ?? '',
        'Альтернативная единица': line.alternativeUnit ?? '',
        'Альтернативных единиц на 1 основную': line.alternativeUnitFactor ?? '',
      } satisfies Record<string, string | number>)

    row[line.cipher] = line.plannedQuantity
    groups.set(key, row)
  }

  return Array.from(groups.values()).map((row) => {
    for (const cipher of ciphers) {
      row[cipher] ??= ''
    }

    return row
  })
}

function normalizeWorkbookHeader(value: string) {
  return value
    .trim()
    .toLocaleLowerCase('ru')
    .replace(/[()]/g, '')
    .replace(/[.\s-]+/g, '_')
    .replace(/^_+|_+$/g, '')
}

async function createWorkbook(
  rows: Array<Record<string, string | number>>,
  materialTypes: Array<WorkbookMaterialType>,
) {
  const headers = Object.keys(rows[0] ?? {})
  const workbook = new ExcelJS.Workbook()
  workbook.creator = 'Материалы'
  workbook.created = new Date()
  workbook.modified = new Date()

  const worksheet = workbook.addWorksheet('Проектная база', {
    views: [{ state: 'frozen', ySplit: 1 }],
  })
  worksheet.columns = headers.map((header) => ({
    header,
    key: header,
    width: getWorkbookColumnWidth(header),
    ...(header === 'Номер партии' ? { style: { numFmt: '@' } } : {}),
  }))
  worksheet.getRow(1).font = { bold: true }
  worksheet.getRow(1).height = 24

  for (const row of rows) {
    worksheet.addRow(headers.map((header) => row[header] ?? ''))
  }

  worksheet.eachRow((row) => {
    row.eachCell((cell) => {
      cell.alignment = { vertical: 'middle', wrapText: true }
      cell.border = {
        bottom: { style: 'thin', color: { argb: 'FFE5E7EB' } },
        left: { style: 'thin', color: { argb: 'FFE5E7EB' } },
        right: { style: 'thin', color: { argb: 'FFE5E7EB' } },
        top: { style: 'thin', color: { argb: 'FFE5E7EB' } },
      }
    })
  })
  worksheet.getRow(1).fill = {
    fgColor: { argb: 'FFF8FAFC' },
    pattern: 'solid',
    type: 'pattern',
  }

  worksheet.autoFilter = {
    from: 'A1',
    to: { row: worksheet.rowCount, column: headers.length },
  }
  const referenceSheet = workbook.addWorksheet('Справочники')
  referenceSheet.state = 'veryHidden'
  referenceSheet.columns = [
    { header: 'Тип материала', key: 'name', width: 42 },
    { header: 'Описание', key: 'description', width: 90 },
  ]
  const normalizedTypes = uniqueMaterialTypes(materialTypes)
  for (const type of normalizedTypes) {
    referenceSheet.addRow({
      description: type.description ?? '',
      name: type.name,
    })
  }

  applyMaterialTypeValidation(worksheet, normalizedTypes.length)

  const buffer = await workbook.xlsx.writeBuffer()
  return buffer
}

function uniqueMaterialTypes(materialTypes: Array<WorkbookMaterialType>) {
  const seen = new Set<string>()
  const result: Array<WorkbookMaterialType> = []

  for (const type of materialTypes) {
    const name = type.name.trim()
    const key = name.toLocaleLowerCase('ru')

    if (name.length === 0 || seen.has(key)) {
      continue
    }

    seen.add(key)
    result.push({ description: type.description ?? '', name })
  }

  return result
}

function applyMaterialTypeValidation(
  worksheet: ExcelJS.Worksheet,
  materialTypesCount: number,
) {
  if (materialTypesCount === 0) {
    return
  }

  const typeColumnIndex = fixedExportHeaders.indexOf('Тип материала') + 1
  const typeColumnLetter = worksheet.getColumn(typeColumnIndex).letter
  const formulaRange = `'Справочники'!$A$2:$A$${materialTypesCount + 1}`

  ;(worksheet as WorksheetWithRangeValidations).dataValidations.add(
    `${typeColumnLetter}2:${typeColumnLetter}1000`,
    {
      allowBlank: true,
      error: 'Выберите тип материала из выпадающего списка.',
      errorStyle: 'warning',
      errorTitle: 'Тип материала',
      formulae: [formulaRange],
      showErrorMessage: true,
      type: 'list',
    },
  )
}

function getWorkbookColumnWidth(header: string) {
  if (header === 'Наименование по проекту') {
    return 54
  }

  if (header === 'Тип материала') {
    return 32
  }

  if (header === 'Нормативный документ') {
    return 26
  }

  if (header === 'Состав') {
    return 20
  }

  if (header.length > 18) {
    return 18
  }

  return 14
}

function parseWorkbookNumber(value: unknown) {
  const parsed =
    typeof value === 'number'
      ? value
      : Number(String(value).trim().replace(',', '.'))

  return Number.isFinite(parsed) && parsed > 0 ? parsed : null
}

function parseWorkbookOptionalNumber(value: unknown) {
  const raw = String(value).trim()

  if (raw.length === 0) {
    return null
  }

  const parsed =
    typeof value === 'number'
      ? value
      : Number(raw.replace(/\s/g, '').replace(',', '.'))

  return Number.isFinite(parsed) ? parsed : null
}
