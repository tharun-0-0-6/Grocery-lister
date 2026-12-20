import { db } from './indexedDB'
import type { CartItem, Product, SavedList } from '../types'

function sortAlphabetically<T extends { name: string }>(items: T[]) {
  return items.sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }))
}

export const productRepository = {
  replaceAll: (products: Product[]) =>
    db.transaction('rw', db.products, async () => {
      await db.products.clear()
      await db.products.bulkPut(products)
    }),
  getActive: async () =>
    sortAlphabetically((await db.products.toArray()).filter((product) => product.is_active)),
  getAll: async () => sortAlphabetically(await db.products.toArray())
}

export const cartRepository = {
  getAll: () => db.cart.toArray(),
  put: (item: CartItem) => db.cart.put(item),
  remove: (productId: string) => db.cart.delete(productId),
  clear: () => db.cart.clear()
}

export const savedListRepository = {
  saveAndClearCurrent: (list: SavedList) =>
    db.transaction('rw', db.lists, db.cart, async () => {
      await db.lists.put(list)
      await db.cart.clear()
    })
}
