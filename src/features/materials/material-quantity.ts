const meterUnit = /^(?:м|m|метр(?:а|ов|ы)?|пог\.?\s*м|м\s*пог)\.?$/i
const meters = new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 3 })
const otherUnits = new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 12 })
const threeDecimalPlaces = new Intl.NumberFormat('en-US', {
  maximumFractionDigits: 3,
  useGrouping: false,
})

export function formatMaterialQuantity(value: number, unit?: string) {
  return (meterUnit.test(unit?.trim() ?? '') ? meters : otherUnits).format(
    value,
  )
}

export function roundToThreeDecimals(value: number) {
  return Number(threeDecimalPlaces.format(value))
}

export function roundMaterialQuantity(value: number, unit?: string) {
  return meterUnit.test(unit?.trim() ?? '') && Number.isFinite(value)
    ? roundToThreeDecimals(value)
    : value
}

/** Keep intermediate input such as "1," intact and accept both decimal separators. */
export function materialQuantityInputText(text: string, unit?: string) {
  if (!meterUnit.test(unit?.trim() ?? '')) return text
  const decimal = text.trim().replace(/\s/g, '').replace(',', '.')
  if (!decimal || !Number.isFinite(Number(decimal))) return text
  if (!/[eE]|\.\d{4}/.test(decimal)) return text
  return threeDecimalPlaces.format(Number(decimal)).replace('.', ',')
}
