import type { UnitType } from '../types'

export function getQuantityOptions(unitType: Exclude<UnitType, 'number'>) {
  if (unitType === 'rupee') return [1, 2, 3, 4, 5, 10, 15, 20, 25, 30, 40, 50]

  const options = [
    ...Array.from({ length: 10 }, (_, index) => (index + 1) * 0.5),
    6, 7, 8, 9, 10, 15, 20, 25
  ]
  return options
}

export function formatQuantity(quantity: number, unitType: UnitType) {
  if (unitType === 'number') return String(quantity)
  if (unitType === 'litre') return `${quantity} L`
  if (unitType === 'rupee') return `Rs.${quantity}`
  return `${quantity} kg`
}
