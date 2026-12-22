import { useEffect, useMemo, useRef, useState } from 'react'
import type { CartItem, FavoriteList, Product, UnitType } from './types'
import { db } from './database/indexedDB'
import { cartRepository, favoriteRepository, productRepository, savedListRepository } from './database/repositories'
import { initializeCatalogue, isInitialized, refreshCatalogueIfNeeded } from './services/initialDownloadService'
import { shareText, shareViaWhatsApp } from './services/sharingService'
import { formatGroceryList } from './utils/formatGroceryList'
import { ProductImage } from './components/ProductImage'
import { QuantitySelector } from './components/QuantitySelector'
import { CartItem as CartItemRow } from './components/CartItem'

function matchesProductSearch(product: Pick<Product, 'id' | 'name'>, term: string) {
  return product.name.toLowerCase().includes(term) || product.id.toLowerCase().includes(term)
}

function App() {
  const [loading, setLoading] = useState(true)
  const [setupError, setSetupError] = useState('')
  const [progress, setProgress] = useState({ downloaded: 0, total: 0 })
  const [products, setProducts] = useState<Product[]>([])
  const [cart, setCart] = useState<CartItem[]>([])
  const [favoriteLists, setFavoriteLists] = useState<FavoriteList[]>([])
  const [activeFavoriteId, setActiveFavoriteId] = useState<string | null>(null)
  const [showFavoriteLists, setShowFavoriteLists] = useState(false)
  const [addingFavoriteProducts, setAddingFavoriteProducts] = useState(false)
  const [renamingFavoriteId, setRenamingFavoriteId] = useState<string | null>(null)
  const [favoriteNameDraft, setFavoriteNameDraft] = useState('')
  const [renameError, setRenameError] = useState('')
  const [quantities, setQuantities] = useState<Record<string, number>>({})
  const [search, setSearch] = useState('')
  const [reviewMode, setReviewMode] = useState<'cart' | 'favorite' | null>(null)
  const [online, setOnline] = useState(navigator.onLine)
  const [toast, setToast] = useState<{ id: number; message: string; fading: boolean } | null>(null)
  const toastSequence = useRef(0)
  const catalogueRefreshRunning = useRef(false)

  const showToast = (message: string) => {
    setToast({ id: ++toastSequence.current, message, fading: false })
  }

  const loadLocalData = async () => {
    const [localProducts, storedCart, localFavorites] = await Promise.all([
      productRepository.getActive(),
      cartRepository.getAll(),
      favoriteRepository.getAll()
    ])
    const localCart = storedCart.sort((a, b) =>
      a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }))
    setProducts(localProducts)
    setCart(localCart)
    setFavoriteLists(localFavorites.sort((a, b) => a.createdAt.localeCompare(b.createdAt)))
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

  useEffect(() => {
    if (loading || !online || !products.length || setupError || catalogueRefreshRunning.current) return
    catalogueRefreshRunning.current = true
    void refreshCatalogueIfNeeded()
      .then(async (refreshed) => {
        if (refreshed) await loadLocalData()
      })
      .catch((error) => {
        console.error('Could not refresh the product catalogue:', error)
        showToast(error instanceof Error ? error.message : 'Could not refresh the product catalogue.')
      })
      .finally(() => {
        catalogueRefreshRunning.current = false
      })
  }, [loading, online, products.length, setupError])

  const toastId = toast?.id

  useEffect(() => {
    if (toastId === undefined) return

    const fadeTimeout = window.setTimeout(() => {
      setToast((current) => current?.id === toastId ? { ...current, fading: true } : current)
    }, 2000)
    const dismissTimeout = window.setTimeout(() => {
      setToast((current) => current?.id === toastId ? null : current)
    }, 2400)

    return () => {
      window.clearTimeout(fadeTimeout)
      window.clearTimeout(dismissTimeout)
    }
  }, [toastId])

  const visibleProducts = useMemo(() => {
    const term = search.trim().toLowerCase()
    return term ? products.filter((product) => matchesProductSearch(product, term)) : products
  }, [products, search])

  const activeFavorite = favoriteLists.find((list) => list.id === activeFavoriteId) ?? null
  const renamingFavorite = favoriteLists.find((list) => list.id === renamingFavoriteId) ?? null
  const favoriteProducts = activeFavorite?.items
    .map((item) => products.find((product) => product.id === item.productId) ?? ({
      id: item.productId,
      name: item.name,
      image_path: item.imagePath,
      unit_type: item.unitType,
      is_active: true,
      image_version: item.imageVersion
    }))
    .filter((product) => matchesProductSearch(product, search.trim().toLowerCase()))
  const displayedProducts = activeFavorite && !addingFavoriteProducts
    ? favoriteProducts ?? []
    : visibleProducts
  const reviewItems = reviewMode === 'favorite' ? activeFavorite?.items ?? [] : cart

  const addToCart = async (product: Product) => {
    const quantity = quantities[product.id]
    if (!quantity || quantity < 1) {
      showToast('Please enter a valid quantity')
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
    showToast(`${product.name} added`)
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

  const persistFavoriteUpdate = async (
    favoriteId: string,
    update: (list: FavoriteList) => FavoriteList
  ) => {
    const updated = await favoriteRepository.update(favoriteId, update)
    setFavoriteLists((current) => current.map((list) => list.id === updated.id ? updated : list))
  }

  const updateFavoriteItem = async (item: CartItem, quantity: number) => {
    if (!activeFavorite || !quantity || quantity < 1) return
    await persistFavoriteUpdate(activeFavorite.id, (list) => ({
      ...list,
      items: list.items.map((entry) => entry.productId === item.productId
        ? { ...entry, quantity }
        : entry)
    }))
    setQuantities((current) => ({ ...current, [item.productId]: quantity }))
  }

  const removeFavoriteItem = async (productId: string) => {
    if (!activeFavorite) return
    await persistFavoriteUpdate(activeFavorite.id, (list) => ({
      ...list,
      items: list.items.filter((item) => item.productId !== productId)
    }))
  }

  const addToFavorite = async (product: Product) => {
    if (!activeFavorite) return
    const quantity = quantities[product.id]
    if (!quantity || quantity < 1) {
      showToast('Please enter a valid quantity')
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
    await persistFavoriteUpdate(activeFavorite.id, (list) => ({
      ...list,
      items: [...list.items.filter((entry) => entry.productId !== item.productId), item]
        .sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }))
    }))
    showToast(`${product.name} saved to ${activeFavorite.name}`)
  }

  const updateReviewItem = async (item: CartItem, quantity: number) => {
    if (reviewMode === 'favorite') await updateFavoriteItem(item, quantity)
    else await updateCartItem(item, quantity)
  }

  const removeReviewItem = async (productId: string) => {
    if (reviewMode === 'favorite') await removeFavoriteItem(productId)
    else await removeCartItem(productId)
  }

  const deleteCurrentList = async () => {
    if (cart.length === 0) return
    if (!window.confirm('Delete all items from the current list?')) return
    await clearCart()
    showToast('Current list deleted')
  }

  const createNewList = async () => {
    if (cart.length === 0) {
      showToast('Add products before creating a new list')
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
    setReviewMode(null)
    showToast('List saved. A new empty list is ready.')
  }

  const addCurrentListToFavorites = async () => {
    if (cart.length === 0) return
    const existing = await favoriteRepository.getAll()
    const usedNumbers = new Set(
      existing.map((list) => /^Favourite list (\d+)$/i.exec(list.name.trim())?.[1]).filter(Boolean)
    )
    let number = 1
    while (usedNumbers.has(String(number))) number += 1

    const name = `Favourite list ${number}`
    if (!window.confirm(`Save this as ${name}?`)) return

    const list: FavoriteList = {
      id: crypto.randomUUID(),
      name,
      createdAt: new Date().toISOString(),
      items: cart.map((item) => ({ ...item }))
    }
    await favoriteRepository.put(list)
    setFavoriteLists((current) => [...current, list].sort((a, b) => a.createdAt.localeCompare(b.createdAt)))
    showToast(`${name} saved`)
  }

  const openFavoriteList = (list: FavoriteList) => {
    setQuantities((current) => ({
      ...current,
      ...Object.fromEntries(list.items.map((item) => [item.productId, item.quantity]))
    }))
    setActiveFavoriteId(list.id)
    setShowFavoriteLists(false)
    setAddingFavoriteProducts(false)
    setSearch('')
  }

  const startFavoriteRename = (list: FavoriteList) => {
    setRenamingFavoriteId(list.id)
    setFavoriteNameDraft('')
    setRenameError('')
  }

  const closeFavoriteRename = () => {
    setRenamingFavoriteId(null)
    setFavoriteNameDraft('')
    setRenameError('')
  }

  const confirmFavoriteRename = async () => {
    const name = favoriteNameDraft.trim()
    if (!name) {
      setRenameError('Enter a name for this list.')
      return
    }

    if (!renamingFavoriteId) return
    try {
      await persistFavoriteUpdate(renamingFavoriteId, (list) => ({ ...list, name }))
      closeFavoriteRename()
      showToast(`Favourite renamed to ${name}`)
    } catch (error) {
      setRenameError(error instanceof Error ? error.message : 'The favourite list could not be renamed.')
    }
  }

  const deleteFavoriteList = async (list: FavoriteList) => {
    if (!window.confirm(`Delete ${list.name} and all its saved products?`)) return
    await favoriteRepository.remove(list.id)
    setFavoriteLists((current) => current.filter((entry) => entry.id !== list.id))
    showToast(`${list.name} deleted`)
  }

  const handleShare = async () => {
    try {
      const result = await shareText(formatGroceryList(reviewItems))
      showToast(result === 'copied' ? 'List copied to clipboard' : result === 'cancelled' ? 'Sharing cancelled' : 'List shared')
    } catch {
      showToast('Sharing is unavailable')
    }
  }

  const handleWhatsAppShare = () => {
    shareViaWhatsApp(formatGroceryList(reviewItems))
  }

  const renameDialog = renamingFavorite && (
    <div
      className="dialog-backdrop"
      role="presentation"
      onClick={(event) => {
        if (event.target === event.currentTarget) closeFavoriteRename()
      }}
    >
      <section className="rename-dialog" role="dialog" aria-modal="true" aria-labelledby="rename-favorite-title">
        <h2 id="rename-favorite-title">Rename favourite list</h2>
        <form onSubmit={(event) => {
          event.preventDefault()
          void confirmFavoriteRename()
        }}>
          <input
            autoFocus
            value={favoriteNameDraft}
            onChange={(event) => {
              setFavoriteNameDraft(event.target.value)
              setRenameError('')
            }}
            placeholder="Enter new name"
            aria-label="Enter new name"
            aria-describedby={renameError ? 'rename-favorite-error' : undefined}
          />
          {renameError && <p className="rename-error" id="rename-favorite-error">{renameError}</p>}
          <div className="rename-dialog-actions">
            <button type="button" className="rename-cancel-button" onClick={closeFavoriteRename}>Cancel</button>
            <button type="submit" className="rename-confirm-button">Confirm</button>
          </div>
        </form>
      </section>
    </div>
  )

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

  if (reviewMode !== null) {
    return (
      <main className="mobile-shell review-screen">
        <header className="app-header review-header">
          <button className="back-button" type="button" onClick={() => setReviewMode(null)} aria-label="Back to list">‹</button>
          <div>
            <p className="eyebrow">{reviewMode === 'favorite' ? 'Favourite list' : 'Your list'}</p>
            <h1>{reviewMode === 'favorite' ? activeFavorite?.name : 'MY GROCERY LIST'}</h1>
          </div>
          <span className={`status-dot ${online ? 'online' : 'offline'}`} title={online ? 'Online' : 'Offline'} />
        </header>

        <section className="review-content">
          {reviewItems.length === 0 ? (
            <div className="empty-state">
              <div className="brand-mark small">M</div>
              <h2>Your list is empty</h2>
              <p>Add products from the catalogue.</p>
              <button className="secondary-button" onClick={() => setReviewMode(null)}>Browse products</button>
            </div>
          ) : (
            <>
              <div className="cart-list">
                {reviewItems.map((item) => (
                  <CartItemRow
                    key={item.productId}
                    item={item}
                    onChange={(quantity) => updateReviewItem(item, quantity)}
                    onRemove={() => removeReviewItem(item.productId)}
                  />
                ))}
              </div>
              <div className="review-actions">
                <button className="review-back-button" type="button" onClick={() => setReviewMode(null)}>Back / Edit List</button>
                <button className="share-button" type="button" onClick={handleShare}>
                  <span aria-hidden="true">↗</span> Share
                </button>
                <button className="whatsapp-button" type="button" onClick={handleWhatsAppShare}>WhatsApp</button>
                {reviewMode === 'cart' && (
                  <button className="favorite-save-button" type="button" onClick={addCurrentListToFavorites}>
                    <span aria-hidden="true">♥</span> Add to favourites
                  </button>
                )}
              </div>
            </>
          )}
        </section>
        {toast && <button className={`toast${toast.fading ? ' is-fading' : ''}`} onClick={() => setToast(null)} aria-live="polite" aria-atomic="true">{toast.message}</button>}
      </main>
    )
  }

  if (showFavoriteLists) {
    return (
      <main className="mobile-shell favorite-overview">
        <header className="app-header favorite-overview-header">
          <button className="back-button" type="button" onClick={() => setShowFavoriteLists(false)} aria-label="Back to products">‹</button>
          <div>
            <p className="eyebrow">Saved lists</p>
            <h1>Favourites</h1>
          </div>
        </header>
        <section className="favorite-list" aria-label="Favourite lists">
          {favoriteLists.length === 0 ? (
            <div className="empty-state compact">
              <h2>No favourites yet</h2>
              <p>Save a list from the confirm page to find it here.</p>
            </div>
          ) : favoriteLists.map((list) => (
            <article className="favorite-list-card" key={list.id}>
              <button className="favorite-list-open" type="button" onClick={() => openFavoriteList(list)}>
                <strong>{list.name}</strong>
                <span>{list.items.length} {list.items.length === 1 ? 'item' : 'items'}</span>
              </button>
              <div className="favorite-list-actions">
                <button className="favorite-list-rename" type="button" onClick={() => startFavoriteRename(list)}>Rename</button>
                <button
                  className="favorite-list-delete"
                  type="button"
                  onClick={() => deleteFavoriteList(list)}
                  aria-label={`Delete ${list.name}`}
                >
                  Delete
                </button>
              </div>
            </article>
          ))}
        </section>
        {toast && <button className={`toast${toast.fading ? ' is-fading' : ''}`} onClick={() => setToast(null)} aria-live="polite" aria-atomic="true">{toast.message}</button>}
        {renameDialog}
      </main>
    )
  }

  return (
    <main className="mobile-shell">
      <header className="app-header">
        {activeFavorite ? (
          <>
            <button
              className="back-button"
              type="button"
              onClick={() => {
                setActiveFavoriteId(null)
                setShowFavoriteLists(true)
                setAddingFavoriteProducts(false)
              }}
              aria-label="Back to favourite lists"
            >
              ‹
            </button>
            <div className="favorite-editor-heading">
              <p className="eyebrow">Favourite list</p>
              <h1>{activeFavorite.name}</h1>
            </div>
            <button
              className="favorite-rename-trigger"
              type="button"
              onClick={() => startFavoriteRename(activeFavorite)}
            >
              Rename
            </button>
          </>
        ) : (
          <>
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
              <button
                className="favorites-button"
                type="button"
                onClick={() => setShowFavoriteLists(true)}
                aria-label="Open favourite lists"
                title="Favourite lists"
              >
                ♥
              </button>
            </div>
          </>
        )}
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

      {activeFavorite && (
        <div className="favorite-products-toggle">
          <button
            type="button"
            className="favorite-products-toggle-button"
            onClick={() => {
              setAddingFavoriteProducts((current) => !current)
              setSearch('')
            }}
          >
            {addingFavoriteProducts ? 'Done adding products' : '+ Add products'}
          </button>
          {addingFavoriteProducts && <span>Choose products to add to this favourite.</span>}
        </div>
      )}

      <section className="product-list" aria-label="Grocery products">
        {displayedProducts.map((product) => {
          const currentItem = (activeFavorite?.items ?? cart).find((item) => item.productId === product.id)
          return (
            <article
              className={`product-card${currentItem ? ' is-in-list' : ''}`}
              key={product.id}
            >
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
                  {currentItem && <span className="cart-status">{activeFavorite ? 'In favourite' : 'In list'}</span>}
                </div>
                <label className="quantity-label">
                  <span>Quantity</span>
                  <QuantitySelector
                    unitType={product.unit_type as UnitType}
                    value={quantities[product.id] ?? (product.unit_type === 'number' ? 1 : 1)}
                    onChange={(quantity) => setQuantities((current) => ({ ...current, [product.id]: quantity }))}
                  />
                </label>
                {activeFavorite ? (
                  currentItem ? (
                    <div className="product-cart-actions">
                      <button className="add-button" type="button" onClick={() => addToFavorite(product)}>
                        Update list
                      </button>
                      <button
                        className="product-remove-button"
                        type="button"
                        onClick={() => removeFavoriteItem(product.id)}
                        aria-label={`Remove ${product.name} from ${activeFavorite.name}`}
                      >
                        Remove
                      </button>
                    </div>
                  ) : (
                    <button className="add-button" type="button" onClick={() => addToFavorite(product)}>
                      Add to list
                    </button>
                  )
                ) : (
                  currentItem ? (
                    <div className="product-cart-actions">
                      <button className="add-button" type="button" onClick={() => addToCart(product)}>
                        Update list
                      </button>
                      <button
                        className="product-remove-button"
                        type="button"
                        onClick={() => removeCartItem(product.id)}
                        aria-label={`Remove ${product.name} from list`}
                      >
                        Remove
                      </button>
                    </div>
                  ) : (
                    <button className="add-button" type="button" onClick={() => addToCart(product)}>
                      Add to Cart
                    </button>
                  )
                )}
              </div>
            </article>
          )
        })}
        {displayedProducts.length === 0 && (
          <div className="empty-state compact">
            {activeFavorite && !addingFavoriteProducts && activeFavorite.items.length === 0 ? (
              <>
                <h2>No products in this favourite</h2>
                <p>Add products to start building this list.</p>
                <button
                  className="favorite-products-toggle-button"
                  type="button"
                  onClick={() => {
                    setAddingFavoriteProducts(true)
                    setSearch('')
                  }}
                >
                  + Add products
                </button>
              </>
            ) : (
              <>
                <h2>No groceries found</h2>
                <p>Try another search.</p>
              </>
            )}
          </div>
        )}
      </section>

      <div className={`floating-bar${activeFavorite ? ' floating-bar-favorites' : ''}`}>
        <div className="floating-cart-summary">
          <span>{activeFavorite ? 'FAVOURITE' : 'CART'}</span>
          <strong>{(activeFavorite?.items ?? cart).length} {(activeFavorite?.items ?? cart).length === 1 ? 'ITEM' : 'ITEMS'}</strong>
        </div>
        <button
          className="floating-confirm"
          type="button"
          disabled={(activeFavorite?.items ?? cart).length === 0}
          onClick={() => setReviewMode(activeFavorite ? 'favorite' : 'cart')}
        >
          Confirm <span aria-hidden="true">›</span>
        </button>
        {!activeFavorite && (
          <button
            className="floating-delete"
            type="button"
            disabled={cart.length === 0}
            onClick={deleteCurrentList}
          >
            Delete
          </button>
        )}
      </div>
      {toast && <button className={`toast${toast.fading ? ' is-fading' : ''}`} onClick={() => setToast(null)} aria-live="polite" aria-atomic="true">{toast.message}</button>}
      {renameDialog}
    </main>
  )
}

export default App
