import { useEffect, useRef, useState } from 'react'
import {
  LuBadgeCheck,
  LuCloudUpload,
  LuExternalLink,
  LuEye,
  LuFileVideo,
  LuInfo,
  LuMegaphone,
  LuPause,
  LuPencil,
  LuPlay,
  LuPlus,
  LuShieldCheck,
  LuTrash2,
  LuVideo,
  LuX,
} from 'react-icons/lu'
import { supabase } from '../lib/supabase'
import { listPreviewAdCampaigns, savePreviewAdCampaign, removePreviewAdCampaign } from '../lib/adsPreviewStore'
import './AdminAds.css'

const MAX_VIDEO_BYTES = 50 * 1024 * 1024

const EMPTY_FORM = {
  campaignName: '',
  advertiserName: '',
  advertiserType: 'broker',
  destinationUrl: '',
  placement: 'all',
  skipAfter: '5',
  videoUrl: '',
  videoFile: null,
  videoName: '',
  fileSize: 0,
  durationSeconds: 0,
}

const FILTERS = [
  { value: 'all', label: 'همه کمپین‌ها' },
  { value: 'active', label: 'فعال' },
  { value: 'draft', label: 'پیش‌نویس' },
]

function formatNumber(value) {
  return Number(value || 0).toLocaleString('fa-IR')
}

function formatDuration(seconds) {
  if (!Number.isFinite(seconds) || seconds <= 0) return 'مدت نامشخص'
  const minutes = Math.floor(seconds / 60)
  const remainingSeconds = Math.floor(seconds % 60)
  return String(minutes).padStart(2, '0') + ':' + String(remainingSeconds).padStart(2, '0')
}

function formatFileSize(bytes) {
  if (!bytes) return 'حجم نامشخص'
  return bytes >= 1024 * 1024
    ? (bytes / (1024 * 1024)).toFixed(1) + ' مگابایت'
    : Math.max(1, Math.round(bytes / 1024)) + ' کیلوبایت'
}

function mapCampaign(row) {
  return {
    ...row,
    campaignName: row.campaign_name,
    advertiserName: row.advertiser_name,
    advertiserType: row.advertiser_type,
    destinationUrl: row.destination_url,
    skipAfter: row.skip_after,
    videoName: row.video_name,
    fileSize: Number(row.file_size || 0),
    durationSeconds: Number(row.duration_seconds || 0),
    videoPath: row.video_path,
    videoUrl: row.video_url || supabase.getAdVideoPublicUrl(row.video_path),
    metrics: row.metrics || { impressions: 0, completed: 0, skipped: 0, clicks: 0 },
  }
}

function AdminAds() {
  const [campaigns, setCampaigns] = useState([])
  const [legacyCampaigns, setLegacyCampaigns] = useState([])
  const [form, setForm] = useState(EMPTY_FORM)
  const [editingId, setEditingId] = useState(null)
  const [isFormOpen, setIsFormOpen] = useState(false)
  const [filter, setFilter] = useState('all')
  const [notice, setNotice] = useState('')
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [migrating, setMigrating] = useState(false)
  const previewUrls = useRef(new Set())

  async function loadCampaigns() {
    const rows = await supabase.listAdCampaigns()
    setCampaigns((rows || []).map(mapCampaign))
  }

  useEffect(() => {
    let active = true
    Promise.all([
      supabase.listAdCampaigns(),
      listPreviewAdCampaigns().catch(() => []),
    ])
      .then(([rows, oldRows]) => {
        if (!active) return
        setCampaigns((rows || []).map(mapCampaign))
        setLegacyCampaigns((oldRows || []).filter((item) => !item.migratedToId && item.videoBlob instanceof Blob))
      })
      .catch((error) => {
        if (active) setNotice(error?.message || 'خواندن کمپین‌های مرکزی انجام نشد.')
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
      previewUrls.current.forEach((url) => URL.revokeObjectURL(url))
    }
  }, [])

  const activeCount = campaigns.filter((campaign) => campaign.status === 'active').length
  const draftCount = campaigns.length - activeCount
  const visibleCampaigns = campaigns.filter((campaign) => filter === 'all' || campaign.status === filter)
  const totalImpressions = campaigns.reduce((sum, item) => sum + Number(item.metrics?.impressions || 0), 0)

  function openNewCampaign() {
    setForm(EMPTY_FORM)
    setEditingId(null)
    setIsFormOpen(true)
    setNotice('')
  }

  function updateField(event) {
    const { name, value } = event.target
    setForm((current) => ({ ...current, [name]: value }))
  }

  function handleVideoChange(event) {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return

    const supportedTypes = ['video/mp4', 'video/webm', 'video/quicktime']
    if (!supportedTypes.includes(file.type)) {
      setNotice('فقط فایل MP4، WebM یا MOV مجاز است.')
      return
    }
    if (file.size > MAX_VIDEO_BYTES) {
      setNotice('حجم فایل تبلیغ باید حداکثر ۵۰ مگابایت باشد.')
      return
    }

    const previewUrl = URL.createObjectURL(file)
    previewUrls.current.add(previewUrl)
    setForm((current) => ({
      ...current,
      videoUrl: previewUrl,
      videoFile: file,
      videoName: file.name,
      fileSize: file.size,
      durationSeconds: 0,
    }))
    setNotice('')
  }

  async function handleSubmit(event) {
    event.preventDefault()

    let destination
    try {
      destination = new URL(form.destinationUrl.trim())
      if (!['http:', 'https:'].includes(destination.protocol)) throw new Error('invalid protocol')
    } catch {
      setNotice('لینک مقصد معتبر نیست. آدرس سایت را با https:// وارد کن.')
      return
    }

    const previousCampaign = editingId ? campaigns.find((item) => item.id === editingId) : null
    if (!form.videoFile && !previousCampaign?.videoPath) {
      setNotice('برای کمپین یک فایل ویدیویی انتخاب کن.')
      return
    }

    setSaving(true)
    setNotice('')
    let uploadedPath = ''
    let campaignSaved = false
    try {
      let videoPath = previousCampaign?.videoPath || ''
      if (form.videoFile) {
        const uploaded = await supabase.uploadAdVideo(form.videoFile)
        uploadedPath = uploaded.path
        videoPath = uploaded.path
      }

      const values = {
        campaign_name: form.campaignName.trim(),
        advertiser_name: form.advertiserName.trim(),
        advertiser_type: form.advertiserType,
        destination_url: destination.toString(),
        placement: 'all',
        skip_after: form.skipAfter,
        video_path: videoPath,
        video_name: form.videoName,
        file_size: form.fileSize,
        duration_seconds: Math.max(0, Math.round(form.durationSeconds)),
        status: previousCampaign?.status || 'draft',
      }

      const saved = await supabase.saveAdCampaign(values, editingId)
      // Do not remove the uploaded asset after the DB row points to it.
      campaignSaved = true
      if (previousCampaign?.videoPath && uploadedPath && previousCampaign.videoPath !== uploadedPath) {
        await supabase.removeAdVideo(previousCampaign.videoPath).catch(() => {})
      }

      await loadCampaigns()
      setNotice(editingId ? 'تغییرات کمپین در دیتابیس مرکزی ذخیره شد.' : 'کمپین و فایل تبلیغ در فضای مرکزی ذخیره شد؛ برای همه کاربران قابل استفاده است.')
      setIsFormOpen(false)
      setEditingId(null)
      setForm(EMPTY_FORM)
      return saved
    } catch (error) {
      // If the DB write succeeded but refreshing the list failed, keep the referenced video.
      if (uploadedPath && !campaignSaved) await supabase.removeAdVideo(uploadedPath).catch(() => {})
      if (campaignSaved) {
        setIsFormOpen(false)
        setEditingId(null)
        setForm(EMPTY_FORM)
        setNotice('کمپین ذخیره شد؛ اما بازخوانی فهرست با خطا مواجه شد. صفحه را تازه‌سازی کن.')
      } else {
        setNotice(error?.message || 'ذخیره کمپین انجام نشد.')
      }
    } finally {
      setSaving(false)
    }
  }

  function editCampaign(campaign) {
    setForm({
      campaignName: campaign.campaignName,
      advertiserName: campaign.advertiserName,
      advertiserType: campaign.advertiserType,
      destinationUrl: campaign.destinationUrl,
      placement: campaign.placement,
      skipAfter: campaign.skipAfter,
      videoUrl: campaign.videoUrl,
      videoFile: null,
      videoName: campaign.videoName,
      fileSize: campaign.fileSize,
      durationSeconds: campaign.durationSeconds,
    })
    setEditingId(campaign.id)
    setIsFormOpen(true)
    setNotice('')
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  async function toggleCampaign(id) {
    const currentCampaign = campaigns.find((campaign) => campaign.id === id)
    if (!currentCampaign) return
    const nextStatus = currentCampaign.status === 'active' ? 'draft' : 'active'
    try {
      await supabase.updateAdCampaignStatus(id, nextStatus)
      await loadCampaigns()
      setNotice(nextStatus === 'active'
        ? 'کمپین فعال شد و برای همه بازدیدکنندگان نمایش داده می‌شود.'
        : 'کمپین در دیتابیس مرکزی متوقف شد.')
    } catch (error) {
      setNotice(error?.message || 'تغییر وضعیت کمپین انجام نشد.')
    }
  }

  async function deleteCampaign(campaign) {
    const confirmed = window.confirm('این کمپین و فایل ویدیویی آن از فضای مرکزی حذف شود؟')
    if (!confirmed) return
    try {
      await supabase.deleteAdCampaign(campaign.id)
      await loadCampaigns()
      if (editingId === campaign.id) {
        setEditingId(null)
        setIsFormOpen(false)
        setForm(EMPTY_FORM)
      }
      setNotice('کمپین از دیتابیس و فایل آن از Storage حذف شد.')
    } catch (error) {
      setNotice(error?.message || 'حذف کمپین انجام نشد.')
    }
  }

  async function importLegacyCampaigns() {
    const pending = legacyCampaigns.filter((campaign) => !campaign.migratedToId && campaign.videoBlob instanceof Blob)
    if (!pending.length) return
    setMigrating(true)
    let imported = 0
    const errors = []

    for (const legacy of pending) {
      let uploadedPath = ''
      let campaignSaved = false
      try {
        const uploaded = await supabase.uploadAdVideo(legacy.videoBlob)
        uploadedPath = uploaded.path
        const saved = await supabase.saveAdCampaign({
          campaign_name: String(legacy.campaignName || 'کمپین منتقل‌شده').slice(0, 80),
          advertiser_name: String(legacy.advertiserName || 'تبلیغ‌دهنده').slice(0, 80),
          advertiser_type: legacy.advertiserType === 'prop' ? 'prop' : 'broker',
          destination_url: legacy.destinationUrl,
          placement: 'all',
          skip_after: ['5', '10', '15', 'never'].includes(String(legacy.skipAfter)) ? String(legacy.skipAfter) : '5',
          video_path: uploaded.path,
          video_name: legacy.videoName || 'legacy-ad-video',
          file_size: Number(legacy.fileSize || legacy.videoBlob.size || 1),
          duration_seconds: Math.max(0, Math.round(Number(legacy.durationSeconds || 0))),
          status: legacy.status === 'active' ? 'active' : 'draft',
        })
        campaignSaved = true
        try {
          await savePreviewAdCampaign({ ...legacy, migratedToId: saved.id })
        } catch {
          // The central copy is safe now; remove the local copy if its migration marker cannot be saved.
          try {
            await removePreviewAdCampaign(legacy.id)
          } catch {
            errors.push('یک کمپین در دیتابیس مرکزی ذخیره شد، اما پاک‌سازی نسخه محلی انجام نشد؛ قبل از انتقال دوباره، فهرست کمپین‌های مرکزی را بررسی کن.')
          }
        }
        imported += 1
      } catch (error) {
        // Never delete a video after its campaign row has been committed.
        if (uploadedPath && !campaignSaved) await supabase.removeAdVideo(uploadedPath).catch(() => {})
        errors.push(error?.message || 'انتقال یک کمپین انجام نشد.')
      }
    }

    try {
      const remaining = await listPreviewAdCampaigns()
      setLegacyCampaigns((remaining || []).filter((item) => !item.migratedToId && item.videoBlob instanceof Blob))
      await loadCampaigns()
    } catch {
      // The transferred records already exist centrally; a local refresh is non-critical.
    }

    setNotice(errors.length
      ? `${formatNumber(imported)} کمپین منتقل شد؛ ${formatNumber(errors.length)} مورد ناموفق بود: ${errors[0]}`
      : `${formatNumber(imported)} کمپین و فایل‌های تبلیغ آن به دیتابیس مرکزی منتقل شد.`)
    setMigrating(false)
  }

  function closeForm() {
    setIsFormOpen(false)
    setEditingId(null)
    setForm(EMPTY_FORM)
  }

  return (
    <section className="admin-ads" aria-label="مدیریت تبلیغات ویدیویی">
      <div className="ads-intro">
        <div>
          <span className="ads-eyebrow"><LuMegaphone aria-hidden="true" /> CHARTMASTERS / AD MANAGER</span>
          <h2>مدیریت تبلیغات ویدیویی</h2>
          <p>کمپین‌های تبلیغاتی بروکرها و پراپ‌فرم‌ها را برای نمایش پیش از ویدیوهای آموزشی مدیریت کن.</p>
        </div>
        <span className="ads-preview-badge">ذخیره‌سازی مرکزی</span>
      </div>

      <div className="ads-notice" role="note">
        <LuInfo aria-hidden="true" />
        <span>
          کمپین‌ها و فایل‌های تبلیغ در Supabase ذخیره می‌شوند. بعد از فعال‌سازی، تبلیغ روی همه دستگاه‌ها و برای تمام بازدیدکنندگان ویدیوهای آموزشی قابل نمایش است.
        </span>
      </div>

      {legacyCampaigns.length > 0 && (
        <div className="ads-legacy-notice">
          <div>
            <strong>{formatNumber(legacyCampaigns.length)} کمپین قدیمی در حافظه Preview پیدا شد.</strong>
            <p>برای انتقال همان کمپین‌ها و فایل‌های قبلی به دیتابیس مشترک، این دکمه را یک‌بار بزن.</p>
          </div>
          <button type="button" className="ads-primary-button" disabled={migrating} onClick={importLegacyCampaigns}>
            <LuCloudUpload aria-hidden="true" /> {migrating ? 'در حال انتقال...' : 'انتقال کمپین‌های قبلی'}
          </button>
        </div>
      )}

      <div className="ads-stats">
        <article className="ads-stat-card">
          <span className="ads-stat-icon"><LuMegaphone aria-hidden="true" /></span>
          <div><small>کل کمپین‌ها</small><strong>{formatNumber(campaigns.length)}</strong></div>
        </article>
        <article className="ads-stat-card is-active">
          <span className="ads-stat-icon"><LuPlay aria-hidden="true" /></span>
          <div><small>کمپین‌های فعال برای همه</small><strong>{formatNumber(activeCount)}</strong></div>
        </article>
        <article className="ads-stat-card is-draft">
          <span className="ads-stat-icon"><LuPause aria-hidden="true" /></span>
          <div><small>پیش‌نویس</small><strong>{formatNumber(draftCount)}</strong></div>
        </article>
        <article className="ads-stat-card">
          <span className="ads-stat-icon"><LuEye aria-hidden="true" /></span>
          <div><small>شروع پخش در همه دستگاه‌ها</small><strong>{formatNumber(totalImpressions)}</strong></div>
        </article>
      </div>

      <section className="ads-panel">
        <div className="ads-toolbar">
          <div>
            <h3>کمپین‌ها</h3>
            <p>اطلاعات و فایل‌ها از دیتابیس مرکزی خوانده می‌شوند.</p>
          </div>
          <button type="button" className="ads-primary-button" onClick={openNewCampaign}>
            <LuPlus aria-hidden="true" /> افزودن کمپین
          </button>
        </div>

        <div className="ads-filter-row" aria-label="فیلتر کمپین‌ها">
          {FILTERS.map((item) => (
            <button
              type="button"
              key={item.value}
              className={filter === item.value ? 'active' : ''}
              aria-pressed={filter === item.value}
              onClick={() => setFilter(item.value)}
            >
              {item.label}
            </button>
          ))}
          <span>{formatNumber(visibleCampaigns.length)} کمپین</span>
        </div>

        {notice && (
          <div className="ads-feedback" role="status">
            <LuBadgeCheck aria-hidden="true" />
            <span>{notice}</span>
            <button type="button" aria-label="بستن پیام" onClick={() => setNotice('')}><LuX aria-hidden="true" /></button>
          </div>
        )}

        {loading ? (
          <div className="ads-empty"><strong>در حال خواندن کمپین‌های مرکزی...</strong></div>
        ) : visibleCampaigns.length === 0 ? (
          <div className="ads-empty">
            <span><LuMegaphone aria-hidden="true" /></span>
            <strong>{campaigns.length === 0 ? 'هنوز کمپینی ثبت نشده است' : 'کمپینی در این فیلتر وجود ندارد'}</strong>
            <p>{campaigns.length === 0 ? 'اولین تبلیغ بروکر یا پراپ‌فرم را اضافه کن تا بعد از فعال‌سازی برای همه کاربران نمایش داده شود.' : 'فیلتر دیگری را انتخاب کن یا یک کمپین جدید بساز.'}</p>
            {campaigns.length === 0 && <button type="button" className="ads-secondary-button" onClick={openNewCampaign}><LuPlus aria-hidden="true" /> ساخت اولین کمپین</button>}
          </div>
        ) : (
          <div className="ads-campaign-list">
            {visibleCampaigns.map((campaign) => (
              <article className="ads-campaign-card" key={campaign.id}>
                <div className="ads-campaign-main">
                  <div className="ads-campaign-icon"><LuFileVideo aria-hidden="true" /></div>
                  <div className="ads-campaign-copy">
                    <div className="ads-campaign-title-row">
                      <strong>{campaign.campaignName}</strong>
                      <span className={'ads-status ' + campaign.status}>
                        {campaign.status === 'active' ? 'فعال برای همه' : 'پیش‌نویس'}
                      </span>
                    </div>
                    <span>{campaign.advertiserName} · {campaign.advertiserType === 'broker' ? 'بروکر' : 'پراپ‌فرم'}</span>
                    <small>{campaign.videoName} · {formatDuration(campaign.durationSeconds)} · {formatFileSize(campaign.fileSize)}</small>
                    <small>شروع: {formatNumber(campaign.metrics?.impressions)} · تکمیل: {formatNumber(campaign.metrics?.completed)} · ردشده: {formatNumber(campaign.metrics?.skipped)} · کلیک: {formatNumber(campaign.metrics?.clicks)}</small>
                  </div>
                </div>
                <div className="ads-campaign-meta">
                  <span>{campaign.placement === 'all' ? 'تمام ویدیوهای آموزشی' : 'ویدیوهای منتخب'}</span>
                  <span>{campaign.skipAfter === 'never' ? 'بدون ردکردن' : 'امکان رد پس از ' + campaign.skipAfter + ' ثانیه'}</span>
                  <a href={campaign.destinationUrl} target="_blank" rel="noreferrer"><LuExternalLink aria-hidden="true" /> لینک مقصد</a>
                </div>
                <div className="ads-campaign-actions">
                  <button type="button" onClick={() => editCampaign(campaign)} aria-label={'ویرایش ' + campaign.campaignName}><LuPencil aria-hidden="true" /> ویرایش</button>
                  <button type="button" onClick={() => toggleCampaign(campaign.id)} className={campaign.status === 'active' ? 'is-pause' : 'is-play'}>
                    {campaign.status === 'active' ? <LuPause aria-hidden="true" /> : <LuPlay aria-hidden="true" />}
                    {campaign.status === 'active' ? 'توقف' : 'فعال‌سازی'}
                  </button>
                  <button type="button" className="is-delete" onClick={() => deleteCampaign(campaign)} aria-label={'حذف ' + campaign.campaignName}><LuTrash2 aria-hidden="true" /> حذف</button>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      {isFormOpen && (
        <section className="ads-panel ads-form-panel" aria-label="فرم کمپین تبلیغاتی">
          <div className="ads-toolbar">
            <div>
              <h3>{editingId ? 'ویرایش کمپین' : 'افزودن کمپین جدید'}</h3>
              <p>مشخصات و فایل تبلیغ در فضای مرکزی ذخیره می‌شوند.</p>
            </div>
            <button type="button" className="ads-close-button" onClick={closeForm} aria-label="بستن فرم"><LuX aria-hidden="true" /></button>
          </div>

          <form onSubmit={handleSubmit}>
            <div className="ads-form-grid">
              <label>
                نام کمپین *
                <input name="campaignName" value={form.campaignName} onChange={updateField} required maxLength={80} placeholder="مثلاً کمپین زمستانی" />
              </label>
              <label>
                نام تبلیغ‌دهنده *
                <input name="advertiserName" value={form.advertiserName} onChange={updateField} required maxLength={80} placeholder="نام بروکر یا پراپ‌فرم" />
              </label>
              <label>
                نوع تبلیغ‌دهنده
                <select name="advertiserType" value={form.advertiserType} onChange={updateField}>
                  <option value="broker">بروکر</option>
                  <option value="prop">پراپ‌فرم</option>
                </select>
              </label>
              <label>
                لینک مقصد تبلیغ *
                <input name="destinationUrl" type="url" value={form.destinationUrl} onChange={updateField} required placeholder="https://example.com" dir="ltr" />
              </label>
              <label>
                محل نمایش
                <select name="placement" value={form.placement} onChange={updateField}>
                  <option value="all">تمام ویدیوهای آموزشی</option>
                  <option value="selected" disabled>ویدیوهای منتخب (در نسخه بعدی)</option>
                </select>
              </label>
              <label>
                امکان ردکردن تبلیغ
                <select name="skipAfter" value={form.skipAfter} onChange={updateField}>
                  <option value="5">بعد از ۵ ثانیه</option>
                  <option value="10">بعد از ۱۰ ثانیه</option>
                  <option value="15">بعد از ۱۵ ثانیه</option>
                  <option value="never">غیرقابل ردکردن</option>
                </select>
              </label>
              <label className="ads-file-field">
                فایل تبلیغ ویدیویی *
                <span className="ads-file-picker">
                  <input type="file" accept="video/mp4,video/webm,video/quicktime" onChange={handleVideoChange} required={!form.videoUrl} />
                  <span><LuVideo aria-hidden="true" /> انتخاب فایل ویدیویی</span>
                </span>
                <small>{form.videoName ? form.videoName + ' · ' + formatFileSize(form.fileSize) : 'MP4، WebM یا MOV · حداکثر ۵۰ مگابایت'}</small>
              </label>
            </div>

            {form.videoUrl && (
              <div className="ads-video-preview">
                <div className="ads-video-preview-heading"><LuEye aria-hidden="true" /><strong>پیش‌نمایش تبلیغ</strong></div>
                <video
                  src={form.videoUrl}
                  controls
                  preload="metadata"
                  onLoadedMetadata={(event) => {
                    const value = Number(event.currentTarget.duration)
                    if (Number.isFinite(value)) setForm((current) => ({ ...current, durationSeconds: value }))
                  }}
                />
                <small>{form.videoFile ? 'پس از ذخیره، این فایل در Supabase Storage آپلود و بین همه کاربران مشترک می‌شود.' : 'فایل فعلی از فضای مرکزی بارگذاری شده است.'}</small>
              </div>
            )}

            <div className="ads-form-note">
              <LuShieldCheck aria-hidden="true" />
              <span>کمپین جدید ابتدا پیش‌نویس است. پس از فعال‌سازی، تبلیغ به‌صورت سراسری پیش از پلیر آپارات نمایش داده می‌شود.</span>
            </div>

            <div className="ads-form-actions">
              <button type="button" className="ads-secondary-button" onClick={closeForm} disabled={saving}>انصراف</button>
              <button type="submit" className="ads-primary-button" disabled={saving}>
                <LuPlus aria-hidden="true" /> {saving ? 'در حال ذخیره...' : editingId ? 'ذخیره تغییرات' : 'ثبت کمپین'}
              </button>
            </div>
          </form>
        </section>
      )}

      <div className="ads-footer-note">
        <LuInfo aria-hidden="true" />
        <span>فایل تبلیغ از Storage عمومی پخش می‌شود؛ مدیریت آپلود و حذف فقط برای ادمین مجاز است. آمار پخش، تکمیل، ردکردن و کلیک در دیتابیس مرکزی ثبت می‌شود.</span>
      </div>
    </section>
  )
}

export default AdminAds
