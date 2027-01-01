import { AccountPanel, FAQs } from './Customer'
import { api, useStore } from './store'
import { useEffect, useState } from 'react'
import { ArrowUp, ChevronRight, Search, Heart, ShoppingBag, CircleHelp } from 'lucide-react'
import {
  collection,
  departments,
  type BagItem,
  type Category,
  type Department,
  type Product,
} from './catalog'
import {
  Brand,
  Header,
  Hero,
  Toolbar,
  FilterForm,
  ProductCard,
  blankFilters,
  matches,
  sorts,
  type Panel,
  type Sort,
} from './Storefront'
import { Bag, Drawer, ProductDetails, ProductList } from './Shopping'

function useStoredList<T>(key: string, valid: (item: T) => boolean) {
  const [items, setItems] = useState<T[]>(() => {
    try {
      const value = JSON.parse(localStorage.getItem(key) ?? '[]')
      return Array.isArray(value) ? value.filter(valid) : []
    } catch {
      return []
    }
  })
  useEffect(() => {
    try {
      localStorage.setItem(key, JSON.stringify(items))
    } catch {
      /* Keep in-memory shopping available in private browsing. */
    }
  }, [items, key])
  return [items, setItems] as const
}

function departmentHash(page: Department) {
  return '#' + (page === 'Home' ? 'shop' : page.toLowerCase().replace(' ', '-'))
}

function currentDepartment(): Department {
  if (location.hash === departmentHash('Home')) return 'Home'
  return departments.find((d) => departmentHash(d) === location.hash) ?? 'Men'
}

export default function App() {
  const { products } = useStore()
  const storage = api ? 'kovo.live.' : 'kovo.'
  const [department, setDepartment] = useState(currentDepartment)
  const [category, setCategory] = useState<Category>('All Shoes')
  const [filters, setFilters] = useState(blankFilters)
  const [sort, setSort] = useState<Sort>('Featured')
  const [busy, setBusy] = useState(false)
  const [panel, setPanel] = useState<Panel | undefined>(
    location.hash === '#account' ? 'My account' : undefined,
  )
  const [returnTo, setReturnTo] = useState<Panel>()
  const [previous, setPrevious] = useState<Panel>()
  const [query, setQuery] = useState('')
  const [selected, setSelected] = useState<Product>()
  const [saved, setSaved] = useStoredList<number>(storage + 'saved', (id) =>
    products.some((p) => p.id === id),
  )
  const [bag, setBag] = useStoredList<BagItem>(
    storage + 'bag',
    (item) =>
      Number.isInteger(item.quantity) &&
      item.quantity > 0 &&
      products.some((p) => p.id === item.id && p.sizes.includes(item.size)),
  )
  const count = bag.reduce((total, item) => total + item.quantity, 0)
  const items = collection(department, products, !api)
  const byCategory = items.filter((p) => category === 'All Shoes' || p.category === category)
  const results = byCategory.filter((p) => matches(p, filters)).sort(sorts[sort])

  function resetView() {
    if (location.hash === '#account') {
      account()
      return
    }
    setDepartment(currentDepartment())
    setPanel(undefined)
    setCategory('All Shoes')
    setFilters(blankFilters)
    setSort('Featured')
    window.scrollTo(0, 0)
  }

  useEffect(() => {
    window.addEventListener('hashchange', resetView)
    return () => window.removeEventListener('hashchange', resetView)
  }, [])

  function navigate(page: Department) {
    const hash = departmentHash(page)
    if (location.hash === hash) resetView()
    else location.hash = hash
  }

  function toggle(id: number) {
    setSaved((list) => (list.includes(id) ? list.filter((value) => value !== id) : [...list, id]))
  }

  function show(product: Product) {
    setPrevious(panel)
    setSelected(product)
    setPanel('Product details')
  }

  function add(id: number, size: number) {
    const existing = bag.find((item) => item.id === id && item.size === size)
    if (existing) update(existing, Math.min(existing.quantity + 1, 20))
    else setBag([...bag, { id, size, quantity: 1 }])
    setPanel('Shopping bag')
  }

  function update(line: BagItem, quantity: number) {
    setBag(
      bag
        .map((item) => (item.id === line.id && item.size === line.size ? { ...item, quantity } : item))
        .filter((item) => item.quantity > 0),
    )
  }

  function account(from?: Panel) {
    setReturnTo(from)
    setPanel('My account')
  }

  function close() {
    if (location.hash === '#account') history.replaceState(null, '', location.pathname + location.search)
    setPanel(undefined)
  }
  const back =
    panel === 'My account'
      ? returnTo
      : panel === 'Checkout'
        ? 'Shopping bag'
        : panel === 'Product details'
          ? previous
          : undefined
  return (
    <>
      <Header
        department={department}
        navigate={navigate}
        count={count}
        saved={saved.length}
        open={(p) => {
          setQuery('')
          if (p === 'My account') account()
          else setPanel(p)
        }}
      />
      <main>
        <Hero department={department} home={() => navigate('Home')} count={results.length} />
        <div className="wrap catalog">
          <Toolbar
            key={department}
            items={items}
            category={category}
            select={setCategory}
            sort={sort}
            changeSort={setSort}
            filters={filters}
            edit={() => setPanel('Filters')}
            reset={() => setFilters(blankFilters)}
          />
          <div className="grid">
            {results.map((p) => (
              <ProductCard
                key={p.id}
                product={p}
                saved={saved.includes(p.id)}
                toggle={() => toggle(p.id)}
                show={() => show(p)}
              />
            ))}
          </div>
          {!results.length && (
            <div className="empty">
              <h2>
                {items.length ? 'No shoes match these filters' : 'No products in this collection yet'}
              </h2>
              <button
                className="underlined"
                onClick={() => (items.length ? setFilters(blankFilters) : navigate('Home'))}
              >
                {items.length ? 'Clear filters' : 'Browse all shoes'}
              </button>
            </div>
          )}
        </div>
      </main>
      <footer className="site-footer">
        <div className="wrap">
          <div className="footer-main">
            <div className="footer-brand">
              <Brand home={() => navigate('Home')} />
              <p>Footwear for men, women and kids.</p>
            </div>
            <nav className="footer-shop" aria-labelledby="footer-shop-title">
              <h2 id="footer-shop-title">Shop</h2>
              <ul>
                {departments.map((d) => (
                  <li key={d}>
                    <a
                      href={departmentHash(d)}
                      onClick={() => {
                        if (location.hash === departmentHash(d)) resetView()
                      }}
                    >
                      {d}
                    </a>
                  </li>
                ))}
              </ul>
            </nav>
            <div className="footer-links">
              <h2>Quick links</h2>
              <button onClick={() => setPanel('FAQs')}>
                <CircleHelp size={16} />
                FAQs
              </button>
              <button
                onClick={() => {
                  setQuery('')
                  setPanel('Search')
                }}
              >
                <Search size={16} />
                Search
              </button>
              <button onClick={() => setPanel('Wishlist')}>
                <Heart size={16} />
                Wishlist
              </button>
              <button onClick={() => setPanel('Shopping bag')}>
                <ShoppingBag size={16} />
                Shopping bag
              </button>
            </div>
          </div>
          <div className="footer-bottom">
            <p>© 2026 KOVO. All rights reserved. Developed by Hashtag Web Solutions. with ♥️</p>
            <button
              onClick={() =>
                window.scrollTo({
                  top: 0,
                  behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches
                    ? 'auto'
                    : 'smooth',
                })
              }
            >
              Back to top <ArrowUp size={17} aria-hidden="true" />
            </button>
          </div>
        </div>
      </footer>
      {panel && (
        <Drawer busy={busy} panel={panel} close={close} back={back ? () => setPanel(back) : undefined}>
          {panel === 'FAQs' && <FAQs />}
          {panel === 'My account' && (
            <AccountPanel
              onLogin={() => {
                if (returnTo) setPanel(returnTo)
              }}
            />
          )}
          {panel === 'Menu' &&
            departments.map((d) => (
              <button key={d} className="menu-link" onClick={() => navigate(d)}>
                {d}
                <ChevronRight />
              </button>
            ))}
          {panel === 'Menu' && (
            <button className="menu-link" onClick={() => setPanel('FAQs')}>
              FAQs
              <ChevronRight />
            </button>
          )}
          {panel === 'Filters' && (
            <FilterForm
              initial={filters}
              items={byCategory}
              apply={(f) => {
                setFilters(f)
                close()
              }}
            />
          )}
          {(panel === 'Search' || panel === 'Wishlist') && (
            <ProductList
              wishlist={panel === 'Wishlist' ? saved : undefined}
              query={query}
              search={setQuery}
              show={show}
              remove={toggle}
            />
          )}
          {panel === 'Product details' && selected && (
            <ProductDetails
              product={selected}
              login={() => account('Product details')}
              saved={saved.includes(selected.id)}
              toggle={() => toggle(selected.id)}
              add={(size) => add(selected.id, size)}
            />
          )}
          {(panel === 'Shopping bag' || panel === 'Checkout') && (
            <Bag
              bag={bag}
              account={account}
              setBusy={setBusy}
              complete={() => setBag([])}
              update={update}
              close={close}
              checkout={panel === 'Checkout'}
              proceed={() => setPanel('Checkout')}
            />
          )}
        </Drawer>
      )}
    </>
  )
}
