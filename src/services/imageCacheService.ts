
const CACHE_NAME = 'grocery-product-images-v1'

function getCacheKey(productId: string, imageVersion: string) {
  return `/__grocery_images__/${encodeURIComponent(productId)}-${encodeURIComponent(imageVersion)}`
}

export async function cacheProductImage(
  productId: string,
  imageVersion: string,
  sourceUrl: string
) {
  const cache = await caches.open(CACHE_NAME)
  const cacheKey = getCacheKey(productId, imageVersion)

  const existing = await cache.match(cacheKey)

  if (existing && existing.ok) {
    return cacheKey
  }

  const response = await fetch(sourceUrl, {
    cache: 'reload'
  })

  if (!response.ok) {
    throw new Error(`Could not download image for ${productId}`)
  }

  await cache.put(cacheKey, response.clone())

  return cacheKey
}

export async function getCachedProductImageUrl(
  productId: string,
  imageVersion: string
) {
  const cache = await caches.open(CACHE_NAME)
  const cacheKey = getCacheKey(productId, imageVersion)

  const response = await cache.match(cacheKey)

  if (!response || !response.ok) {
    return null
  }

  return URL.createObjectURL(await response.blob())
}

export async function verifyCachedProductImage(
  productId: string,
  imageVersion: string
) {
  const cache = await caches.open(CACHE_NAME)
  const response = await cache.match(
    getCacheKey(productId, imageVersion)
  )

  return Boolean(response && response.ok)
}

export async function deleteProductImageCache(
  productId: string,
  imageVersion: string
) {
  const cache = await caches.open(CACHE_NAME)

  await cache.delete(
    getCacheKey(productId, imageVersion)
  )
}
