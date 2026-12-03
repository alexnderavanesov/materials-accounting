/** A number field does not include the № supplied by its label or print form. */
export function normalizeDocumentNumber(number: string) {
  // Keep trailing spaces while typing multi-part numbers; persistence trims them.
  return number.trimStart().replace(/^(?:№\s*)+/, '')
}

export function documentNumberLabel(kind: string, number: string) {
  return `${kind} №${normalizeDocumentNumber(number).trim()}`
}

export function m11NumberLabel(number: string) {
  return number.trim() ? documentNumberLabel('М-11', number) : 'М-11 без номера'
}

export function requestNumberLabel(
  number: string,
  prefix: 'Заявка' | 'заявка' = 'Заявка',
) {
  const value = number.trim()
  if (!value) return prefix
  // A custom numbering pattern can already include the document kind.
  return /^заявка(?!\p{L})/iu.test(value) ? value : `${prefix} ${value}`
}
