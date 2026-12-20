import { db } from './indexedDB'
import type { CartItem, FavoriteList, Product, SavedList } from '../types'

function sortAlphabetically<T extends { name: string }>(items: T[]) {
  return items.sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }))
}

function assertUniqueProductNames(products: Product[]) {
  const names = new Set<string>()
  for (const product of products) {
    const normalizedName = product.name.trim().toLowerCase()
    if (names.has(normalizedName)) {
      throw new Error(`Duplicate product name: ${product.name.trim()}`)
    }
    names.add(normalizedName)
  }
}

function assertUniqueFavoriteName(name: string, lists: FavoriteList[], exceptId?: string) {
  const normalizedName = name.trim().toLowerCase()
  if (lists.some((list) =>
    list.id !== exceptId && list.name.trim().toLowerCase() === normalizedName
  )) {
    throw new Error('A favourite list with this name already exists.')
  }
}

export const productRepository = {
  replaceAll: (products: Product[]) =>
    db.transaction('rw', db.products, async () => {
      assertUniqueProductNames(products)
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

export const favoriteRepository = {
  getAll: () => db.favorites.toArray(),
  put: (list: FavoriteList) =>
    db.transaction('rw', db.favorites, async () => {
      assertUniqueFavoriteName(list.name, await db.favorites.toArray())
      return db.favorites.put(list)
    }),
  update: (id: string, update: (list: FavoriteList) => FavoriteList) =>
    db.transaction('rw', db.favorites, async () => {
      const current = await db.favorites.get(id)
      if (!current) throw new Error(`Favourite list ${id} could not be found.`)
      const updated = update(current)
      assertUniqueFavoriteName(updated.name, await db.favorites.toArray(), id)
      await db.favorites.put(updated)
      return updated
    }),
  remove: (id: string) => db.favorites.delete(id)
}
