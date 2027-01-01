import { StoreProvider } from './store'
import { AccountProvider } from './Customer'
import { departments } from './catalog'
import { StrictMode, useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource-variable/dm-sans/index.css'
import App from './App'
import './styles.css'

const routes = [
  '',
  '#shop',
  '#account',
  ...departments.map((name) => '#' + name.toLowerCase().replace(' ', '-')),
]

function Site() {
  const [hash, setHash] = useState(location.hash)
  useEffect(() => {
    const changed = () => setHash(location.hash)
    window.addEventListener('hashchange', changed)
    return () => window.removeEventListener('hashchange', changed)
  }, [])
  const missing = !['/', '/index.html', '/index.php'].includes(location.pathname) || !routes.includes(hash)
  useEffect(() => {
    document.title = missing ? 'Page not found — KOVO' : 'KOVO — Footwear Nepal'
  }, [missing])
  if (missing)
    return (
      <main className="not-found">
        <img src="/kovo.svg" alt="KOVO" width="54" />
        <strong>404</strong>
        <h1>Page not found</h1>
        <p>The page you’re looking for may have moved or been removed.</p>
        <a href="/#shop" className="primary">
          Browse all shoes
        </a>
      </main>
    )
  return (
    <StoreProvider>
      <AccountProvider>
        <App />
      </AccountProvider>
    </StoreProvider>
  )
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Site />
  </StrictMode>,
)
