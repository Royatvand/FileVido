import { useEffect, useRef, useState } from 'react'
import AnimatedText from './animated/AnimatedText'
import { userAuth } from '../lib/supabase'
import ThemeToggle from './ThemeToggle'
import { Link, useLocation } from 'react-router-dom'
import { TRADING_STYLES } from '../data/tradingStyles'

function Header() {
  const [menuOpen, setMenuOpen] = useState(false)
  const [signedIn, setSignedIn] = useState(false)
  const [coursesOpen, setCoursesOpen] = useState(false)
  const headerRef = useRef(null)
  const path = useLocation().pathname.replace(/\/+$/, '') || '/'
  const isAbout = path === '/about'
  const isChart = path === '/chart'
  const isIndicators = path === '/indicators' || path.startsWith('/indicator/')
  const isVideos = path === '/videos' || path.startsWith('/video/')

  useEffect(() => {
    let active = true
    userAuth.getValidSession().then((session) => {
      if (active) setSignedIn(Boolean(session?.user))
    }).catch(() => {})
    return () => { active = false }
  }, [])

  // منوی موبایل: با Escape یا کلیک بیرون از هدر بسته می‌شود
  useEffect(() => {
    if (!menuOpen) return undefined
    const onKey = (event) => { if (event.key === 'Escape') setMenuOpen(false) }
    const onPointer = (event) => { if (headerRef.current && !headerRef.current.contains(event.target)) setMenuOpen(false) }
    document.addEventListener('keydown', onKey)
    document.addEventListener('pointerdown', onPointer)
    return () => { document.removeEventListener('keydown', onKey); document.removeEventListener('pointerdown', onPointer) }
  }, [menuOpen])

  // زیرمنوی «دوره‌ها»: Escape یا کلیک بیرون آن را می‌بندد
  useEffect(() => {
    if (!coursesOpen) return undefined
    const onKey = (event) => { if (event.key === 'Escape') setCoursesOpen(false) }
    const onPointer = (event) => { if (!event.target.closest?.('.nav-courses')) setCoursesOpen(false) }
    document.addEventListener('keydown', onKey)
    document.addEventListener('pointerdown', onPointer)
    return () => { document.removeEventListener('keydown', onKey); document.removeEventListener('pointerdown', onPointer) }
  }, [coursesOpen])

  function closeMenus() {
    setCoursesOpen(false)
    setMenuOpen(false)
  }

  return (
    <header className="site-header" ref={headerRef}>
      <div className="header-inner">
        <Link className="brand" to="/" aria-label="چارت مسترز - ChartMasters home">
          <img className="brand-icon" src="/chartmasters-icon.webp" alt="" aria-hidden="true" />
          <span className="brand-name"><AnimatedText text="Chart" by="char" /><span className="brand-accent"><AnimatedText text="Masters" by="char" offset={5} /></span></span>
        </Link>

        <nav className={`main-nav ${menuOpen ? 'open' : ''}`} id="main-nav" aria-label="منوی اصلی">
          <Link className={`nav-link ${!isAbout && !isVideos && !isChart && !isIndicators ? 'active' : ''}`} to="/">خانه</Link>
          <Link className={`nav-link ${isVideos ? 'active' : ''}`} to="/videos">ویدیوها</Link>
          <Link className={`nav-link ${isChart ? 'active' : ''}`} to="/chart">نمودار</Link>
          <Link className={`nav-link ${isIndicators ? 'active' : ''}`} to="/indicators">اندیکاتورها</Link>
          <div className="nav-courses">
            <button type="button" className={`nav-link nav-courses-button ${coursesOpen ? 'open' : ''}`} aria-expanded={coursesOpen} aria-controls="courses-menu" onClick={() => setCoursesOpen((value) => !value)}>
              دوره‌ها <span className="nav-courses-caret" aria-hidden="true" />
            </button>
            {coursesOpen && (
              <div className="courses-menu" id="courses-menu">
                <p className="courses-menu-title">دوره‌ها بر اساس سبک معاملاتی</p>
                <ul>
                  {TRADING_STYLES.map((item) => (
                    <li key={item.q}><Link to={`/videos?q=${encodeURIComponent(item.q)}`} onClick={closeMenus}><span aria-hidden="true">↖</span>{item.fa}</Link></li>
                  ))}
                </ul>
                <Link className="courses-menu-all" to="/videos" onClick={closeMenus}>مشاهده همه دوره‌ها <span aria-hidden="true">←</span></Link>
              </div>
            )}
          </div>
          <Link className={`nav-link ${isAbout ? 'active' : ''}`} to="/about">درباره ما</Link>
        </nav>

        <div className="header-controls">
          <ThemeToggle />
          <Link className="header-login" to={signedIn ? '/dashboard' : '/login'}>{signedIn ? 'داشبورد من' : 'ورود'}</Link>
        </div>

        <button type="button" className={`nav-toggle ${menuOpen ? 'open' : ''}`} aria-expanded={menuOpen} aria-controls="main-nav" aria-label={menuOpen ? 'بستن منو' : 'باز کردن منو'} onClick={() => setMenuOpen((value) => !value)}>
          <span aria-hidden="true" /><span aria-hidden="true" /><span aria-hidden="true" />
        </button>
      </div>
    </header>
  )
}

export default Header
