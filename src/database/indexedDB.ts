import Dexie, { type Table } from 'dexie'
import type { CartItem, Product } from '../types'

export interface SetupMeta {
  key: 'initialized'
  value: boolean
}

class GroceryDatabase extends Dexie {
  products!: Table<Product, string>
  cart!: Table<CartItem, string>
  meta!: Table<SetupMeta, string>

  constructor() {
    super('moms-grocery-list')
    this.version(1).stores({
      products: 'id, name, unit_type, is_active, display_order',
      cart: 'productId',
      meta: 'key'
    })
    this.version(2).stores({
      products: 'id, name, unit_type, is_active',
      cart: 'productId',
      meta: 'key'
    })
  }
}

export const db = new GroceryDatabase()
