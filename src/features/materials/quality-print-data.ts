import { formatCalendarDate } from './calendar-date'
import {
  receiptDocumentLabel,
  receiptDocumentNumberLabel,
} from './receipt-documents'
import { normalizeDocumentNumber, requestNumberLabel } from './document-number'
import { getOperationAlternative, getOperationConversion } from './domain'
import type { SubobjectMaterialMetric } from './types'
import type { WorkspaceSnapshot } from './workspace-snapshot'
import type { QualityPrintData, QualityPrintKind } from './quality-print'
import {
  indexInspectionMaterials,
  inspectionSourceRevision,
  acceptedAfterInspection,
  rejectedByAct,
  isPartiallyRejectedAct,
  inspectionMaterialName,
  resultLabels,
} from './quality-workflow'

const dateText = (value: string | null) => formatCalendarDate(value, '')
export function buildQualityPrintData(
  workspace: WorkspaceSnapshot,
  caseId: string,
  revisionNumber: number,
  kind: QualityPrintKind,
): QualityPrintData {
  const entry = workspace.qualityWorkflow?.cases.find(
    (item) => item.id === caseId,
  )
  const selectedRevision = entry?.revisions.find(
    (item) => item.revision === revisionNumber,
  )
  if (!entry || !selectedRevision)
    throw new Error('Документ или ревизия не найдены.')
  const revision =
    kind === 'zni'
      ? inspectionSourceRevision(entry, selectedRevision)
      : selectedRevision
  const { zni, avk } = revision
  if (kind === 'avk' && !avk) throw new Error('АВК этой ревизии ещё не создан.')
  const materialName = (row: (typeof zni.rows)[number]) =>
    inspectionMaterialName(row, kind === 'avk' ? avk : null)
  const lines = workspace.lines as unknown as Array<SubobjectMaterialMetric>
  const projectLines = indexInspectionMaterials(lines)
  const acceptedAct = kind === 'avk'
  const materials = zni.rows
    .filter((row) => !acceptedAct || acceptedAfterInspection(revision, row) > 0)
    .map((row, index) => {
      const accepted = acceptedAct
        ? acceptedAfterInspection(revision, row)
        : row.accepted
      const receipt = workspace.materialReceipts.find(
        (item) => item.id === row.receiptId,
      )
      const previous = {
        quantity: Number(receipt?.quantity ?? row.presented),
        projectUnit: row.unit,
        altUnit: String(receipt?.altUnit ?? row.altUnit),
        altUnitFactor:
          (receipt?.altUnitFactor as number | null | undefined) ??
          row.altUnitFactor,
        altQuantity: (receipt?.altQuantity as number | null) ?? null,
      }
      const conversion = getOperationConversion(
        projectLines.get(row.projectLineId),
        row.unit,
        previous,
      )
      const alternative = getOperationAlternative(
        acceptedAct ? accepted : row.presented,
        conversion,
        previous,
      )
      const acceptedAlternative = getOperationAlternative(
        accepted,
        conversion,
        row.accepted === null ? null : previous,
      )
      if (alternative.error || acceptedAlternative.error)
        throw new Error(alternative.error || acceptedAlternative.error)
      return {
        index: index + 1,
        name: materialName(row),
        cipher: row.cipher,
        orderCode: projectLines.get(row.projectLineId)?.orderCode ?? '',
        factoryNumber: row.factoryNumber,
        heatBatch: row.heatBatch,
        quantity: acceptedAct ? accepted : row.presented,
        accepted,
        unit: row.unit,
        altQuantity: alternative.altQuantity,
        altAccepted: acceptedAlternative.altQuantity,
        altUnit: alternative.altUnit,
        document: row.document,
        alloy: row.alloy,
        remarks: row.remarks,
        receiptDocument: receiptDocumentNumberLabel(entry.basis),
        receiptDocumentDate: dateText(entry.basis.date),
        appNumber: normalizeDocumentNumber(row.appNumber ?? '').trim(),
        appDate: dateText(row.appDate ?? ''),
      }
    })
  const partial = zni.rows
    .filter((row) => row.result && (row.result !== 'accepted' || row.remarks))
    .map(
      (row) =>
        `${materialName(row)}${row.factoryNumber ? ` (зав. №${row.factoryNumber})` : ''}: предъявлено ${row.presented} ${row.unit}; принято ${row.accepted ?? '—'} ${row.unit}; не принято ${row.accepted === null ? '—' : Number((row.presented - row.accepted).toPrecision(15))} ${row.unit}. ${resultLabels[row.result]}. ${row.remarks}`,
    )
    .join('\n')
  const complete = zni.rows.every((row) => row.result && row.accepted !== null)
  const result = !complete
    ? ''
    : zni.rows.every((row) => row.result === 'accepted')
      ? 'accepted'
      : zni.rows.every((row) => row.result === 'rejected')
        ? 'rejected'
        : 'remarks'
  const materialDescription = zni.rows
    .map((row) => {
      const code = projectLines.get(row.projectLineId)?.orderCode
      return [
        `${materialName(row)} — ${new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 9 }).format(row.presented)} ${row.unit}`,
        row.requestNumber ? requestNumberLabel(row.requestNumber, 'заявка') : '',
        row.cipher ? `шифр ${row.cipher}` : '',
        code ? `номер партии ${code}` : '',
        row.factoryNumber ? `зав. №${row.factoryNumber}` : '',
        row.heatBatch ? `партия плавки ${row.heatBatch}` : '',
      ]
        .filter(Boolean)
        .join(', ')
    })
    .join(';\n')
  const documentDate = kind === 'zni' ? zni.date : avk!.date
  const appNumbers = [
    ...new Set(materials.map((row) => row.appNumber).filter(Boolean)),
  ].join('; ')
  const appDates = [
    ...new Set(materials.map((row) => row.appDate).filter(Boolean)),
  ].join('; ')
  const fields: QualityPrintData['fields'] = {
    ...zni.details,
    processVersion: entry.processVersion,
    number: normalizeDocumentNumber(
      kind === 'zni' ? zni.number : avk!.number,
    ).trim(),
    date: dateText(documentDate),
    day: Number(documentDate.slice(8)),
    month: [
      'января',
      'февраля',
      'марта',
      'апреля',
      'мая',
      'июня',
      'июля',
      'августа',
      'сентября',
      'октября',
      'ноября',
      'декабря',
    ][Number(documentDate.slice(5, 7)) - 1]!,
    year: Number(documentDate.slice(0, 4)),
    signatureLine: `Дата ${dateText(kind === 'zni' ? zni.signedOn : avk!.signedOn) || '__________'}  Подпись __________`,
    revision: `РЕВИЗИЯ ${revision.revision}`,
    signedOn: dateText(kind === 'zni' ? zni.signedOn : avk!.signedOn),
    zniNumber: normalizeDocumentNumber(zni.number).trim(),
    zniDate: dateText(zni.date),
    zniSignedOn: dateText(zni.signedOn),
    basisLabel: receiptDocumentLabel(entry.basis),
    basisNumber: normalizeDocumentNumber(entry.basis.number).trim(),
    basisDate: dateText(entry.basis.date),
    appNumber: appNumbers,
    appDate: appDates,
    inspectionDate: dateText(zni.inspectionDate),
    inspectionTime: zni.inspectionTime,
    description: `Входной контроль материалов по ${receiptDocumentLabel(entry.basis)}.
${materialDescription}`,
    materials: [
      ...new Set(
        materials.map((row) =>
          row.orderCode
            ? `${row.name} (номер партии ${row.orderCode})`
            : row.name,
        ),
      ),
    ].join('; '),
    ciphers: [
      ...new Set(zni.rows.map((row) => row.cipher).filter(Boolean)),
    ].join('; '),
    remarks: [zni.remarks, partial].filter(Boolean).join('\n'),
    acceptedMark: result === 'accepted' ? '☑' : '☐',
    remarksMark: result === 'remarks' ? '☑' : '☐',
    rejectedMark: result === 'rejected' ? '☑' : '☐',
    contractorRole: zni.details.contractorRole,
    generalRole: zni.details.generalRole,
    customerRole: zni.details.customerRole,
    buyer: avk?.buyer ?? '',
    supplier: avk?.supplier ?? '',
    manufacturer: avk?.manufacturer ?? '',
    standards: avk?.standards ?? '',
    conclusion: [
      avk?.rejection &&
        `${isPartiallyRejectedAct(revision) ? 'ЧАСТИЧНОЕ ПРИНЯТИЕ ПО АВК' : 'АВК ОТКЛОНЁН'} ${dateText(avk.rejection.date)}. ${avk.rejection.kind === 'materials' ? 'Материал не принят' : 'Документ требует исправления'}: ${avk.rejection.reason}`,
      acceptedAct &&
        avk?.rejection?.kind === 'materials' &&
        zni.rows
          .filter((row) => rejectedByAct(revision, row) > 0)
          .map(
            (row) =>
              `${materialName(row)}: принято по АВК ${acceptedAfterInspection(revision, row)} ${row.unit}; не принято по АВК ${rejectedByAct(revision, row)} ${row.unit}.`,
          )
          .join('\n'),
      `Основание: ${receiptDocumentLabel(entry.basis)}.`,
      avk?.conclusion,
      partial,
    ]
      .filter(Boolean)
      .join('\n'),
    attachments: avk?.attachments ?? '',
    photosYes: avk?.photos === 'yes' ? '☑' : '☐',
    photosNo: avk?.photos === 'no' ? '☑' : '☐',
  }
  for (let index = 0; index < 10; index++)
    fields[`check${index + 1}`] = avk?.checks[index] ?? ''
  return {
    fields,
    materials,
    documents: (avk?.documents ?? zni.documents).map((doc, index) => ({
      index: index + 1,
      name: doc.name,
      number: doc.number,
      date: dateText(doc.date),
      orderNumber: doc.orderNumber,
    })),
  }
}
export const sampleQualityPrintData: QualityPrintData = {
  fields: {
    signatureLine: 'Москва, 19-10-26',
    signedOn: '20-10-26',
    zniNumber: 'ЗНИ-0001',
    zniDate: '19-10-26',
    zniSignedOn: '20-10-26',
    basisLabel: 'АПП № 12 от 18-10-26',
    basisNumber: '12',
    basisDate: '18-10-26',
    appNumber: '12',
    appDate: '18-10-26',
    issuerRole: 'Инженер',
    issuerName: 'Иванов И.И.',
    customerRepresentative: 'Петров П.П.',
    generalRepresentative: 'Сидоров С.С.',
    contractorRepresentative: 'Иванов И.И.',
    chairmanRole: 'Главный инженер',
    chairmanName: 'Петров П.П.',
    contractorRole: 'Инженер',
    generalRole: 'Начальник участка',
    customerRole: 'Инженер строительного контроля',
    materials: 'Клапан запорный Ду 25 (номер партии 0017)',
    buyer: 'ООО «Заказчик»',
    supplier: 'ООО «Поставщик»',
    manufacturer: 'Завод-изготовитель',
    standards: 'ГОСТ 33259-2015',
    conclusion: 'Принято с замечаниями',
    attachments: 'Паспорт изделия, сертификат',
    photosYes: '☑',
    photosNo: '☐',
    ...Object.fromEntries(
      Array.from({ length: 10 }, (_, index) => [
        `check${index + 1}`,
        'Соответствует',
      ]),
    ),
    number: '1',
    date: '19-10-26',
    day: 19,
    month: 'октября',
    year: 2026,
    project: 'Пример объекта строительства',
    description:
      'Входной контроль материалов: клапан запорный Ду 25 Ру 160, номер партии 0017.',
    ciphers: 'ТКМ5',
    revision: 'РЕВИЗИЯ 1',
    location: 'Площадка строительства',
    inspectionDate: '20-10-26',
    inspectionTime: '11:00',
    remarks: 'Примерные данные. Рабочая база не изменяется.',
    contractor: 'Подрядчик',
    customer: 'Заказчик',
    generalContractor: 'Генподрядчик',
    acceptedMark: '☐',
    remarksMark: '☐',
    rejectedMark: '☐',
  },
  materials: [
    {
      orderCode: '0017',
      heatBatch: 'Партия 125',
      accepted: 2,
      altQuantity: 12.5,
      altAccepted: 12.5,
      altUnit: 'кг',
      receiptDocument: 'АПП № 12',
      receiptDocumentDate: '18-10-26',
      document: 'ГОСТ 33259-2015',
      alloy: '15ХМ',
      remarks: 'Без замечаний',
      index: 1,
      name: 'Клапан запорный Ду 25 Ру 160, сталь 15ХМ',
      cipher: 'ТКМ5',
      factoryNumber: '25050261',
      quantity: 2,
      unit: 'шт',
      appNumber: '12',
      appDate: '18-10-26',
    },
  ],
  documents: [
    {
      index: 1,
      name: 'Паспорт изделия',
      number: 'ПС-125',
      date: '15-10-26',
      orderNumber: '32',
    },
  ],
}
