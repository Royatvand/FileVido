import { StrictMode, useEffect } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter, useLocation } from 'react-router-dom'
import './fonts.css'
import './index.css'
import './app-update.css'
import App from './App.jsx'
import { Analytics } from '@vercel/analytics/react'

function RouteScrollManager() {
  const { pathname, hash } = useLocation()

  useEffect(() => {
    if (hash) {
      let targetId = hash.slice(1)
      try { targetId = decodeURIComponent(targetId) } catch { /* keep the original hash */ }
      const target = document.getElementById(targetId)
      if (target) {
        target.scrollIntoView()
        return
      }
    }
    window.scrollTo(0, 0)
  }, [pathname, hash])

  return null
}

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <BrowserRouter>
      <RouteScrollManager />
      <App />
      <Analytics />
    </BrowserRouter>
  </StrictMode>,
)
