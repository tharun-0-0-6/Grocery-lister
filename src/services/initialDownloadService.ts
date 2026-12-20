import { db } from '../database/indexedDB'
import { productRepository } from '../database/repositories'
import type { Product, UnitType } from '../types'
import catalogue from '../../products.json'
import { cacheProductImage } from './imageCacheService'

function readUnitType(unitType: string): UnitType {
  if (unitType === 'kg' || unitType === 'litre' || unitType === 'number' || unitType === 'rupee') return unitType
  throw new Error(`Unsupported unit type in products.json: ${unitType}`)
}

export const demoProducts: Product[] = catalogue.products.map((product) => {
  const imagePath = product.image_file.replace(/^public[\\/]/, '').replace(/\\/g, '/')
  if (imagePath === product.image_file) throw new Error(`Product image must be inside public/: ${product.image_file}`)
  return {
    id: product.id,
    name: product.name,
    unit_type: readUnitType(product.unit_type),
    image_path: `/${imagePath}`,
    category: product.category,
    is_active: true,
    image_version: 'local'
  }
})

function getCatalogueSignature(products: Product[]) {
  return JSON.stringify(
    products
      .map((product) => ({
        id: product.id,
        name: product.name.trim(),
        unit_type: product.unit_type,
        category: product.category?.trim() || null
      }))
      .sort((a, b) => a.id.localeCompare(b.id))
  )
}

export const catalogueVersion = getCatalogueSignature(demoProducts)

export async function isInitialized() {
  const meta = await db.meta.get('initialized')
  if (!meta?.value) return false
  const products = await productRepository.getAll()
  return products.length > 0
}

export async function initializeCatalogue(
  onProgress: (downloaded: number, total: number) => void
) {
  const { fetchInitialProducts, getSupabaseImageUrl, isSupabaseConfigured } = await import('./supabase')
  const configured = isSupabaseConfigured()
  const products = configured ? await fetchInitialProducts() : demoProducts
  if (configured && getCatalogueSignature(products) !== catalogueVersion) {
    throw new Error('Supabase products do not match products.json. Run npm run products:sync before refreshing.')
  }

  await productRepository.replaceAll(products)

  for (let index = 0; index < products.length; index += 1) {
    const product = products[index]
    const sourceUrl = product.image_path.startsWith('/')
      ? product.image_path
      : getSupabaseImageUrl(product.image_path)
    await cacheProductImage(product.id, product.image_version, sourceUrl)
    onProgress(index + 1, products.length)
  }

  const stored = await db.products.count()
  if (stored !== products.length) throw new Error('Product setup could not be verified')
  await db.meta.put({ key: 'initialized', value: true })
  await db.meta.put({ key: 'catalogue-version', value: catalogueVersion })
}

export async function refreshCatalogueIfNeeded() {
  const storedVersion = await db.meta.get('catalogue-version')
  if (storedVersion?.value === catalogueVersion) return false

  await initializeCatalogue(() => undefined)
  return true
}
