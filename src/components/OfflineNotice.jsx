import { useEffect, useState } from 'react'
import './OfflineNotice.css'

// وضعیت اتصال کاربر را نشان می‌دهد: هنگام قطع، نوار هشدار؛ پس از وصل شدن، پیام کوتاه «وصل شد».
export default function OfflineNotice() {
  const [status, setStatus] = useState(() => (typeof navigator !== 'undefined' && navigator.onLine === false ? 'offline' : 'online'))

  useEffect(() => {
    let timer
    const goOffline = () => { window.clearTimeout(timer); setStatus('offline') }
    const goOnline = () => {
      setStatus('restored')
      window.clearTimeout(timer)
      timer = window.setTimeout(() => setStatus('online'), 3000)
    }
    window.addEventListener('offline', goOffline)
    window.addEventListener('online', goOnline)
    return () => {
      window.clearTimeout(timer)
      window.removeEventListener('offline', goOffline)
      window.removeEventListener('online', goOnline)
    }
  }, [])

  if (status === 'online') return null
  const offline = status === 'offline'

  return (
    <div className={`offline-notice ${offline ? 'is-offline' : 'is-restored'}`} role="status" aria-live="polite" dir="rtl">
      <span className="offline-notice-icon" aria-hidden="true">{offline ? '⚠' : '✓'}</span>
      <div className="offline-notice-copy">
        <strong>{offline ? 'اتصال اینترنت قطع است' : 'اتصال دوباره برقرار شد'}</strong>
        {offline && <small>اتصال گوشی یا مودم را بررسی کن. صفحه به‌محض وصل شدن ادامه پیدا می‌کند.</small>}
      </div>
      {!offline && <button type="button" onClick={() => window.location.reload()}>بارگذاری دوباره</button>}
    </div>
  )
}
