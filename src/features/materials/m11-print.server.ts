import { fillQualityPrintWorkbook } from './quality-print-excel.server'
import { decodeTemplate } from './request-print-store.server'
import type { QualityPrintTemplate, QualityPrintData } from './quality-print'
import { normalizeCalendarDate } from './calendar-date'
import { normalizeDocumentNumber } from './document-number'
import { m11DetailsSchema } from './material-issues'
import { getProjectLineId } from './project-material-data'
import type { SubobjectMaterialMetric } from './types'
import type { WorkspaceSnapshot } from './workspace-snapshot'

type MaterialRow = {
  name: string
  unit: string
  requested: number | null
  issued: number
  object: string
}
const text = (value: unknown) => (typeof value === 'string' ? value : '')

export function buildM11Data(workspace: WorkspaceSnapshot, entryId: string) {
  const selected = workspace.materialIssues.find(
    (issue) => issue.id === entryId,
  )
  if (!selected) throw new Error('Выдача не найдена. Обновите список.')
  const issues = selected.document
    ? workspace.materialIssues.filter(
        (issue) =>
          issue.document === selected.document && issue.date === selected.date,
      )
    : [selected]
  const receipts = new Map(workspace.materialReceipts.map((r) => [r.id, r]))
  const requests = new Map(workspace.materialRequests.map((r) => [r.id, r]))
  const lines = new Map(
    workspace.lines.map((raw) => [
      getProjectLineId(raw as unknown as SubobjectMaterialMetric),
      raw,
    ]),
  )
  const rows = new Map<string, MaterialRow>()
  for (const issue of issues) {
    const receipt = receipts.get(issue.receiptId)
    const lineId = text(issue.projectLineId) || text(receipt?.projectLineId)
    const line = lines.get(lineId)
    const request = requests.get(receipt?.requestId ?? '')
    const details = m11DetailsSchema.optional().parse(issue.m11)
    if (
      typeof issue.quantity !== 'number' ||
      !Number.isFinite(issue.quantity) ||
      issue.quantity <= 0
    )
      throw new Error('Проверьте количество выданного материала.')
    // One selection can produce two stock movements (approved and before inspection).
    // They carry the same requested total and retain their original issued amounts after a return.
    const key = JSON.stringify([issue.receiptId || issue.id, lineId])
    const row = rows.get(key)
    if (row) {
      row.issued = Number((row.issued + issue.quantity).toPrecision(15))
    } else {
      rows.set(key, {
        name:
          text(receipt?.actualName) ||
          text(line?.projectMaterialName) ||
          text(request?.projectMaterialName) ||
          text(line?.material),
        unit:
          text(issue.projectUnit) ||
          text(receipt?.projectUnit) ||
          text(line?.unit) ||
          text(request?.projectUnit),
        requested: details?.requestedQuantity ?? null,
        issued: issue.quantity,
        object:
          details?.constructionObject ??
          (text(line?.cipher) || text(request?.cipher) || text(line?.project)),
      })
    }
  }
  const header = m11DetailsSchema.optional().parse(issues[0]?.m11)
  return {
    number: text(selected.document),
    date: text(selected.date),
    organization: header?.organization ?? '',
    okpo: header?.okpo ?? '',
    requestedBy: header?.requestedBy ?? '',
    authorizedBy: header?.authorizedBy ?? '',
    through: header?.through ?? '',
    issuedBy: header?.issuedBy ?? '',
    receiver: [
      ...new Set(issues.map((issue) => text(issue.receiver)).filter(Boolean)),
    ].join(', '),
    rows: [...rows.values()],
  }
}

export async function m11Workbook(
  data: ReturnType<typeof buildM11Data>,
  template: QualityPrintTemplate,
) {
  const { rows, ...headers } = data
  const values: QualityPrintData = {
    fields: {
      ...headers,
      number: normalizeDocumentNumber(data.number),
      date:
        normalizeCalendarDate(data.date)?.split('-').reverse().join('.') ||
        data.date,
    },
    materials: rows.map((row, i) => ({ ...row, index: i + 1 })),
    documents: [],
  }
  return fillQualityPrintWorkbook(
    decodeTemplate(template.base64),
    template.config,
    values,
    'm11',
  )
}
