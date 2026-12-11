import { compressImage } from './imageCompress'
import { PLAYLIST_FILE_MAX_BYTES } from './playlistFiles'
import { INDICATOR_MAX_BYTES, getAllowedIndicatorExtensions, getIndicatorExtension } from './indicators'

const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL
const SUPABASE_KEY = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY
const SESSION_KEY = 'tradefarsi_admin_session'

function getSession() {
  try {
    return JSON.parse(localStorage.getItem(SESSION_KEY) || 'null')
  } catch {
    return null
  }
}

function saveSession(session) {
  if (session) localStorage.setItem(SESSION_KEY, JSON.stringify(session))
  else localStorage.removeItem(SESSION_KEY)
}


// آپلود به Storage: خطای شبکه (Failed to fetch) یک بار دوباره امتحان می‌شود و پیام فارسی می‌دهد
async function storageUpload(url, options, label) {
  let lastError
  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      return await fetch(url, options)
    } catch (err) {
      lastError = err
      if (attempt === 0) await new Promise((resolve) => setTimeout(resolve, 800))
    }
  }
  throw new Error(`${label} به سرور نرسید؛ اتصال اینترنت یا فیلترشکن را بررسی کن و دوباره امتحان کن.`, { cause: lastError })
}

async function request(path, options = {}, token) {
  if (!SUPABASE_URL || !SUPABASE_KEY) {
    throw new Error('تنظیمات اتصال Supabase در محیط پروژه وارد نشده است.')
  }

  const response = await fetch(`${SUPABASE_URL}${path}`, {
    ...options,
    headers: {
      apikey: SUPABASE_KEY,
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...options.headers,
    },
  })

  const result = response.status === 204 ? null : await response.json().catch(() => null)
  if (!response.ok) {
    const error = new Error(result?.msg || result?.message || result?.error_description || result?.hint || 'درخواست با خطا مواجه شد.')
    error.status = response.status
    error.errorCode = result?.error_code || result?.code || result?.error || null
    error.errorDetails = result?.details || null
    throw error
  }
  return result
}


// فقط خطاهای قطعی مربوط به نامعتبر بودن Refresh Token باید نشست را حذف کنند.
// خطاهای شبکه، محدودیت نرخ و خطاهای موقت سرور نباید کاربر را خارج کنند.
function isInvalidRefreshTokenError(error) {
  const code = String(error?.errorCode || '').toLowerCase()
  const message = String(error?.message || '')
  const knownInvalidCodes = /invalid_grant|refresh_token_(not_found|already_used|expired|revoked)|session_not_found/
  const knownInvalidMessages = /invalid refresh token|refresh token (was )?(not found|expired|revoked|already used)/i

  return knownInvalidCodes.test(code) || ((error?.status === 400 || error?.status === 401) && knownInvalidMessages.test(message))
}

// اگر تب دیگری هم‌زمان توکن را تمدید کرده باشد، نشست جدید ذخیره‌شده را نگه می‌داریم.
function resolveRefreshFailure(error, previousSession, readSession, clearSession) {
  const latestSession = readSession()
  if (!latestSession) return null

  if (latestSession.refresh_token && latestSession.refresh_token !== previousSession?.refresh_token) {
    return latestSession
  }

  if (isInvalidRefreshTokenError(error)) {
    if (latestSession.refresh_token === previousSession?.refresh_token) clearSession()
    return null
  }

  // خطای موقت: نشست را نگه می‌داریم تا در درخواست بعدی دوباره تمدید را امتحان کند.
  return latestSession
}

async function refreshSession(session) {
  if (!session?.refresh_token) return null
  const refreshed = await request('/auth/v1/token?grant_type=refresh_token', {
    method: 'POST',
    body: JSON.stringify({ refresh_token: session.refresh_token }),
  })
  const nextSession = { ...refreshed, expires_at: Math.floor(Date.now() / 1000) + (refreshed.expires_in || 3600) }
  saveSession(nextSession)
  return nextSession
}

async function getValidSession() {
  let session = getSession()
  if (!session) return null

  // بعض پاسخ‌های Auth مقدار expires_at ندارند؛ زمان انقضا را از JWT هم می‌خوانیم.
  const tokenClaims = session.access_token ? getJwtClaims(session.access_token) : null
  const expiresAt = Number(session.expires_at || tokenClaims?.exp || 0)
  const needsRefresh = !session.access_token || !expiresAt || expiresAt * 1000 < Date.now() + 60000

  if (needsRefresh) {
    if (!session.refresh_token) {
      saveSession(null)
      return null
    }

    try {
      session = await refreshSession(session)
      if (!session) {
        saveSession(null)
        return null
      }
    } catch (error) {
      return resolveRefreshFailure(error, session, getSession, () => saveSession(null))
    }
  }
  return session
}

// هر ۵۰ شناسه (حدود ۲ کیلوبایت آدرس) یک درخواست
const ID_CHUNK_SIZE = 50

function chunkList(list, size) {
  const chunks = []
  for (let index = 0; index < list.length; index += size) chunks.push(list.slice(index, index + size))
  return chunks
}

const USER_SESSION_KEY = 'chartmasters_user_session'
const USER_CODE_VERIFIER_KEY = 'chartmasters_google_code_verifier'
export const NATIVE_AUTH_REDIRECT = 'chartmasters://auth'

export function isNativeApp() {
  return typeof window !== 'undefined' && Boolean(window.Capacitor?.isNativePlatform?.())
}

function getUserSession() {
  try {
    return JSON.parse(localStorage.getItem(USER_SESSION_KEY) || 'null')
  } catch {
    return null
  }
}

function saveUserSession(session) {
  if (session) {
    const expiresAt = session.expires_at || Math.floor(Date.now() / 1000) + (session.expires_in || 3600)
    localStorage.setItem(USER_SESSION_KEY, JSON.stringify({ ...session, expires_at: expiresAt }))
  } else {
    localStorage.removeItem(USER_SESSION_KEY)
  }
}

function encodeBase64Url(bytes) {
  let binary = ''
  bytes.forEach((byte) => { binary += String.fromCharCode(byte) })
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '')
}

async function createCodeChallenge(verifier) {
  const bytes = new TextEncoder().encode(verifier)
  const digest = await crypto.subtle.digest('SHA-256', bytes)
  return encodeBase64Url(new Uint8Array(digest))
}

async function refreshUserSession(session) {
  if (!session?.refresh_token) return null
  const refreshed = await request('/auth/v1/token?grant_type=refresh_token', {
    method: 'POST',
    body: JSON.stringify({ refresh_token: session.refresh_token }),
  })
  saveUserSession(refreshed)
  return getUserSession()
}

async function getValidUserSession() {
  let session = getUserSession()
  if (!session) return null

  if (session.expires_at && session.expires_at * 1000 < Date.now() + 30000) {
    if (!session.refresh_token) {
      saveUserSession(null)
      return null
    }

    try {
      session = await refreshUserSession(session)
      if (!session) {
        saveUserSession(null)
        return null
      }
    } catch (error) {
      return resolveRefreshFailure(error, session, getUserSession, () => saveUserSession(null))
    }
  }
  return session
}


// Device metadata is descriptive only; authorization is always enforced by Supabase RLS.
const USER_DEVICE_KEY = 'chartmasters_device_key'

function getJwtClaims(token) {
  try {
    const encoded = token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')
    const padded = encoded.padEnd(Math.ceil(encoded.length / 4) * 4, '=')
    return JSON.parse(atob(padded))
  } catch {
    return null
  }
}

function getCurrentDeviceKey() {
  let key = localStorage.getItem(USER_DEVICE_KEY)
  if (!key) {
    key = crypto.randomUUID()
    localStorage.setItem(USER_DEVICE_KEY, key)
  }
  return key
}

function getDeviceMetadata() {
  const ua = navigator.userAgent || ''
  const platform = navigator.userAgentData?.platform || navigator.platform || ''
  const deviceType = /ipad|tablet|kindle|playbook/i.test(ua) || (/macintosh/i.test(ua) && navigator.maxTouchPoints > 1)
    ? 'tablet'
    : /android|iphone|ipod|mobile/i.test(ua)
      ? 'mobile'
      : 'desktop'

  let operatingSystem = 'سیستم‌عامل نامشخص'
  if (/android/i.test(ua)) operatingSystem = 'Android'
  else if (/iphone|ipad|ipod/i.test(ua)) operatingSystem = 'iOS'
  else if (/windows/i.test(platform + ua)) operatingSystem = 'Windows'
  else if (/mac/i.test(platform + ua)) operatingSystem = 'macOS'
  else if (/cros/i.test(ua)) operatingSystem = 'ChromeOS'
  else if (/linux/i.test(platform + ua)) operatingSystem = 'Linux'

  let browser = 'مرورگر نامشخص'
  if (/edg\//i.test(ua)) browser = 'Microsoft Edge'
  else if (/opr\//i.test(ua)) browser = 'Opera'
  else if (/firefox\//i.test(ua)) browser = 'Firefox'
  else if (/chrome\//i.test(ua) && !/edg\//i.test(ua)) browser = 'Chrome'
  else if (/safari\//i.test(ua) && !/chrome\//i.test(ua)) browser = 'Safari'

  const typeLabel = deviceType === 'mobile' ? 'موبایل' : deviceType === 'tablet' ? 'تبلت' : 'کامپیوتر'
  return {
    device_key: getCurrentDeviceKey(),
    device_label: typeLabel + ' · ' + operatingSystem,
    device_type: deviceType,
    browser,
    operating_system: operatingSystem,
  }
}

async function registerDeviceSession(session) {
  if (!session?.access_token || !session?.user?.id) return null
  const claims = getJwtClaims(session.access_token)
  if (!claims?.session_id) return null
  const now = new Date().toISOString()
  const metadata = getDeviceMetadata()
  const rows = await request('/rest/v1/user_device_sessions?on_conflict=session_id', {
    method: 'POST',
    headers: { Prefer: 'resolution=merge-duplicates,return=representation' },
    body: JSON.stringify({
      user_id: session.user.id,
      session_id: claims.session_id,
      ...metadata,
      last_seen_at: now,
    }),
  }, session.access_token)
  // One browser holds one session at a time, so older rows of this device are stale
  // (previous logins). Remove them so the device is not listed several times.
  await request(
    '/rest/v1/user_device_sessions?user_id=eq.' + encodeURIComponent(session.user.id)
      + '&device_key=eq.' + encodeURIComponent(metadata.device_key)
      + '&session_id=neq.' + encodeURIComponent(claims.session_id),
    { method: 'DELETE', headers: { Prefer: 'return=minimal' } },
    session.access_token,
  ).catch(() => {})
  return rows?.[0] || null
}

// احراز هویت کاربران عادی؛ نشست آن کاملاً جدا از نشست پنل مدیریت است.
let oauthCallbackPromise = null
const USER_NEXT_KEY = 'chartmasters_login_next'

// فقط مسیرهای داخلی سایت پذیرفته می‌شود (جلوگیری از open redirect)
export function safeNextPath(value) {
  if (typeof value !== 'string') return ''
  return /^\/(?![/\\])[^\s]*$/.test(value) && !value.startsWith('/login') ? value : ''
}

async function startUserOAuthSignIn(provider) {
  if (!['google', 'github'].includes(provider)) {
    throw new Error('روش ورود انتخاب‌شده پشتیبانی نمی‌شود.')
  }
  if (!SUPABASE_URL || !SUPABASE_KEY) {
    throw new Error('تنظیمات اتصال Supabase در محیط پروژه وارد نشده است.')
  }

  const randomBytes = crypto.getRandomValues(new Uint8Array(32))
  const verifier = encodeBase64Url(randomBytes)
  const challenge = await createCodeChallenge(verifier)
  sessionStorage.setItem(USER_CODE_VERIFIER_KEY, verifier)
  // In the Android app the system browser may outlive the WebView process, so keep a copy that survives it.
  if (isNativeApp()) {
    try { localStorage.setItem(USER_CODE_VERIFIER_KEY, verifier) } catch { /* ignore */ }
  }

  const authorizeUrl = new URL('/auth/v1/authorize', SUPABASE_URL)
  authorizeUrl.searchParams.set('provider', provider)
  authorizeUrl.searchParams.set('redirect_to', isNativeApp() ? NATIVE_AUTH_REDIRECT : window.location.origin + '/login')
  authorizeUrl.searchParams.set('code_challenge', challenge)
  authorizeUrl.searchParams.set('code_challenge_method', 's256')
  if (provider === 'github') authorizeUrl.searchParams.set('scopes', 'read:user user:email')

  if (isNativeApp()) {
    // OAuth providers open in the system browser and return through chartmasters://auth.
    const { Browser } = await import('@capacitor/browser')
    await Browser.open({ url: authorizeUrl.toString() })
    return
  }
  window.location.assign(authorizeUrl.toString())
}

async function completeUserOAuthSignIn(code) {
  if (oauthCallbackPromise) return oauthCallbackPromise
  oauthCallbackPromise = (async () => {
    let verifier = sessionStorage.getItem(USER_CODE_VERIFIER_KEY)
    if (!verifier && isNativeApp()) {
      try { verifier = localStorage.getItem(USER_CODE_VERIFIER_KEY) } catch { /* ignore */ }
    }
    if (!code || !verifier) {
      throw new Error('نشست ورود معتبر نیست. لطفاً دوباره وارد حساب شو.')
    }

    const session = await request('/auth/v1/token?grant_type=pkce', {
      method: 'POST',
      body: JSON.stringify({ auth_code: code, code_verifier: verifier }),
    })

    sessionStorage.removeItem(USER_CODE_VERIFIER_KEY)
    try { localStorage.removeItem(USER_CODE_VERIFIER_KEY) } catch { /* ignore */ }
    saveUserSession(session)
    await registerDeviceSession(getUserSession()).catch(() => {})
    return getUserSession()
  })()
  try {
    return await oauthCallbackPromise
  } finally {
    oauthCallbackPromise = null
  }
}

export const userAuth = {
  getSession: getUserSession,
  rememberNext(value) {
    const next = safeNextPath(value)
    try { if (next) sessionStorage.setItem(USER_NEXT_KEY, next) } catch { /* ذخیره نشد؛ به داشبورد می‌رود */ }
  },
  consumeNext() {
    try {
      const next = safeNextPath(sessionStorage.getItem(USER_NEXT_KEY) || '')
      sessionStorage.removeItem(USER_NEXT_KEY)
      return next
    } catch { return '' }
  },
  async getValidSession() {
    return getValidUserSession()
  },
  async fetchCurrentUser() {
    const session = await getValidUserSession()
    if (!session?.access_token) return null
    const user = await request('/auth/v1/user', {}, session.access_token)
    const current = getUserSession()
    if (current && user?.id) saveUserSession({ ...current, user })
    return user
  },
  async registerCurrentDevice() {
    return registerDeviceSession(await getValidUserSession())
  },
  async getDeviceSessions() {
    const session = await getValidUserSession()
    if (!session?.access_token) throw new Error('برای مشاهده دستگاه‌های متصل ابتدا وارد حساب کاربری شو.')
    const claims = getJwtClaims(session.access_token)
    const rows = await request(
      '/rest/v1/user_device_sessions?select=id,session_id,device_key,device_label,device_type,browser,operating_system,created_at,last_seen_at&order=last_seen_at.desc',
      {},
      session.access_token,
    )
    // Rows are ordered by last_seen_at desc. The same browser gets a new device_key whenever its
    // site data is cleared, the Android app WebView is used, or a private window logs in, so
    // device_key alone still leaves duplicates. Group by what the user can actually tell apart
    // (type + OS + browser) and keep one row per group: the current session wins, else the latest.
    const groups = new Map()
    for (const device of rows || []) {
      const current = device.session_id === claims?.session_id
      const key = [device.device_type, device.operating_system, device.browser].join('|')
      const group = groups.get(key)
      if (!group) {
        groups.set(key, { ...device, is_current: current, merged_count: 0 })
        continue
      }
      group.merged_count += 1
      if (current && !group.is_current) {
        groups.set(key, { ...device, is_current: true, merged_count: group.merged_count })
      }
    }
    return [...groups.values()]
  },
  async touchCurrentDevice() {
    const session = await getValidUserSession()
    if (!session?.access_token) return null
    const claims = getJwtClaims(session.access_token)
    if (!claims?.session_id) return null
    const rows = await request(
      '/rest/v1/user_device_sessions?session_id=eq.' + encodeURIComponent(claims.session_id),
      { method: 'PATCH', headers: { Prefer: 'return=representation' }, body: JSON.stringify({ last_seen_at: new Date().toISOString() }) },
      session.access_token,
    )
    if (!rows?.length) return registerDeviceSession(session)
    return rows[0]
  },
  async signOutOtherDevices() {
    const session = await getValidUserSession()
    if (!session?.access_token || !session?.user?.id) throw new Error('نشست کاربری معتبر نیست؛ دوباره وارد حساب شو.')
    const claims = getJwtClaims(session.access_token)
    if (!claims?.session_id) throw new Error('شناسه نشست فعلی پیدا نشد؛ دوباره وارد حساب شو.')
    await request('/auth/v1/logout?scope=others', { method: 'POST' }, session.access_token)
    await request(
      '/rest/v1/user_device_sessions?user_id=eq.' + encodeURIComponent(session.user.id) + '&session_id=neq.' + encodeURIComponent(claims.session_id),
      { method: 'DELETE', headers: { Prefer: 'return=minimal' } },
      session.access_token,
    )
    return true
  },
  async signInWithProvider(provider) {
    return startUserOAuthSignIn(provider)
  },
  async signInWithGoogle() {
    return startUserOAuthSignIn('google')
  },
  async signInWithGitHub() {
    return startUserOAuthSignIn('github')
  },
  async updateProfile(profile) {
    const session = await getValidUserSession()
    if (!session?.access_token) throw new Error('برای ویرایش پروفایل ابتدا وارد حساب کاربری شو.')
    const result = await request('/auth/v1/user', {
      method: 'PUT',
      body: JSON.stringify({ data: profile }),
    }, session.access_token)
    const current = getUserSession()
    if (current) saveUserSession({ ...current, user: result })
    return result
  },
  async signOut() {
    const session = await getValidUserSession()
    if (session?.access_token) {
      const claims = getJwtClaims(session.access_token)
      if (claims?.session_id) {
        await request(
          '/rest/v1/user_device_sessions?session_id=eq.' + encodeURIComponent(claims.session_id),
          { method: 'DELETE', headers: { Prefer: 'return=minimal' } },
          session.access_token,
        ).catch(() => {})
      }
      await request('/auth/v1/logout?scope=local', { method: 'POST' }, session.access_token).catch(() => {})
    }
    saveUserSession(null)
  },
  async completeOAuthSignIn(code) {
    return completeUserOAuthSignIn(code)
  },
  // Backward-compatible alias for the existing Android Google callback.
  async completeGoogleSignIn(code) {
    return completeUserOAuthSignIn(code)
  },
}


async function userSupportRequest(path, options = {}) {
  const session = await getValidUserSession()
  if (!session?.access_token || !session?.user?.id) {
    throw new Error('برای استفاده از پشتیبانی ابتدا وارد حساب کاربری شو.')
  }
  return request(path, options, session.access_token)
}

export const userSupport = {
  async listTickets() {
    return userSupportRequest('/rest/v1/support_tickets?select=id,subject,category,status,meeting_url,created_at,updated_at&order=updated_at.desc')
  },
  async listMessages(ticketId) {
    return userSupportRequest(
      '/rest/v1/support_ticket_messages?select=id,ticket_id,sender_id,sender_role,message,created_at&ticket_id=eq.' + encodeURIComponent(ticketId) + '&order=created_at.asc',
    )
  },
  async createTicket({ subject, category, message }) {
    const session = await getValidUserSession()
    if (!session?.access_token || !session?.user?.id) {
      throw new Error('برای ثبت تیکت ابتدا وارد حساب کاربری شو.')
    }
    const rows = await request('/rest/v1/support_tickets', {
      method: 'POST',
      headers: { Prefer: 'return=representation' },
      body: JSON.stringify({ user_id: session.user.id, subject, category }),
    }, session.access_token)
    const ticket = rows?.[0]
    if (!ticket?.id) throw new Error('تیکت ثبت شد اما شناسه آن دریافت نشد.')
    await request('/rest/v1/support_ticket_messages', {
      method: 'POST',
      headers: { Prefer: 'return=representation' },
      body: JSON.stringify({
        ticket_id: ticket.id,
        sender_id: session.user.id,
        sender_role: 'user',
        message,
      }),
    }, session.access_token)
    return ticket
  },
  async reply(ticketId, message) {
    const session = await getValidUserSession()
    if (!session?.access_token || !session?.user?.id) {
      throw new Error('برای ارسال پیام ابتدا وارد حساب کاربری شو.')
    }
    const rows = await request('/rest/v1/support_ticket_messages', {
      method: 'POST',
      headers: { Prefer: 'return=representation' },
      body: JSON.stringify({
        ticket_id: ticketId,
        sender_id: session.user.id,
        sender_role: 'user',
        message,
      }),
    }, session.access_token)
    return rows?.[0] || null
  },
}

export const supabase = {
  getSession,
  async getValidSession() {
    return getValidSession()
  },
  async signIn(email, password) {
    const data = await request('/auth/v1/token?grant_type=password', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    })
    const session = {
      ...data,
      expires_at: data.expires_at || Math.floor(Date.now() / 1000) + (data.expires_in || 3600),
    }
    saveSession(session)
    return session
  },
  async signOut() {
    const session = await getValidSession()
    if (session?.access_token) {
      await request('/auth/v1/logout', { method: 'POST' }, session.access_token).catch(() => {})
    }
    saveSession(null)
  },
  async getUser() {
    const session = await getValidSession()
    if (!session?.access_token) return null
    return request('/auth/v1/user', {}, session.access_token)
  },
  async listAdmins() {
    const session = await getValidSession()
    if (!session?.access_token || session.user?.app_metadata?.role !== 'admin') {
      throw new Error('فقط مدیر سایت اجازه دیدن لیست ادمین‌ها را دارد.')
    }
    return request('/rest/v1/rpc/admin_list_admins', { method: 'POST', body: '{}' }, session.access_token)
  },
  async setAdminByEmail(email, makeAdmin) {
    const session = await getValidSession()
    if (!session?.access_token || session.user?.app_metadata?.role !== 'admin') {
      throw new Error('فقط مدیر سایت اجازه مدیریت ادمین‌ها را دارد.')
    }
    return request('/rest/v1/rpc/admin_set_admin', {
      method: 'POST',
      body: JSON.stringify({ p_email: email, p_make_admin: makeAdmin }),
    }, session.access_token)
  },
  async getSiteAnalytics(from, to) {
    const session = await getValidSession()
    if (!session?.access_token || session.user?.app_metadata?.role !== 'admin') {
      throw new Error('فقط مدیر سایت اجازه مشاهده آمار را دارد.')
    }
    return request('/rest/v1/rpc/get_site_analytics', {
      method: 'POST',
      body: JSON.stringify({ p_from: from, p_to: to }),
    }, session.access_token)
  },
  async listAdCampaigns() {
    const session = await getValidSession()
    if (!session?.access_token || session.user?.app_metadata?.role !== 'admin') {
      throw new Error('برای مدیریت کمپین‌ها باید با حساب مدیر وارد شوید.')
    }
    const token = session.access_token
    const [rows, metricRows] = await Promise.all([
      request('/rest/v1/ad_campaigns?select=*&order=created_at.desc', {}, token),
      request('/rest/v1/ad_campaign_metrics?select=campaign_id,impressions,completed,skipped,clicks', {}, token),
    ])
    const metricsById = new Map((metricRows || []).map((item) => [item.campaign_id, {
      impressions: Number(item.impressions || 0),
      completed: Number(item.completed || 0),
      skipped: Number(item.skipped || 0),
      clicks: Number(item.clicks || 0),
    }]))
    return (rows || []).map((campaign) => ({
      ...campaign,
      video_url: this.getAdVideoPublicUrl(campaign.video_path),
      metrics: metricsById.get(campaign.id) || { impressions: 0, completed: 0, skipped: 0, clicks: 0 },
    }))
  },
  async getActiveAdCampaign() {
    let session = null
    try { session = await getValidSession() } catch { /* بازدیدکننده ناشناس می‌تواند کمپین فعال را بخواند */ }
    const rows = await request(
      '/rest/v1/ad_campaigns?select=id,campaign_name,advertiser_name,destination_url,skip_after,video_path,video_name&status=eq.active&placement=eq.all&order=created_at.asc&limit=1000',
      {},
      session?.access_token,
    )
    if (!rows?.length) return null

    // More than one campaign may be active; randomize delivery so the oldest
    // campaign does not monopolize every pre-roll impression.
    const campaign = rows.length === 1
      ? rows[0]
      : rows[Math.floor(Math.random() * rows.length)]
    return { ...campaign, video_url: this.getAdVideoPublicUrl(campaign.video_path) }
  },
  getAdVideoPublicUrl(path) {
    if (!path || !SUPABASE_URL) return ''
    const encodedPath = String(path).split('/').map(encodeURIComponent).join('/')
    return `${SUPABASE_URL}/storage/v1/object/public/ad-videos/${encodedPath}`
  },
  async uploadAdVideo(file) {
    const session = await getValidSession()
    if (!session?.access_token || session.user?.app_metadata?.role !== 'admin') {
      throw new Error('برای آپلود تبلیغ باید با حساب مدیر وارد شوید.')
    }
    const allowed = {
      'video/mp4': 'mp4',
      'video/webm': 'webm',
      'video/quicktime': 'mov',
    }
    const extension = allowed[file?.type]
    if (!extension) throw new Error('فقط فایل MP4، WebM یا MOV مجاز است.')
    if (!file.size || file.size > 50 * 1024 * 1024) throw new Error('حجم فایل تبلیغ باید حداکثر ۵۰ مگابایت باشد.')

    const path = `campaigns/${crypto.randomUUID()}.${extension}`
    const response = await storageUpload(`${SUPABASE_URL}/storage/v1/object/ad-videos/${path}`, {
      method: 'POST',
      headers: {
        apikey: SUPABASE_KEY,
        Authorization: `Bearer ${session.access_token}`,
        'Content-Type': file.type,
        'Cache-Control': 'max-age=31536000',
        'x-upsert': 'false',
      },
      body: file,
    }, 'آپلود فایل تبلیغ')
    const result = await response.json().catch(() => null)
    if (!response.ok) {
      throw new Error(result?.message || result?.error || 'آپلود تبلیغ به Storage انجام نشد.')
    }
    return { path, url: this.getAdVideoPublicUrl(path) }
  },
  async removeAdVideo(path) {
    if (!path) return
    const session = await getValidSession()
    if (!session?.access_token || session.user?.app_metadata?.role !== 'admin') {
      throw new Error('برای حذف فایل تبلیغ باید با حساب مدیر وارد شوید.')
    }
    const encodedPath = String(path).split('/').map(encodeURIComponent).join('/')
    const response = await fetch(`${SUPABASE_URL}/storage/v1/object/ad-videos/${encodedPath}`, {
      method: 'DELETE',
      headers: { apikey: SUPABASE_KEY, Authorization: `Bearer ${session.access_token}` },
    })
    if (!response.ok && response.status !== 404) {
      const result = await response.json().catch(() => null)
      throw new Error(result?.message || result?.error || 'حذف فایل تبلیغ انجام نشد.')
    }
  },
  async saveAdCampaign(values, id = null) {
    const session = await getValidSession()
    if (!session?.access_token || session.user?.app_metadata?.role !== 'admin') {
      throw new Error('برای ذخیره کمپین باید با حساب مدیر وارد شوید.')
    }
    const path = id
      ? `/rest/v1/ad_campaigns?id=eq.${encodeURIComponent(id)}`
      : '/rest/v1/ad_campaigns'
    const payload = id ? { ...values, updated_at: new Date().toISOString() } : values
    const rows = await request(path, {
      method: id ? 'PATCH' : 'POST',
      headers: { Prefer: 'return=representation' },
      body: JSON.stringify(payload),
    }, session.access_token)
    if (!rows?.[0]) throw new Error('کمپین ذخیره نشد؛ دسترسی دیتابیس را بررسی کن.')
    return rows[0]
  },
  async updateAdCampaignStatus(id, status) {
    if (!['active', 'draft'].includes(status)) throw new Error('وضعیت کمپین معتبر نیست.')
    const session = await getValidSession()
    if (!session?.access_token || session.user?.app_metadata?.role !== 'admin') {
      throw new Error('برای تغییر وضعیت کمپین باید با حساب مدیر وارد شوید.')
    }
    const rows = await request(`/rest/v1/ad_campaigns?id=eq.${encodeURIComponent(id)}`, {
      method: 'PATCH',
      headers: { Prefer: 'return=representation' },
      body: JSON.stringify({ status, updated_at: new Date().toISOString() }),
    }, session.access_token)
    if (!rows?.length) throw new Error('تغییر وضعیت کمپین ذخیره نشد.')
    return rows[0]
  },
  async deleteAdCampaign(id) {
    const session = await getValidSession()
    if (!session?.access_token || session.user?.app_metadata?.role !== 'admin') {
      throw new Error('برای حذف کمپین باید با حساب مدیر وارد شوید.')
    }
    const rows = await request(`/rest/v1/ad_campaigns?select=video_path&id=eq.${encodeURIComponent(id)}`, {}, session.access_token)
    await request(`/rest/v1/ad_campaigns?id=eq.${encodeURIComponent(id)}`, {
      method: 'DELETE',
      headers: { Prefer: 'return=minimal' },
    }, session.access_token)
    if (rows?.[0]?.video_path) {
      await this.removeAdVideo(rows[0].video_path).catch(() => {})
    }
    return true
  },
  async recordAdCampaignEvent(campaignId, eventType, visitorId) {
    if (!campaignId || !visitorId || !['impression', 'completed', 'skipped', 'click'].includes(eventType)) return
    let session = null
    try { session = await getValidSession() } catch { /* ثبت آمار با نقش anon هم مجاز است */ }
    return request('/rest/v1/ad_campaign_events?on_conflict=campaign_id,visitor_id,event_type', {
      method: 'POST',
      headers: { Prefer: 'resolution=ignore-duplicates,return=minimal' },
      body: JSON.stringify({ campaign_id: campaignId, visitor_id: visitorId, event_type: eventType }),
    }, session?.access_token)
  },
  async select(table, query = '', columns = '*') {
    const session = await getValidSession()
    return request(`/rest/v1/${table}?select=${columns}${query}`, {}, session?.access_token)
  },
  async insert(table, values) {
    const session = await getValidSession()
    return request(`/rest/v1/${table}`, {
      method: 'POST',
      headers: { Prefer: 'return=representation' },
      body: JSON.stringify(values),
    }, session?.access_token)
  },
  async update(table, id, values) {
    const session = await getValidSession()
    return request(`/rest/v1/${table}?id=eq.${encodeURIComponent(id)}`, {
      method: 'PATCH',
      headers: { Prefer: 'return=representation' },
      body: JSON.stringify(values),
    }, session?.access_token)
  },
  async remove(table, id) {
    const session = await getValidSession()
    return request(`/rest/v1/${table}?id=eq.${encodeURIComponent(id)}`, {
      method: 'DELETE',
      headers: { Prefer: 'return=minimal' },
    }, session?.access_token)
  },
  async updateWhere(table, filters, values) {
    const session = await getValidSession()
    return request(`/rest/v1/${table}?${filters}`, { method: 'PATCH', headers: { Prefer: 'return=minimal' }, body: JSON.stringify(values) }, session?.access_token)
  },
  async replaceVideoPlaylists(videoId, playlistIds = []) {
    const session = await getValidSession()
    const token = session?.access_token
    if (!token) throw new Error('برای مدیریت پلی‌لیست‌ها باید وارد حساب مدیر شوید.')
    const currentRows = await request(`/rest/v1/playlist_videos?select=playlist_id,position&video_id=eq.${encodeURIComponent(videoId)}`, {}, token)
    const selectedIds = [...new Set(playlistIds)]
    const positions = new Map((currentRows || []).map((item) => [item.playlist_id, item.position]))
    const nextPositions = new Map()
    if (selectedIds.length) {
      const existingRows = await request(`/rest/v1/playlist_videos?select=playlist_id,position&playlist_id=in.(${selectedIds.join(',')})`, {}, token)
      for (const item of existingRows || []) {
        const next = Math.max(nextPositions.get(item.playlist_id) || 0, Number(item.position) + 1)
        nextPositions.set(item.playlist_id, next)
      }
    }
    await request(`/rest/v1/playlist_videos?video_id=eq.${encodeURIComponent(videoId)}`, { method: 'DELETE', headers: { Prefer: 'return=minimal' } }, token)
    if (selectedIds.length) {
      const rows = selectedIds.map((playlist_id) => ({ playlist_id, video_id: videoId, position: positions.has(playlist_id) ? positions.get(playlist_id) : (nextPositions.get(playlist_id) || 0) }))
      await request('/rest/v1/playlist_videos', { method: 'POST', headers: { Prefer: 'return=minimal' }, body: JSON.stringify(rows) }, token)
    }
  },
  async uploadVideoCover(file, imageOptions = {}) {
    const session = await getValidSession()
    if (!session?.access_token) throw new Error('برای آپلود کاور باید دوباره وارد حساب مدیر شوید.')

    if (!({ 'image/jpeg': 1, 'image/png': 1, 'image/webp': 1 })[file.type]) throw new Error('فرمت تصویر پشتیبانی نمی‌شود.')
    if (file.size > 5 * 1024 * 1024) throw new Error('حجم تصویر بیشتر از ۵ مگابایت است.')

    // قبل از آپلود کوچک و به WebP تبدیل می‌شود تا صفحه‌ها سریع‌تر باز شوند
    const { blob, type } = await compressImage(file, imageOptions)
    const extension = ({ 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' })[type]

    const path = `covers/${crypto.randomUUID()}.${extension}`
    const response = await storageUpload(`${SUPABASE_URL}/storage/v1/object/video-covers/${path}`, {
      method: 'POST',
      headers: {
        apikey: SUPABASE_KEY,
        Authorization: `Bearer ${session.access_token}`,
        'Content-Type': type,
        'Cache-Control': 'max-age=31536000',
        'x-upsert': 'false',
      },
      body: blob,
    }, 'آپلود تصویر کاور')
    const result = await response.json().catch(() => null)
    if (!response.ok) {
      throw new Error(result?.message || result?.error || 'آپلود تصویر انجام نشد. دسترسی Storage را بررسی کنید.')
    }

    return `${SUPABASE_URL}/storage/v1/object/public/video-covers/${path}`
  },
  // آپلود فایل اسکریپت یا اندیکاتور؛ مسیر فایل در bucket برمی‌گردد (نه آدرس کامل)
  async uploadPlaylistFile(file) {
    const session = await getValidSession()
    if (!session?.access_token) throw new Error('برای آپلود فایل باید دوباره وارد حساب مدیر شوید.')
    if (!file.name.toLowerCase().endsWith('.pdf')) throw new Error('نام فایل باید پسوند PDF داشته باشد.')
    if (file.size > PLAYLIST_FILE_MAX_BYTES) throw new Error('حجم فایل بیشتر از ۲۰ مگابایت است.')
    const signature = await file.slice(0, 5).text()
    if (signature !== '%PDF-') throw new Error('محتوای فایل معتبر PDF نیست.')

    const path = `files/${crypto.randomUUID()}.pdf`
    const response = await fetch(`${SUPABASE_URL}/storage/v1/object/playlist-files/${path}`, {
      method: 'POST',
      headers: {
        apikey: SUPABASE_KEY,
        Authorization: `Bearer ${session.access_token}`,
        'Content-Type': 'application/pdf',
        'Cache-Control': 'max-age=31536000',
        'x-upsert': 'false',
      },
      body: file,
    })
    const result = await response.json().catch(() => null)
    if (!response.ok) throw new Error(result?.message || result?.error || 'آپلود PDF انجام نشد. SQL فایل supabase/playlist-files.sql اجرا شده است؟')
    return path
  },
  async createPlaylistFileSignedUrl(path, fileName) {
    if (!path) throw new Error('مسیر فایل PDF مشخص نیست.')
    const session = await getValidSession()
    const encodedPath = path.split('/').map(encodeURIComponent).join('/')
    const response = await fetch(SUPABASE_URL + '/storage/v1/object/sign/playlist-files/' + encodedPath, {
      method: 'POST',
      headers: {
        apikey: SUPABASE_KEY,
        'Content-Type': 'application/json',
        ...(session?.access_token ? { Authorization: 'Bearer ' + session.access_token } : {}),
      },
      body: JSON.stringify({ expiresIn: 3600 }),
    })
    const result = await response.json().catch(() => null)
    if (!response.ok) throw new Error(result?.message || result?.error || 'ساخت لینک دانلود PDF انجام نشد.')
    const signedUrl = result?.signedURL || result?.signedUrl
    if (!signedUrl) throw new Error('لینک دانلود PDF از Storage دریافت نشد.')
    const absoluteUrl = signedUrl.startsWith('http')
      ? signedUrl
      : SUPABASE_URL + '/storage/v1' + (signedUrl.startsWith('/') ? signedUrl : '/' + signedUrl)
    const downloadUrl = new URL(absoluteUrl)
    downloadUrl.searchParams.set('download', fileName || 'true')
    return downloadUrl.toString()
  },
  async removePlaylistFile(path) {
    const session = await getValidSession()
    if (!session?.access_token || !path) return
    const encodedPath = path.split('/').map(encodeURIComponent).join('/')
    const response = await fetch(SUPABASE_URL + '/storage/v1/object/playlist-files/' + encodedPath, {
      method: 'DELETE',
      headers: { apikey: SUPABASE_KEY, Authorization: 'Bearer ' + session.access_token },
    })
    if (!response.ok && response.status !== 404) {
      const result = await response.json().catch(() => null)
      throw new Error(result?.message || result?.error || 'حذف فایل PDF از Storage انجام نشد.')
    }
  },
  async uploadIndicatorFile(file, platform) {
    const session = await getValidSession()
    if (!session?.access_token) throw new Error('برای آپلود فایل باید دوباره وارد حساب مدیر شوید.')
    const extension = getIndicatorExtension(file.name)
    const allowedExtensions = getAllowedIndicatorExtensions(platform)
    if (!allowedExtensions.includes(extension)) {
      const message = platform === 'metatrader5'
        ? 'برای MetaTrader 5 فقط فایل اجرایی EX5 مجاز است.'
        : `فرمت فایل پشتیبانی نمی‌شود. فرمت‌های مجاز: ${allowedExtensions.join('، ')}`
      throw new Error(message)
    }
    if (file.size > INDICATOR_MAX_BYTES) throw new Error('حجم فایل بیشتر از ۱۰ مگابایت است.')

    const path = `files/${crypto.randomUUID()}.${extension}`
    const response = await storageUpload(`${SUPABASE_URL}/storage/v1/object/indicator-files/${path}`, {
      method: 'POST',
      headers: {
        apikey: SUPABASE_KEY,
        Authorization: `Bearer ${session.access_token}`,
        'Content-Type': file.type || 'application/octet-stream',
        'Cache-Control': 'max-age=31536000',
        'x-upsert': 'false',
      },
      body: file,
    }, 'آپلود فایل اندیکاتور')
    const result = await response.json().catch(() => null)
    if (!response.ok) {
      throw new Error(result?.message || result?.error || 'آپلود فایل انجام نشد. SQL فایل supabase/indicators.sql اجرا شده است؟')
    }
    return path
  },
  async removeIndicatorFile(path) {
    const session = await getValidSession()
    if (!session?.access_token || !path) return
    await fetch(`${SUPABASE_URL}/storage/v1/object/indicator-files/${path}`, {
      method: 'DELETE',
      headers: { apikey: SUPABASE_KEY, Authorization: `Bearer ${session.access_token}` },
    }).catch(() => {})
  },
  async uploadIndicatorImage(file) {
    const session = await getValidSession()
    if (!session?.access_token) throw new Error('برای آپلود تصاویر باید دوباره وارد حساب مدیر شوید.')
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) throw new Error('فقط تصویر JPG، PNG یا WEBP مجاز است.')
    if (file.size > 5 * 1024 * 1024) throw new Error('حجم هر تصویر باید حداکثر ۵ مگابایت باشد.')

    const { blob, type } = await compressImage(file)
    const extension = ({ 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' })[type]
    const path = `images/${crypto.randomUUID()}.${extension}`
    const response = await storageUpload(`${SUPABASE_URL}/storage/v1/object/indicator-images/${path}`, {
      method: 'POST',
      headers: {
        apikey: SUPABASE_KEY,
        Authorization: `Bearer ${session.access_token}`,
        'Content-Type': type,
        'Cache-Control': 'max-age=31536000',
        'x-upsert': 'false',
      },
      body: blob,
    }, 'آپلود تصویر گالری')
    const result = await response.json().catch(() => null)
    if (!response.ok) throw new Error(result?.message || result?.error || 'آپلود تصویر گالری انجام نشد؛ تنظیمات Storage را بررسی کن.')
    return path
  },
  async removeIndicatorImageFile(path) {
    const session = await getValidSession()
    if (!session?.access_token || !path) return
    const response = await fetch(`${SUPABASE_URL}/storage/v1/object/indicator-images/${path}`, {
      method: 'DELETE',
      headers: { apikey: SUPABASE_KEY, Authorization: `Bearer ${session.access_token}` },
    })
    if (!response.ok) {
      const result = await response.json().catch(() => null)
      throw new Error(result?.message || result?.error || 'حذف تصویر از Storage انجام نشد.')
    }
  },
  // شمارندهٔ دانلود؛ شکستش نباید جلوی دانلود را بگیرد
  async countIndicatorDownload(slug) {
    try {
      await request('/rest/v1/rpc/increment_indicator_downloads', { method: 'POST', body: JSON.stringify({ p_slug: slug }) })
    } catch {
      // نادیده گرفته می‌شود
    }
  },
}

 
// User learning data uses the Google user session; database RLS isolates every account.
export const userLearning = {
  async getVideoStatus(videoId) {
    const session = await getValidUserSession()
    if (!session?.access_token || !videoId) return { isFavorite: false, progress: null }
    const [favorites, progress] = await Promise.all([
      request('/rest/v1/user_favorites?select=id&video_id=eq.' + encodeURIComponent(videoId) + '&limit=1', {}, session.access_token),
      request('/rest/v1/user_video_progress?select=id,is_completed,completed_at,last_watched_at,last_position_seconds,duration_seconds,watched_seconds&video_id=eq.' + encodeURIComponent(videoId) + '&limit=1', {}, session.access_token),
    ])
    return { isFavorite: Boolean(favorites?.length), progress: progress?.[0] || null }
  },

  async addHistory(videoId) {
    const session = await getValidUserSession()
    if (!session?.access_token || !session.user?.id) return null
    const rows = await request('/rest/v1/user_video_progress?on_conflict=user_id,video_id', {
      method: 'POST',
      headers: { Prefer: 'resolution=merge-duplicates,return=representation' },
      body: JSON.stringify({ user_id: session.user.id, video_id: videoId, last_watched_at: new Date().toISOString() }),
    }, session.access_token)
    return rows?.[0] || null
  },

  async recordWatchProgress(videoId, { currentTime, duration, watchedDelta }) {
    const session = await getValidUserSession()
    if (!session?.access_token || !session.user?.id || !videoId) return null
    const result = await request('/rest/v1/rpc/record_video_watch_progress', {
      method: 'POST',
      body: JSON.stringify({
        p_video_id: videoId,
        p_current_time: Number(currentTime) || 0,
        p_duration_seconds: Number(duration) || 0,
        p_watched_delta: Number(watchedDelta) || 0,
      }),
    }, session.access_token)
    return Array.isArray(result) ? result[0] || null : result
  },

  async setFavorite(videoId, shouldFavorite) {
    const session = await getValidUserSession()
    if (!session?.access_token || !session.user?.id) throw new Error('برای ذخیره علاقه‌مندی ابتدا وارد حساب کاربری شو.')
    if (shouldFavorite) {
      await request('/rest/v1/user_favorites?on_conflict=user_id,video_id', {
        method: 'POST',
        headers: { Prefer: 'resolution=ignore-duplicates,return=minimal' },
        body: JSON.stringify({ user_id: session.user.id, video_id: videoId }),
      }, session.access_token)
    } else {
      await request('/rest/v1/user_favorites?user_id=eq.' + session.user.id + '&video_id=eq.' + encodeURIComponent(videoId), {
        method: 'DELETE',
        headers: { Prefer: 'return=minimal' },
      }, session.access_token)
    }
    return shouldFavorite
  },

  async setCompleted(videoId, completed) {
    const session = await getValidUserSession()
    if (!session?.access_token || !session.user?.id) throw new Error('برای ثبت پیشرفت ابتدا وارد حساب کاربری شو.')
    await this.addHistory(videoId)
    await request('/rest/v1/user_video_progress?user_id=eq.' + session.user.id + '&video_id=eq.' + encodeURIComponent(videoId), {
      method: 'PATCH',
      headers: { Prefer: 'return=minimal' },
      body: JSON.stringify({
        is_completed: completed,
        completed_at: completed ? new Date().toISOString() : null,
        updated_at: new Date().toISOString(),
      }),
    }, session.access_token)
    return completed
  },

  async getDashboardData() {
    const session = await getValidUserSession()
    if (!session?.access_token) throw new Error('برای مشاهده داشبورد ابتدا وارد حساب کاربری شو.')
    const token = session.access_token
    const [progress, favorites] = await Promise.all([
      request('/rest/v1/user_video_progress?select=id,last_watched_at,is_completed,completed_at,last_position_seconds,duration_seconds,watched_seconds,videos(id,slug,title,cover_url,duration)&order=last_watched_at.desc&limit=1000', {}, token),
      request('/rest/v1/user_favorites?select=id,created_at,videos(id,slug,title,cover_url,duration)&order=created_at.desc&limit=1000', {}, token),
    ])

    const videoIds = [...new Set((progress || []).map((item) => item.videos?.id).filter(Boolean))]
    let courses = []
    if (videoIds.length) {
      // آدرس درخواست محدودیت طول دارد؛ شناسه‌ها را دسته‌های کوچک می‌فرستیم تا برای کاربر پرفعالیت خطا ندهد
      const viewedMemberships = (await Promise.all(chunkList(videoIds, ID_CHUNK_SIZE).map((ids) => request(
        '/rest/v1/playlist_videos?select=playlist_id,video_id,playlists(id,title,cover_url,status)&video_id=in.(' + ids.join(',') + ')',
        {},
        token,
      )))).flat()
      const courseIds = [...new Set((viewedMemberships || [])
        .filter((item) => item.playlists?.status === 'published')
        .map((item) => item.playlist_id))]
      if (courseIds.length) {
        const lessonPages = await Promise.all(chunkList(courseIds, ID_CHUNK_SIZE).map((ids) => request(
          '/rest/v1/playlist_videos?select=playlist_id,video_id,position,videos(slug),playlists(id,title,cover_url,status)&order=position.asc&playlist_id=in.(' + ids.join(',') + ')',
          {},
          token,
        )))
        const allLessons = lessonPages.flat()
        const completedIds = new Set((progress || []).filter((item) => item.is_completed).map((item) => item.videos?.id))
        const courseMap = new Map()
        for (const lesson of allLessons || []) {
          const playlist = lesson.playlists
          if (!playlist || playlist.status !== 'published') continue
          if (!courseMap.has(lesson.playlist_id)) {
            courseMap.set(lesson.playlist_id, { ...playlist, totalLessons: 0, completedLessons: 0 })
          }
          const course = courseMap.get(lesson.playlist_id)
          course.totalLessons += 1
          const done = completedIds.has(lesson.video_id)
          if (done) course.completedLessons += 1
          // جلسهٔ بعدی = اولین جلسهٔ تکمیل‌نشده (ترتیب position)؛ اگر همه تمام شده‌اند، اولین جلسه برای مرور
          if (lesson.videos?.slug) {
            const entry = { slug: lesson.videos.slug, number: course.totalLessons }
            if (!course.firstLesson) course.firstLesson = entry
            if (!done && !course.pendingLesson) course.pendingLesson = entry
          }
        }
        courses = [...courseMap.values()].map(({ firstLesson, pendingLesson, ...course }) => ({
          ...course,
          nextLesson: pendingLesson || firstLesson || null,
          progressPercent: course.totalLessons ? Math.round((course.completedLessons / course.totalLessons) * 100) : 0,
        }))
      }
    }

    return {
      progress: progress || [],
      favorites: favorites || [],
      courses,
      stats: {
        courseCount: courses.length,
        viewedCount: (progress || []).length,
        completedCount: (progress || []).filter((item) => item.is_completed).length,
        favoriteCount: (favorites || []).length,
      },
    }
  },
}
