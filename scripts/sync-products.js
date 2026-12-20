import { createHash } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import path from 'node:path'
import { createClient } from '@supabase/supabase-js'
import { watch } from 'chokidar'
import mime from 'mime-types'

const root = process.cwd()
const cataloguePath = path.join(root, 'products.json')
const publicImagesPath = path.join(root, 'public', 'images')
const allowedUnits = new Set(['kg', 'litre', 'number', 'rupee'])
async function loadSyncEnvironment() {
  try {
    const contents = await readFile(path.join(root, '.env.sync'), 'utf8')
    for (const line of contents.split(/\r?\n/)) {
      const match = line.match(/^\s*([A-Z_]+)\s*=\s*(.*?)\s*$/)
      if (match && !process.env[match[1]]) {
        process.env[match[1]] = match[2].replace(/^(['"])(.*)\1$/, '$2')
      }
    }
  } catch (error) {
    if (error.code !== 'ENOENT') throw error
  }
}

function validateProduct(product, index) {
  const label = `products[${index}]`
  if (!product || typeof product !== 'object') throw new Error(`${label} must be an object`)
  if (!/^[a-z0-9][a-z0-9_-]*$/i.test(product.id ?? '')) {
    throw new Error(`${label}.id must use only letters, numbers, underscores, or hyphens`)
  }
  if (typeof product.name !== 'string' || !product.name.trim()) {
    throw new Error(`${label}.name is required`)
  }
  if (!allowedUnits.has(product.unit_type)) {
    throw new Error(`${label}.unit_type must be kg, litre, number, or rupee`)
  }
  if (product.category !== undefined && product.category !== null && typeof product.category !== 'string') {
    throw new Error(`${label}.category must be a string or null`)
  }
  if (typeof product.image_file !== 'string' || !product.image_file.startsWith('public/images/')) {
    throw new Error(`${label}.image_file must point to a file under public/images/`)
  }

  const imagePath = path.resolve(root, product.image_file)
  const relativePath = path.relative(publicImagesPath, imagePath)
  if (relativePath.startsWith('..') || path.isAbsolute(relativePath)) {
    throw new Error(`${label}.image_file must stay inside public/images/`)
  }
  return { ...product, imagePath, extension: path.extname(imagePath).toLowerCase() }
}

async function readCatalogue() {
  const json = JSON.parse(await readFile(cataloguePath, 'utf8'))
  if (!json || !Array.isArray(json.products) || json.products.length === 0) {
    throw new Error('products.json must contain a non-empty "products" array; refusing to deactivate all products')
  }

  const products = json.products.map(validateProduct)
  const ids = new Set()
  const names = new Set()
  for (const product of products) {
    if (ids.has(product.id)) throw new Error(`Duplicate product id: ${product.id}`)
    ids.add(product.id)
    const normalizedName = product.name.trim().toLowerCase()
    if (names.has(normalizedName)) throw new Error(`Duplicate product name: ${product.name.trim()}`)
    names.add(normalizedName)
  }
  return products
}

async function syncProducts(client, bucketName) {
  const products = await readCatalogue()
  const rows = []

  for (const product of products) {
    const imageBytes = await readFile(product.imagePath)
    const imagePath = `products/${product.id}${product.extension}`
    const imageVersion = createHash('sha256').update(imageBytes).digest('hex').slice(0, 16)
    const { error: uploadError } = await client.storage
      .from(bucketName)
      .upload(imagePath, imageBytes, {
        contentType: mime.lookup(product.imagePath) || 'application/octet-stream',
        upsert: true
      })
    if (uploadError) throw new Error(`Image upload failed for ${product.id}: ${uploadError.message}`)

    rows.push({
      id: product.id,
      name: product.name.trim(),
      image_path: imagePath,
      unit_type: product.unit_type,
      category: product.category?.trim() || null,
      is_active: true,
      image_version: imageVersion,
      updated_at: new Date().toISOString()
    })
  }

  const { error: upsertError } = await client.from('products').upsert(rows, { onConflict: 'id' })
  if (upsertError) throw new Error(`Product update failed: ${upsertError.message}`)

  const { data: activeProducts, error: readError } = await client
    .from('products')
    .select('id')
    .eq('is_active', true)
  if (readError) throw new Error(`Could not check active products: ${readError.message}`)

  const configuredIds = new Set(products.map((product) => product.id))
  const removedIds = (activeProducts ?? [])
    .map((product) => product.id)
    .filter((id) => !configuredIds.has(id))

  for (const id of removedIds) {
    const { error } = await client
      .from('products')
      .update({ is_active: false, updated_at: new Date().toISOString() })
      .eq('id', id)
    if (error) throw new Error(`Could not deactivate removed product ${id}: ${error.message}`)
  }

  console.log(`Synced ${products.length} products and images; deactivated ${removedIds.length} removed products.`)
}

await loadSyncEnvironment()

const supabaseUrl = process.env.SUPABASE_URL
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY
const bucketName = process.env.SUPABASE_BUCKET || 'grocery-images'

if (!supabaseUrl || !serviceRoleKey) {
  throw new Error('Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in .env.sync before syncing.')
}

let parsedSupabaseUrl
try {
  parsedSupabaseUrl = new URL(supabaseUrl)
} catch {
  throw new Error('SUPABASE_URL must be a valid Supabase project URL.')
}

if (parsedSupabaseUrl.pathname !== '/') {
  throw new Error('SUPABASE_URL must be the project base URL without /rest/v1, /auth/v1, or other API paths.')
}

const supabase = createClient(supabaseUrl, serviceRoleKey)
const watching = process.argv.includes('--watch')

if (!watching) {
  await syncProducts(supabase, bucketName)
} else {
  let running = false
  let queued = false
  let debounceTimer

  const runSync = async () => {
    if (running) {
      queued = true
      return
    }
    running = true
    try {
      await syncProducts(supabase, bucketName)
    } catch (error) {
      console.error(`Product sync failed: ${error.message}`)
    } finally {
      running = false
      if (queued) {
        queued = false
        await runSync()
      }
    }
  }

  const watcher = watch([cataloguePath, publicImagesPath], {
    ignoreInitial: true,
    awaitWriteFinish: { stabilityThreshold: 500, pollInterval: 100 }
  })

  watcher.on('ready', () => {
    console.log('Watching products.json and public/images for changes.')
    void runSync()
  })
  watcher.on('all', (event, changedPath) => {
    if (event === 'add' || event === 'change' || event === 'unlink') {
      clearTimeout(debounceTimer)
      debounceTimer = setTimeout(() => void runSync(), 500)
      console.log(`Detected ${path.relative(root, changedPath)}; scheduling sync.`)
    }
  })
  watcher.on('error', (error) => console.error(`Watcher error: ${error.message}`))
}
