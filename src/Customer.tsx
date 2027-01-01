import { createContext, useContext, useEffect, useState, type FormEvent, type ReactNode } from 'react'
import { ChevronDown, RefreshCw, Star, UserRound } from 'lucide-react'
import { priceLabel } from './catalog'
import { api, useStore } from './store'

type Customer = { name: string; email: string; nonce: string }
type Account = {
  customer: Customer | null
  loading: boolean
  refresh: () => Promise<Customer | null>
  signOut: () => Promise<void>
}

const AccountContext = createContext<Account | null>(null)
export function useAccount() {
  return useContext(AccountContext)!
}

async function request<T>(path: string, nonce?: string, body?: object): Promise<T> {
  const response = await fetch(api + path, {
    method: body ? 'POST' : 'GET',
    cache: 'no-store',
    headers: {
      ...(nonce && { 'X-WP-Nonce': nonce }),
      ...(body && { 'Content-Type': 'application/json' }),
    },
    body: body && JSON.stringify(body),
    signal: AbortSignal.timeout(15000),
  })
  const data = await response.json()
  if (!response.ok) {
    throw new Error(
      data.code === 'rest_cookie_invalid_nonce'
        ? 'Session expired. Refresh the page and sign in again.'
        : data.message || 'Please try again.',
    )
  }
  return data
}

export function AccountProvider({ children }: { children: ReactNode }) {
  const [customer, setCustomer] = useState<Customer | null>(null)
  const [loading, setLoading] = useState(!!api)

  async function refresh() {
    const session = await request<{ customer: Customer | null }>('/session', undefined, {})
    setCustomer(session.customer)
    return session.customer
  }

  useEffect(() => {
    if (!api) return
    refresh()
      .catch(() => setCustomer(null))
      .finally(() => setLoading(false))
  }, [])

  async function signOut() {
    await request('/logout', customer?.nonce, {})
    setCustomer(null)
  }

  return (
    <AccountContext.Provider value={{ customer, loading, refresh, signOut }}>
      {children}
    </AccountContext.Provider>
  )
}

function message(error: unknown) {
  return error instanceof Error && error.name === 'Error'
    ? error.message
    : 'Couldn’t connect to the store. Please try again.'
}

export function AccountPanel({ onLogin }: { onLogin: () => void }) {
  const { customer, loading, refresh, signOut } = useAccount()
  const [register, setRegister] = useState(false)
  const [error, setError] = useState('')
  const [pending, setPending] = useState(false)

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const values = Object.fromEntries(new FormData(event.currentTarget))
    setPending(true)
    setError('')
    try {
      await request(register ? '/register' : '/login', undefined, values)
      if (!(await refresh())) throw new Error('Allow cookies to sign in to KOVO.')
      setRegister(false)
      onLogin()
    } catch (error) {
      setError(message(error))
    } finally {
      setPending(false)
    }
  }

  if (loading) return <p role="status">Loading account…</p>
  if (!api) return <p>Customer accounts are available when connected to WordPress.</p>
  if (customer)
    return (
      <>
        <div className="profile">
          <UserRound size={22} />
          <div>
            <strong>{customer.name}</strong>
            <span className="meta">{customer.email}</span>
          </div>
          <button
            className="underlined"
            disabled={pending}
            onClick={async () => {
              setPending(true)
              setError('')
              try {
                await signOut()
              } catch (error) {
                setError(message(error))
              } finally {
                setPending(false)
              }
            }}
          >
            Sign out
          </button>
        </div>
        {error && (
          <p role="alert" className="sale">
            {error}
          </p>
        )}
        <AddressBook nonce={customer.nonce} name={customer.name} />
        <Orders customer={customer} />
      </>
    )
  return (
    <form className="account-form" onSubmit={submit}>
      <h2>{register ? 'Create an account' : 'Sign in'}</h2>
      <p className="description">View your orders, track their status and review your shoes.</p>
      {register && (
        <label>
          Your name
          <input name="name" autoComplete="name" maxLength={60} required />
        </label>
      )}
      <label>
        Email address
        <input name="email" type="email" autoComplete="email" required />
      </label>
      <label>
        Password
        <input
          name="password"
          type="password"
          autoComplete={register ? 'new-password' : 'current-password'}
          minLength={register ? 10 : 1}
          required
        />
        {register && <span className="meta">Use at least 10 characters.</span>}
      </label>
      {error && (
        <p className="sale" role="alert">
          {error}
        </p>
      )}
      <div className="panel-actions">
        <button className="primary" disabled={pending}>
          {pending ? 'Please wait…' : register ? 'Create account' : 'Sign in'}
        </button>
        <button
          type="button"
          className="underlined"
          disabled={pending}
          onClick={() => {
            setRegister(!register)
            setError('')
          }}
        >
          {register ? 'Already have an account? Sign in' : 'Create an account'}
        </button>
      </div>
    </form>
  )
}

type Order = {
  id: number
  date: string
  status: string
  items: { name: string; size: number; color: string; price: number; quantity: number }[]
  total: number
  shipping: number
}

function dateLabel(date: string) {
  return new Date(date).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })
}

function Orders({ customer }: { customer: Customer }) {
  const [orders, setOrders] = useState<Order[]>()
  const [error, setError] = useState('')
  const [revision, setRevision] = useState(0)
  useEffect(() => {
    let active = true
    setError('')
    setOrders(undefined)
    request<Order[]>('/orders', customer.nonce)
      .then((list) => {
        if (active) setOrders(list)
      })
      .catch((error) => {
        if (active) setError(message(error))
      })
    return () => {
      active = false
    }
  }, [customer, revision])

  return (
    <section className="order-history">
      <div className="section-heading">
        <h3>My orders</h3>
        <button className="refresh" onClick={() => setRevision((n) => n + 1)}>
          <RefreshCw size={15} /> Refresh
        </button>
      </div>
      {error ? (
        <p role="alert" className="sale">
          {error}
        </p>
      ) : !orders ? (
        <p role="status">Loading orders…</p>
      ) : !orders.length ? (
        <p className="description">Orders placed while signed in will appear here.</p>
      ) : (
        orders.map((order) => (
          <details className="order" key={order.id}>
            <summary>
              <div>
                <strong>Order #{order.id}</strong>
                <span className="meta">{dateLabel(order.date)}</span>
              </div>
              <div>
                <span className={'order-status ' + order.status.toLowerCase()}>{order.status}</span>
                <span className="meta">{priceLabel(order.total)}</span>
              </div>
              <ChevronDown size={18} />
            </summary>
            {order.items.map((item, i) => (
              <div className="total" key={i}>
                <div>
                  {item.quantity} × {item.name}
                  <span className="meta">
                    {item.color} · EU {item.size}
                  </span>
                </div>
                {priceLabel(item.quantity * item.price)}
              </div>
            ))}
            <div className="total">
              Delivery <span>{order.shipping ? priceLabel(order.shipping) : 'Free'}</span>
            </div>
            <div className="total">
              <strong>Total</strong>
              <strong>{priceLabel(order.total)}</strong>
            </div>
          </details>
        ))
      )}
    </section>
  )
}

type Review = { name: string; date: string; text: string; rating: number; mine: boolean }

export function Reviews({ productId, login }: { productId: number; login: () => void }) {
  const { customer, loading } = useAccount()
  const [reviews, setReviews] = useState<Review[]>()
  const [editing, setEditing] = useState(false)
  const [rating, setRating] = useState(0)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')
  const route = '/reviews/' + productId
  useEffect(() => {
    if (!api || loading) return
    let active = true
    request<Review[]>(route, customer?.nonce)
      .then((list) => {
        if (active) setReviews(list)
      })
      .catch((error) => {
        if (active) setError(message(error))
      })
    return () => {
      active = false
    }
  }, [customer, loading, route])
  if (!api) return null
  const mine = reviews?.find((r) => r.mine)
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError('')
    setPending(true)
    try {
      const text = new FormData(event.currentTarget).get('review')
      setReviews(await request<Review[]>(route, customer?.nonce, { rating, text }))
      setEditing(false)
    } catch (error) {
      setError(message(error))
    } finally {
      setPending(false)
    }
  }
  return (
    <section className="reviews">
      <div className="section-heading">
        <h3>Customer reviews</h3>
        {!!reviews?.length && (
          <strong>
            <Star size={16} fill="currentColor" />{' '}
            {(reviews.reduce((sum, r) => sum + r.rating, 0) / reviews.length).toFixed(1)} ({reviews.length})
          </strong>
        )}
      </div>
      {error && (
        <p role="alert" className="sale">
          {error}
        </p>
      )}
      {reviews && !editing && (
        <>
          {!reviews.length && <p className="meta">No reviews yet.</p>}
          <button
            className="underlined"
            onClick={() => {
              if (!customer) return login()
              setRating(mine?.rating ?? 0)
              setEditing(true)
            }}
          >
            {!customer ? 'Sign in to review' : mine ? 'Edit your review' : 'Write a review'}
          </button>
        </>
      )}
      {editing && (
        <form onSubmit={save}>
          <div className="stars" role="group" aria-label="Your rating">
            {[1, 2, 3, 4, 5].map((n) => (
              <button
                key={n}
                type="button"
                aria-label={n + (n === 1 ? ' star' : ' stars')}
                aria-pressed={rating === n}
                onClick={() => setRating(n)}
              >
                <Star size={24} fill={rating >= n ? 'currentColor' : 'none'} />
              </button>
            ))}
          </div>
          <label>
            Your review
            <textarea
              required
              minLength={1}
              maxLength={1000}
              name="review"
              rows={3}
              defaultValue={mine?.text}
            />
          </label>
          <p className="meta">Your first name will appear with this review.</p>
          <div className="panel-actions">
            <button disabled={pending || !rating} className="primary">
              {mine ? 'Save review' : 'Post review'}
            </button>
            <button
              className="underlined"
              type="button"
              disabled={pending}
              onClick={() => {
                setEditing(false)
                setError('')
              }}
            >
              Cancel
            </button>
          </div>
        </form>
      )}
      {reviews?.map((r, i) => (
        <div className="review" key={i}>
          <strong>{r.mine ? 'You' : r.name}</strong> <span className="meta">{dateLabel(r.date)}</span>
          <div className="review-score" aria-label={r.rating + ' out of 5 stars'}>
            {'★'.repeat(r.rating)}
            {'☆'.repeat(5 - r.rating)}
          </div>
          <p>{r.text}</p>
        </div>
      ))}
    </section>
  )
}

export function FAQs() {
  const { deliveryFee, freeDelivery } = useStore()
  const questions = [
    [
      'How do I choose my size?',
      'Open a shoe to see its available EU sizes. Select a size before adding it to your bag.',
    ],
    [
      'How much does delivery cost?',
      deliveryFee
        ? 'Standard delivery costs ' +
          priceLabel(deliveryFee) +
          '. Delivery is free when your subtotal after discounts reaches ' +
          priceLabel(freeDelivery) +
          '.'
        : 'Standard delivery is free.',
    ],
    [
      'How do I pay?',
      'Choose your shoes, review your delivery details and place your order. Pay in cash when the order arrives.',
    ],
    [
      'Where can I check my order status?',
      'Sign in and open My account. My orders shows the latest status for each order linked to your account. Select an order to see the items and total.',
    ],
    [
      'Can I order as a guest?',
      'Yes. Sign in before checkout to save the order to your account automatically.',
    ],
    [
      'How do I review a product?',
      'Sign in, open the shoe and choose Write a review. Select a star rating, write your comments and post your review. You can edit it later.',
    ],
  ]
  return (
    <div className="faqs">
      {questions.map(([question, answer]) => (
        <details key={question}>
          <summary>
            {question}
            <ChevronDown size={18} />
          </summary>
          <p>{answer}</p>
        </details>
      ))}
    </div>
  )
}

export type DeliveryAddress = { name: string; phone: string; address: string; city: string; label?: string }
type SavedAddress = DeliveryAddress & { id: string; label: string }
type Book = { revision: number; addresses: SavedAddress[] }

export function DeliveryFields({ entry }: { entry?: Partial<DeliveryAddress> }) {
  return (
    <>
      <label>
        Full name
        <input name="name" defaultValue={entry?.name} autoComplete="name" required pattern=".*\S.*" />
      </label>
      <label>
        Phone number
        <input
          name="phone"
          defaultValue={entry?.phone}
          type="tel"
          autoComplete="tel"
          required
          pattern="[+0-9 ]{7,18}"
        />
      </label>
      <label>
        Street address
        <input
          name="address"
          defaultValue={entry?.address}
          autoComplete="street-address"
          required
          pattern=".*\S.*"
        />
      </label>
      <label>
        City
        <input
          name="city"
          defaultValue={entry?.city}
          autoComplete="address-level2"
          required
          pattern=".*\S.*"
        />
      </label>
    </>
  )
}

export function AddressBook({
  nonce,
  name,
  review,
  initialId,
}: {
  nonce: string
  name: string
  review?: (address: SavedAddress) => void
  initialId?: string
}) {
  const [book, setBook] = useState<Book>()
  const [selected, setSelected] = useState(initialId)
  const [choosing, setChoosing] = useState(false)
  const [editor, setEditor] = useState<SavedAddress | 'new'>()
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')
  const [reload, setReload] = useState(0)
  useEffect(() => {
    let active = true
    request<Book>('/addresses', nonce)
      .then((data) => {
        if (active) {
          setBook(data)
          setError('')
        }
      })
      .catch((e) => {
        if (active) setError(message(e))
      })
    return () => {
      active = false
    }
  }, [nonce, reload])
  const entries = book?.addresses ?? []
  const current = entries.find((a) => a.id === selected) ?? entries[0]
  const editing = editor === 'new' ? undefined : editor
  async function change(action: 'add' | 'edit' | 'delete' | 'default', id?: string, fields?: FormData) {
    if (!book || pending) return
    setPending(true)
    setError('')
    try {
      const updated = await request<Book>('/addresses', nonce, {
        action,
        id,
        revision: book.revision,
        ...(fields && Object.fromEntries(fields)),
      })
      setBook(updated)
      if (action === 'add')
        setSelected(updated.addresses.find((a) => !entries.some((old) => old.id === a.id))?.id)
      if (action === 'edit') setSelected(id)
      setChoosing(false)
      setEditor(undefined)
    } catch (e) {
      setError(message(e))
    } finally {
      setPending(false)
    }
  }
  return (
    <section className="addresses">
      <div className="section-heading">
        <h3>{review ? 'Delivery address' : 'My addresses'}</h3>
        {book && !editor && (!review || entries.length > 0) && (
          <button disabled={pending} className="underlined" onClick={() => setEditor('new')}>
            Add address
          </button>
        )}
      </div>
      {error && (
        <div role="alert" className="sale">
          {error}{' '}
          <button
            className="underlined"
            onClick={() => {
              setEditor(undefined)
              setReload((n) => n + 1)
            }}
          >
            Reload addresses
          </button>
        </div>
      )}
      {!book && !error && <p role="status">Loading addresses…</p>}
      {book && (editor || (review && !entries.length)) ? (
        <form
          key={editing?.id ?? 'new'}
          onSubmit={(e) => {
            e.preventDefault()
            change(editing ? 'edit' : 'add', editing?.id, new FormData(e.currentTarget))
          }}
        >
          <label>
            Address label
            <input
              name="label"
              placeholder="Home, work or another label"
              defaultValue={editing?.label}
              required
              maxLength={40}
              pattern=".*\S.*"
            />
          </label>
          <DeliveryFields entry={editing ?? { name }} />
          {entries.length > 0 && editing?.id !== entries[0].id && (
            <label className="choice">
              <input type="checkbox" name="makeDefault" />
              Make default
            </label>
          )}
          <div className="panel-actions">
            <button disabled={pending} className="primary">
              {pending ? 'Saving…' : 'Save address'}
            </button>
            {(!review || entries.length > 0) && (
              <button
                type="button"
                disabled={pending}
                className="underlined"
                onClick={() => {
                  setEditor(undefined)
                  setError('')
                }}
              >
                Cancel
              </button>
            )}
          </div>
        </form>
      ) : (
        book && (
          <>
            {!entries.length && <p className="meta">Save an address for faster checkout.</p>}
            {(review && !choosing ? [current] : entries).map((entry) => (
              <div className="address-card" key={entry.id}>
                <div>
                  <strong>{entry.label}</strong>{' '}
                  {entry.id === entries[0].id && <span className="order-status">Default</span>}
                </div>
                <p>
                  {entry.name} · {entry.phone}
                </p>
                <p>
                  {entry.address}, {entry.city}
                </p>
                <div className="address-actions">
                  {review &&
                    (choosing ? (
                      <button
                        className="underlined"
                        onClick={() => {
                          setSelected(entry.id)
                          setChoosing(false)
                        }}
                      >
                        Use this address
                      </button>
                    ) : (
                      entries.length > 1 && (
                        <button className="underlined" onClick={() => setChoosing(true)}>
                          Change address
                        </button>
                      )
                    ))}
                  <button className="underlined" disabled={pending} onClick={() => setEditor(entry)}>
                    Edit
                  </button>
                  {!review && (
                    <>
                      {entry.id !== entries[0].id && (
                        <button
                          className="underlined"
                          disabled={pending}
                          onClick={() => change('default', entry.id)}
                        >
                          Make default
                        </button>
                      )}
                      <button
                        className="underlined sale"
                        disabled={pending}
                        onClick={() => {
                          if (window.confirm('Delete this address?')) change('delete', entry.id)
                        }}
                      >
                        Delete
                      </button>
                    </>
                  )}
                </div>
              </div>
            ))}
            {review && !choosing && current && (
              <button className="primary" onClick={() => review(current)}>
                Review order
              </button>
            )}
          </>
        )
      )}
    </section>
  )
}
