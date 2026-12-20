import type { UnitType } from '../types'
import { getQuantityOptions } from '../utils/quantityOptions'

interface Props {
  unitType: UnitType
  value: number
  onChange: (value: number) => void
}

export function QuantitySelector({ unitType, value, onChange }: Props) {
  if (unitType === 'number') {
    return (
      <input
        className="quantity-number"
        type="number"
        inputMode="numeric"
        min="1"
        step="1"
        value={value || ''}
        placeholder="Enter quantity"
        aria-label="Quantity"
        onChange={(event) => {
          const next = event.target.value
          if (!next) {
            onChange(0)
            return
          }
          const whole = Number(next)
          if (Number.isInteger(whole) && whole >= 1) onChange(whole)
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
        <option key={option} value={option}>{option} {unitType === 'litre' ? 'L' : 'kg'}</option>
      ))}
    </select>
  )
}
