// ثابت‌ها و کمک‌تابع‌های مشترک بخش اندیکاتور (صفحه‌ها، ادمین و آپلود)

export const INDICATOR_PLATFORMS = {
  tradingview: { label: 'TradingView', help: 'فایل یا کد Pine Script را در Pine Editor تریدینگ‌ویو باز کن و روی «Add to chart» بزن.' },
  metatrader4: { label: 'MetaTrader 4', help: 'فایل را در پوشهٔ MQL4 مسیر File ← Open Data Folder قرار بده (Indicators یا Experts) و متاتریدر را ری‌استارت کن.' },
  metatrader5: { label: 'MetaTrader 5', help: 'فایل EX5 را در پوشهٔ MQL5/Indicators قرار بده و از Navigator → Indicators به نمودار اضافه کن.' },
  other: { label: 'سایر پلتفرم‌ها', help: 'راهنمای نصب این فایل را در توضیحات همین صفحه ببین.' },
}

// فرمت‌های عمومی قابل آپلود؛ برای MetaTrader 5 فقط فایل اجرایی EX5 مجاز است.
export const INDICATOR_EXTENSIONS = ['pine', 'txt', 'mq4', 'mq5', 'ex4', 'ex5', 'zip', 'rar', '7z', 'cs', 'algo']
export const INDICATOR_MAX_BYTES = 10 * 1024 * 1024

export function getAllowedIndicatorExtensions(platform) {
  return platform === 'metatrader5' ? ['ex5'] : INDICATOR_EXTENSIONS
}

export function getIndicatorExtension(fileName = '') {
  const parts = String(fileName).toLowerCase().split('.')
  return parts.length > 1 ? parts.pop() : ''
}

export function formatFileSize(bytes = 0) {
  const size = Number(bytes) || 0
  if (size < 1024) return `${size} B`
  if (size < 1024 * 1024) return `${(size / 1024).toFixed(1)} KB`
  return `${(size / 1024 / 1024).toFixed(1)} MB`
}

// آدرس دانلود؛ فایل‌های دارای مسیر ریشه‌ای از فایل‌های استاتیک سایت دریافت می‌شوند.
export function indicatorImageUrl(filePath) {
  const base = import.meta.env.VITE_SUPABASE_URL
  if (!base || !filePath) return ''
  return `${base}/storage/v1/object/public/indicator-images/${filePath}`
}

export function indicatorDownloadUrl(indicator) {
  const filePath = String(indicator?.file_path || '')
  if (!filePath) return ''

  // اگر فایل همراه نسخه سایت منتشر شده باشد، مستقیماً از همان دامنه دریافت می‌شود.
  if (filePath.startsWith('/')) return filePath
  if (/^https?:\/\//i.test(filePath)) return filePath

  const base = import.meta.env.VITE_SUPABASE_URL
  if (!base) return ''
  return `${base}/storage/v1/object/public/indicator-files/${filePath}?download=${encodeURIComponent(indicator.file_name || 'indicator')}`
}

// اندیکاتورهای مشابه: اول هم‌پلتفرم‌ها، بعد پردانلودتر، بعد جدیدتر؛ خودِ اندیکاتور حذف می‌شود
export function pickSimilarIndicators(current, all, limit = 9) {
  return all
    .filter((item) => item.id !== current.id && item.slug !== current.slug)
    .sort((a, b) => (
      (Number(b.platform === current.platform) - Number(a.platform === current.platform))
      || ((b.download_count || 0) - (a.download_count || 0))
      || String(b.created_at || '').localeCompare(String(a.created_at || ''))
    ))
    .slice(0, limit)
}
