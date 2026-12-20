import './GClubBar.css'

function GClubBar() {
  return (
    <a
      className="gf-club-bar"
      dir="rtl"
      href="https://ghadimifinance.com/club/"
      aria-label="ورود به جی‌کلاب قدیمی فایننس"
    >
      <svg className="gf-club-bar__mark" viewBox="0 0 64 64" width="28" height="28" aria-hidden="true">
        <defs>
          <linearGradient id="gf-club-mark-gradient" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0" stopColor="#a78bfa" />
            <stop offset=".55" stopColor="#3b82f6" />
            <stop offset="1" stopColor="#22d3ee" />
          </linearGradient>
        </defs>
        <circle cx="32" cy="32" r="23" fill="none" stroke="url(#gf-club-mark-gradient)" strokeWidth="7" strokeDasharray="118.4 200" strokeLinecap="round" />
        <path d="M32 32 H55" stroke="url(#gf-club-mark-gradient)" strokeWidth="7" strokeLinecap="round" />
        <circle cx="32" cy="32" r="8" fill="#ffb800" />
      </svg>
      <bdi className="gf-club-bar__name">G CLUB</bdi>
      <span className="gf-club-bar__text">سیگنال، کپی‌تریدر و اکسپرت رایگان</span>
      <span className="gf-club-bar__cta">ورود</span>
    </a>
  )
}

export default GClubBar
