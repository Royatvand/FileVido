// منطق مشترک سئوی دوره‌ها: هم سرور (api/page.js، api/sitemap.js) و هم کلاینت (CoursePage) از همین فایل
// استفاده می‌کنند تا عنوان، توضیحات، اسلاگ و اسکیما همیشه یکسان باشند. این فایل عمداً هیچ import ای ندارد.

export const SITE_URL = 'https://www.chartmasters.top'
// صفحه فهرست دوره‌ها (آرشیو آموزش‌ها)
export const COURSES_PATH = '/videos'

const FA_DIGITS = '۰۱۲۳۴۵۶۷۸۹'
const TITLE_MAX = 62
const DESCRIPTION_MAX = 158

export function toFaDigits(value) {
  return String(value).replace(/\d/g, (digit) => FA_DIGITS[digit])
}

export function courseSlug(title = '') {
  return String(title).toLowerCase().normalize('NFKC').replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-+|-+$/g, '').slice(0, 80) || 'course'
}

export function getCoursePath(id, title = '') {
  return `/course/${encodeURIComponent(id)}/${encodeURIComponent(courseSlug(title))}`
}

function squash(text) {
  return String(text).replace(/[\s\u200B\u200E\u200F]+/g, ' ').trim()
}

// عنوان: فقط تگ و توکن آیکون حذف می‌شود
export function cleanTitle(value = '') {
  return squash(String(value ?? '').replace(/:ic:[^:\s]+:/g, ' ').replace(/<[^>]*>/g, ' '))
}

// ایموجی و نشانک‌های لیست (▪️ • ◾ ✅ ...) که ادمین‌ها در توضیحات می‌گذارند
const LIST_MARK = /[\p{Extended_Pictographic}\u2022\u2023\u25A0-\u25FF]\uFE0F?/gu

// توضیحات ادمین را برای متا و اسکیما به یک متن روان تبدیل می‌کند:
// «همچون ▪️ A ▪️ B» ← «همچون: A، B»
export function cleanCourseText(value = '') {
  const base = String(value ?? '')
    .replace(/:ic:[^:\s]+:/g, ' ')
    .replace(/<[^>]*>/g, ' ')
    .replace(/[#*_`]/g, '')
  const sentence = (text) => (/[.!؟?…؛:]$/u.test(text) ? text : text + '.')
  const entries = []
  let list = []
  const flush = () => {
    if (list.length) entries.push({ text: list.join('، '), list: true })
    list = []
  }
  for (const line of base.split(/\r?\n+/)) {
    const [intro = '', ...rest] = line.split(LIST_MARK).map(squash)
    const items = rest.filter(Boolean)
    if (!items.length) {
      if (intro) { flush(); entries.push({ text: intro, list: false }) }
    } else if (intro) {
      flush()
      entries.push({ text: intro.replace(/[\s:،؛,;-]+$/u, '') + ': ' + items.join('، '), list: false })
    } else {
      list.push(...items)
    }
  }
  flush()
  // فهرستِ بعد از یک جمله‌ی بدون نقطه («…همچون» ⏎ ▪️ الف ▪️ ب) با «:» به آن وصل می‌شود
  let result = ''
  entries.forEach((entry, index) => {
    if (index === 0) result = entry.text
    else if (entry.list && !/[.!؟?…؛:]$/u.test(result)) result += ': ' + entry.text
    else result = sentence(result) + ' ' + entry.text
  })
  return result ? squash(sentence(result)) : ''
}

// بلوک‌های متن توضیحات برای HTML اولیه: پاراگراف‌ها و فهرست‌ها (خطوطی که با ▪️ / • / ✅ ... شروع می‌شوند)
export function splitCourseBlocks(value = '') {
  const base = String(value ?? '').replace(/:ic:[^:\s]+:/g, ' ').replace(/<[^>]*>/g, ' ')
  const blocks = []
  for (const raw of base.split(/\r?\n+/)) {
    const [intro = '', ...rest] = squash(raw).split(LIST_MARK).map(squash)
    const items = rest.filter(Boolean)
    if (intro) blocks.push({ type: 'p', text: intro })
    if (!items.length) continue
    const last = blocks[blocks.length - 1]
    if (last?.type === 'ul') last.items.push(...items)
    else blocks.push({ type: 'ul', items })
  }
  return blocks
}

// برش روی مرز کلمه (نه وسط کلمه) با «…» در انتها
export function truncateAtWord(text, max) {
  const value = squash(text)
  if (value.length <= max) return value
  let cut = value.slice(0, max - 1)
  const space = cut.lastIndexOf(' ')
  if (space > max * 0.6) cut = cut.slice(0, space)
  return cut.replace(/[\s،,؛;:.\-–—]+$/u, '') + '…'
}

function withCoursePrefix(title) {
  return /^(دوره|آموزش)/u.test(title) ? title : 'دوره ' + title
}

// عنوان صفحه (حداکثر ~۶۲ کاراکتر): «دوره X | آموزش ترید با زیرنویس فارسی»
export function buildCourseSeoTitle(rawTitle) {
  const title = cleanTitle(rawTitle)
  const named = withCoursePrefix(title)
  const fit = [
    named + ' | آموزش ترید با زیرنویس فارسی',
    named + ' | چارت مسترز',
    title + ' | چارت مسترز',
  ].find((candidate) => candidate.length <= TITLE_MAX)
  if (fit) return fit
  const suffix = ' | چارت مسترز'
  return truncateAtWord(title, TITLE_MAX - suffix.length) + suffix
}

// جمله‌ی آغازین: «دوره X با N جلسه آموزشی و زیرنویس فارسی.»
export function buildCourseLead({ title, lessonCount = 0 } = {}) {
  const lessons = lessonCount > 0 ? ' با ' + toFaDigits(lessonCount) + ' جلسه آموزشی و زیرنویس فارسی.' : ' با زیرنویس فارسی.'
  return withCoursePrefix(cleanTitle(title)) + lessons
}

// توضیحات متا: جمله‌ی آغازین + متن ادمین (تمیزشده و بریده‌شده روی مرز کلمه)
export function buildCourseSeoDescription({ title, description, lessonCount = 0 } = {}) {
  const lead = buildCourseLead({ title, lessonCount })
  const details = cleanCourseText(description)
  const tail = details.length >= 40 ? details : (details + ' آموزش ترید با ترجمه فارسی در چارت مسترز.').trim()
  return truncateAtWord(lead + ' ' + tail, DESCRIPTION_MAX)
}

function toIso(value) {
  const time = Date.parse(value)
  return Number.isNaN(time) ? undefined : new Date(time).toISOString()
}

// اسکیمای دوره + مسیر breadcrumb (برای نمایش مسیر صفحه در نتایج گوگل)
export function buildCourseJsonLd({ course, lessons = [], path, description }) {
  const url = new URL(path, SITE_URL).toString()
  const name = cleanTitle(course.title)
  const image = course.cover_url ? new URL(course.cover_url, SITE_URL).toString() : undefined
  const published = toIso(course.created_at)
  const instructors = [...new Set(lessons.map((lesson) => cleanTitle(lesson.instructor)).filter(Boolean))]
  return [
    {
      '@context': 'https://schema.org',
      '@type': 'Course',
      name,
      description,
      url,
      inLanguage: 'fa',
      provider: { '@type': 'Organization', name: 'ChartMasters', url: SITE_URL },
      ...(image ? { image } : {}),
      ...(published ? { datePublished: published } : {}),
      hasCourseInstance: {
        '@type': 'CourseInstance',
        courseMode: 'online',
        inLanguage: 'fa',
        ...(instructors.length === 1 ? { instructor: { '@type': 'Person', name: instructors[0] } } : {}),
      },
    },
    {
      '@context': 'https://schema.org',
      '@type': 'BreadcrumbList',
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'خانه', item: SITE_URL + '/' },
        { '@type': 'ListItem', position: 2, name: 'دوره‌های آموزشی', item: SITE_URL + COURSES_PATH },
        { '@type': 'ListItem', position: 3, name, item: url },
      ],
    },
  ]
}
