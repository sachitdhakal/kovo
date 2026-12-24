import { useEffect, useRef, useState, type ReactNode } from 'react'
import { ArrowLeft, ArrowRight, ChevronRight, Minus, Plus, Search, Trash2, Truck, X } from 'lucide-react'
import { products, priceLabel, freeDelivery, deliveryFee, type BagItem, type Product } from './catalog'
import { Favorite, Price, type Panel } from './Storefront'

export function Drawer({
  children,
  panel,
  close,
  back,
}: {
  children: ReactNode
  panel: Panel
  close: () => void
  back?: () => void
}) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const dialog = ref.current!
    dialog.showModal()
    const input = dialog.querySelector('input[type=search]') as HTMLInputElement | null
    input?.focus()
    return () => dialog.close()
  }, [panel])

  return (
    <dialog
      ref={ref}
      aria-label={panel}
      onCancel={close}
      onClick={(e) => {
        if (e.target === e.currentTarget) close()
      }}
    >
      <div className="drawer">
        <div className="drawer-heading">
          {back && (
            <button className="icon" aria-label="Back" onClick={back}>
              <ArrowLeft />
            </button>
          )}
          <h2>{panel}</h2>
          <button className="icon" aria-label="Close" onClick={close}>
            <X />
          </button>
        </div>
        <div key={panel} className="drawer-body">
          {children}
        </div>
      </div>
    </dialog>
  )
}

export function ProductDetails({
  product,
  saved,
  toggle,
  add,
}: {
  product: Product
  saved: boolean
  toggle: () => void
  add: (size: number) => void
}) {
  const [size, setSize] = useState<number>()
  const [warning, setWarning] = useState(false)
  return (
    <>
      <div className="detail-image">
        <img src={product.image} alt={product.name} />
        <Favorite name={product.name} saved={saved} toggle={toggle} />
      </div>
      <h2>{product.name}</h2>
      <p className="meta">
        {product.category} · {product.color}
      </p>
      <Price product={product} />
      <p className="description">{product.description}</p>
      <h3>Select size (EU)</h3>
      <div className="sizes">
        {product.sizes.map((s) => (
          <button
            key={s}
            aria-pressed={size === s}
            onClick={() => {
              setSize(s)
              setWarning(false)
            }}
          >
            {s}
          </button>
        ))}
      </div>
      {warning && (
        <p role="alert" className="sale">
          Choose a size to add this pair.
        </p>
      )}
      <div className="panel-actions">
        <button className="primary" onClick={() => (size ? add(size) : setWarning(true))}>
          Add to bag <Plus size={18} />
        </button>
      </div>
    </>
  )
}

export function ProductList({
  wishlist,
  query,
  search,
  show,
  remove,
}: {
  wishlist?: number[]
  query: string
  search: (query: string) => void
  show: (p: Product) => void
  remove: (id: number) => void
}) {
  const terms = query.toLowerCase().trim().split(/\s+/)
  const list = wishlist
    ? products.filter((p) => wishlist.includes(p.id))
    : products.filter((p) => {
        const words = [
          p.name,
          p.category,
          p.color,
          ...p.audience,
          'shoes',
          p.isNew ? 'new' : '',
          p.originalPrice ? 'sale' : '',
        ]
          .join(' ')
          .toLowerCase()
          .split(/\s+/)
        return terms.every((t) => words.some((w) => w.startsWith(t)))
      })

  return (
    <>
      {!wishlist && (
        <label className="search-field">
          <Search size={20} />
          <input
            type="search"
            aria-label="Search the collection"
            placeholder="Search by name, category or color"
            value={query}
            onChange={(e) => search(e.target.value)}
          />
        </label>
      )}
      {list.length > 0 ? (
        <h3>
          {wishlist ? 'Saved shoes' : query ? 'Search results' : 'All shoes'} ({list.length})
        </h3>
      ) : (
        <p className="description">
          {wishlist
            ? 'Your wishlist is empty. Tap a heart to save a pair here.'
            : 'No matches. Try a different name or color.'}
        </p>
      )}
      {list.map((p) => (
        <div className="result" key={p.id}>
          <button onClick={() => show(p)}>
            <img src={p.image} alt="" />
            <span>
              <strong>{p.name}</strong>
              <span className="meta">{p.color}</span>
              <Price product={p} />
            </span>
            {!wishlist && <ChevronRight size={18} />}
          </button>
          {wishlist && <Favorite name={p.name} saved toggle={() => remove(p.id)} />}
        </div>
      ))}
    </>
  )
}

type BagProps = {
  bag: BagItem[]
  update: (item: BagItem, quantity: number) => void
  checkout: boolean
  proceed: () => void
  close: () => void
}

export function Bag({ bag, update, checkout, proceed, close }: BagProps) {
  const lines = bag.map((item) => ({ ...item, product: products.find((p) => p.id === item.id)! }))
  const subtotal = lines.reduce((total, line) => total + line.quantity * line.product.price, 0)
  const shipping = subtotal >= freeDelivery ? 0 : deliveryFee
  if (!lines.length)
    return (
      <>
        <p className="description">Your shopping bag is empty.</p>
        <button className="primary" onClick={close}>
          Continue shopping
        </button>
      </>
    )

  return (
    <>
      {checkout ? (
        <p className="notice">Checkout preview only. Orders and payments are unavailable.</p>
      ) : (
        <div className="notice">
          <Truck size={20} />
          {shipping
            ? 'Add ' + priceLabel(freeDelivery - subtotal) + ' more for free delivery.'
            : 'Your bag qualifies for free delivery.'}
        </div>
      )}
      {lines.map(({ product, size, quantity }) => {
        const item = { id: product.id, size, quantity }
        return (
          <div className="bag-item" key={product.id + '-' + size}>
            <img src={product.image} alt="" />
            <div>
              <strong>{product.name}</strong>
              <span className="meta">
                {product.color} · EU {size}
              </span>
              {checkout ? (
                <span>Qty {quantity}</span>
              ) : (
                <div className="quantity">
                  <button
                    aria-label="Decrease quantity"
                    disabled={quantity === 1}
                    onClick={() => update(item, quantity - 1)}
                  >
                    <Minus size={15} />
                  </button>
                  {quantity}
                  <button aria-label="Increase quantity" onClick={() => update(item, quantity + 1)}>
                    <Plus size={15} />
                  </button>
                </div>
              )}
            </div>
            <div className="line-price">
              <strong>{priceLabel(product.price * quantity)}</strong>
              {!checkout && (
                <button aria-label={'Remove ' + product.name} onClick={() => update(item, 0)}>
                  <Trash2 size={17} />
                </button>
              )}
            </div>
          </div>
        )
      })}
      <div className="total">
        <span>Subtotal</span>
        {priceLabel(subtotal)}
      </div>
      <div className="total">
        <span>Standard delivery</span>
        {shipping ? priceLabel(shipping) : 'Free'}
      </div>
      <div className="total grand">
        <span>Total</span>
        {priceLabel(subtotal + shipping)}
      </div>
      {checkout ? (
        <Delivery close={close} />
      ) : (
        <div className="panel-actions">
          <button className="primary" onClick={proceed}>
            Checkout <ArrowRight size={18} />
          </button>
          <button className="underlined" onClick={close}>
            Continue shopping
          </button>
        </div>
      )}
    </>
  )
}

function Delivery({ close }: { close: () => void }) {
  const [summary, setSummary] = useState<string[]>()
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        const data = new FormData(e.currentTarget)
        setSummary(['name', 'phone', 'address', 'city'].map((field) => String(data.get(field))))
      }}
    >
      <h3>Delivery details</h3>
      <div hidden={!!summary}>
        <label>
          Full name
          <input name="name" autoComplete="name" required pattern=".*\S.*" />
        </label>
        <label>
          Phone number
          <input type="tel" name="phone" autoComplete="tel" required pattern="[+0-9 ]{7,18}" />
        </label>
        <label>
          Street address
          <input name="address" autoComplete="street-address" required pattern=".*\S.*" />
        </label>
        <label>
          City
          <input name="city" autoComplete="address-level2" required pattern=".*\S.*" />
        </label>
        <button className="primary">Review order</button>
      </div>
      {summary && (
        <>
          <p className="description">{summary.join(' · ')}</p>
          <button className="underlined" type="button" onClick={() => setSummary(undefined)}>
            Edit details
          </button>
          <h3>Cash on delivery</h3>
          <p className="description">
            This is a preview. Your details stay on this page and no order is sent.
          </p>
          <button type="button" className="primary" onClick={close}>
            Return to shop
          </button>
        </>
      )}
    </form>
  )
}
