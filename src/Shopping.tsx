import { AddressBook, DeliveryFields, type DeliveryAddress, Reviews, useAccount } from './Customer'
import { api, useStore } from './store'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import {
  ArrowLeft,
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  Minus,
  Plus,
  Search,
  Trash2,
  Truck,
  X,
} from 'lucide-react'
import { priceLabel, type BagItem, type Product } from './catalog'
import { Favorite, Price, type Panel } from './Storefront'

export function Drawer({
  children,
  panel,
  close,
  back,
  busy,
}: {
  busy: boolean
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
      onCancel={(event) => (busy ? event.preventDefault() : close())}
      onClick={(e) => {
        if (!busy && e.target === e.currentTarget) close()
      }}
    >
      <div className="drawer">
        <div className="drawer-heading">
          {back && (
            <button className="icon" aria-label="Back" disabled={busy} onClick={back}>
              <ArrowLeft />
            </button>
          )}
          <h2>{panel}</h2>
          <button className="icon" aria-label="Close" disabled={busy} onClick={close}>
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

function ProductGallery({ product, children }: { product: Product; children: ReactNode }) {
  const photos = product.images?.length ? product.images : [product.image]
  const track = useRef<HTMLDivElement>(null)
  const thumbnails = useRef<HTMLDivElement>(null)
  const [index, setIndex] = useState(0)

  function goTo(next: number) {
    const rail = track.current
    if (rail) rail.scrollTo({ left: next * rail.clientWidth })
  }

  useEffect(() => {
    const strip = thumbnails.current
    const active = strip?.children[index] as HTMLElement | undefined
    if (strip && active) {
      strip.scrollTo({ left: active.offsetLeft - (strip.clientWidth - active.clientWidth) / 2 })
    }
  }, [index])

  return (
    <div
      className="product-gallery"
      role="group"
      aria-label="Product photos"
      onKeyDown={(event) => {
        if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
          event.preventDefault()
          goTo(index + (event.key === 'ArrowLeft' ? -1 : 1))
        }
      }}
    >
      <div className="detail-image">
        <div
          className="photo-track"
          ref={track}
          tabIndex={photos.length > 1 ? 0 : undefined}
          onScroll={({ currentTarget }) =>
            setIndex(Math.round(currentTarget.scrollLeft / currentTarget.clientWidth))
          }
        >
          {photos.map((url, i) => (
            <img key={url} src={url} alt={product.name + ', photo ' + (i + 1)} />
          ))}
        </div>
        {children}
        {photos.length > 1 && (
          <>
            <button
              className="photo-prev"
              aria-label="Previous photo"
              disabled={index === 0}
              onClick={() => goTo(index - 1)}
            >
              <ChevronLeft size={20} />
            </button>
            <button
              className="photo-next"
              aria-label="Next photo"
              disabled={index === photos.length - 1}
              onClick={() => goTo(index + 1)}
            >
              <ChevronRight size={20} />
            </button>
            <span className="photo-count" aria-live="polite">
              {index + 1} / {photos.length}
            </span>
          </>
        )}
      </div>
      {photos.length > 1 && (
        <div className="gallery" ref={thumbnails}>
          {photos.map((url, i) => (
            <button key={url} aria-pressed={i === index} onClick={() => goTo(i)}>
              <img src={url} alt={'Photo ' + (i + 1)} />
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

export function ProductDetails({
  product,
  saved,
  toggle,
  add,
  login,
}: {
  login: () => void
  product: Product
  saved: boolean
  toggle: () => void
  add: (size: number) => void
}) {
  const [size, setSize] = useState<number>()
  const [warning, setWarning] = useState(false)
  return (
    <>
      <ProductGallery product={product}>
        <Favorite name={product.name} saved={saved} toggle={toggle} />
      </ProductGallery>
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
      <Reviews productId={product.id} login={login} />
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
  const { products } = useStore()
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
  account: (from?: Panel) => void
  setBusy: (value: boolean) => void
  complete: () => void
  bag: BagItem[]
  update: (item: BagItem, quantity: number) => void
  checkout: boolean
  proceed: () => void
  close: () => void
}

export function Bag({ account, bag, update, checkout, proceed, close, complete, setBusy }: BagProps) {
  const { customer, loading } = useAccount()
  const { products, deliveryFee, freeDelivery } = useStore()
  const [order, setOrder] = useState<{ orderId: number; whatsappUrl?: string }>()
  if (order && checkout)
    return (
      <>
        <h2>Order #{order.orderId} received</h2>
        <p className="description">Pay in cash when your order arrives.</p>
        {order.whatsappUrl && (
          <>
            <a className="underlined order-link" href={order.whatsappUrl} target="_blank" rel="noreferrer">
              Send order via WhatsApp
            </a>
            <p className="meta">
              Tap Send in WhatsApp to share your delivery details, order and photo links with the store.
            </p>
          </>
        )}
        {customer && (
          <button className="underlined order-link" onClick={() => account()}>
            View my orders
          </button>
        )}
        <button className="primary" onClick={close}>
          Continue shopping
        </button>
      </>
    )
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
        <p className="notice">
          {api ? 'Cash on delivery' : 'Checkout preview only. Orders and payments are unavailable.'}
        </p>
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
                  <button
                    aria-label="Increase quantity"
                    disabled={quantity >= 20}
                    onClick={() => update(item, quantity + 1)}
                  >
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
        <Delivery
          setBusy={setBusy}
          close={close}
          shipping={shipping}
          items={lines.map(({ id, quantity, size, product }) => ({
            id,
            size,
            quantity,
            price: product.price,
          }))}
          placed={(order) => {
            setOrder(order)
            complete()
          }}
        />
      ) : (
        <div className="panel-actions">
          {api && !customer && !loading && (
            <button className="underlined" onClick={() => account('Shopping bag')}>
              Sign in to save and track this order
            </button>
          )}
          <button className="primary" disabled={loading} onClick={proceed}>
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

function Delivery({
  close,
  shipping,
  items,
  placed,
  setBusy,
}: {
  setBusy: (value: boolean) => void
  close: () => void
  shipping: number
  items: (BagItem & { price: number })[]
  placed: (order: { orderId: number; whatsappUrl?: string }) => void
}) {
  const { customer } = useAccount()
  const { whatsappNumber } = useStore()
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')
  async function submitOrder() {
    if (!summary || pending) return
    setPending(true)
    setBusy(true)
    setError('')
    try {
      const { name, phone, address, city, label } = summary
      const payload = { name, phone, address, city, label, shipping, items }
      const digest = await crypto.subtle.digest(
        'SHA-256',
        new TextEncoder().encode(JSON.stringify(payload)),
      )
      const key = 'kovo.pending.' + Array.from(new Uint8Array(digest)).join('-')
      const requestId = localStorage.getItem(key) || crypto.randomUUID()
      localStorage.setItem(key, requestId)
      const response = await fetch(api + '/checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...(customer && { 'X-WP-Nonce': customer.nonce }) },
        body: JSON.stringify({ ...payload, requestId }),
        signal: AbortSignal.timeout(20000),
      })
      const result = await response.json()
      if (response.ok && Number.isSafeInteger(result.orderId)) {
        localStorage.removeItem(key)
        placed(result)
        if (whatsappNumber && result.whatsappUrl?.startsWith('https://wa.me/' + whatsappNumber + '?')) {
          window.location.assign(result.whatsappUrl)
        }
      } else setError(result.message || 'Please check your details and retry.')
    } catch {
      setError('Order confirmation failed. Retry with the same details to check the order.')
    } finally {
      setPending(false)
      setBusy(false)
    }
  }
  const [summary, setSummary] = useState<DeliveryAddress>()
  const [selected, setSelected] = useState<string>()
  return (
    <>
      {customer ? (
        !summary && (
          <AddressBook
            nonce={customer.nonce}
            name={customer.name}
            initialId={selected}
            review={(entry) => {
              setSelected(entry.id)
              setSummary(entry)
            }}
          />
        )
      ) : (
        <form
          hidden={!!summary}
          onSubmit={(event) => {
            event.preventDefault()
            const data = new FormData(event.currentTarget)
            setSummary({
              name: String(data.get('name')),
              phone: String(data.get('phone')),
              address: String(data.get('address')),
              city: String(data.get('city')),
            })
          }}
        >
          <h3>Delivery details</h3>
          <DeliveryFields />
          <button className="primary">Review order</button>
        </form>
      )}
      {summary && (
        <>
          <p className="description">
            {[summary.label, summary.name, summary.phone, summary.address, summary.city]
              .filter(Boolean)
              .join(' · ')}
          </p>
          <button
            className="underlined"
            type="button"
            disabled={pending}
            onClick={() => {
              setSummary(undefined)
              setError('')
            }}
          >
            Edit details
          </button>
          <h3>Cash on delivery</h3>
          {api ? (
            <>
              {error && (
                <p role="alert" className="sale">
                  {error}
                </p>
              )}
              {whatsappNumber && (
                <p className="description">
                  WhatsApp will open with your order, delivery details and photo links. Tap Send to share
                  them with KOVO at +{whatsappNumber}.
                </p>
              )}
              <button className="primary" type="button" disabled={pending} onClick={submitOrder}>
                {pending ? 'Submitting…' : whatsappNumber ? 'Place order & open WhatsApp' : 'Place order'}
              </button>
            </>
          ) : (
            <>
              <p className="description">
                This is a preview. Your details stay on this page and no order is sent.
              </p>
              <button type="button" className="primary" onClick={close}>
                Return to shop
              </button>
            </>
          )}
        </>
      )}
    </>
  )
}
