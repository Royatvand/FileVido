import { useEffect, useState } from 'react'
import './ChristmasOfferModal.css'

const STORAGE_KEY = 'cm-christmas-big-g-2026-seen'

function ChristmasOfferModal() {
  const [open, setOpen] = useState(false)

  useEffect(() => {
    try {
      if (sessionStorage.getItem(STORAGE_KEY)) return
    } catch {
      // The modal can still be shown when session storage is unavailable.
    }

    const timer = window.setTimeout(() => {
      setOpen(true)
      try {
        sessionStorage.setItem(STORAGE_KEY, '1')
      } catch {
        // Ignore storage restrictions.
      }
    }, 650)

    return () => window.clearTimeout(timer)
  }, [])

  useEffect(() => {
    if (!open) return undefined

    function handleKeyDown(event) {
      if (event.key === 'Escape') setOpen(false)
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [open])

  if (!open) return null

  return (
    <div
      className="christmas-offer-overlay"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) setOpen(false)
      }}
    >
      <section
        className="christmas-offer-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="christmas-offer-title"
        dir="rtl"
      >
        <button
          type="button"
          className="christmas-offer-close"
          onClick={() => setOpen(false)}
          aria-label="بستن پیشنهاد"
        >
          ×
        </button>

        <div className="christmas-offer-decoration" aria-hidden="true">
          <span>✦</span><span>❄</span><span>✧</span>
        </div>

        <span className="christmas-offer-kicker">پیشنهاد ویژه کریسمس ۲۰۲۶</span>
        <h2 id="christmas-offer-title">دوره گروهی ستاپ بیگ جی</h2>
        <p className="christmas-offer-description">
          نسخهٔ نهایی الگوریتم، همراه ابزارهای اختصاصی قدیمی فایننس.
          مناسب از سطح صفر تا باتجربه.
        </p>

        <div className="christmas-offer-price">
          <strong>۲۰ میلیون تومان</strong>
          <span>ظرفیت حداکثر ۴۰ نفر</span>
        </div>

        <a
          className="christmas-offer-cta"
          href="https://ghadimifinance.com/big-g-christmas.html"
          target="_blank"
          rel="noopener noreferrer"
        >
          مشاهدهٔ دوره و ثبت درخواست
          <span aria-hidden="true">←</span>
        </a>
        <span className="christmas-offer-note">برای بستن پنجره، روی × یا فضای بیرون کلیک کن.</span>
      </section>
    </div>
  )
}

export default ChristmasOfferModal
