import type { CartItem } from '../types'
import { formatQuantity } from './quantityOptions'

export function formatGroceryList(items: CartItem[]) {
  const lines = items.map((item, index) =>
    `${index + 1}. ${item.name} - ${formatQuantity(item.quantity, item.unitType)}`
  )
  return ['MY GROCERY LIST', '', ...lines, '', `Total Products: ${items.length}`].join('\n')
}
