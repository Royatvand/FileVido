import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { videos as demoVideos, getAparatEmbedUrl } from '../src/data/videos.js'
import { INDICATOR_PLATFORMS } from '../src/lib/indicators.js'
import { courseSlug, getCoursePath, cleanTitle, cleanCourseText, splitCourseBlocks, truncateAtWord, buildCourseLead, buildCourseSeoTitle, buildCourseSeoDescription, buildCourseJsonLd } from '../src/lib/courseSeo.js'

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
const STATIC_PAGES = new Set(['/article-preview', '/magazine', '/', '/videos', '/chart', '/indicators', '/about', '/login', '/oauth/consent', '/dashboard', '/dashboard/favorites', '/dashboard/history', '/dashboard/courses', '/dashboard/progress', '/dashboard/profile', '/dashboard/support', '/admin', '/admin/login'])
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

function addSeoFallback(html, { title, description, bodyHtml }, outsideRoot = false) {
  const body = bodyHtml || '<article><h1>' + escapeHtml(title) + '</h1><p>' + escapeHtml(description) +
    '</p><a href="/videos">مشاهده آرشیو آموزش‌ها</a></article>'
  const fallback = '<main class="seo-fallback" data-seo-fallback="true">' + body + '</main>'
  // تابع جایگزین: علامت $ داخل متن دوره‌ها نباید به‌عنوان الگوی replace تفسیر شود
  if (outsideRoot) return html.replace('<div id="root">', () => fallback + '<div id="root">')
  return html.replace(/<div id="root">[\s\S]*?<\/div>/, () => '<div id="root">' + fallback + '</div>')
}

// فهرست لینک دوره‌ها برای HTML اولیه‌ی صفحه اصلی و آرشیو (خزنده‌های بدون JavaScript هم دوره‌ها را پیدا می‌کنند)
function renderCourseLinks(courses) {
  if (!courses?.length) return ''
  return '<section><h2>دوره‌های آموزشی</h2><ul>' + courses.map((course) =>
    '<li><a href="' + escapeHtml(getCoursePath(course.id, course.title)) + '">' + escapeHtml(cleanTitle(course.title)) + '</a></li>'
  ).join('') + '</ul></section>'
}

const STATIC_SEO = {
  '/article-preview': { title: 'ساختار بازار در ICT؛ از تشخیص جهت تا ورود | چارت مسترز', h1: 'ساختار بازار در ICT؛ از تشخیص جهت تا ورود', description: 'آموزش کاربردی ساختار بازار در ICT؛ آشنایی با BOS، CHOCH و Displacement همراه با مثال و چک‌لیست تحلیل.' },
  '/': {
    title: 'زیرنویس فارسی آموزش ترید | ویدیوهای ترجمه‌شده ترید - چارت مسترز',
    h1: 'آموزش ترید با زیرنویس فارسی',
    description: 'دوره‌ها و ویدیوهای منتخب ICT، اسمارت مانی و پرایس اکشن را با ترجمه فارسی دنبال کن؛ مفاهیم تخصصی بازار، به زبان خودت.',
  },
  '/magazine': { title: 'مجله ترید و آموزش بازارهای مالی | چارت مسترز', h1: 'مجله تخصصی ترید و بازارهای مالی', description: 'مقاله‌های تخصصی و کاربردی درباره ICT، اسمارت مانی، پرایس اکشن، مدیریت ریسک و روان‌شناسی معامله‌گری در چارت مسترز.' },
  '/videos': {
    title: 'دوره‌های آموزش ترید با زیرنویس فارسی | چارت مسترز',
    h1: 'دوره‌ها و ویدیوهای آموزش ترید',
    description: 'فهرست کامل دوره‌ها و ویدیوهای آموزش ترید با زیرنویس فارسی؛ آموزش ICT، اسمارت مانی، پرایس اکشن و استراتژی‌های معاملاتی با ترجمه روان در چارت مسترز.',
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

function addStaticPageSeo(html, path, courses = []) {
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

  const bodyHtml = courses.length
    ? '<article><h1>' + escapeHtml(page.h1) + '</h1><p>' + escapeHtml(page.description) + '</p>' + renderCourseLinks(courses) + '<a href="/videos">مشاهده آرشیو آموزش‌ها</a></article>'
    : undefined
  return addSeoFallback(output, { title: page.h1, description: page.description, bodyHtml })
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

const COURSE_ID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

// GET از Supabase با محدودیت زمانی؛ در هر خطا (شبکه، timeout، پاسخ غیر ۲۰۰) null برمی‌گرداند
async function supabaseGet(path) {
  const supabaseUrl = process.env.VITE_SUPABASE_URL
  const supabaseKey = process.env.VITE_SUPABASE_PUBLISHABLE_KEY
  if (!supabaseUrl || !supabaseKey) return null
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), 4000)
  try {
    const response = await fetch(supabaseUrl + '/rest/v1/' + path, { headers: { apikey: supabaseKey }, signal: controller.signal })
    if (!response.ok) return null
    return await response.json()
  } catch {
    return null
  } finally {
    clearTimeout(timer)
  }
}

// دوره منتشرشده؛ false = وجود ندارد، null = نامشخص (خطای موقت Supabase)
async function getPublishedCourse(id) {
  if (!COURSE_ID_PATTERN.test(id)) return false
  const rows = await supabaseGet('playlists?select=id,title,description,cover_url,status,created_at&id=eq.' + encodeURIComponent(id) + '&status=eq.published&limit=1')
  if (!Array.isArray(rows)) return null
  return rows[0] || false
}

async function getCourseLessons(courseId) {
  const rows = await supabaseGet('playlist_videos?select=position,videos(id,slug,title,description,duration,instructor,cover_url,status,created_at)&playlist_id=eq.' + encodeURIComponent(courseId) + '&order=position.asc')
  if (!Array.isArray(rows)) return []
  return rows.map((item) => item.videos).filter((video) => video && video.status === 'published' && video.slug)
}

async function getPublishedCourses(limit) {
  const rows = await supabaseGet('playlists?select=id,title&status=eq.published&order=created_at.desc&limit=' + limit)
  return Array.isArray(rows) ? rows.filter((row) => row.id && row.title) : []
}

function setHeadMeta(html, attribute, key, content) {
  const tag = '<meta ' + attribute + '="' + key + '" content="' + escapeHtml(content) + '" />'
  const markerIndex = html.indexOf(attribute + '="' + key + '"')
  if (markerIndex >= 0) {
    const start = html.lastIndexOf('<meta', markerIndex)
    const end = html.indexOf('>', markerIndex) + 1
    if (start >= 0 && end > 0) return html.slice(0, start) + tag + html.slice(end)
  }
  return html.replace('</head>', () => '  ' + tag + '\n</head>')
}

function setCanonicalLink(html, canonical) {
  const tag = '<link rel="canonical" href="' + escapeHtml(canonical) + '" />'
  const start = html.indexOf('<link rel="canonical"')
  if (start >= 0) return html.slice(0, start) + tag + html.slice(html.indexOf('>', start) + 1)
  return html.replace('</head>', () => '  ' + tag + '\n</head>')
}

function jsonForScript(value) {
  return JSON.stringify(value).replace(/</g, '\\u003c')
}

// محتوای متنی صفحه دوره در HTML اولیه: H1، معرفی، فهرست جلسات (با لینک)، لینک به آرشیو
function renderCourseFallbackBody(course, lessons) {
  const title = cleanTitle(course.title)
  let budget = 1800
  const intro = []
  for (const block of splitCourseBlocks(course.description)) {
    if (budget <= 0) break
    if (block.type === 'p') {
      intro.push('<p>' + escapeHtml(truncateAtWord(block.text, budget)) + '</p>')
      budget -= block.text.length
    } else {
      intro.push('<ul>' + block.items.map((item) => '<li>' + escapeHtml(item) + '</li>').join('') + '</ul>')
      budget -= block.items.join('').length
    }
  }
  const items = lessons.map((lesson) => {
    const summary = truncateAtWord(cleanCourseText(lesson.description), 140)
    return '<li><a href="/video/' + encodeURIComponent(lesson.slug) + '">' + escapeHtml(cleanTitle(lesson.title)) + '</a>' +
      (lesson.duration ? ' <span>(' + escapeHtml(lesson.duration) + ')</span>' : '') +
      (summary ? '<p>' + escapeHtml(summary) + '</p>' : '') + '</li>'
  }).join('')
  return '<article>' +
    '<nav aria-label="مسیر صفحه"><a href="/">خانه</a> / <a href="/videos">دوره‌های آموزشی</a> / <span>' + escapeHtml(title) + '</span></nav>' +
    '<h1>' + escapeHtml(title) + '</h1>' +
    '<p>' + escapeHtml(buildCourseLead({ title: course.title, lessonCount: lessons.length })) + '</p>' +
    intro.join('') +
    (lessons.length ? '<h2>جلسات دوره ' + escapeHtml(title) + '</h2><ol>' + items + '</ol><p><a href="/video/' + encodeURIComponent(lessons[0].slug) + '">شروع دوره</a></p>' : '') +
    '<p><a href="/videos">مشاهده همه دوره‌های آموزش ترید</a></p>' +
    '</article>'
}

function addCourseMetadata(html, course, lessons, path) {
  const title = buildCourseSeoTitle(course.title)
  const description = buildCourseSeoDescription({ title: course.title, description: course.description, lessonCount: lessons.length })
  const canonical = new URL(path, SITE_URL).toString()
  const image = course.cover_url ? new URL(course.cover_url, SITE_URL).toString() : DEFAULT_OG_IMAGE
  let output = html.replace(/<title>[\s\S]*?<\/title>/i, () => '<title>' + escapeHtml(title) + '</title>')

  for (const [attribute, key, content] of [
    ['name', 'description', description],
    ['property', 'og:type', 'website'],
    ['property', 'og:title', title],
    ['property', 'og:description', description],
    ['property', 'og:url', canonical],
    ['property', 'og:image', image],
    ['name', 'twitter:card', 'summary_large_image'],
    ['name', 'twitter:title', title],
    ['name', 'twitter:description', description],
    ['name', 'twitter:image', image],
  ]) output = setHeadMeta(output, attribute, key, content)
  output = setCanonicalLink(output, canonical)

  // همین داده را CoursePage در اولین رندر می‌خواند؛ پس H1 و جلسات بدون صبر برای شبکه روی صفحه است
  const initial = {
    course: { id: course.id, title: course.title, description: course.description || '', cover_url: course.cover_url || '', created_at: course.created_at || '' },
    lessons: lessons.map((lesson) => ({
      id: lesson.id,
      slug: lesson.slug,
      title: lesson.title,
      description: truncateAtWord(String(lesson.description || ''), 400),
      duration: lesson.duration || '',
      instructor: lesson.instructor || '',
      cover_url: lesson.cover_url || '',
    })),
  }
  const tags = buildCourseJsonLd({ course, lessons, path, description })
    .map((schema) => '<script type="application/ld+json" data-course-schema="true">' + jsonForScript(schema) + '</script>')
  tags.push('<script id="course-initial-data" type="application/json">' + jsonForScript(initial) + '</script>')
  output = output.replace('</head>', () => '  ' + tags.join('\n  ') + '\n</head>')

  return addSeoFallback(output, { title: course.title, description, bodyHtml: renderCourseFallbackBody(course, lessons) })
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

async function getPublishedArticle(slug) {
  if (!SLUG_PATTERN.test(slug)) return false
  const rows = await supabaseGet('articles?select=id,title,slug,excerpt,content,cover_url,category,tags,author,created_at,published_at,updated_at,seo_title,seo_description&slug=eq.' + encodeURIComponent(slug) + '&status=eq.published&limit=1')
  return rows === null ? null : rows[0] || false
}

function addArticleMetadata(html, article) {
  const title = cleanSeoText(article.seo_title || article.title + ' | چارت مسترز').slice(0, 70)
  const description = cleanSeoText(article.seo_description || article.excerpt || article.title).slice(0, 160)
  const canonical = new URL('/article/' + encodeURIComponent(article.slug), SITE_URL).toString()
  const image = article.cover_url ? new URL(article.cover_url, SITE_URL).toString() : DEFAULT_OG_IMAGE
  let output = html.replace(/<title>[\s\S]*?<\/title>/i, '<title>' + escapeHtml(title) + '</title>')
  const setMeta = (attribute, key, content) => {
    const tag = '<meta ' + attribute + '="' + key + '" content="' + escapeHtml(content) + '" />'
    const marker = attribute + '="' + key + '"'
    const index = output.indexOf(marker)
    if (index >= 0) {
      const start = output.lastIndexOf('<meta', index)
      const end = output.indexOf('>', index) + 1
      if (start >= 0 && end > 0) output = output.slice(0, start) + tag + output.slice(end)
    } else output = output.replace('</head>', '  ' + tag + '\n</head>')
  }
  setMeta('name', 'description', description)
  setMeta('property', 'og:type', 'article')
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
    const end = output.indexOf('>', canonicalStart) + 1
    output = output.slice(0, canonicalStart) + canonicalTag + output.slice(end)
  } else output = output.replace('</head>', '  ' + canonicalTag + '\n</head>')
  const schema = {
    '@context': 'https://schema.org',
    '@type': 'BlogPosting',
    headline: article.title,
    description,
    image: [image],
    datePublished: article.published_at || article.created_at,
    dateModified: article.updated_at || article.published_at || article.created_at,
    author: { '@type': 'Organization', name: article.author || 'ChartMasters' },
    publisher: { '@type': 'Organization', name: 'ChartMasters', url: SITE_URL },
    mainEntityOfPage: canonical,
    inLanguage: 'fa',
  }
  const schemaTag = '<script type="application/ld+json" data-article-schema="true">' + JSON.stringify(schema).replace(/</g, '\\u003c') + '</script>'
  const body = String(article.content || '').split(/\r?\n/).filter(Boolean).slice(0, 100).map(line => '<p>' + escapeHtml(line.replace(/^#{1,3}\s*/, '').replace(/^[-*]\s*/, '')) + '</p>').join('')
  const fallbackBody = '<article><h1>' + escapeHtml(article.title) + '</h1><p>' + escapeHtml(description) + '</p>' + body + '<a href="/magazine">مشاهده همه مقاله‌ها</a></article>'
  return addSeoFallback(output.replace('</head>', '  ' + schemaTag + '\n</head>'), { title: article.title, description, bodyHtml: fallbackBody }, true)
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
    return await getPublishedCourse(course[1]) === false ? 404 : 200
  }
  const video = path.match(/^\/video\/([^/]+)$/)
  if (video && SLUG_PATTERN.test(video[1])) {
    const exists = DEMO_SLUGS.has(video[1]) || await publishedRowExists('videos', video[1])
    return exists === false ? 404 : 200
  }
  if (path === '/magazine') return 200
  const articlePathMatch = path.match(/^\/article\/([^/]+)$/)
  if (articlePathMatch && SLUG_PATTERN.test(articlePathMatch[1])) return await getPublishedArticle(articlePathMatch[1]) === false ? 404 : 200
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
        const canonicalPath = getCoursePath(course.id, course.title)
        // آدرس با اسلاگ قدیمی/ناقص (مثلاً بعد از تغییر عنوان دوره) ← ریدایرکت دائمی به آدرس اصلی
        if (normalizedPath !== '/course/' + course.id + '/' + courseSlug(course.title)) {
          response.setHeader('Location', canonicalPath)
          response.setHeader('Cache-Control', 'public, max-age=0, s-maxage=300')
          response.status(301).end()
          return
        }
        html = addCourseMetadata(html, course, await getCourseLessons(course.id), canonicalPath)
      }
    }
    const videoMatch = normalizedPath.match(/^\/video\/([^/]+)$/)
    if (status === 200 && videoMatch) {
      const video = await getPublishedVideo(videoMatch[1])
      if (video) html = addVideoMetadata(html, video, '/video/' + encodeURIComponent(video.slug))
    }
    const articleMatch = normalizedPath.match(/^\/article\/([^/]+)$/)
    if (status === 200 && articleMatch) {
      const article = await getPublishedArticle(articleMatch[1])
      if (article) html = addArticleMetadata(html, article)
    }
    const indicatorMatch = normalizedPath.match(/^\/indicator\/([^/]+)$/)
    if (status === 200 && indicatorMatch) {
      const indicator = await getPublishedIndicator(indicatorMatch[1])
      if (indicator) html = addIndicatorMetadata(html, indicator, '/indicator/' + encodeURIComponent(indicator.slug))
    }
    if (status === 200 && !courseMatch && !videoMatch && !indicatorMatch && !articleMatch) {
      const listLimit = normalizedPath === '/' ? 12 : normalizedPath === '/videos' ? 60 : 0
      html = addStaticPageSeo(html, normalizedPath, listLimit ? await getPublishedCourses(listLimit) : [])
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
