import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import './fonts.css'
import './index.css'
import './app-update.css'
import App from './App.jsx'
import RouteScrollManager from './components/RouteScrollManager.jsx'
import OfflineNotice from './components/OfflineNotice.jsx'
import { Analytics } from '@vercel/analytics/react'

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <BrowserRouter>
      <RouteScrollManager />
      <App />
      <OfflineNotice />
      <Analytics />
    </BrowserRouter>
  </StrictMode>,
)
