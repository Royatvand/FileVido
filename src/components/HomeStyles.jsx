import { Link } from 'react-router-dom'
import './HomeStyles.css'

// آیکون‌ها به‌صورت خطی (stroke) و هم‌اندازه؛ هر کدام مرتبط با مفهوم همان سبک
const I = {
  ict: <><circle cx="12" cy="12" r="9" /><circle cx="12" cy="12" r="5" /><circle cx="12" cy="12" r="1.2" /></>,
  priceAction: <><path d="M6 4v16M6 8h0M6 8v8" /><rect x="4" y="9" width="4" height="7" rx=".6" /><path d="M14 3v18" /><rect x="12" y="6" width="4" height="9" rx=".6" /><path d="M20 8v10" /><rect x="18" y="10" width="4" height="5" rx=".6" /></>,
  smc: <><path d="M3 9.5 12 5l9 4.5-9 4.5z" /><path d="m3 14 9 4.5 9-4.5" /></>,
  technical: <><path d="M3 20h18" /><path d="m4 16 5-5 4 3 7-8" /><path d="M16 6h4v4" /></>,
  risk: <><path d="M12 3 5 6v5c0 4.5 3 8 7 10 4-2 7-5.5 7-10V6z" /><path d="m9 12 2 2 4-4" /></>,
  crypto: <><path d="M9 6v12M12 6v12" /><path d="M7 6h6.5a3 3 0 0 1 0 6H7m0 0h7a3 3 0 0 1 0 6H7" /></>,
  psychology: <><path d="M9 4a4 4 0 0 0-4 4v1a3 3 0 0 0-1 5 3.5 3.5 0 0 0 5 3.5A3 3 0 0 0 12 20V6a2.5 2.5 0 0 0-3-2z" /><path d="M15 4a4 4 0 0 1 4 4v1a3 3 0 0 1 1 5 3.5 3.5 0 0 1-5 3.5" /><path d="M12 9h3M12 13h3" /></>,
  liquidity: <><path d="M12 3s6 6.5 6 11a6 6 0 0 1-12 0c0-4.5 6-11 6-11z" /><path d="M9.5 15a2.5 2.5 0 0 0 2.5 2.5" /></>,
  supplyDemand: <><rect x="3" y="4" width="18" height="6" rx="1" /><rect x="3" y="14" width="18" height="6" rx="1" /><path d="M12 10v4M10 12l2 2 2-2" /></>,
  fundamental: <><circle cx="12" cy="12" r="9" /><path d="M3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18" /></>,
  algo: <><rect x="5" y="8" width="14" height="11" rx="2" /><path d="M12 4v4M9 13h.01M15 13h.01M9.5 16.5h5" /><circle cx="12" cy="3.5" r="1" /></>,
  orderflow: <><path d="M4 8h14M14 4l4 4-4 4" /><path d="M20 16H6M10 12l-4 4 4 4" /></>,
  elliott: <><path d="m3 17 4-8 3 5 4-10 3 9 4-4" /></>,
  wyckoff: <><path d="M3 9c3-3 5 3 9 0s6 3 9 0" /><path d="M3 15c3-3 5 3 9 0s6 3 9 0" /></>,
  fibonacci: <><path d="M3 5h18M3 10h18M3 14h18M3 19h18" /><path d="m5 19 6-9 4 4 4-9" /></>,
  ichimoku: <><path d="M7 18a4 4 0 0 1-.5-7.97A5.5 5.5 0 0 1 17 8.5a4 4 0 0 1 0 8z" /></>,
  marketMaker: <><path d="M4 21V9l6-3v15M10 21V12l6-3v12M3 21h18" /><path d="M7 11h.01M7 15h.01M13 14h.01M13 18h.01" /></>,
  basics: <><path d="m2 9 10-5 10 5-10 5z" /><path d="M6 11.5V17c0 1.5 3 3 6 3s6-1.5 6-3v-5.5" /><path d="M22 9v6" /></>,
  options: <><path d="M6 18 18 6M10 6h8v8" /><path d="M6 6v3M6 6h3" opacity=".55" /></>,
  gann: <><path d="M4 20h16" /><path d="M4 20V4" /><path d="M4 20 20 4M4 20l12-16M4 20 20 12" /></>,
}

// q = عبارتی که در آرشیو ویدیوها جست‌وجو می‌شود
const STYLES = [
  { fa: 'آی‌سی‌تی', en: 'ICT', q: 'ICT', icon: 'ict' },
  { fa: 'پرایس اکشن', en: 'Price Action', q: 'Price Action', icon: 'priceAction' },
  { fa: 'اسمارت مانی', en: 'Smart Money', q: 'Smart Money', icon: 'smc' },
  { fa: 'تحلیل تکنیکال', en: 'Technical', q: 'تکنیکال', icon: 'technical' },
  { fa: 'مدیریت ریسک', en: 'Risk', q: 'ریسک', icon: 'risk' },
  { fa: 'کریپتو', en: 'Crypto', q: 'کریپتو', icon: 'crypto' },
  { fa: 'روان‌شناسی معامله‌گری', en: 'Psychology', q: 'روانشناسی', icon: 'psychology' },
  { fa: 'نقدینگی', en: 'Liquidity', q: 'نقدینگی', icon: 'liquidity' },
  { fa: 'عرضه و تقاضا', en: 'Supply & Demand', q: 'Supply', icon: 'supplyDemand' },
  { fa: 'تحلیل فاندامنتال', en: 'Fundamental', q: 'فاندامنتال', icon: 'fundamental' },
  { fa: 'الگوریتمی و کمّی', en: 'Algo', q: 'Algo', icon: 'algo' },
  { fa: 'اردرفلو', en: 'Order Flow', q: 'Order Flow', icon: 'orderflow' },
  { fa: 'الیوت', en: 'Elliott', q: 'Elliott', icon: 'elliott' },
  { fa: 'وایکوف', en: 'Wyckoff', q: 'Wyckoff', icon: 'wyckoff' },
  { fa: 'فیبوناچی', en: 'Fibonacci', q: 'Fibonacci', icon: 'fibonacci' },
  { fa: 'ایچیموکو', en: 'Ichimoku', q: 'Ichimoku', icon: 'ichimoku' },
  { fa: 'مارکت میکر', en: 'Market Maker', q: 'Market Maker', icon: 'marketMaker' },
  { fa: 'مبانی ترید', en: 'Basics', q: 'مبانی', icon: 'basics' },
  { fa: 'آپشن', en: 'Options', q: 'Options', icon: 'options' },
  { fa: 'گن', en: 'Gann', q: 'Gann', icon: 'gann' },
]

function HomeStyles() {
  return (
    <section className="styles-section" id="categories" aria-labelledby="styles-title">
      <div className="styles-heading">
        <div>
          <h2 id="styles-title">سبک‌های معاملاتی و موضوعات آموزشی</h2>
          <p>هر سبک را انتخاب کن تا ویدیوها و دوره‌های مرتبط را ببینی.</p>
        </div>
        <Link className="styles-all" to="/videos">همه ویدیوها <span aria-hidden="true">←</span></Link>
      </div>
      <ul className="styles-grid">
        {STYLES.map((item) => (
          <li key={item.en}>
            <Link to={`/videos?q=${encodeURIComponent(item.q)}`} className="styles-tile">
              <span className="styles-icon" aria-hidden="true">
                <svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">{I[item.icon]}</svg>
              </span>
              <strong>{item.fa}</strong>
              <small dir="ltr">{item.en}</small>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  )
}

export default HomeStyles
