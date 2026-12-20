import Dexie, { type Table } from 'dexie'
import type { CartItem, FavoriteList, Product, SavedList } from '../types'

export interface SetupMeta {
  key: string
  value: boolean | string
}

class GroceryDatabase extends Dexie {
  products!: Table<Product, string>
  cart!: Table<CartItem, string>
  meta!: Table<SetupMeta, string>
  lists!: Table<SavedList, string>
  favorites!: Table<FavoriteList, string>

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
    this.version(3).stores({
      products: 'id, name, unit_type, is_active',
      cart: 'productId',
      meta: 'key',
      lists: 'id, createdAt'
    })
    this.version(4).stores({
      products: 'id, name, unit_type, is_active',
      cart: 'productId',
      meta: 'key',
      lists: 'id, createdAt',
      favorites: 'id, createdAt'
    })
  }
}

export const db = new GroceryDatabase()
