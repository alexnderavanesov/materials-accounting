import { m11HeaderLabels } from './material-issues'
import type { QualityPrintConfig, QualityPrintData } from './quality-print'

export const m11Fields = {
  number: 'Номер М-11',
  date: 'Дата выдачи',
  ...m11HeaderLabels,
  receiver: 'Получил',
  unitHeading: 'Единицы измерения выдачи',
}

export const m11Columns = {
  index: '№ п/п',
  name: 'Наименование',
  requested: 'Затребовано',
  issued: 'Отпущено',
  object: 'Объект строительства',
}

export function defaultM11Config(): QualityPrintConfig {
  return {
    version: 2,
    sheetName: 'М-11',
    printArea: 'A1:E12',
    headerRows: '6:8',
    minimumMaterialRows: 12,
    fields: {
      number: ['A1'],
      date: ['A2'],
      organization: ['C2'],
      okpo: ['E3'],
      requestedBy: ['A3'],
      authorizedBy: ['C3'],
      through: ['A4'],
      issuedBy: ['A11'],
      receiver: ['A12'],
      unitHeading: ['C8', 'D8'],
    },
    tables: [
      {
        kind: 'materials',
        row: 9,
        columns: {
          index: 'A',
          name: 'B',
          requested: 'C',
          issued: 'D',
          object: 'E',
        },
      },
    ],
  }
}

export const sampleM11Data: QualityPrintData = {
  fields: {
    number: '1206',
    date: '03.12.2026',
    organization: 'ООО «Строй»',
    okpo: '00123456',
    requestedBy: 'Мастер участка',
    authorizedBy: 'Начальник участка',
    through: 'Иванов И.И.',
    issuedBy: 'Кладовщик',
    receiver: 'Мастер СМР',
    unitHeading: 'шт',
  },
  materials: [
    {
      index: 1,
      name: 'Клапан стальной фланцевый',
      unit: 'шт',
      requested: 12,
      issued: 10,
      object: 'ТКМ5',
    },
    {
      index: 2,
      name: 'Труба стальная бесшовная',
      unit: 'м',
      requested: 7.5,
      issued: 6,
      object: 'ТКМ5',
    },
  ],
  documents: [],
}
