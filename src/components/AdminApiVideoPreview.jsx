import { useCallback, useEffect, useState } from 'react'
import {
  LuCircleCheck,
  LuExternalLink,
  LuVideo,
  LuInfo,
  LuUpload,
  LuShieldCheck,
  LuTag,
  LuLoaderCircle,
  LuRefreshCw,
  LuCloud,
} from 'react-icons/lu'
import { supabase } from '../lib/supabase'
import './AdminApiVideoPreview.css'

const CHUNK_THRESHOLD = 200 * 1024 * 1024
const MIN_CHUNK_SIZE = 5 * 1024 * 1024
const TARGET_CHUNK_SIZE = 50 * 1024 * 1024

const initialForm = {
  title: '',
  playlistId: '',
  categoryId: '',
  instructor: '',
  level: 'مقدماتی',
  duration: '',
  description: '',
  tags: 'آموزش ترید',
  status: 'draft',
  rightsConfirmed: false,
}

function slugify(value) {
  const base = value.trim().toLowerCase()
    .replace(/[\u0600-\u06FF\s]+/g, '-')
    .replace(/[^a-z0-9-]/g, '')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 100)
  return `${base || 'video'}-${Date.now().toString(36)}`
}

function formatDuration(seconds) {
  if (!Number.isFinite(seconds) || seconds <= 0) return ''
  const total = Math.floor(seconds)
  const hours = Math.floor(total / 3600)
  const minutes = Math.floor((total % 3600) / 60)
  const remainder = total % 60
  return hours
    ? [hours, minutes, remainder].map((part) => String(part).padStart(2, '0')).join(':')
    : [minutes, remainder].map((part) => String(part).padStart(2, '0')).join(':')
}

function readDuration(file) {
  return new Promise((resolve) => {
    const objectUrl = URL.createObjectURL(file)
    const probe = document.createElement('video')
    probe.preload = 'metadata'
    probe.onloadedmetadata = () => {
      const duration = formatDuration(probe.duration)
      URL.revokeObjectURL(objectUrl)
      resolve(duration)
    }
    probe.onerror = () => {
      URL.revokeObjectURL(objectUrl)
      resolve('')
    }
    probe.src = objectUrl
  })
}

async function parseResponse(response) {
  const result = await response.json().catch(() => ({}))
  if (!response.ok) throw new Error(result?.message || result?.error || 'آپلود ویدیو ناموفق بود.')
  return result
}

async function uploadFile(file, uploadInfo, onProgress) {
  const uploadUrl = new URL(uploadInfo.uploadUrl)
  uploadUrl.searchParams.set('token', uploadInfo.token)

  if (file.size < CHUNK_THRESHOLD) {
    const data = new FormData()
    data.append('file', file, file.name)
    const response = await fetch(uploadUrl.toString(), { method: 'POST', body: data })
    const result = await parseResponse(response)
    onProgress(88)
    return result.videoId
  }

  // api.video requires progressive upload for files at or above 200 MiB.
  const chunks = Math.ceil(file.size / TARGET_CHUNK_SIZE)
  const chunkSize = Math.ceil(file.size / Math.max(1, file.size - (chunks - 1) * TARGET_CHUNK_SIZE < MIN_CHUNK_SIZE ? chunks - 1 : chunks))
  const safeChunkSize = Math.max(TARGET_CHUNK_SIZE, chunkSize)
  const totalChunks = Math.ceil(file.size / safeChunkSize)
  let videoId = ''

  for (let index = 0; index < totalChunks; index += 1) {
    const start = index * safeChunkSize
    const end = Math.min(file.size, start + safeChunkSize)
    if (end - start < MIN_CHUNK_SIZE) throw new Error('اندازه بخش پایانی فایل برای آپلود تدریجی کافی نیست.')

    const data = new FormData()
    data.append('file', file.slice(start, end), file.name)
    if (videoId) data.append('videoId', videoId)

    const response = await fetch(uploadUrl.toString(), {
      method: 'POST',
      headers: { 'Content-Range': `bytes ${start}-${end - 1}/${file.size}` },
      body: data,
    })
    const result = await parseResponse(response)
    if (!videoId && result.videoId) videoId = result.videoId
    if (!videoId) throw new Error('شناسه ویدیو از api.video دریافت نشد.')
    onProgress(Math.min(88, Math.round(((end / file.size) * 88))))
  }

  return videoId
}

function AdminApiVideoPreview({ onUploaded }) {
  const [form, setForm] = useState(initialForm)
  const [file, setFile] = useState(null)
  const [categories, setCategories] = useState([])
  const [playlists, setPlaylists] = useState([])
  const [apiConfig, setApiConfig] = useState({ checked: false, configured: false, environment: 'production' })
  const [loadingOptions, setLoadingOptions] = useState(true)
  const [uploading, setUploading] = useState(false)
  const [checkingStatus, setCheckingStatus] = useState(false)
  const [progress, setProgress] = useState(0)
  const [notice, setNotice] = useState('')
  const [error, setError] = useState('')
  const [result, setResult] = useState(null)
  const [encoding, setEncoding] = useState(null)

  const apiRequest = useCallback(async (action, payload = {}) => {
    const session = await supabase.getValidSession()
    if (!session?.access_token) throw new Error('نشست مدیر معتبر نیست؛ دوباره وارد پنل شو.')
    const response = await fetch('/api/api-video', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${session.access_token}`,
      },
      body: JSON.stringify({ action, ...payload }),
    })
    return parseResponse(response)
  }, [])

  useEffect(() => {
    let active = true
    async function load() {
      setLoadingOptions(true)
      try {
        const [categoryRows, playlistRows, config] = await Promise.all([
          supabase.select('categories', '&order=name.asc', 'id,name'),
          supabase.select('playlists', '&order=title.asc', 'id,title,status'),
          apiRequest('config'),
        ])
        if (!active) return
        setCategories(categoryRows || [])
        setPlaylists((playlistRows || []).filter((item) => item.status === 'published'))
        setApiConfig({ checked: true, configured: Boolean(config.configured), environment: config.environment || 'production' })
      } catch (loadError) {
        if (active) {
          setApiConfig((current) => ({ ...current, checked: true }))
          setError(loadError.message || 'بارگذاری اطلاعات پنل انجام نشد.')
        }
      } finally {
        if (active) setLoadingOptions(false)
      }
    }
    load()
    return () => { active = false }
  }, [apiRequest])

  function updateField(event) {
    const { name, value, type, checked } = event.target
    setForm((current) => ({ ...current, [name]: type === 'checkbox' ? checked : value }))
    setError('')
    setNotice('')
  }

  async function handleFileChange(event) {
    const selected = event.target.files?.[0] || null
    event.target.value = ''
    if (!selected) return
    const acceptedExtension = /\.(mp4|mov|m4v|webm|mkv|avi)$/i.test(selected.name)
    if (!String(selected.type || '').startsWith('video/') && !acceptedExtension) {
      setError('فرمت فایل ویدیو پشتیبانی نمی‌شود. فایل MP4، MOV، WEBM یا MKV انتخاب کن.')
      setFile(null)
      return
    }
    setFile(selected)
    setError('')
    setNotice('')
    const duration = await readDuration(selected)
    if (duration) setForm((current) => ({ ...current, duration }))
  }

  async function handleUpload(event) {
    event.preventDefault()
    if (!apiConfig.configured) {
      setError('کلید APIVIDEO_API_KEY هنوز در محیط سرور Vercel تنظیم نشده است.')
      return
    }
    if (!file) {
      setError('ابتدا فایل ویدیو را انتخاب کن.')
      return
    }
    if (!form.rightsConfirmed) {
      setError('برای ادامه، تأیید مجوز انتشار محتوا الزامی است.')
      return
    }
    if (!form.title.trim()) {
      setError('عنوان ویدیو را وارد کن.')
      return
    }

    setUploading(true)
    setProgress(0)
    setError('')
    setNotice('در حال آماده‌سازی فضای آپلود امن...')
    setResult(null)
    setEncoding(null)

    let uploadedVideoId = ''
    try {
      const uploadInfo = await apiRequest('create-upload-token')
      setNotice('در حال آپلود فایل در api.video...')
      uploadedVideoId = await uploadFile(file, uploadInfo, setProgress)
      if (!uploadedVideoId) throw new Error('api.video شناسه ویدیو را برنگرداند.')

      setNotice('آپلود فایل تمام شد؛ در حال ثبت عنوان و مشخصات ویدیو...')
      let metadataWarning = ''
      try {
        await apiRequest('update-video', {
          videoId: uploadedVideoId,
          title: form.title.trim(),
          description: form.description.trim(),
          tags: form.tags.split(/[،,]/).map((tag) => tag.trim()).filter(Boolean),
        })
      } catch (metadataError) {
        metadataWarning = metadataError.message || 'ثبت اطلاعات در api.video ناموفق بود.'
      }

      const tags = form.tags.split(/[،,]/).map((tag) => tag.trim()).filter(Boolean)
      const now = new Date().toISOString()
      const videoRows = await supabase.insert('videos', {
        title: form.title.trim(),
        slug: slugify(form.title),
        description: form.description.trim(),
        aparat_id: '',
        video_provider: 'api_video',
        api_video_id: uploadedVideoId,
        cover_url: `https://cdn.api.video/vod/${uploadedVideoId}/thumbnail.jpg`,
        category_id: form.categoryId || null,
        duration: form.duration.trim(),
        level: form.level,
        instructor: form.instructor.trim(),
        tags,
        is_featured: false,
        status: form.status,
        published_at: form.status === 'published' ? now : null,
        kind: 'lesson',
      })
      const savedVideo = videoRows?.[0]
      if (!savedVideo?.id) {
        throw new Error(`ویدیو در api.video آپلود شد، اما ذخیره آن در ChartMasters تأیید نشد. شناسه ویدیو: ${uploadedVideoId}`)
      }

      let playlistWarning = ''
      if (form.playlistId) {
        try {
          await supabase.replaceVideoPlaylists(savedVideo.id, [form.playlistId])
        } catch (playlistError) {
          playlistWarning = playlistError.message || 'اتصال ویدیو به دوره ناموفق بود.'
        }
      }

      setProgress(100)
      setResult({
        id: savedVideo.id,
        videoId: uploadedVideoId,
        slug: savedVideo.slug,
        title: savedVideo.title,
        status: savedVideo.status,
        embedUrl: `https://embed.api.video/vod/${uploadedVideoId}`,
      })
      const messages = [
        form.status === 'published' ? 'ویدیو در سایت منتشر شد.' : 'ویدیو در سایت به‌صورت پیش‌نویس ذخیره شد.',
        metadataWarning,
        playlistWarning,
      ].filter(Boolean)
      setNotice(messages.join(' '))
      setForm(initialForm)
      setFile(null)
      if (onUploaded) {
        await Promise.resolve(onUploaded()).catch(() => {})
      }
    } catch (uploadError) {
      const suffix = uploadedVideoId ? ` شناسه فایل آپلودشده: ${uploadedVideoId}` : ''
      setError((uploadError.message || 'آپلود و ذخیره ویدیو انجام نشد.') + suffix)
    } finally {
      setUploading(false)
    }
  }

  async function checkEncoding() {
    if (!result?.videoId) return
    setCheckingStatus(true)
    setError('')
    try {
      const status = await apiRequest('get-status', { videoId: result.videoId })
      setEncoding(status)
    } catch (statusError) {
      setError(statusError.message || 'بررسی وضعیت پردازش ویدیو ناموفق بود.')
    } finally {
      setCheckingStatus(false)
    }
  }

  const sizeLabel = file
    ? file.size >= 1024 * 1024 * 1024
      ? (file.size / (1024 * 1024 * 1024)).toFixed(2) + ' گیگابایت'
      : (file.size / (1024 * 1024)).toFixed(1) + ' مگابایت'
    : ''

  return (
    <section className="admin-api-video" aria-label="انتشار ویدیو با api.video">
      <div className="admin-api-video-intro">
        <div>
          <span className="admin-api-video-kicker"><LuVideo aria-hidden="true" /> مرکز انتشار ویدیو</span>
          <h2>انتشار مستقیم با api.video</h2>
          <p>فایل آموزشی را مستقیم بارگذاری کن، به دوره وصلش کن و در کتابخانه ویدیوهای ChartMasters منتشرش کن.</p>
        </div>
        <span className={apiConfig.configured ? 'admin-api-video-live-badge is-ready' : 'admin-api-video-live-badge'}>
          {apiConfig.configured ? 'اتصال آماده' : 'نیازمند کلید API'}
        </span>
      </div>

      <div className={apiConfig.configured ? 'admin-api-video-notice is-ready' : 'admin-api-video-notice'} role="status">
        <LuInfo aria-hidden="true" />
        <span>
          {apiConfig.checked
            ? apiConfig.configured
              ? `اتصال سرور به api.video فعال است. محیط انتخاب‌شده: ${apiConfig.environment === 'sandbox' ? 'Sandbox' : 'Production'}.`
              : 'برای فعال‌شدن آپلود واقعی، کلید APIVIDEO_API_KEY را به‌صورت Secret در Environment Variables پروژه Vercel اضافه کن. کلید نباید در کد یا متغیرهای VITE قرار بگیرد.'
            : 'در حال بررسی اتصال امن api.video و دریافت فهرست دوره‌ها...'}
        </span>
      </div>

      <form className="admin-api-video-form" onSubmit={handleUpload}>
        <div className="admin-api-video-form-heading">
          <div>
            <h3>اطلاعات و فایل آموزش</h3>
            <p>ویدیو پس از آپلود به‌صورت پیش‌نویس ذخیره می‌شود، مگر اینکه وضعیت انتشار را تغییر بدهی.</p>
          </div>
          <span>{apiConfig.environment === 'sandbox' ? 'Sandbox' : 'Production'}</span>
        </div>

        <div className="admin-api-video-fields">
          <label className="admin-api-video-field admin-api-video-field-wide">
            فایل ویدیو *
            <span className="api-video-file-picker">
              <input type="file" accept="video/mp4,video/quicktime,video/webm,video/x-matroska,video/*,.mkv,.avi" onChange={handleFileChange} disabled={uploading} />
              <span><LuUpload aria-hidden="true" /> {file ? 'تغییر فایل انتخاب‌شده' : 'انتخاب فایل از دستگاه'}</span>
            </span>
            {file && <small className="api-video-file-detail">{file.name} · {sizeLabel}</small>}
            <small>برای فایل‌های بزرگ، آپلود به‌صورت بخش‌بندی‌شده انجام می‌شود.</small>
          </label>

          <label className="admin-api-video-field admin-api-video-field-wide">
            عنوان ویدیو *
            <input name="title" value={form.title} onChange={updateField} required maxLength={200} placeholder="عنوان فارسی ویدیو" disabled={uploading} />
          </label>

          <label className="admin-api-video-field">
            دوره آموزشی
            <select name="playlistId" value={form.playlistId} onChange={updateField} disabled={uploading || loadingOptions}>
              <option value="">بدون اتصال به دوره</option>
              {playlists.map((playlist) => <option key={playlist.id} value={playlist.id}>{playlist.title}</option>)}
            </select>
          </label>

          <label className="admin-api-video-field">
            دسته‌بندی
            <select name="categoryId" value={form.categoryId} onChange={updateField} disabled={uploading || loadingOptions}>
              <option value="">بدون دسته‌بندی</option>
              {categories.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}
            </select>
          </label>

          <label className="admin-api-video-field">
            مدرس
            <input name="instructor" value={form.instructor} onChange={updateField} placeholder="نام مدرس" disabled={uploading} />
          </label>

          <label className="admin-api-video-field">
            سطح آموزش
            <select name="level" value={form.level} onChange={updateField} disabled={uploading}>
              <option>مقدماتی</option>
              <option>متوسط</option>
              <option>پیشرفته</option>
            </select>
          </label>

          <label className="admin-api-video-field">
            مدت ویدیو
            <input name="duration" value={form.duration} onChange={updateField} placeholder="به‌صورت خودکار از فایل خوانده می‌شود" dir="ltr" disabled={uploading} />
          </label>

          <label className="admin-api-video-field">
            وضعیت انتشار
            <select name="status" value={form.status} onChange={updateField} disabled={uploading}>
              <option value="draft">پیش‌نویس</option>
              <option value="published">انتشار در سایت</option>
            </select>
          </label>

          <label className="admin-api-video-field admin-api-video-field-wide">
            توضیحات ویدیو
            <textarea name="description" rows={4} value={form.description} onChange={updateField} placeholder="توضیحات و سرفصل‌های آموزش را بنویس..." disabled={uploading} />
          </label>

          <label className="admin-api-video-field admin-api-video-field-wide">
            تگ‌ها
            <input name="tags" value={form.tags} onChange={updateField} placeholder="ترید، ICT، پرایس اکشن (با ویرگول جدا کن)" disabled={uploading} />
            <small><LuTag aria-hidden="true" /> تگ‌ها را با ویرگول فارسی یا انگلیسی جدا کن.</small>
          </label>
        </div>

        <label className="admin-api-video-rights">
          <input type="checkbox" name="rightsConfirmed" checked={form.rightsConfirmed} onChange={updateField} disabled={uploading} />
          <span><LuShieldCheck aria-hidden="true" /> مجوز انتشار این محتوا بررسی و تأیید شده است.</span>
        </label>

        {uploading && (
          <div className="api-video-upload-progress" role="status">
            <div><span>در حال ارسال فایل به api.video</span><strong>{progress}%</strong></div>
            <div className="api-video-upload-track"><span style={{ width: progress + '%' }} /></div>
          </div>
        )}

        {error && <div className="api-video-feedback is-error" role="alert">{error}</div>}
        {notice && <div className="api-video-feedback is-success" role="status">{notice}</div>}

        <div className="admin-api-video-actions">
          <span>کلید API فقط روی سرور نگهداری می‌شود؛ آپلود فایل از مرورگر مستقیماً به api.video انجام می‌شود.</span>
          <button type="submit" disabled={uploading || loadingOptions || !apiConfig.configured || !file}>
            {uploading ? <><LuLoaderCircle className="api-video-spinning" aria-hidden="true" /> در حال آپلود...</> : <><LuCloud aria-hidden="true" /> آپلود و ذخیره ویدیو</>}
          </button>
        </div>
      </form>

      {result && (
        <div className="admin-api-video-result">
          <div><LuCircleCheck aria-hidden="true" /><strong>ویدیو در ChartMasters ذخیره شد</strong></div>
          <p>{result.status === 'published' ? 'ویدیو منتشر شده است.' : 'ویدیو به‌صورت پیش‌نویس ذخیره شده است.'} پردازش ویدیو در api.video ممکن است کمی زمان ببرد.</p>
          <div className="api-video-result-player">
            <iframe src={result.embedUrl} title={result.title} allow="accelerometer; gyroscope; autoplay; encrypted-media; picture-in-picture; fullscreen" allowFullScreen loading="lazy" />
          </div>
          <div className="api-video-result-actions">
            <a href={'/video/' + result.slug} target="_blank" rel="noreferrer">مشاهده صفحه در سایت <LuExternalLink aria-hidden="true" /></a>
            <a href={result.embedUrl} target="_blank" rel="noreferrer">بازکردن پلیر api.video <LuExternalLink aria-hidden="true" /></a>
            <button type="button" onClick={checkEncoding} disabled={checkingStatus}>
              {checkingStatus ? <LuLoaderCircle className="api-video-spinning" /> : <LuRefreshCw />} بررسی وضعیت پردازش
            </button>
          </div>
          {encoding && <div className="api-video-encoding-status">وضعیت: <strong>{encoding.playable ? 'آماده پخش' : encoding.status}</strong>{encoding.duration ? ' · مدت: ' + formatDuration(Number(encoding.duration)) : ''}</div>}
        </div>
      )}

      <p className="api-video-admin-footnote">
        <LuInfo aria-hidden="true" /> ویدیوهای آپارات فعلی بدون تغییر باقی می‌مانند؛ منبع هر ویدیوی جدید در دیتابیس به‌صورت api.video ثبت می‌شود.
      </p>
    </section>
  )
}

export default AdminApiVideoPreview
