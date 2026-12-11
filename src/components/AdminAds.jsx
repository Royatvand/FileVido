import { useEffect, useRef, useState } from 'react'
import {
  LuBadgeCheck,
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
import {
  listPreviewAdCampaigns,
  savePreviewAdCampaign,
  updatePreviewAdCampaignStatus,
  removePreviewAdCampaign,
} from '../lib/adsPreviewStore'
import './AdminAds.css'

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

function AdminAds() {
  const [campaigns, setCampaigns] = useState([])
  const [form, setForm] = useState(EMPTY_FORM)
  const [editingId, setEditingId] = useState(null)
  const [isFormOpen, setIsFormOpen] = useState(false)
  const [filter, setFilter] = useState('all')
  const [notice, setNotice] = useState('')
  const [loading, setLoading] = useState(true)
  const previewUrls = useRef(new Set())

  useEffect(() => {
    let active = true
    listPreviewAdCampaigns()
      .then((rows) => {
        if (!active) return
        const hydrated = (rows || []).map((campaign) => {
          const videoUrl = campaign.videoBlob ? URL.createObjectURL(campaign.videoBlob) : ''
          if (videoUrl) previewUrls.current.add(videoUrl)
          return { ...campaign, videoUrl }
        })
        setCampaigns(hydrated)
      })
      .catch((error) => {
        if (active) setNotice(error?.message || 'خواندن کمپین‌های ذخیره‌شده انجام نشد.')
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => { active = false }
  }, [])

  useEffect(() => () => {
    previewUrls.current.forEach((url) => URL.revokeObjectURL(url))
  }, [])

  const activeCount = campaigns.filter((campaign) => campaign.status === 'active').length
  const draftCount = campaigns.length - activeCount
  const visibleCampaigns = campaigns.filter((campaign) => filter === 'all' || campaign.status === filter)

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
    if (!file) return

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
    const videoBlob = form.videoFile || previousCampaign?.videoBlob
    if (!(videoBlob instanceof Blob)) {
      setNotice('برای کمپین یک فایل ویدیویی انتخاب کن.')
      return
    }

    const now = new Date().toISOString()
    const campaignRecord = {
      id: editingId || 'preview-' + Date.now(),
      campaignName: form.campaignName.trim(),
      advertiserName: form.advertiserName.trim(),
      advertiserType: form.advertiserType,
      destinationUrl: destination.toString(),
      placement: form.placement,
      skipAfter: form.skipAfter,
      videoName: form.videoName,
      fileSize: form.fileSize,
      durationSeconds: form.durationSeconds,
      videoBlob,
      status: previousCampaign?.status || 'draft',
      metrics: previousCampaign?.metrics || { impressions: 0, completed: 0, skipped: 0, clicks: 0 },
      createdAt: previousCampaign?.createdAt || now,
      updatedAt: now,
    }

    try {
      await savePreviewAdCampaign(campaignRecord)
      const campaign = { ...campaignRecord, videoUrl: form.videoUrl || previousCampaign?.videoUrl || '' }
      setCampaigns((current) => editingId
        ? current.map((item) => item.id === editingId ? campaign : item)
        : [campaign, ...current])
      setNotice(editingId ? 'تغییرات کمپین در فضای Preview همین مرورگر ذخیره شد.' : 'کمپین ذخیره شد و در وضعیت پیش‌نویس قرار گرفت.')
      setIsFormOpen(false)
      setEditingId(null)
      setForm(EMPTY_FORM)
    } catch (error) {
      setNotice(error?.message || 'ذخیره کمپین انجام نشد.')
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
      videoFile: campaign.videoBlob,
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
      await updatePreviewAdCampaignStatus(id, nextStatus)
      setCampaigns((current) => current.map((campaign) => campaign.id === id
        ? { ...campaign, status: nextStatus }
        : campaign))
      setNotice(nextStatus === 'active'
        ? 'کمپین فعال شد؛ پیش از ویدیوهای آموزشی همین Preview نمایش داده می‌شود.'
        : 'کمپین متوقف شد.')
    } catch (error) {
      setNotice(error?.message || 'تغییر وضعیت کمپین انجام نشد.')
    }
  }

  async function deleteCampaign(id) {
    const confirmed = window.confirm('این کمپین از فضای Preview همین مرورگر حذف شود؟')
    if (!confirmed) return
    try {
      await removePreviewAdCampaign(id)
      setCampaigns((current) => current.filter((campaign) => campaign.id !== id))
      if (editingId === id) {
        setEditingId(null)
        setIsFormOpen(false)
        setForm(EMPTY_FORM)
      }
      setNotice('کمپین از فضای Preview حذف شد.')
    } catch (error) {
      setNotice(error?.message || 'حذف کمپین انجام نشد.')
    }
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
        <span className="ads-preview-badge">حالت پیش‌نمایش</span>
      </div>

      <div className="ads-notice" role="note">
        <LuInfo aria-hidden="true" />
        <span>
          این نسخه مخصوص Preview است. کمپین و فایل تبلیغ در IndexedDB همین مرورگر نگهداری می‌شوند و فقط روی همین مرورگر قبل از ویدیوهای آموزشی پخش خواهند شد؛ هنوز در دیتابیس مرکزی یا برای سایر کاربران ذخیره نمی‌شوند.
        </span>
      </div>

      <div className="ads-stats">
        <article className="ads-stat-card">
          <span className="ads-stat-icon"><LuMegaphone aria-hidden="true" /></span>
          <div><small>کل کمپین‌ها</small><strong>{formatNumber(campaigns.length)}</strong></div>
        </article>
        <article className="ads-stat-card is-active">
          <span className="ads-stat-icon"><LuPlay aria-hidden="true" /></span>
          <div><small>فعال در پیش‌نمایش</small><strong>{formatNumber(activeCount)}</strong></div>
        </article>
        <article className="ads-stat-card is-draft">
          <span className="ads-stat-icon"><LuPause aria-hidden="true" /></span>
          <div><small>پیش‌نویس</small><strong>{formatNumber(draftCount)}</strong></div>
        </article>
        <article className="ads-stat-card">
          <span className="ads-stat-icon"><LuEye aria-hidden="true" /></span>
          <div><small>شروع پخش تبلیغ</small><strong>{formatNumber(campaigns.reduce((sum, item) => sum + Number(item.metrics?.impressions || 0), 0))}</strong></div>
        </article>
      </div>

      <section className="ads-panel">
        <div className="ads-toolbar">
          <div>
            <h3>کمپین‌ها</h3>
            <p>مدیریت تبلیغ‌هایی که قرار است پیش از پخش آموزش نمایش داده شوند.</p>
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
          <div className="ads-empty"><strong>در حال خواندن کمپین‌های ذخیره‌شده...</strong></div>
        ) : visibleCampaigns.length === 0 ? (
          <div className="ads-empty">
            <span><LuMegaphone aria-hidden="true" /></span>
            <strong>{campaigns.length === 0 ? 'هنوز کمپینی ثبت نشده است' : 'کمپینی در این فیلتر وجود ندارد'}</strong>
            <p>{campaigns.length === 0 ? 'اولین تبلیغ بروکر یا پراپ‌فرم را اضافه کن تا پیش‌نمایش آن را در این فهرست ببینی.' : 'فیلتر دیگری را انتخاب کن یا یک کمپین جدید بساز.'}</p>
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
                        {campaign.status === 'active' ? 'فعال' : 'پیش‌نویس'}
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
                  <button type="button" className="is-delete" onClick={() => deleteCampaign(campaign.id)} aria-label={'حذف ' + campaign.campaignName}><LuTrash2 aria-hidden="true" /> حذف</button>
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
              <p>مشخصات تبلیغ و فایل ویدیویی آن را وارد کن.</p>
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
                <small>{form.videoName ? form.videoName + ' · ' + formatFileSize(form.fileSize) : 'MP4، WebM یا MOV'}</small>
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
                    const duration = Number(event.currentTarget.duration)
                    if (Number.isFinite(duration)) setForm((current) => ({ ...current, durationSeconds: duration }))
                  }}
                />
                <small>این فایل در فضای محلی Preview ذخیره می‌شود تا بعد از Refresh هم قابل پخش باشد؛ به سرور مرکزی ارسال نمی‌شود.</small>
              </div>
            )}

            <div className="ads-form-note">
              <LuShieldCheck aria-hidden="true" />
              <span>کمپین جدید ابتدا پیش‌نویس است؛ پس از فعال‌سازی، قبل از پلیر آپارات نمایش داده می‌شود.</span>
            </div>

            <div className="ads-form-actions">
              <button type="button" className="ads-secondary-button" onClick={closeForm}>انصراف</button>
              <button type="submit" className="ads-primary-button"><LuPlus aria-hidden="true" /> {editingId ? 'ذخیره تغییرات' : 'ثبت کمپین'}</button>
            </div>
          </form>
        </section>
      )}

      <div className="ads-footer-note">
        <LuInfo aria-hidden="true" />
        <span>پخش Pre-roll قبل از پلیر آپارات فعال است. آمار فعلی فقط در IndexedDB همین مرورگر ثبت می‌شود؛ اتصال VAST و گزارش مرکزی در مرحله بعد انجام می‌شود.</span>
      </div>
    </section>
  )
}

export default AdminAds
