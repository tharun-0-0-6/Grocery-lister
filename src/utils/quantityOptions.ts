export function getQuantityOptions(unitType: 'kg' | 'litre') {
  const options = [
    ...Array.from({ length: 10 }, (_, index) => (index + 1) * 0.5),
    6, 7, 8, 9, 10, 15, 20, 25
  ]
  return options
}

export function formatQuantity(quantity: number, unitType: 'kg' | 'litre' | 'number') {
  if (unitType === 'number') return `${quantity} Nos.`
  if (unitType === 'litre') return `${quantity} L`
  return `${quantity} kg`
}
