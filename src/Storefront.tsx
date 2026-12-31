import { useStore } from './store'
import { useEffect, useId, useState } from 'react'
import {
  ChevronDown,
  ChevronRight,
  Heart,
  Menu,
  Plus,
  Search,
  ShoppingBag,
  SlidersHorizontal,
  UserRound,
} from 'lucide-react'
import { departments, priceLabel, type Category, type Department, type Product } from './catalog'

export function Brand({ home }: { home: () => void }) {
  const letterId = useId()
  return (
    <button className="brand" aria-label="KOVO home" onClick={home}>
      <svg viewBox="0 0 154 38" fill="currentColor" aria-hidden="true">
        <g transform="translate(7 1) skewX(-10)">
          <path d="M0 0h11v14L25 0h14L20.5 17.3 34 36H20.5L11 22.5V36H0Z" />
          <path
            id={letterId}
            fillRule="evenodd"
            d="M52 0C40 0 32.5 7.6 32.5 18S40 36 52 36 71.5 28.4 71.5 18 64 0 52 0Zm0 9.3a8.7 8.7 0 1 1 0 17.4 8.7 8.7 0 1 1 0-17.4Z"
          />
          <path d="M68 0h12l8 23L98 0h12L93 36H81Z" />
          <use href={'#' + letterId} x="72" />
        </g>
      </svg>
    </button>
  )
}

export type Panel =
  | 'My account'
  | 'FAQs'
  | 'Menu'
  | 'Search'
  | 'Wishlist'
  | 'Shopping bag'
  | 'Filters'
  | 'Checkout'
  | 'Product details'

type HeaderProps = {
  department: Department
  navigate: (d: Department) => void
  open: (p: Panel) => void
  count: number
  saved: number
}

export function Header({ department, navigate, open, count, saved }: HeaderProps) {
  const [compact, setCompact] = useState(false)
  useEffect(() => {
    function onScroll() {
      if (window.scrollY > 48) setCompact(true)
      else if (window.scrollY < 16) setCompact(false)
    }
    onScroll()
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [])
  return (
    <header className={compact ? 'compact' : undefined}>
      <div className="header-inner wrap">
        <button className="icon menu-trigger" aria-label="Menu" onClick={() => open('Menu')}>
          <Menu />
        </button>
        <Brand home={() => navigate('Home')} />
        <nav aria-label="Main">
          {departments.map((d) => (
            <button
              key={d}
              className={d === 'Sale' ? 'sale' : ''}
              aria-current={d === department ? 'page' : undefined}
              onClick={() => navigate(d)}
            >
              {d}
            </button>
          ))}
        </nav>
        <div className="actions">
          <button
            className="icon account-trigger"
            aria-label="My account"
            onClick={() => open('My account')}
          >
            <UserRound />
          </button>
          <button className="search-trigger" aria-label="Search shoes" onClick={() => open('Search')}>
            <Search size={20} />
            <span>Search shoes</span>
          </button>
          <button
            className="icon"
            aria-label={'Wishlist, ' + saved + ' saved'}
            onClick={() => open('Wishlist')}
          >
            <Heart />
            {saved > 0 && <b>{saved}</b>}
          </button>
          <button
            className="icon"
            aria-label={'Shopping bag, ' + count + ' items'}
            onClick={() => open('Shopping bag')}
          >
            <ShoppingBag />
            <b>{count}</b>
          </button>
        </div>
      </div>
    </header>
  )
}

const headings = {
  Home: 'All Shoes',
  Men: 'Men’s Shoes',
  Women: 'Women’s Shoes',
  Kids: 'Kids’ Shoes',
  'New Arrivals': 'New Arrivals',
  Sale: 'Sale',
}

export function Hero({
  department,
  home,
  count,
}: {
  department: Department
  home: () => void
  count: number
}) {
  const banner = department === 'Kids' ? 'kids' : department === 'Women' ? 'women' : 'men'
  return (
    <section className="hero" aria-label="Collection">
      <img src={'/images/' + banner + '.webp'} alt="" fetchPriority="high" />
      <div className="wrap">
        <div className="crumbs">
          <button onClick={home}>Home</button>
          <ChevronRight size={15} />
          {department === 'Home' ? 'Shop' : department}
        </div>
        <h1>{headings[department]}</h1>
        <div className="count" aria-live="polite">
          {count} {count === 1 ? 'product' : 'products'}
        </div>
      </div>
    </section>
  )
}

export function Price({ product }: { product: Product }) {
  return (
    <span className="price">
      <span className={product.originalPrice ? 'sale' : ''}>{priceLabel(product.price)}</span>
      {product.originalPrice && <del>{priceLabel(product.originalPrice)}</del>}
    </span>
  )
}

export function Favorite({ saved, toggle, name }: { saved: boolean; toggle: () => void; name: string }) {
  return (
    <button
      className="icon favorite"
      aria-label={(saved ? 'Remove from wishlist, ' : 'Save to wishlist, ') + name}
      aria-pressed={saved}
      onClick={toggle}
    >
      <Heart size={21} fill={saved ? 'currentColor' : 'none'} />
    </button>
  )
}

export function ProductCard({
  product,
  saved,
  toggle,
  show,
}: {
  product: Product
  saved: boolean
  toggle: () => void
  show: () => void
}) {
  const { image, name, isNew, originalPrice, price, color, category } = product
  return (
    <article className="card">
      <button
        className="view-product"
        onClick={show}
        aria-label={'View ' + name + ', ' + color + ', ' + priceLabel(price)}
      >
        <span className="product-image">
          {isNew && <span className="badge">New</span>}
          {originalPrice && (
            <span className="badge discount">−{Math.round(100 * (1 - price / originalPrice))}%</span>
          )}
          <img src={image} alt={name + ' in ' + color} loading="lazy" />
          <span className="plus">
            <Plus size={18} />
          </span>
        </span>
        <span className="card-info">
          <strong>{name}</strong>
          <span className="meta">
            {category} · {color}
          </span>
          <Price product={product} />
        </span>
      </button>
      <Favorite saved={saved} toggle={toggle} name={name} />
    </article>
  )
}

export const blankFilters = { sizes: [] as number[], min: '', max: '', sale: false }
export type Filters = typeof blankFilters
export function matches(p: Product, filters: Filters) {
  const { sizes, min, max, sale } = filters
  return (
    (!sizes.length || sizes.some((size) => p.sizes.includes(size))) &&
    (!sale || !!p.originalPrice) &&
    (!min || p.price >= Number(min)) &&
    (!max || p.price <= Number(max))
  )
}

export function FilterForm({
  items,
  initial,
  apply,
}: {
  items: Product[]
  initial: Filters
  apply: (f: Filters) => void
}) {
  const [draft, setDraft] = useState(initial)
  const sizes = [...new Set(items.flatMap((p) => p.sizes))].sort((a, b) => a - b)
  const reversed = draft.min !== '' && draft.max !== '' && Number(draft.min) > Number(draft.max)
  const count = items.filter((p) => matches(p, draft)).length
  function toggle(size: number) {
    setDraft({
      ...draft,
      sizes: draft.sizes.includes(size) ? draft.sizes.filter((s) => s !== size) : [...draft.sizes, size],
    })
  }

  return (
    <form
      className="filters"
      onSubmit={(event) => {
        event.preventDefault()
        if (!reversed) apply(draft)
      }}
    >
      <h3>Size (EU)</h3>
      <div className="sizes">
        {sizes.map((s) => (
          <button type="button" key={s} aria-pressed={draft.sizes.includes(s)} onClick={() => toggle(s)}>
            {s}
          </button>
        ))}
      </div>
      <h3>Price (NPR)</h3>
      <div className="price-range">
        {(['min', 'max'] as const).map((bound) => (
          <label key={bound}>
            {bound === 'min' ? 'Min price' : 'Max price'}
            <input
              type="number"
              min="0"
              step="1"
              inputMode="numeric"
              placeholder={bound === 'min' ? '0' : 'No limit'}
              value={draft[bound]}
              aria-invalid={reversed}
              onChange={(event) => setDraft({ ...draft, [bound]: event.target.value })}
            />
          </label>
        ))}
      </div>
      {reversed && (
        <p role="alert" className="sale">
          Minimum price must be at or below maximum price.
        </p>
      )}
      <hr />
      <label className="choice">
        <input
          type="checkbox"
          checked={draft.sale}
          onChange={(e) => setDraft({ ...draft, sale: e.target.checked })}
        />
        On sale only
      </label>
      <div className="panel-actions">
        <button className="primary" disabled={reversed}>
          Show {count} {count === 1 ? 'product' : 'products'}
        </button>
        <button type="button" className="underlined" onClick={() => setDraft(blankFilters)}>
          Reset filters
        </button>
      </div>
    </form>
  )
}

export const sorts = {
  Featured: () => 0,
  Newest: (a: Product, b: Product) => Number(!!b.isNew) - Number(!!a.isNew),
  'Price: Low to High': (a: Product, b: Product) => a.price - b.price,
  'Price: High to Low': (a: Product, b: Product) => b.price - a.price,
}
export type Sort = keyof typeof sorts

type ToolbarProps = {
  items: Product[]
  category: Category
  select: (category: Category) => void
  sort: Sort
  changeSort: (value: Sort) => void
  filters: Filters
  edit: () => void
  reset: () => void
}

export function Toolbar({ items, category, select, sort, changeSort, filters, edit, reset }: ToolbarProps) {
  const { categories } = useStore()
  const count = filters.sizes.length + Number(!!(filters.min || filters.max)) + Number(filters.sale)
  return (
    <div className="toolbar">
      <div className="categories" aria-label="Shoe categories">
        {['All Shoes', ...categories]
          .filter((c) => c === 'All Shoes' || items.some((p) => p.category === c))
          .map((c) => (
            <button key={c} aria-pressed={category === c} onClick={() => select(c)}>
              {c}
            </button>
          ))}
      </div>
      <div className="tools">
        {count > 0 && (
          <button className="underlined" onClick={reset}>
            Clear
          </button>
        )}
        <button onClick={edit}>
          <SlidersHorizontal size={17} />
          Filters{count > 0 && ' (' + count + ')'}
        </button>
        <label className="sort">
          <span>Sort by</span> {sort}
          <ChevronDown size={17} />
          <select aria-label="Sort by" value={sort} onChange={(e) => changeSort(e.target.value as Sort)}>
            {Object.keys(sorts).map((value) => (
              <option key={value}>{value}</option>
            ))}
          </select>
        </label>
      </div>
    </div>
  )
}
