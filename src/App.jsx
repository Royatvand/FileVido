import Header from './components/Header'
import Footer from './components/Footer'
import About from './pages/About'
import Magazine from './pages/Magazine'
import ArticlePage from './pages/ArticlePage'
import ArticlePreview from './pages/ArticlePreview'
import NotFound from './pages/NotFound'
import VideosSection from './components/VideosSection'
import HomeIndicators from './components/HomeIndicators'
import HomeInterviews from './components/HomeInterviews'
import BannerSlider from './components/BannerSlider'
import GClubBar from './components/GClubBar'
import AnimatedText from './components/animated/AnimatedText'
import VideoPage from './pages/VideoPage'
import CoursePage from './pages/CoursePage'
import Chart from './pages/Chart'
import Indicators from './pages/Indicators'
import IndicatorPage from './pages/IndicatorPage'
import AdminLogin from './pages/AdminLogin'
import GoogleLogin from './pages/GoogleLogin'
import OAuthConsent from './pages/OAuthConsent'
import UserDashboard from './pages/UserDashboard'
import UserDashboardSection from './pages/UserDashboardSection'
import UserSupportTickets from './pages/UserSupportTickets'
import AdminDashboard from './pages/AdminDashboard'
import { supabase } from './lib/supabase'
import MarketChart from './components/MarketChart'
import ThemeToggle from './components/ThemeToggle'
import AppUpdateModal from './components/AppUpdateModal'
import ChristmasOfferModal from './components/ChristmasOfferModal'
import {
  checkForAppUpdate,
  initAndroidPushNotifications,
  isAndroidNative,
  onAppResume,
} from './lib/appUpdate'
import { useEffect, useState } from 'react'
import { Link, Navigate, useLocation } from 'react-router-dom'
import { setPageSeo } from './lib/seo'
import { trackPageView } from './lib/analytics'
import { initNativeAuthListener } from './lib/nativeAuth'
import './admin.css'

// عنوان موقت دوره از اسلاگ آدرس (فقط برای H1 در حالت بارگذاری)
function readSlugTitle(slug) {
  try { return decodeURIComponent(slug).replace(/-/g, ' ') } catch { return '' }
}

function App() {
  const { pathname } = useLocation()
  const path = pathname.replace(/\/+$/, '') || '/'
  const isHome = path === '/'
  const isAbout = path === '/about'
  const isMagazine = path === '/magazine'
  const isArticlePreview = path === '/article-preview'
  const articleMatch = path.match(/^\/article\/([^/]+)$/)
  const articleSlug = articleMatch ? decodeURIComponent(articleMatch[1]) : null
  const isVideos = path === '/videos'
  const isChart = path === '/chart'
  const isIndicators = path === '/indicators'
  const isUserLogin = path === '/login'
  const isOAuthConsent = path === '/oauth/consent'
  const isUserDashboard = path === '/dashboard'
  const userDashboardSection = path.match(/^\/dashboard\/(favorites|history|courses|progress|profile|support)$/)?.[1] || null
  const isAdminLogin = path === '/admin/login'
  const isAdmin = path === '/admin'
  const courseMatch = path.match(/^\/course\/([^/]+)\/([^/]+)$/)
  const courseId = courseMatch ? decodeURIComponent(courseMatch[1]) : null
  const videoMatch = path.match(/^\/video\/([^/]+)$/)
  const videoId = videoMatch ? decodeURIComponent(videoMatch[1]) : null
  const indicatorMatch = path.match(/^\/indicator\/([^/]+)$/)
  const indicatorSlug = indicatorMatch ? decodeURIComponent(indicatorMatch[1]) : null

  const [appUpdate, setAppUpdate] = useState(null)

  useEffect(() => { trackPageView(path) }, [path])

  useEffect(() => {
    if (isHome) {
      setPageSeo({
        title: 'زیرنویس فارسی آموزش ترید | ویدیوهای ترجمه‌شده ترید - چارت مسترز',
        description: 'دوره‌ها و ویدیوهای منتخب ICT، اسمارت مانی و پرایس اکشن را با ترجمه فارسی دنبال کن؛ مفاهیم تخصصی بازار، به زبان خودت.',
        path: '/',
      })
    } else if (isVideos) {
      setPageSeo({
        title: 'دوره‌های آموزش ترید با زیرنویس فارسی | چارت مسترز',
        description: 'فهرست کامل دوره‌ها و ویدیوهای آموزش ترید با زیرنویس فارسی؛ آموزش ICT، اسمارت مانی، پرایس اکشن و استراتژی‌های معاملاتی با ترجمه روان در چارت مسترز.',
        path: '/videos',
      })
    } else if (isChart) {
      setPageSeo({
        title: 'نمودار زنده بیت‌کوین | چارت مسترز',
        description: 'نمودار زنده و حرفه‌ای قیمت بیت‌کوین با ابزارهای تحلیل تکنیکال و پشتیبانی از بازه‌های زمانی مختلف.',
        path: '/chart',
      })
    } else if (isIndicators) {
      setPageSeo({
        title: 'دانلود اندیکاتور و اسکریپت تریدینگ‌ویو و متاتریدر | چارت مسترز',
        description: 'دانلود اندیکاتورها و اسکریپت‌های آماده برای تریدینگ‌ویو (Pine Script) و متاتریدر ۴ و ۵ همراه با آموزش نصب و استفاده به زبان فارسی.',
        path: '/indicators',
      })
    } else if (isMagazine) {
      setPageSeo({ title: 'مجله ترید و آموزش بازارهای مالی | چارت مسترز', description: 'مقاله‌های تخصصی و کاربردی درباره ICT، اسمارت مانی، پرایس اکشن، مدیریت ریسک و روان‌شناسی معامله‌گری در چارت مسترز.', path: '/magazine' })
    } else if (isAbout) {
      setPageSeo({
        title: 'درباره چارت مسترز | آموزش بازارهای مالی با زیرنویس فارسی',
        description: 'چارت مسترز دسترسی فارسی‌زبان‌ها به ویدیوهای آموزشی ترید ترجمه‌شده، آموزش فارکس با زیرنویس فارسی و محتوای تخصصی بازارهای مالی را ساده‌تر می‌کند.',
        path: '/about',
      })
    }
  }, [path, isHome, isVideos, isChart, isIndicators, isAbout, isMagazine])

  // Android-only: finish Google sign-in when the system browser returns through the deep link.
  useEffect(() => {
    let dispose = () => {}
    let disposed = false
    initNativeAuthListener().then((cleanup) => {
      if (disposed) cleanup()
      else dispose = cleanup
    }).catch(() => {})
    return () => { disposed = true; dispose() }
  }, [])

  // Android-only: check version on launch / resume and register for FCM.
  useEffect(() => {
    if (!isAndroidNative()) return undefined

    let cancelled = false

    async function runCheck() {
      try {
        const result = await checkForAppUpdate()
        if (!cancelled) setAppUpdate(result)
      } catch (error) {
        console.warn('[appUpdate] check failed', error)
      }
    }

    runCheck()
    initAndroidPushNotifications().catch(() => {})

    let disposed = false
    let removeResume = () => {}
    onAppResume(() => {
      runCheck()
      initAndroidPushNotifications().catch(() => {})
    }).then((dispose) => {
      const cleanup = dispose || (() => {})
      if (disposed) cleanup()
      else removeResume = cleanup
    })

    return () => {
      cancelled = true
      disposed = true
      removeResume()
    }
  }, [])

  const updateOverlay = appUpdate ? (
    <AppUpdateModal
      update={appUpdate}
      onDismiss={() => setAppUpdate(null)}
    />
  ) : null

  // Mandatory update blocks the whole app on Android.
  if (appUpdate?.latest?.isMandatory) {
    return (
      <>
        {updateOverlay}
      </>
    )
  }

  if (isAdminLogin) return <><AdminLogin />{updateOverlay}</>
  if (isOAuthConsent) return <><OAuthConsent />{updateOverlay}</>
  if (isUserLogin) return <><GoogleLogin />{updateOverlay}</>
  if (isUserDashboard || userDashboardSection) {
    return (
      <div className="app-shell">
        <GClubBar />
        <Header />
        <main className="main-content">
          {userDashboardSection === 'support' ? <UserSupportTickets /> : userDashboardSection ? <UserDashboardSection section={userDashboardSection} /> : <UserDashboard />}
        </main>
        {updateOverlay}
      </div>
    )
  }
  if (isAdmin) {
    const session = supabase.getSession()
    const isAdminUser = session?.user?.app_metadata?.role === 'admin'
    if (!isAdminUser) {
      return <Navigate to="/admin/login" replace />
    }
    return <><AdminDashboard />{updateOverlay}</>
  }

  return (
    <div className="app-shell">
      <GClubBar />
      <ChristmasOfferModal />
      {isChart && <ThemeToggle className="theme-toggle--chart" />}
      {!isChart && <Header />}
      {isHome ? (
        <main className="main-content" id="home">
          <section className="hero-section">
            <div className="hero-glow" />
            <div className="hero-content">
              <span className="eyebrow"><span className="status-dot" /> دنیای ترید، به زبان خودت</span>
              <h1><AnimatedText text="آموزش ترید را" /><br /><span className="hl"><AnimatedText text="با زیرنویس فارسی" offset={3} /></span>{' '}<AnimatedText text="یاد بگیر." offset={6} /></h1>
              <p className="hero-description">
                دوره‌ها و ویدیوهای منتخب ICT، اسمارت مانی و پرایس اکشن را با ترجمه فارسی دنبال کن؛ مفاهیم تخصصی بازار، به زبان خودت.
              </p>
              <div className="hero-actions">
                <a className="primary-button" href="#videos">مشاهده ویدیوها <span>←</span></a>
                <Link className="secondary-button" to="/about">درباره چارت مسترز</Link>
              </div>
              <div className="hero-meta">
                <span><i /> محتوای تخصصی</span>
                <span><i /> ترجمه فارسی</span>
                <span><i /> یادگیری باکیفیت</span>
              </div>
            </div>
            <div className="hero-visual">
              <div className="visual-orbit orbit-one" />
              <div className="visual-orbit orbit-two" />
              <MarketChart />
              <div className="floating-chip chip-top">✦ یادگیری هوشمند</div>
              <div className="floating-chip chip-bottom"><span className="status-dot" /> فارسی و روان</div>
            </div>
          </section>
          <BannerSlider />
          <VideosSection />
          <HomeInterviews />
          <HomeIndicators />
        </main>
      ) : isVideos ? (
        <main className="main-content">
          <VideosSection archive />
        </main>
      ) : isChart ? (
        <main className="main-content chart-main">
          <Chart />
        </main>
      ) : isIndicators ? (
        <main className="main-content"><Indicators /></main>
      ) : indicatorSlug ? (
        <IndicatorPage key={indicatorSlug} slug={indicatorSlug} />
      ) : isArticlePreview ? <ArticlePreview /> : isMagazine ? <main className="main-content"><Magazine /></main> : articleSlug ? <ArticlePage key={articleSlug} slug={articleSlug} /> : isAbout ? <About /> : courseId ? <CoursePage key={courseId} courseId={courseId} fallbackTitle={readSlugTitle(courseMatch[2])} /> : videoId ? <VideoPage key={videoId} videoId={videoId} /> : <NotFound />}
      {!isChart && <Footer />}
      {updateOverlay}
    </div>
  )
}

export default App
