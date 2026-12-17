import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { videos as demoVideos, getAparatEmbedUrl } from '../src/data/videos.js'
import { INDICATOR_PLATFORMS } from '../src/lib/indicators.js'

const SITE_URL = 'https://www.chartmasters.top'
const DEFAULT_OG_IMAGE = SITE_URL + '/og-default.png'

// «12:30» یا «01:05:00» را به قالب ISO 8601 (مثلاً PT12M30S) برای VideoObject تبدیل می‌کند
function toIsoDuration(value = '') {
  const parts = String(value).trim().split(':').map(Number)
  if (parts.length < 2 || parts.length > 3 || parts.some((n) => !Number.isFinite(n) || n < 0)) return undefined
  const [h, m, s] = parts.length === 3 ? parts : [0, parts[0], parts[1]]
  if (h + m + s === 0) return undefined
  return 'PT' + (h ? h + 'H' : '') + (m ? m + 'M' : '') + (s ? s + 'S' : '')
}

const PRIVATE_PATH = /^\/(login|oauth\/consent|dashboard(\/|$)|admin)/
const STATIC_PAGES = new Set(['/', '/videos', '/chart', '/indicators', '/about', '/login', '/oauth/consent', '/dashboard', '/dashboard/favorites', '/dashboard/history', '/dashboard/courses', '/dashboard/progress', '/dashboard/profile', '/dashboard/support', '/admin', '/admin/login'])
const DEMO_SLUGS = new Set(demoVideos.map((video) => video.id))
const SLUG_PATTERN = /^[^/\s]{1,200}$/
const COURSE_PATH_PATTERN = /^\/course\/([^/]+)\/([^/]+)$/

function escapeHtml(value = '') {
  return String(value).replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char])
}

function cleanSeoText(value = '') {
  return String(value ?? '')
    .replace(/:ic:[^:\s]+:/g, ' ')
    .replace(/<[^>]*>/g, ' ')
    .replace(/[#*_\x60]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
}

function buildSeoTitle(value, suffix) {
  const text = cleanSeoText(value)
  const maxLength = 60 - suffix.length
  if (text.length <= maxLength) return text + suffix
  return text.slice(0, maxLength - 1).trimEnd() + '…' + suffix
}

function addSeoFallback(html, { title, description }, outsideRoot = false) {
  const fallback = '<main class="seo-fallback" data-seo-fallback="true"><article><h1>' +
    escapeHtml(title) + '</h1><p>' + escapeHtml(description) +
    '</p><a href="/videos">مشاهده آرشیو آموزش‌ها</a></article></main>'
  if (outsideRoot) return html.replace('<div id="root">', fallback + '<div id="root">')
  return html.replace(/<div id="root">[\s\S]*?<\/div>/, '<div id="root">' + fallback + '</div>')
}

const STATIC_SEO = {
  '/': {
    title: 'زیرنویس فارسی آموزش ترید | ویدیوهای ترجمه‌شده ترید - چارت مسترز',
    h1: 'آموزش ترید با زیرنویس فارسی',
    description: 'دوره‌ها و ویدیوهای منتخب ICT، اسمارت مانی و پرایس اکشن را با ترجمه فارسی دنبال کن؛ مفاهیم تخصصی بازار، به زبان خودت.',
  },
  '/videos': {
    title: 'آرشیو آموزش ترید با زیرنویس فارسی | چارت مسترز',
    h1: 'آموزش ترید با زیرنویس فارسی',
    description: 'دوره‌ها و ویدیوهای آموزش ترید با زیرنویس فارسی؛ آموزش ICT، اسمارت مانی، پرایس اکشن و استراتژی‌های معاملاتی با ترجمه روان در چارت مسترز.',
  },
  '/indicators': {
    title: 'دانلود اندیکاتور و اسکریپت تریدینگ‌ویو و متاتریدر | چارت مسترز',
    h1: 'دانلود اندیکاتور و اسکریپت معاملاتی',
    description: 'دانلود اندیکاتورهای تریدینگ‌ویو و متاتریدر ۴ و ۵ همراه با توضیحات، فایل و راهنمای نصب فارسی.',
  },
  '/chart': {
    title: 'نمودار زنده بیت‌کوین | چارت مسترز',
    h1: 'نمودار زنده بیت‌کوین',
    description: 'نمودار قیمت بیت‌کوین را با ابزارهای تحلیل تکنیکال و بازه‌های زمانی مختلف در چارت مسترز بررسی کن.',
  },
  '/about': {
    title: 'درباره چارت مسترز | آموزش بازارهای مالی با زیرنویس فارسی',
    h1: 'درباره چارت مسترز',
    description: 'چارت مسترز دسترسی فارسی‌زبان‌ها به ویدیوهای آموزشی ترید ترجمه‌شده، آموزش فارکس با زیرنویس فارسی و محتوای تخصصی بازارهای مالی را ساده‌تر می‌کند.',
  },
}

function addStaticPageSeo(html, path) {
  const page = STATIC_SEO[path]
  if (!page) return html
  const canonical = new URL(path, 'https://www.chartmasters.top').toString()
  let output = html.replace(/<title>[\s\S]*?<\/title>/i, '<title>' + escapeHtml(page.title) + '</title>')

  const setMeta = (attribute, key, content) => {
    const tag = '<meta ' + attribute + '="' + key + '" content="' + escapeHtml(content) + '" />'
    const marker = attribute + '="' + key + '"'
    const markerIndex = output.indexOf(marker)
    if (markerIndex >= 0) {
      const start = output.lastIndexOf('<meta', markerIndex)
      const end = output.indexOf('>', markerIndex) + 1
      if (start >= 0 && end > 0) output = output.slice(0, start) + tag + output.slice(end)
    } else {
      output = output.replace('</head>', '  ' + tag + '\n</head>')
    }
  }

  setMeta('name', 'description', page.description)
  setMeta('property', 'og:title', page.title)
  setMeta('property', 'og:description', page.description)
  setMeta('property', 'og:url', canonical)
  setMeta('name', 'twitter:title', page.title)
  setMeta('name', 'twitter:description', page.description)
  setMeta('property', 'og:image', DEFAULT_OG_IMAGE)
  setMeta('name', 'twitter:image', DEFAULT_OG_IMAGE)
  setMeta('name', 'twitter:card', 'summary_large_image')

  const canonicalTag = '<link rel="canonical" href="' + escapeHtml(canonical) + '" />'
  const canonicalStart = output.indexOf('<link rel="canonical"')
  if (canonicalStart >= 0) {
    const canonicalEnd = output.indexOf('>', canonicalStart) + 1
    output = output.slice(0, canonicalStart) + canonicalTag + output.slice(canonicalEnd)
  } else {
    output = output.replace('</head>', '  ' + canonicalTag + '\n</head>')
  }

  if (path === '/') {
    const schema = [
      { '@context': 'https://schema.org', '@type': 'WebSite', name: 'ChartMasters', alternateName: 'چارت مسترز', url: SITE_URL + '/', inLanguage: 'fa' },
      { '@context': 'https://schema.org', '@type': 'Organization', name: 'ChartMasters', alternateName: 'چارت مسترز', url: SITE_URL + '/', logo: SITE_URL + '/favicon-192x192.png' },
    ]
    output = output.replace('</head>', '  <script type="application/ld+json" data-site-schema="true">' + JSON.stringify(schema).replace(/</g, '\\u003c') + '</script>\n</head>')
  }

  return addSeoFallback(output, { title: page.h1, description: page.description })
}

function courseSlug(title = '') {
  return String(title).toLowerCase().normalize('NFKC').replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-+|-+$/g, '').slice(0, 80) || 'course'
}


async function getPublishedVideo(slug) {
  const supabaseUrl = process.env.VITE_SUPABASE_URL
  const supabaseKey = process.env.VITE_SUPABASE_PUBLISHABLE_KEY
  if (!supabaseUrl || !supabaseKey) return null
  try {
    const url = supabaseUrl + '/rest/v1/videos?select=id,slug,title,description,cover_url,instructor,duration,created_at,status,aparat_id&slug=eq.' + encodeURIComponent(slug) + '&status=eq.published&limit=1'
    const response = await fetch(url, { headers: { apikey: supabaseKey } })
    if (!response.ok) return null
    const rows = await response.json()
    return rows?.[0] || null
  } catch {
    return null
  }
}

function addVideoMetadata(html, video, path) {
  const title = buildSeoTitle(video.title, ' | چارت مسترز')
  const videoTitle = cleanSeoText(video.title)
  const details = cleanSeoText(video.description)
  const description = (details.length >= 70
    ? details
    : `${videoTitle}؛ آموزش ترید با زیرنویس فارسی و ترجمه روان در چارت مسترز. ${details}`
  ).slice(0, 160)
  const canonical = new URL(path, 'https://www.chartmasters.top').toString()
  let output = html.replace(/<title>[\s\S]*?<\/title>/i, '<title>' + escapeHtml(title) + '</title>')

  const setMeta = (attribute, key, content) => {
    const tag = '<meta ' + attribute + '="' + key + '" content="' + escapeHtml(content) + '" />'
    const marker = attribute + '="' + key + '"'
    const markerIndex = output.indexOf(marker)
    if (markerIndex >= 0) {
      const start = output.lastIndexOf('<meta', markerIndex)
      const end = output.indexOf('>', markerIndex) + 1
      if (start >= 0 && end > 0) output = output.slice(0, start) + tag + output.slice(end)
    } else {
      output = output.replace('</head>', '  ' + tag + '\n</head>')
    }
  }

  setMeta('name', 'description', description)
  setMeta('property', 'og:type', 'video.other')
  setMeta('property', 'og:title', title)
  setMeta('property', 'og:description', description)
  setMeta('property', 'og:url', canonical)
  setMeta('name', 'twitter:title', title)
  setMeta('name', 'twitter:description', description)
  if (video.cover_url) {
    const image = new URL(video.cover_url, 'https://www.chartmasters.top').toString()
    setMeta('property', 'og:image', image)
    setMeta('name', 'twitter:card', 'summary_large_image')
    setMeta('name', 'twitter:image', image)
  }

  const canonicalTag = '<link rel="canonical" href="' + escapeHtml(canonical) + '" />'
  const canonicalStart = output.indexOf('<link rel="canonical"')
  if (canonicalStart >= 0) {
    const canonicalEnd = output.indexOf('>', canonicalStart) + 1
    output = output.slice(0, canonicalStart) + canonicalTag + output.slice(canonicalEnd)
  } else {
    output = output.replace('</head>', '  ' + canonicalTag + '\n</head>')
  }

  const schema = {
    '@context': 'https://schema.org',
    '@type': 'VideoObject',
    name: video.title,
    description,
    thumbnailUrl: [video.cover_url ? new URL(video.cover_url, 'https://www.chartmasters.top').toString() : DEFAULT_OG_IMAGE],
    uploadDate: video.created_at || undefined,
    inLanguage: 'fa',
    publisher: { '@type': 'Organization', name: 'ChartMasters', url: 'https://www.chartmasters.top' },
    url: canonical,
    embedUrl: video.aparat_id ? getAparatEmbedUrl(video.aparat_id) : undefined,
    duration: toIsoDuration(video.duration),
  }
  const schemaTag = '<script type="application/ld+json" data-video-schema="true">' + JSON.stringify(schema).replace(/</g, '\\u003c') + '</script>'
  return addSeoFallback(output.replace('</head>', '  ' + schemaTag + '\n</head>'), { title: video.title, description }, true)
}

async function getPublishedCourse(id) {
  const supabaseUrl = process.env.VITE_SUPABASE_URL
  const supabaseKey = process.env.VITE_SUPABASE_PUBLISHABLE_KEY
  if (!supabaseUrl || !supabaseKey) return null
  try {
    const url = supabaseUrl + '/rest/v1/playlists?select=id,title,description,cover_url,status&id=eq.' + encodeURIComponent(id) + '&status=eq.published&limit=1'
    const response = await fetch(url, { headers: { apikey: supabaseKey } })
    if (!response.ok) return null
    const rows = await response.json()
    return rows?.[0] || null
  } catch {
    return null
  }
}

function addCourseMetadata(html, course, path) {
  const title = buildSeoTitle(course.title, ' | آموزش ترید')
  const courseTitle = cleanSeoText(course.title)
  const courseDescription = cleanSeoText(course.description)
  const description = (courseDescription.length >= 70
    ? courseDescription
    : `${courseTitle.slice(0, 70)}؛ دوره آموزش ترید با ترجمه فارسی در چارت مسترز. ${courseDescription}`
  ).slice(0, 160)
  const canonical = new URL(path, 'https://www.chartmasters.top').toString()
  let output = html.replace(/<title>[\s\S]*?<\/title>/i, '<title>' + escapeHtml(title) + '</title>')

  const setMeta = (attribute, key, content) => {
    const tag = '<meta ' + attribute + '="' + key + '" content="' + escapeHtml(content) + '" />'
    const marker = attribute + '="' + key + '"'
    const markerIndex = output.indexOf(marker)
    if (markerIndex >= 0) {
      const start = output.lastIndexOf('<meta', markerIndex)
      const end = output.indexOf('>', markerIndex) + 1
      if (start >= 0 && end > 0) output = output.slice(0, start) + tag + output.slice(end)
    } else {
      output = output.replace('</head>', '  ' + tag + '\n</head>')
    }
  }

  setMeta('name', 'description', description)
  setMeta('property', 'og:type', 'website')
  setMeta('property', 'og:title', title)
  setMeta('property', 'og:description', description)
  setMeta('property', 'og:url', canonical)
  setMeta('name', 'twitter:title', title)
  setMeta('name', 'twitter:description', description)
  if (course.cover_url) {
    const image = new URL(course.cover_url, 'https://www.chartmasters.top').toString()
    setMeta('property', 'og:image', image)
    setMeta('name', 'twitter:card', 'summary_large_image')
    setMeta('name', 'twitter:image', image)
  }

  const canonicalTag = '<link rel="canonical" href="' + escapeHtml(canonical) + '" />'
  const canonicalStart = output.indexOf('<link rel="canonical"')
  if (canonicalStart >= 0) {
    const canonicalEnd = output.indexOf('>', canonicalStart) + 1
    output = output.slice(0, canonicalStart) + canonicalTag + output.slice(canonicalEnd)
  } else {
    output = output.replace('</head>', '  ' + canonicalTag + '\n</head>')
  }

  const schema = {
    '@context': 'https://schema.org',
    '@type': 'Course',
    name: course.title,
    description,
    url: canonical,
    inLanguage: 'fa',
    provider: { '@type': 'Organization', name: 'ChartMasters', url: 'https://www.chartmasters.top' },
    ...(course.cover_url ? { image: new URL(course.cover_url, 'https://www.chartmasters.top').toString() } : {}),
  }
  const schemaTag = '<script type="application/ld+json" data-course-schema="true">' + JSON.stringify(schema).replace(/</g, '\\u003c') + '</script>'
  return addSeoFallback(output.replace('</head>', '  ' + schemaTag + '\n</head>'), { title: course.title, description })
}

async function getPublishedIndicator(slug) {
  const supabaseUrl = process.env.VITE_SUPABASE_URL
  const supabaseKey = process.env.VITE_SUPABASE_PUBLISHABLE_KEY
  if (!supabaseUrl || !supabaseKey) return null
  try {
    const url = supabaseUrl + '/rest/v1/indicators?select=slug,title,description,platform,version,cover_url,created_at&slug=eq.' + encodeURIComponent(slug) + '&status=eq.published&limit=1'
    const response = await fetch(url, { headers: { apikey: supabaseKey } })
    if (!response.ok) return null
    const rows = await response.json()
    return rows?.[0] || null
  } catch {
    return null
  }
}

function addIndicatorMetadata(html, indicator, path) {
  const platform = (INDICATOR_PLATFORMS[indicator.platform] || INDICATOR_PLATFORMS.other).label
  const name = cleanSeoText(indicator.title)
  const title = buildSeoTitle('دانلود ' + name + ' برای ' + platform, ' | چارت مسترز')
  const details = cleanSeoText(indicator.description)
  const description = (details.length >= 70
    ? details
    : ('دانلود اندیکاتور ' + name + ' برای ' + platform + ' همراه با راهنمای نصب فارسی در چارت مسترز. ' + details)
  ).slice(0, 160)
  const canonical = new URL(path, SITE_URL).toString()
  const image = indicator.cover_url ? new URL(indicator.cover_url, SITE_URL).toString() : DEFAULT_OG_IMAGE
  let output = html.replace(/<title>[\s\S]*?<\/title>/i, '<title>' + escapeHtml(title) + '</title>')

  const setMeta = (attribute, key, content) => {
    const tag = '<meta ' + attribute + '="' + key + '" content="' + escapeHtml(content) + '" />'
    const marker = attribute + '="' + key + '"'
    const markerIndex = output.indexOf(marker)
    if (markerIndex >= 0) {
      const start = output.lastIndexOf('<meta', markerIndex)
      const end = output.indexOf('>', markerIndex) + 1
      if (start >= 0 && end > 0) output = output.slice(0, start) + tag + output.slice(end)
    } else {
      output = output.replace('</head>', '  ' + tag + '\n</head>')
    }
  }

  setMeta('name', 'description', description)
  setMeta('property', 'og:type', 'website')
  setMeta('property', 'og:title', title)
  setMeta('property', 'og:description', description)
  setMeta('property', 'og:url', canonical)
  setMeta('property', 'og:image', image)
  setMeta('name', 'twitter:card', 'summary_large_image')
  setMeta('name', 'twitter:title', title)
  setMeta('name', 'twitter:description', description)
  setMeta('name', 'twitter:image', image)

  const canonicalTag = '<link rel="canonical" href="' + escapeHtml(canonical) + '" />'
  const canonicalStart = output.indexOf('<link rel="canonical"')
  if (canonicalStart >= 0) {
    const canonicalEnd = output.indexOf('>', canonicalStart) + 1
    output = output.slice(0, canonicalStart) + canonicalTag + output.slice(canonicalEnd)
  } else {
    output = output.replace('</head>', '  ' + canonicalTag + '\n</head>')
  }

  const schema = {
    '@context': 'https://schema.org',
    '@type': 'SoftwareApplication',
    name: indicator.title,
    description,
    url: canonical,
    image,
    applicationCategory: 'FinanceApplication',
    operatingSystem: platform,
    softwareVersion: indicator.version || undefined,
    datePublished: indicator.created_at || undefined,
    inLanguage: 'fa',
    publisher: { '@type': 'Organization', name: 'ChartMasters', url: SITE_URL },
  }
  const schemaTag = '<script type="application/ld+json" data-indicator-schema="true">' + JSON.stringify(schema).replace(/</g, '\\u003c') + '</script>'
  return addSeoFallback(output.replace('</head>', '  ' + schemaTag + '\n</head>'), { title: indicator.title, description }, true)
}

async function loadIndexHtml(request) {
  try {
    return await readFile(join(process.cwd(), 'dist', 'index.html'), 'utf8')
  } catch {
    const host = request.headers['x-forwarded-host'] || request.headers.host
    const response = await fetch('https://' + host + '/index.html')
    if (!response.ok) throw new Error('index.html HTTP ' + response.status)
    return response.text()
  }
}

async function publishedRowExists(table, slug) {
  const supabaseUrl = process.env.VITE_SUPABASE_URL
  const supabaseKey = process.env.VITE_SUPABASE_PUBLISHABLE_KEY
  if (!supabaseUrl || !supabaseKey) return null
  try {
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), 4000)
    const url = supabaseUrl + '/rest/v1/' + table + '?select=slug&status=eq.published&slug=eq.' + encodeURIComponent(slug) + '&limit=1'
    const response = await fetch(url, { headers: { apikey: supabaseKey }, signal: controller.signal })
    clearTimeout(timer)
    if (!response.ok) return null
    const rows = await response.json()
    return Array.isArray(rows) && rows.length > 0
  } catch {
    return null
  }
}

export async function resolveStatus(rawPath) {
  let path = String(rawPath || '/')
  try { path = decodeURIComponent(path) } catch { return 404 }
  path = ('/' + path.replace(/^\/+/, '')).replace(/\/+$/, '') || '/'

  if (STATIC_PAGES.has(path)) return 200
  const course = path.match(COURSE_PATH_PATTERN)
  if (course && SLUG_PATTERN.test(course[1]) && SLUG_PATTERN.test(course[2])) {
    return await getPublishedCourse(course[1]) ? 200 : 404
  }
  const video = path.match(/^\/video\/([^/]+)$/)
  if (video && SLUG_PATTERN.test(video[1])) {
    const exists = DEMO_SLUGS.has(video[1]) || await publishedRowExists('videos', video[1])
    return exists === false ? 404 : 200
  }
  const indicator = path.match(/^\/indicator\/([^/]+)$/)
  if (indicator && SLUG_PATTERN.test(indicator[1])) {
    return await publishedRowExists('indicators', indicator[1]) === false ? 404 : 200
  }
  return 404
}

export default async function handler(request, response) {
  try {
    const rawPath = request.query?.path
    const status = await resolveStatus(rawPath)
    let html = await loadIndexHtml(request)
    let normalizedPath = String(rawPath || '/')
    try { normalizedPath = decodeURIComponent(normalizedPath) } catch {}
    normalizedPath = ('/' + normalizedPath.replace(/^\/+/, '')).replace(/\/+$/, '') || '/'
    const courseMatch = normalizedPath.match(COURSE_PATH_PATTERN)
    if (status === 200 && courseMatch) {
      const course = await getPublishedCourse(courseMatch[1])
      if (course) {
        const canonicalPath = '/course/' + encodeURIComponent(course.id) + '/' + encodeURIComponent(courseSlug(course.title))
        html = addCourseMetadata(html, course, canonicalPath)
      }
    }
    const videoMatch = normalizedPath.match(/^\/video\/([^/]+)$/)
    if (status === 200 && videoMatch) {
      const video = await getPublishedVideo(videoMatch[1])
      if (video) html = addVideoMetadata(html, video, '/video/' + encodeURIComponent(video.slug))
    }
    const indicatorMatch = normalizedPath.match(/^\/indicator\/([^/]+)$/)
    if (status === 200 && indicatorMatch) {
      const indicator = await getPublishedIndicator(indicatorMatch[1])
      if (indicator) html = addIndicatorMetadata(html, indicator, '/indicator/' + encodeURIComponent(indicator.slug))
    }
    if (status === 200 && !courseMatch && !videoMatch && !indicatorMatch) {
      html = addStaticPageSeo(html, normalizedPath)
    }

    response.setHeader('Content-Type', 'text/html; charset=utf-8')
    response.setHeader('Cache-Control', 'no-store, max-age=0, must-revalidate')
    response.setHeader('Vercel-CDN-Cache-Control', status === 200 ? 'public, s-maxage=60, stale-while-revalidate=300' : 'public, s-maxage=60')
    if (status === 404 || PRIVATE_PATH.test('/' + String(rawPath || '').replace(/^\/+/, ''))) response.setHeader('X-Robots-Tag', 'noindex')
    response.status(status).send(html)
  } catch (error) {
    console.error('Page handler failed:', error)
    response.status(500).send('خطای موقت سرور؛ چند لحظه بعد دوباره تلاش کنید.')
  }
}
