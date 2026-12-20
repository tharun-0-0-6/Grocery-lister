import { useEffect, useState } from 'react'
import type { UnitType } from '../types'
import { getQuantityOptions } from '../utils/quantityOptions'

interface Props {
  unitType: UnitType
  value: number
  onChange: (value: number) => void
}

export function QuantitySelector({ unitType, value, onChange }: Props) {
  const [numberDraft, setNumberDraft] = useState(value ? String(value) : '')

  useEffect(() => {
    setNumberDraft(value ? String(value) : '')
  }, [value])

  if (unitType === 'number') {
    return (
      <input
        className="quantity-number"
        type="text"
        inputMode="numeric"
        pattern="[0-9]*"
        value={numberDraft}
        placeholder="Enter quantity"
        aria-label="Quantity"
        onFocus={(event) => event.currentTarget.select()}
        onChange={(event) => {
          const next = event.target.value
          if (!/^\d*$/.test(next)) return
          setNumberDraft(next)
          const whole = Number(next)
          if (next && Number.isSafeInteger(whole) && whole >= 1) onChange(whole)
        }}
        onBlur={() => {
          const whole = Number(numberDraft)
          if (!numberDraft || !Number.isSafeInteger(whole) || whole < 1) {
            setNumberDraft(value ? String(value) : '')
          }
        }}
      />
    )
  }

  return (
    <select
      className="quantity-select"
      value={value || ''}
      aria-label="Quantity"
      onChange={(event) => onChange(Number(event.target.value))}
    >
      <option value="" disabled>Choose</option>
      {getQuantityOptions(unitType).map((option) => (
        <option key={option} value={option}>
          {unitType === 'rupee' ? `Rs.${option}` : `${option} ${unitType === 'litre' ? 'L' : 'kg'}`}
        </option>
      ))}
    </select>
  )
}
