import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import {
  builtinQualityTemplate,
  createQualityTemplateStore,
  qualityTemplateStores,
} from './quality-print-store.server'
import { createQualityPrintHandler } from './quality-print-api.server'
import { expect, it, vi } from 'vitest'
import { createDocumentRenderer } from './document-archive.server'
import { buildDocumentRegistry } from './document-registry'
import { documentRegistryFixture } from './document-registry.fixtures'
import { buildM11Data, m11Workbook } from './m11-print.server'
import { readPrintWorkbook } from './request-print-excel.server'
import { createRequestPrintHandler } from './request-print-api.server'

it('prints a whole M-11 from any row, keeping split movements, partial quantities and signatures on the same form', async () => {
  const ws = documentRegistryFixture()
  const issue = ws.materialIssues[0]!
  const first = {
    ...issue,
    receiver: 'Мастер',
    m11: {
      organization: 'ООО Строй',
      okpo: '00123456',
      requestedQuantity: 12,
      constructionObject: 'Участок 8',
    },
  }
  ws.materialIssues = [
    first,
    {
      ...first,
      id: 'early',
      quantity: 5,
      beforeInspection: { reason: 'Срочно' },
      siteReturns: [{ quantity: 2 }],
    },
    {
      ...first,
      id: 'second',
      receiptId: 'receipt-2',
      projectLineId: 'line-second-cipher',
      quantity: 1,
      m11: { ...first.m11, requestedQuantity: 1 },
    },
    { ...issue, id: 'different', date: '2025-01-03', quantity: 100 },
  ]
  const data = buildM11Data(ws, 'second')
  expect(data.rows).toHaveLength(2)
  expect(data.rows[0]).toMatchObject({
    issued: 7,
    requested: 12,
    object: 'Участок 8',
  })
  expect(data.rows[1]).toMatchObject({ issued: 1, requested: 1 })
  const doc = buildDocumentRegistry(ws).documents.find(
    (d) => d.target?.kind === 'issue' && d.date === issue.date,
  )!
  expect(doc.label).toContain('М-11 №ПМ-1')
  const render = await createDocumentRenderer(ws, [doc.target!], {
    load: () => builtinQualityTemplate('m11'),
    save: vi.fn(),
  })
  const book = await readPrintWorkbook(await render(doc.target!))
  const sheet = book.getWorksheet('М-11')!
  expect(sheet.getCell('C9').value).toBe(12)
  expect(sheet.getCell('D9').value).toBe(7)
  expect(sheet.getCell('E9').value).toBe('Участок 8')
  expect(sheet.getCell('E3').text).toContain('00123456')
  expect(sheet.getCell('A23').text).toContain('Мастер')
})

it('prints old unnumbered issues individually and keeps custom units and unknown requested amounts', async () => {
  const ws = documentRegistryFixture()
  const issue = {
    ...ws.materialIssues[0]!,
    document: '',
    projectUnit: 'компл.',
  }
  ws.materialIssues = [issue, { ...issue, id: 'other', quantity: 8 }]
  const data = buildM11Data(ws, 'issue')
  expect(data.rows).toEqual([
    {
      issued: 2,
      requested: null,
      name: 'Клапан',
      unit: 'компл.',
      object: 'ТКМ5',
    },
  ])
  const sheet = (
    await readPrintWorkbook(
      await m11Workbook(data, await builtinQualityTemplate('m11')),
    )
  ).worksheets[0]!
  expect(sheet.getCell('C9').value).toBeNull()
  expect(sheet.getCell('C8').value).toBe('компл.')
  expect(sheet.getCell('D8').value).toBe('компл.')
  expect(sheet.getCell('D9').value).toBe(2)
})

it('exports the saved revision as a PDF and Excel bundle without loading the request template', async () => {
  const snapshot = documentRegistryFixture()
  const workspace = {
    load: async () => ({ workspace: snapshot, revision: 'saved' }),
    save: vi.fn(),
  }
  const templates = { load: vi.fn(), save: vi.fn() }
  const convert = vi.fn(async (_bytes: Buffer) => Buffer.from('%PDF-test'))
  const handler = createRequestPrintHandler(
    { workspace, templates, convert },
    { load: () => builtinQualityTemplate('m11'), save: vi.fn() },
  )
  const print = (revision: string) =>
    handler(
      new Request('http://localhost/api/request-print', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'print-m11',
          entryId: 'issue',
          format: 'bundle',
          workspaceRevision: revision,
        }),
      }),
    )
  expect((await print('stale')).status).toBe(409)
  expect(convert).not.toHaveBeenCalled()
  const response = await print('saved')
  expect(response.status).toBe(200)
  const bundle = await response.json()
  expect(bundle.name).toBe('М-11 №ПМ-1')
  expect(bundle.pdf).toBe(Buffer.from('%PDF-test').toString('base64'))
  expect(Buffer.from(bundle.excel, 'base64')).toEqual(convert.mock.calls[0]![0])
  expect(templates.load).not.toHaveBeenCalled()
  expect(workspace.save).not.toHaveBeenCalled()
})

it('saves one editable template and expands only the issued units in operation and registry exports', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'materials-m11-settings-'))
  try {
    const store = createQualityTemplateStore(dir, 'm11')
    const ws = documentRegistryFixture()
    const first = ws.materialIssues[0]!
    ws.materialIssues = ['м', 'компл.', 'м', 'шт.', 'ШТ', 'упак.'].map(
      (unit, i) => ({
        ...first,
        id: 'issue-' + i,
        receiptId: 'receipt-' + i,
        projectUnit: unit,
        quantity: i + 0.5,
        m11: { requestedQuantity: i + 2, constructionObject: 'ТКМ5' },
      }),
    )
    const workspace = {
      load: async () => ({ workspace: ws, revision: 'current' }),
      save: vi.fn(),
    }
    const convert = vi.fn(async (_bytes: Buffer) => Buffer.from('%PDF-test'))
    const settings = createQualityPrintHandler(
      { workspace, convert, templates: qualityTemplateStores },
      store,
    )
    const template = await store.load()
    const book = await readPrintWorkbook(Buffer.from(template.base64, 'base64'))
    const sheet = book.worksheets[0]!
    sheet.getCell('A1').value = 'Накладная участка № {значение}'
    sheet.getCell('E4').value = 'Номер выдачи: {значение}'
    const config = structuredClone(template.config)
    config.fields.number!.push('E4')
    const url = 'http://localhost/api/quality-print'
    const post = (body: object) =>
      new Request(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      })
    const body = {
      kind: 'm11',
      action: 'save',
      fileName: 'Участок.xlsx',
      config,
      base64: Buffer.from(await book.xlsx.writeBuffer()).toString('base64'),
      expectedRevision: template.revision,
    }
    expect((await settings(post(body))).status).toBe(200)
    expect(
      (await settings(post({ ...body, fileName: 'Из другой вкладки.xlsx' })))
        .status,
    ).toBe(409)
    const reopened = await (
      await settings(new Request(url + '?kind=m11'))
    ).json()
    expect(reopened.fileName).toBe(body.fileName)
    expect(reopened.config).toEqual(config)
    expect((await settings(post({ ...body, action: 'preview' }))).status).toBe(
      200,
    )
    const preview = (await readPrintWorkbook(convert.mock.calls[0]![0]))
      .worksheets[0]!
    expect(
      ['C8', 'D8', 'E8', 'F8'].map((address) => preview.getCell(address).value),
    ).toEqual(['шт', 'м', 'шт', 'м'])
    const issuePrint = createRequestPrintHandler(
      { workspace, templates: { load: vi.fn(), save: vi.fn() }, convert },
      store,
    )
    const result = await issuePrint(
      post({
        action: 'print-m11',
        format: 'xlsx',
        workspaceRevision: 'current',
        entryId: 'issue-1',
      }),
    )
    expect(result.status).toBe(200)
    const target = { kind: 'issue', entryId: 'issue-0' } as const
    const render = await createDocumentRenderer(ws, [target], store)
    for (const bytes of [
      Buffer.from(await result.arrayBuffer()),
      await render(target),
    ]) {
      const printed = (await readPrintWorkbook(bytes)).worksheets[0]!
      expect(printed.getCell('A1').text).toBe('Накладная участка № ПМ-1')
      expect(printed.getCell('K4').text).toBe('Номер выдачи: ПМ-1')
      const units = ['м', 'компл.', 'шт.', 'упак.']
      expect(printed.getRow(8).values).toEqual(expect.arrayContaining(units))
      expect(
        Array.from({ length: 8 }, (_, i) => printed.getCell(8, 3 + i).value),
      ).toEqual([...units, ...units])
      expect(printed.getCell('F14').value).toBe(7)
      expect(printed.getCell('J14').value).toBe(5.5)
      expect(printed.getCell('H14').value).toBeNull()
      expect(printed.getCell('K14').value).toBe('ТКМ5')
      expect(printed.getCell('C7').master.address).toBe(
        printed.getCell('F7').master.address,
      )
      expect(printed.pageSetup.printArea).toBe('A1:K23')
    }
    expect(workspace.save).not.toHaveBeenCalled()
  } finally {
    await rm(dir, { recursive: true, force: true })
  }
})
