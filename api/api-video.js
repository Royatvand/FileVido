const SUPABASE_URL = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL
const SUPABASE_KEY = process.env.VITE_SUPABASE_PUBLISHABLE_KEY || process.env.SUPABASE_ANON_KEY
const API_VIDEO_KEY = process.env.APIVIDEO_API_KEY
const API_VIDEO_ENV = process.env.APIVIDEO_ENV === 'sandbox' ? 'sandbox' : 'production'
const API_VIDEO_BASE = API_VIDEO_ENV === 'sandbox' ? 'https://sandbox.api.video' : 'https://ws.api.video'

function send(res, status, body) {
  return res.status(status).json(body)
}

function getBearer(req) {
  const match = String(req.headers.authorization || '').match(/^Bearer\s+(.+)$/i)
  return match?.[1] || null
}

function isAllowedOrigin(req) {
  const origin = req.headers.origin
  if (!origin) return true
  let originHost
  try { originHost = new URL(origin).host.toLowerCase() } catch { return false }
  const requestHost = String(req.headers['x-forwarded-host'] || req.headers.host || '')
    .split(',')[0].trim().toLowerCase()
  const allowed = new Set([requestHost, 'chartmasters.top', 'www.chartmasters.top'])
  try {
    if (process.env.APP_BASE_URL) allowed.add(new URL(process.env.APP_BASE_URL).host.toLowerCase())
  } catch {
    // Ignore invalid optional APP_BASE_URL.
  }
  return allowed.has(originHost)
}

async function verifyAdmin(accessToken) {
  if (!SUPABASE_URL || !SUPABASE_KEY) return { error: 'config' }
  if (!accessToken) return { error: 'session' }
  let response
  try {
    response = await fetch(`${SUPABASE_URL}/auth/v1/user`, {
      headers: { apikey: SUPABASE_KEY, Authorization: `Bearer ${accessToken}` },
      signal: AbortSignal.timeout(8000),
    })
  } catch {
    return { error: 'unavailable' }
  }
  if (!response.ok) return { error: 'session' }
  const user = await response.json().catch(() => null)
  if (user?.app_metadata?.role !== 'admin') return { error: 'forbidden' }
  return { user }
}

async function getApiVideoAccessToken() {
  const response = await fetch(`${API_VIDEO_BASE}/auth/api-key`, {
    method: 'POST',
    headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
    body: JSON.stringify({ apiKey: API_VIDEO_KEY }),
    signal: AbortSignal.timeout(10000),
  })
  const payload = await response.json().catch(() => null)
  if (!response.ok || !payload?.access_token) {
    const error = new Error('api.video نتوانست دسترسی موقت صادر کند.')
    error.status = response.status
    throw error
  }
  return payload.access_token
}

async function apiVideoRequest(path, accessToken, options = {}) {
  const response = await fetch(`${API_VIDEO_BASE}${path}`, {
    ...options,
    headers: {
      Accept: 'application/json',
      Authorization: `Bearer ${accessToken}`,
      ...(options.body ? { 'Content-Type': 'application/json' } : {}),
      ...options.headers,
    },
    signal: AbortSignal.timeout(20000),
  })
  const payload = response.status === 204 ? null : await response.json().catch(() => null)
  if (!response.ok) {
    const detail = payload?.message || payload?.title || payload?.detail || payload?.error
    const error = new Error(typeof detail === 'string' ? detail : 'درخواست به api.video ناموفق بود.')
    error.status = response.status
    throw error
  }
  return payload
}

function parseBody(req) {
  if (req.body && typeof req.body === 'object' && !Array.isArray(req.body)) return req.body
  if (typeof req.body === 'string') {
    try {
      const parsed = JSON.parse(req.body)
      return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {}
    } catch {
      return {}
    }
  }
  return {}
}

function isVideoId(value) {
  return typeof value === 'string' && /^vi[a-zA-Z0-9]{8,64}$/.test(value)
}

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST')
    return send(res, 405, { message: 'Method not allowed' })
  }
  if (!isAllowedOrigin(req)) return send(res, 403, { message: 'مبدأ درخواست معتبر نیست.' })

  const auth = await verifyAdmin(getBearer(req))
  if (auth.error === 'config') return send(res, 503, { message: 'تنظیمات اتصال Supabase روی سرور کامل نیست.' })
  if (auth.error === 'session') return send(res, 401, { message: 'نشست مدیر معتبر نیست؛ دوباره وارد پنل شو.' })
  if (auth.error === 'forbidden') return send(res, 403, { message: 'فقط مدیر می‌تواند ویدیو در api.video بارگذاری کند.' })
  if (auth.error) return send(res, 502, { message: 'بررسی نشست مدیر موقتاً در دسترس نیست.' })

  const body = parseBody(req)
  const action = String(body.action || '')

  if (action === 'config') {
    return send(res, 200, {
      configured: Boolean(API_VIDEO_KEY),
      environment: API_VIDEO_ENV,
      message: API_VIDEO_KEY ? 'اتصال api.video پیکربندی شده است.' : 'متغیر محرمانه APIVIDEO_API_KEY در Vercel تنظیم نشده است.',
    })
  }

  if (!API_VIDEO_KEY) {
    return send(res, 503, { message: 'برای فعال‌سازی آپلود، مقدار محرمانه APIVIDEO_API_KEY را در Vercel تنظیم کن.' })
  }

  try {
    const accessToken = await getApiVideoAccessToken()

    if (action === 'create-upload-token') {
      const token = await apiVideoRequest('/upload-tokens', accessToken, {
        method: 'POST',
        body: JSON.stringify({ ttl: 3600 }),
      })
      if (!token?.token) return send(res, 502, { message: 'api.video توکن آپلود معتبری برنگرداند.' })
      return send(res, 200, {
        token: token.token,
        uploadUrl: `${API_VIDEO_BASE}/upload`,
        expiresAt: token.expiresAt || null,
        environment: API_VIDEO_ENV,
      })
    }

    if (action === 'update-video') {
      const videoId = String(body.videoId || '')
      const title = typeof body.title === 'string' ? body.title.trim() : ''
      const description = typeof body.description === 'string' ? body.description.trim() : ''
      const tags = Array.isArray(body.tags)
        ? [...new Set(body.tags.filter((tag) => typeof tag === 'string').map((tag) => tag.trim()).filter(Boolean))].slice(0, 50)
        : []
      if (!isVideoId(videoId) || !title || title.length > 200 || description.length > 10000) {
        return send(res, 400, { message: 'شناسه یا اطلاعات ویدیو معتبر نیست.' })
      }
      const updated = await apiVideoRequest(`/videos/${encodeURIComponent(videoId)}`, accessToken, {
        method: 'PATCH',
        body: JSON.stringify({ title, description, tags, public: true, mp4Support: true }),
      })
      return send(res, 200, { videoId, updated: Boolean(updated?.videoId || updated?.title) })
    }

    if (action === 'get-status') {
      const videoId = String(body.videoId || '')
      if (!isVideoId(videoId)) return send(res, 400, { message: 'شناسه ویدیو معتبر نیست.' })
      const status = await apiVideoRequest(`/videos/${encodeURIComponent(videoId)}/status`, accessToken)
      return send(res, 200, {
        status: status?.status || status?.ingest?.status || 'unknown',
        playable: status?.encoding?.playable === true,
        duration: status?.encoding?.metadata?.duration || null,
        qualities: status?.encoding?.qualities || [],
      })
    }

    return send(res, 400, { message: 'عملیات درخواستی پشتیبانی نمی‌شود.' })
  } catch (error) {
    const status = Number(error?.status)
    if (status === 401 || status === 403) {
      return send(res, 502, { message: 'کلید api.video معتبر نیست یا به محیط انتخاب‌شده تعلق ندارد.' })
    }
    if (status === 429) return send(res, 429, { message: 'محدودیت درخواست api.video؛ چند لحظه بعد دوباره امتحان کن.' })
    console.error('api.video request failed:', error?.status || error?.name || 'UnknownError')
    return send(res, 502, { message: error?.message || 'ارتباط با api.video برقرار نشد.' })
  }
}
