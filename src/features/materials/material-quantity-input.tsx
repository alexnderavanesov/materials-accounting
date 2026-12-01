import { useState } from 'react'
import type { ComponentProps } from 'react'
import { Input } from '#/components/ui/input'
import { materialQuantityInputText } from './material-quantity'

export function MaterialQuantityInput({
  unit,
  value,
  onValueChange,
  ...props
}: Omit<ComponentProps<typeof Input>, 'value' | 'onChange'> & {
  unit: string
  value: string
  onValueChange: (value: string) => void
}) {
  // While typing, keep the caret and all digits so rounding cannot change the
  // meaning of the next keystroke. Calculations always receive the rounded draft.
  const [edit, setEdit] = useState<{ text: string; rounded: string } | null>(
    null,
  )
  return (
    <Input
      {...props}
      inputMode="decimal"
      value={
        edit?.rounded === value
          ? edit.text
          : materialQuantityInputText(value, unit)
      }
      onChange={(event) => {
        const text = event.target.value
        const rounded = materialQuantityInputText(text, unit)
        setEdit(text === rounded ? null : { text, rounded })
        onValueChange(rounded)
      }}
      onBlur={(event) => {
        setEdit(null)
        props.onBlur?.(event)
      }}
    />
  )
}
