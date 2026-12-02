import { describe, expect, it, vi } from 'vitest'
import * as XLSX from 'xlsx'
import ExcelJS from 'exceljs'

import {
  createMaterialRequestTemplateWorkbook,
  createMaterialReceiptTemplateWorkbook,
  createProjectMaterialsExportWorkbook,
  createProjectMaterialsTemplateWorkbook,
  parseMaterialReceiptWorkbook,
  parseMaterialRequestWorkbook,
  parseProjectMaterialsWorkbook,
} from './excel'
import { validateImportDraft } from './domain'

// ExcelJS omits the default locked=true protection when reading a workbook.
function isCellLocked(cell: { protection?: { locked?: boolean } }) {
  return cell.protection?.locked !== false
}

function workbookFromRows(rows: Array<Record<string, string | number>>) {
  const workbook = XLSX.utils.book_new()
  const sheet = XLSX.utils.json_to_sheet(rows)
  XLSX.utils.book_append_sheet(workbook, sheet, 'Проектная база')

  return XLSX.write(workbook, {
    bookType: 'xlsx',
    type: 'array',
  }) as ArrayBuffer
}

describe('materials Excel import', () => {
  it('reads the old order code header as a batch number', () => {
    const rows = parseProjectMaterialsWorkbook(
      workbookFromRows([
        {
          'Наименование по проекту': 'Труба',
          'Код заказа': '0017',
          'Ед. изм.': 'м',
          ТК1: 5,
        },
      ]),
    )
    expect(rows).toHaveLength(1)
    expect(rows[0]).toMatchObject({ orderCode: '0017', cipher: 'ТК1' })
  })

  it('distinguishes a formula error in the unit weight column from a blank weight', () => {
    const workbook = XLSX.utils.book_new()
    const sheet = XLSX.utils.aoa_to_sheet([
      ['Наименование по проекту', 'Ед. изм.', 'Вес ед.', 'ТК1', 'ТК2'],
      ['Труба', 'м', null, 2, 4],
      ['Отвод', 'шт', null, 3],
    ])
    sheet.C2 = { t: 'e', v: 7, f: '1/0' }
    XLSX.utils.book_append_sheet(workbook, sheet, 'Материалы')
    const draft = validateImportDraft(
      parseProjectMaterialsWorkbook(
        XLSX.write(workbook, { type: 'array', bookType: 'xlsx' }),
      ),
    )
    expect(draft.summary).toMatchObject({ validRows: 1, errorRows: 2 })
    for (const row of draft.rows.slice(0, 2)) {
      expect(row.errors.join(' ')).toContain(
        'Некорректная масса единицы «#DIV/0!»',
      )
    }
    expect(draft.rows[2]).toMatchObject({ unitWeight: null, errors: [] })
  })

  it('imports a filled template with explicit cipher and quantity when no ciphers are configured', async () => {
    const buffer = await createProjectMaterialsTemplateWorkbook(
      [],
      [{ name: 'Трубы' }],
    )
    expect(parseProjectMaterialsWorkbook(buffer)).toEqual([])
    const workbook = new ExcelJS.Workbook()
    await workbook.xlsx.load(buffer)
    const sheet = workbook.getWorksheet('Проектная база')!
    const headers = sheet.getRow(1).values as Array<string>
    expect(headers).not.toContain('ID материала')
    const values = {
      'Тип материала': 'Трубы',
      'Наименование по проекту': 'Труба 23х7',
      'Номер партии': '0017',
      'Ед. изм.': 'м',
      Шифр: 'ТКМ-5',
      Количество: 2.5,
    }
    for (const [header, value] of Object.entries(values)) {
      expect(headers).toContain(header)
      sheet.getRow(2).getCell(headers.indexOf(header)).value = value
    }
    const draft = validateImportDraft(
      parseProjectMaterialsWorkbook(await workbook.xlsx.writeBuffer()),
    )
    expect(draft.summary.errorRows).toBe(0)
    expect(sheet.getColumn(headers.indexOf('Номер партии')).numFmt).toBe('@')
    expect(draft.rows).toHaveLength(1)
    expect(draft.rows[0]).toMatchObject({
      cipher: 'ТКМ-5',
      orderCode: '0017',
      projectMaterialName: 'Труба 23х7',
      quantity: 2.5,
      unit: 'м',
    })
  })

  it('keeps separate quantity columns for configured ciphers', async () => {
    const buffer = await createProjectMaterialsTemplateWorkbook(
      ['ТК1', 'ТК2'],
      [],
    )
    const workbook = new ExcelJS.Workbook()
    await workbook.xlsx.load(buffer)
    const sheet = workbook.getWorksheet('Проектная база')!
    const headers = sheet.getRow(1).values as Array<string>
    expect(headers).not.toContain('Шифр')
    const values = {
      'Наименование по проекту': 'Отвод 23х7',
      'Ед. изм.': 'шт',
      ТК1: 2,
      ТК2: 3,
    }
    for (const [header, value] of Object.entries(values)) {
      expect(headers).toContain(header)
      sheet.getRow(2).getCell(headers.indexOf(header)).value = value
    }
    const code = sheet.getRow(2).getCell(headers.indexOf('Номер партии'))
    code.value = 42
    code.numFmt = '00000'
    const draft = validateImportDraft(
      parseProjectMaterialsWorkbook(await workbook.xlsx.writeBuffer()),
    )
    expect(draft.rows.map((row) => row.orderCode)).toEqual(['00042', '00042'])
    expect(draft.summary.errorRows).toBe(0)
    expect(
      draft.rows.map(({ cipher, quantity }) => ({ cipher, quantity })),
    ).toEqual([
      { cipher: 'ТК1', quantity: 2 },
      { cipher: 'ТК2', quantity: 3 },
    ])
  })

  it('round-trips alternative units and factors separately for otherwise equal materials', async () => {
    const lines = [2.5, 4].map((alternativeUnitFactor) => ({
      project: 'Проект',
      cipher: 'ТК1',
      category: 'Трубы',
      material: 'Сталь',
      projectMaterialName: 'Труба',
      unit: 'м',
      alternativeUnit: 'кг',
      alternativeUnitFactor,
      plannedQuantity: 3,
      requested: 0,
      received: 0,
      qcPending: 0,
      accepted: 0,
      issued: 0,
      returned: 0,
      writtenOff: 0,
    }))
    const buffer = await createProjectMaterialsExportWorkbook(
      lines,
      ['ТК1'],
      [],
    )
    const imported = validateImportDraft(parseProjectMaterialsWorkbook(buffer))
    expect(imported.summary.errorRows).toBe(0)
    expect(
      imported.rows.map((row) => ({
        unit: row.alternativeUnit,
        factor: row.alternativeUnitFactor,
        quantity: row.quantity,
      })),
    ).toEqual([
      { unit: 'кг', factor: 2.5, quantity: 3 },
      { unit: 'кг', factor: 4, quantity: 3 },
    ])
  })
  it('round-trips separate order codes for the same material and cipher', async () => {
    const positions = ['', '0017', 'ЗК-02'].map((orderCode, index) => ({
      project: 'Объект',
      category: 'Трубы',
      cipher: 'ТК1',
      material: 'Сталь',
      projectMaterialName: 'Труба',
      unit: 'м',
      orderCode,
      plannedQuantity: index + 1,
      requested: 0,
      received: 0,
      qcPending: 0,
      accepted: 0,
      issued: 0,
      returned: 0,
      writtenOff: 0,
    }))
    const buffer = await createProjectMaterialsExportWorkbook(
      positions,
      ['ТК1'],
      [],
    )
    const draft = validateImportDraft(parseProjectMaterialsWorkbook(buffer))
    expect(draft.summary.duplicateRows).toBe(0)
    expect(draft.rows.map((row) => [row.orderCode, row.quantity])).toEqual([
      ['', 1],
      ['0017', 2],
      ['ЗК-02', 3],
    ])
  })
  it('generates request formulas from the material conversion', async () => {
    const buffer = await createMaterialRequestTemplateWorkbook({
      cipher: 'ТК1',
      materialType: 'Трубы',
      lines: [
        {
          lineId: 'line-0',
          unit: 'м',
          alternativeUnit: 'кг',
          alternativeUnitFactor: 2.5,
          plannedQuantity: 10,
          requestBalance: 10,
        },
        { lineId: 'line-1', unit: 'м', plannedQuantity: 5, requestBalance: 5 },
      ],
    })
    const workbook = new ExcelJS.Workbook()
    await workbook.xlsx.load(buffer)
    const sheet = workbook.getWorksheet('Заявка')!
    expect(sheet.getCell('J6').value).toMatchObject({
      formula: 'IF(H6="","",H6*2.5)',
    })
    expect(sheet.getCell('K6').value).toBe('кг')
    expect(sheet.getCell('J7').value).toBe('')
    expect(isCellLocked(sheet.getCell('J6'))).toBe(true)
    expect(isCellLocked(sheet.getCell('K6'))).toBe(true)
    expect(sheet.getCell('H6').protection.locked).toBe(false)
  })
  it('keeps every type in a mixed request template without changing quantity input columns', async () => {
    const buffer = await createMaterialRequestTemplateWorkbook({
      cipher: 'ТК1',
      materialType: 'Трубы, Детали',
      lines: [
        {
          lineId: 'pipe',
          orderCode: '00017-A',
          materialType: 'Трубы',
          projectMaterialName: 'Труба',
          unit: 'м',
          plannedQuantity: 10,
          requestBalance: 10,
        },
        {
          lineId: 'bend',
          materialType: 'Детали',
          projectMaterialName: 'Отвод',
          unit: 'шт',
          plannedQuantity: 5,
          requestBalance: 5,
        },
      ],
    })
    const book = new ExcelJS.Workbook()
    await book.xlsx.load(buffer)
    const sheet = book.getWorksheet('Заявка')!
    expect(sheet).toMatchObject({
      autoFilter: 'A5:N7',
      sheetProtection: { sheet: true, autoFilter: true },
    })
    expect(sheet.getCell('N5').value).toBe('Номер партии')
    expect(isCellLocked(sheet.getCell('N6'))).toBe(true)
    expect(
      parseMaterialRequestWorkbook(buffer).map((row) => row.orderCode),
    ).toEqual(['00017-A', ''])
    expect([sheet.getCell('M6').value, sheet.getCell('M7').value]).toEqual([
      'Трубы',
      'Детали',
    ])
    expect(sheet.getCell('H6').protection.locked).toBe(false)
    expect(sheet.getCell('H7').protection.locked).toBe(false)
  })
  it('makes receipt alternatives calculated, protected columns while leaving receipt inputs editable', async () => {
    const line = {
      projectLineId: 'line-0',
      requestId: 'request-0',
      projectMaterialName: 'Труба',
      unit: 'м',
      requestQuantity: 10,
      receivedQuantity: 2,
      requestRest: 8,
    }
    const buffer = await createMaterialReceiptTemplateWorkbook({
      requestNumber: 'TEST',
      lines: [
        { ...line, orderCode: '00042', altUnit: 'кг', altUnitFactor: 2.5 },
        line,
      ],
    })
    const workbook = new ExcelJS.Workbook()
    await workbook.xlsx.load(buffer)
    const sheet = workbook.getWorksheet('Получение')!
    expect(sheet.getCell('X5').value).toBe('Номер партии')
    expect(parseMaterialReceiptWorkbook(buffer)[0]).toMatchObject({
      orderCode: '00042',
      heatBatch: '',
    })
    expect(sheet.getCell('K6').value).toMatchObject({
      formula: 'IF(J6="","",J6*2.5)',
    })
    expect(sheet.getCell('L6').value).toBe('кг')
    expect(sheet.getCell('K7').value).toBe('')
    expect(isCellLocked(sheet.getCell('K6'))).toBe(true)
    expect(isCellLocked(sheet.getCell('L6'))).toBe(true)
    expect(sheet.getCell('J6').protection.locked).toBe(false)
    expect(sheet.getCell('N6').protection.locked).toBe(false)
  })
  it('recognizes short dotted headers and skips rows without cipher quantities', () => {
    const rows = parseProjectMaterialsWorkbook(
      workbookFromRows([
        {
          'Тип материала': 'Оборудование',
          'ID материала': 'EQ-1',
          'Наименование по проекту': 'Элементы этажерки 5.3.0',
          Документ: 'СП-1',
          'Ед. изм.': 'шт',
          Материал: '09Г2С',
          'Масса единицы': 12.5,
          '300-ТХ-1': '',
          '400-КМ-2': 1,
        },
        {
          'Тип материала': 'Трубопровод',
          'ID материала': 'PIPE-1',
          'Наименование по проекту': 'Труба 57',
          Документ: 'ГОСТ',
          'Ед. изм.': 'м',
          Материал: '20',
          '300-ТХ-1': '',
          '400-КМ-2': '',
        },
      ]),
    )

    expect(rows).toHaveLength(1)
    expect(rows[0]).toMatchObject({
      cipher: '400-КМ-2',
      projectMaterialName: 'Элементы этажерки 5.3.0',
      unit: 'шт',
      quantity: 1,
    })
  })
})

describe('receipt Excel dates', () => {
  const line = {
    projectLineId: 'line-0',
    requestId: 'request-0',
    projectMaterialName: 'Труба',
    unit: 'м',
    requestQuantity: 10,
    receivedQuantity: 0,
    requestRest: 10,
  }

  it('prefills an editable local calendar date and preserves a date selected in the form', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    // Local midnight must not turn into the previous UTC day.
    vi.setSystemTime(new Date(2026, 9, 20, 0, 15))
    try {
      const buffer = await createMaterialReceiptTemplateWorkbook({
        requestNumber: 'TEST',
        lines: [
          line,
          {
            ...line,
            date: '2026-07-13',
            appNumber: 'АПП-1',
            appDate: '2026-07-12',
            m15Number: 'М15-1',
            m15Date: '2026-07-13',
          },
        ],
      })
      const workbook = new ExcelJS.Workbook()
      await workbook.xlsx.load(buffer)
      const sheet = workbook.getWorksheet('Получение')!
      expect(sheet.getCell('M6').value).toEqual(
        new Date('2026-10-20T00:00:00Z'),
      )
      expect(sheet.getCell('M6').numFmt).toBe('dd-mm-yy')
      expect(sheet.getCell('O7').value).toEqual(
        new Date('2026-07-12T00:00:00Z'),
      )
      expect(sheet.getCell('O7').numFmt).toBe('dd-mm-yy')
      expect(sheet.getRow(5).values).not.toContain('Номер М-15')
      expect(sheet.getCell('M6').protection.locked).toBe(false)
      expect(
        parseMaterialReceiptWorkbook(buffer).map((row) => row.date),
      ).toEqual(['2026-10-20', '2026-07-13'])
      expect(parseMaterialReceiptWorkbook(buffer)[1]).toMatchObject({
        appNumber: 'АПП-1',
        appDate: '2026-07-12',
        m15Number: '',
        m15Date: '',
      })
      expect(
        parseMaterialReceiptWorkbook(buffer).every(
          (row) => row.quantity === null,
        ),
      ).toBe(true)
    } finally {
      vi.useRealTimers()
    }
  })

  it.each([false, true])(
    'reads native Excel dates with date1904=%s',
    async (date1904) => {
      const workbook = new ExcelJS.Workbook()
      workbook.properties.date1904 = date1904
      const sheet = workbook.addWorksheet('Получение')
      sheet.getRow(5).values = ['ID заявки', 'Дата поступления']
      sheet.getRow(6).values = ['request-0', new Date('2026-07-13T23:00:00Z')]
      sheet.getCell('B6').numFmt = 'dd.mm.yyyy'
      const rows = parseMaterialReceiptWorkbook(
        await workbook.xlsx.writeBuffer(),
      )
      expect(rows[0]!.date).toBe('2026-07-13')
    },
  )

  it.each([
    ['20.10.2026', '2026-10-20'],
    [' 1.2.2026 ', '2026-02-01'],
    ['2026-07-13', '2026-07-13'],
    ['29.02.2024', '2024-02-29'],
    [42785.75, '2017-02-19'],
    ['', ''],
    ['31.02.2026', '31.02.2026'],
    ['29.02.2026', '29.02.2026'],
    ['2026-13-01', '2026-13-01'],
    [60, '60'], // Excel's fictitious 29 February 1900 is not a real date.
    [-1, '-1'],
  ])(
    'normalizes %s while preserving invalid input for validation',
    async (input, expected) => {
      const workbook = new ExcelJS.Workbook()
      const sheet = workbook.addWorksheet('Получение')
      sheet.getRow(5).values = ['ID заявки', 'Дата поступления']
      sheet.getRow(6).values = ['request-0', input]
      expect(
        parseMaterialReceiptWorkbook(await workbook.xlsx.writeBuffer())[0]!
          .date,
      ).toBe(expected)
    },
  )
})
