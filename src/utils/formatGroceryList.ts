import type { CartItem } from '../types'
import { formatQuantity } from './quantityOptions'

export function formatGroceryList(items: CartItem[]) {
  return items.map((item, index) =>
    `${index + 1}. ${item.name} - ${formatQuantity(item.quantity, item.unitType)}`
  ).join('\n')
}
