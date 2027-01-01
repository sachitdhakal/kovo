import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import { type Product } from './catalog'

export const api = import.meta.env.VITE_KOVO_API as string | undefined

type Store = {
  products: Product[]
  categories: string[]
  deliveryFee: number
  freeDelivery: number
  whatsappNumber?: string
}

const StoreContext = createContext<Store | null>(null)

export function useStore() {
  const store = useContext(StoreContext)
  if (!store) throw new Error('Store unavailable')
  return store
}

async function loadStore(signal: AbortSignal): Promise<Store> {
  if (!api) return import('./demo')
  const response = await fetch(api + '/catalog', { signal, cache: 'no-store' })
  if (!response.ok) throw new Error('Catalog request failed')
  const store: Store = await response.json()
  if (
    !Number.isSafeInteger(store.deliveryFee) ||
    store.deliveryFee < 0 ||
    !Number.isSafeInteger(store.freeDelivery) ||
    store.freeDelivery <= 0 ||
    !Array.isArray(store.categories) ||
    !store.categories.every((name) => typeof name === 'string') ||
    !Array.isArray(store.products) ||
    !store.products.every(
      (p) =>
        Number.isSafeInteger(p.id) &&
        Number.isSafeInteger(p.price) &&
        p.price > 0 &&
        typeof p.name === 'string' &&
        typeof p.color === 'string' &&
        typeof p.image === 'string' &&
        store.categories.includes(p.category) &&
        Array.isArray(p.sizes) &&
        Array.isArray(p.audience),
    )
  ) {
    throw new Error('Invalid catalog')
  }
  return store
}

export function StoreProvider({ children }: { children: ReactNode }) {
  const [store, setStore] = useState<Store>()
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    const controller = new AbortController()
    const timeout = setTimeout(() => controller.abort(), 15000)
    let active = true
    loadStore(controller.signal)
      .then((data) => {
        if (active) setStore(data)
      })
      .catch(() => {
        if (active) setFailed(true)
      })
      .finally(() => clearTimeout(timeout))
    return () => {
      active = false
      clearTimeout(timeout)
      controller.abort()
    }
  }, [])
  if (failed)
    return (
      <main className="empty" role="alert">
        <h2>We couldn’t load the store.</h2>
        <button className="underlined" onClick={() => location.reload()}>
          Try again
        </button>
      </main>
    )
  if (!store)
    return (
      <main className="empty" role="status">
        Loading KOVO…
      </main>
    )
  return <StoreContext.Provider value={store}>{children}</StoreContext.Provider>
}
