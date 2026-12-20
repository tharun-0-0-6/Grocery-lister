import { useEffect, useMemo, useState } from 'react'
import type { CartItem, Product, UnitType } from './types'
import { db } from './database/indexedDB'
import { cartRepository, productRepository, savedListRepository } from './database/repositories'
import { initializeCatalogue, isInitialized } from './services/initialDownloadService'
import { shareText, shareViaWhatsApp } from './services/sharingService'
import { formatGroceryList } from './utils/formatGroceryList'
import { ProductImage } from './components/ProductImage'
import { QuantitySelector } from './components/QuantitySelector'
import { CartItem as CartItemRow } from './components/CartItem'

function App() {
  const [loading, setLoading] = useState(true)
  const [setupError, setSetupError] = useState('')
  const [progress, setProgress] = useState({ downloaded: 0, total: 0 })
  const [products, setProducts] = useState<Product[]>([])
  const [cart, setCart] = useState<CartItem[]>([])
  const [quantities, setQuantities] = useState<Record<string, number>>({})
  const [search, setSearch] = useState('')
  const [review, setReview] = useState(false)
  const [online, setOnline] = useState(navigator.onLine)
  const [toast, setToast] = useState('')

  const loadLocalData = async () => {
    const localProducts = await productRepository.getActive()
    const localCart = (await cartRepository.getAll()).sort((a, b) =>
      a.name.localeCompare(b.name, undefined, { sensitivity: 'base' })
    )
    setProducts(localProducts)
    setCart(localCart)
    setQuantities((current) => {
      const next = { ...current }
      localProducts.forEach((product) => {
        if (!(product.id in next)) next[product.id] = product.unit_type === 'number' ? 1 : 1
      })
      localCart.forEach((item) => { next[item.productId] = item.quantity })
      return next
    })
  }

  const runSetup = async () => {
    setLoading(true)
    setSetupError('')
    try {
      await initializeCatalogue((downloaded, total) => setProgress({ downloaded, total }))
      await loadLocalData()
    } catch (error) {
      setSetupError(error instanceof Error ? error.message : 'The setup could not be completed.')
    } finally {
      setLoading(false)
    }
  }


  useEffect(() => {
    let active = true

    async function startApplication() {
      try {
        await db.open()

        const initialized = await isInitialized()

        if (initialized) {
          await loadLocalData()
        } else {
          // Automatically perform first-time setup.
          await initializeCatalogue((downloaded, total) => {
            if (active) {
              setProgress({ downloaded, total })
            }
          })

          if (active) {
            await loadLocalData()
          }
        }
      } catch (error) {
        if (active) {
          setSetupError(
            error instanceof Error
              ? error.message
              : 'Application setup could not be completed.'
          )
        }
      } finally {
        if (active) {
          setLoading(false)
        }
      }
    }

    void startApplication()

    return () => {
      active = false
    }
  }, [])

  useEffect(() => {
    const update = () => setOnline(navigator.onLine)
    window.addEventListener('online', update)
    window.addEventListener('offline', update)
    if (navigator.storage?.persist) navigator.storage.persist().catch(() => undefined)
    return () => {
      window.removeEventListener('online', update)
      window.removeEventListener('offline', update)
    }
  }, [])

  const visibleProducts = useMemo(() => {
    const term = search.trim().toLowerCase()
    return term ? products.filter((product) => product.name.toLowerCase().includes(term)) : products
  }, [products, search])

  const addToCart = async (product: Product) => {
    const quantity = quantities[product.id]
    if (!quantity || quantity < 1) {
      setToast('Please enter a valid quantity')
      return
    }
    const item: CartItem = {
      productId: product.id,
      name: product.name,
      unitType: product.unit_type,
      quantity,
      imagePath: product.image_path,
      imageVersion: product.image_version
    }
    await cartRepository.put(item)
    setCart((current) => {
      const existing = current.filter((entry) => entry.productId !== item.productId)
      return [...existing, item].sort((a, b) =>
        products.findIndex((product) => product.id === a.productId) -
        products.findIndex((product) => product.id === b.productId)
      )
    })
    setToast(`${product.name} added`)
  }

  const updateCartItem = async (item: CartItem, quantity: number) => {
    if (!quantity || quantity < 1) return
    const updated = { ...item, quantity }
    await cartRepository.put(updated)
    setCart((current) => current.map((entry) => entry.productId === item.productId ? updated : entry))
  }

  const removeCartItem = async (productId: string) => {
    await cartRepository.remove(productId)
    setCart((current) => current.filter((item) => item.productId !== productId))
  }

  const clearCart = async () => {
    await cartRepository.clear()
    setCart([])
  }

  const deleteCurrentList = async () => {
    if (cart.length === 0) return
    if (!window.confirm('Delete all items from the current list?')) return
    await clearCart()
    setToast('Current list deleted')
  }

  const createNewList = async () => {
    if (cart.length === 0) {
      setToast('Add products before creating a new list')
      return
    }
    if (!window.confirm('Save these items as a dated list and start a new empty list?')) return

    const now = new Date()
    await savedListRepository.saveAndClearCurrent({
      id: crypto.randomUUID(),
      name: `Grocery list - ${now.toLocaleString()}`,
      createdAt: now.toISOString(),
      items: cart.map((item) => ({ ...item }))
    })
    setCart([])
    setReview(false)
    setToast('List saved. A new empty list is ready.')
  }

  const handleShare = async () => {
    try {
      const result = await shareText(formatGroceryList(cart))
      setToast(result === 'copied' ? 'List copied to clipboard' : result === 'cancelled' ? 'Sharing cancelled' : 'List shared')
    } catch {
      setToast('Sharing is unavailable')
    }
  }

  const handleWhatsAppShare = () => {
    shareViaWhatsApp(formatGroceryList(cart))
  }

  if (loading) {
    return (
      <main className="setup-screen">
        <div className="setup-card">
          <div className="brand-mark">M</div>
          <h1>Preparing your grocery list...</h1>
          <p>Getting products ready for offline use</p>
        </div>
      </main>
    )
  }

  if (setupError) {
    return (
      <main className="setup-screen">
        <div className="setup-card">
          <div className="brand-mark">M</div>
          <h1>Setup needs attention</h1>
          <p>{setupError}</p>
          <button className="primary-button" onClick={runSetup}>Retry setup</button>
        </div>
      </main>
    )
  }

  if (!products.length) {
    return (
      <main className="setup-screen">
        <div className="setup-card">
          <div className="brand-mark">M</div>
          <h1>Preparing your grocery list...</h1>
          <p>Downloading products: {progress.downloaded}/{progress.total || '...'}</p>
          {progress.total > 0 && <p>Downloading images: {progress.downloaded}/{progress.total}</p>}
          <button className="primary-button" onClick={runSetup}>Start setup</button>
        </div>
      </main>
    )
  }

  if (review) {
    return (
      <main className="mobile-shell review-screen">
        <header className="app-header review-header">
          <button className="back-button" type="button" onClick={() => setReview(false)} aria-label="Back to catalogue">‹</button>
          <div>
            <p className="eyebrow">Your list</p>
            <h1>MY GROCERY LIST</h1>
          </div>
          <span className={`status-dot ${online ? 'online' : 'offline'}`} title={online ? 'Online' : 'Offline'} />
        </header>

        <section className="review-content">
          {cart.length === 0 ? (
            <div className="empty-state">
              <div className="brand-mark small">M</div>
              <h2>Your list is empty</h2>
              <p>Add products from the catalogue.</p>
              <button className="secondary-button" onClick={() => setReview(false)}>Browse products</button>
            </div>
          ) : (
            <>
              <div className="cart-list">
                {cart.map((item) => (
                  <CartItemRow
                    key={item.productId}
                    item={item}
                    onChange={(quantity) => updateCartItem(item, quantity)}
                    onRemove={() => removeCartItem(item.productId)}
                  />
                ))}
              </div>
              <div className="review-actions">
                <button className="secondary-button review-back-button" type="button" onClick={() => setReview(false)}>Back / Edit List</button>
                <button className="whatsapp-button" type="button" onClick={handleWhatsAppShare}>WhatsApp</button>
                <button className="share-button" type="button" onClick={handleShare}>
                  <span aria-hidden="true">↗</span> Share
                </button>
              </div>
            </>
          )}
        </section>
        {toast && <button className="toast" onClick={() => setToast('')}>{toast}</button>}
      </main>
    )
  }

  return (
    <main className="mobile-shell">
      <header className="app-header">
        <div>
          <p className="eyebrow">Welcome back</p>
          <h1>My Grocery List</h1>
        </div>
        <div className="header-actions">
          <button
            className="new-list-button"
            type="button"
            onClick={createNewList}
            aria-label="Create a new list from current items"
            title="Save current items and start a new list"
          >
            +
          </button>
          <span className="header-action-placeholder" aria-hidden="true" />
        </div>
      </header>

      <div className="search-wrap">
        <span aria-hidden="true">⌕</span>
        <input
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder="Search groceries"
          aria-label="Search groceries"
        />
      </div>

      <section className="product-list" aria-label="Grocery products">
        {visibleProducts.map((product) => {
          const inCart = cart.find((item) => item.productId === product.id)
          return (
            <article className="product-card" key={product.id}>
              <ProductImage
                productId={product.id}
                imagePath={product.image_path}
                imageVersion={product.image_version}
                name={product.name}
                className="product-image"
              />
              <div className="product-details">
                <div className="product-title-row">
                  <h2>{product.name}</h2>
                  {inCart && <span className="cart-status">In list</span>}
                </div>
                <label className="quantity-label">
                  <span>Quantity</span>
                  <QuantitySelector
                    unitType={product.unit_type as UnitType}
                    value={quantities[product.id] ?? (product.unit_type === 'number' ? 1 : 1)}
                    onChange={(quantity) => setQuantities((current) => ({ ...current, [product.id]: quantity }))}
                  />
                </label>
                <button className="add-button" type="button" onClick={() => addToCart(product)}>
                  {inCart ? 'Update list' : 'Add to Cart'}
                </button>
              </div>
            </article>
          )
        })}
        {visibleProducts.length === 0 && (
          <div className="empty-state compact">
            <h2>No groceries found</h2>
            <p>Try another search.</p>
          </div>
        )}
      </section>

      <div className="floating-bar">
        <div className="floating-cart-summary">
          <span>CART</span>
          <strong>{cart.length} {cart.length === 1 ? 'ITEM' : 'ITEMS'}</strong>
        </div>
        <button
          className="floating-confirm"
          type="button"
          disabled={cart.length === 0}
          onClick={() => setReview(true)}
        >
          Confirm <span aria-hidden="true">›</span>
        </button>
        <button
          className="floating-delete"
          type="button"
          disabled={cart.length === 0}
          onClick={deleteCurrentList}
        >
          Delete
        </button>
      </div>
      {toast && <button className="toast" onClick={() => setToast('')}>{toast}</button>}
    </main>
  )
}

export default App
