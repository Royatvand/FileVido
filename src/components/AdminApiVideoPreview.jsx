import { useState } from 'react'
import {
  LuBookOpen,
  LuCircleCheck,
  LuExternalLink,
  LuFileVideo,
  LuInfo,
  LuSave,
  LuShieldCheck,
  LuTag,
  LuUserRound,
  LuVideo,
} from 'react-icons/lu'
import './AdminApiVideoPreview.css'

const demoVideo = {
  id: 'vi2kfd8cAS963h2AQj5v2Vqd',
  title: 'ویدیوی آزمایشی api.video',
  embedUrl: 'https://embed.api.video/vod/vi2kfd8cAS963h2AQj5v2Vqd',
  duration: '00:10',
  status: 'آماده پخش',
}

const initialForm = {
  title: 'آموزش آزمایشی ChartMasters',
  course: 'بدون انتخاب دوره',
  instructor: '',
  sourceChannel: '',
  category: 'آموزش ترید',
  level: 'مقدماتی',
  duration: demoVideo.duration,
  description: 'این یک ویدیوی نمونه برای بررسی روند ثبت محتوا در پنل مدیریت ChartMasters است.',
  tags: 'آموزش ترید، ویدیوی آزمایشی',
  rightsConfirmed: false,
}

const courses = [
  'بدون انتخاب دوره',
  'ICT Mentorship 2026',
  'CRT Unlocked',
  'Ash Trades',
  'ICT Mentorship 2026 - Michael Huddleston',
]

function AdminApiVideoPreview() {
  const [form, setForm] = useState(initialForm)
  const [savedPreview, setSavedPreview] = useState(null)
  const [notice, setNotice] = useState('')

  function updateField(event) {
    const { name, value, type, checked } = event.target
    setForm((current) => ({
      ...current,
      [name]: type === 'checkbox' ? checked : value,
    }))
    setSavedPreview(null)
    setNotice('')
  }

  function handlePreviewSave(event) {
    event.preventDefault()
    setSavedPreview({
      ...form,
      tags: form.tags.split(',').map((tag) => tag.trim()).filter(Boolean),
    })
    setNotice('پیش‌نمایش اطلاعات آماده شد؛ هیچ داده‌ای به سرور ارسال یا در دیتابیس ذخیره نشد.')
  }

  return (
    <section className="admin-api-video" aria-label="پیش‌نمایش اتصال api.video">
      <div className="admin-api-video-intro">
        <div>
          <span className="admin-api-video-kicker"><LuVideo aria-hidden="true" /> مرکز انتشار ویدیو</span>
          <h2>انتشار ویدیو از api.video</h2>
          <p>ویدیوی آپلودشده را انتخاب کن، اطلاعات فارسی را تکمیل کن و قبل از اتصال واقعی، نتیجه را همین‌جا ببین.</p>
        </div>
        <span className="admin-api-video-preview-badge">فقط پیش‌نمایش</span>
      </div>

      <div className="admin-api-video-notice" role="note">
        <LuInfo aria-hidden="true" />
        <span>این نسخه نمایشی است. اطلاعات فقط در همین صفحه نگه داشته می‌شود و هیچ درخواستی به api.video یا Supabase ارسال نمی‌شود.</span>
      </div>

      <div className="admin-api-video-source">
        <div className="admin-api-video-source-heading">
          <div className="admin-api-video-source-icon"><LuFileVideo aria-hidden="true" /></div>
          <div>
            <strong>کتابخانه ویدیوی api.video</strong>
            <small>یک ویدیوی آزمایشی که قبلاً در Sandbox آپلود شده است</small>
          </div>
          <span className="admin-api-video-ready"><LuCircleCheck aria-hidden="true" /> آماده پخش</span>
        </div>

        <div className="admin-api-video-source-content">
          <div className="admin-api-video-player">
            <iframe
              src={demoVideo.embedUrl}
              title="پیش‌نمایش ویدیوی آزمایشی api.video"
              loading="lazy"
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
              allowFullScreen
            />
          </div>
          <div className="admin-api-video-source-meta">
            <span className="admin-api-video-source-title">{demoVideo.title}</span>
            <span className="admin-api-video-id" dir="ltr">{demoVideo.id}</span>
            <div className="admin-api-video-source-facts">
              <span>مدت نمونه: {demoVideo.duration}</span>
              <span>محیط: Sandbox</span>
            </div>
            <a href={demoVideo.embedUrl} target="_blank" rel="noreferrer">
              باز کردن پلیر در تب جدید <LuExternalLink aria-hidden="true" />
            </a>
          </div>
        </div>
      </div>

      <form className="admin-api-video-form" onSubmit={handlePreviewSave}>
        <div className="admin-api-video-form-heading">
          <div>
            <h3>اطلاعات نمایشی ویدیو</h3>
            <p>این فیلدها در نسخه نهایی به رکورد ویدیو در ChartMasters متصل می‌شوند.</p>
          </div>
          <span>مرحله ۲ از ۲</span>
        </div>

        <div className="admin-api-video-fields">
          <label className="admin-api-video-field admin-api-video-field-wide">
            عنوان ویدیو *
            <input name="title" value={form.title} onChange={updateField} required placeholder="عنوان فارسی ویدیو" />
          </label>

          <label className="admin-api-video-field">
            دوره آموزشی
            <select name="course" value={form.course} onChange={updateField}>
              {courses.map((course) => <option key={course} value={course}>{course}</option>)}
            </select>
          </label>

          <label className="admin-api-video-field">
            دسته‌بندی
            <select name="category" value={form.category} onChange={updateField}>
              <option>آموزش ترید</option>
              <option>پرایس اکشن</option>
              <option>ICT</option>
              <option>مدیریت سرمایه</option>
              <option>روان‌شناسی ترید</option>
            </select>
          </label>

          <label className="admin-api-video-field">
            مدرس
            <input name="instructor" value={form.instructor} onChange={updateField} placeholder="نام مدرس" />
          </label>

          <label className="admin-api-video-field">
            کانال یا منبع منتشرکننده
            <input name="sourceChannel" value={form.sourceChannel} onChange={updateField} placeholder="نام یا لینک کانال" />
          </label>

          <label className="admin-api-video-field">
            سطح آموزش
            <select name="level" value={form.level} onChange={updateField}>
              <option>مقدماتی</option>
              <option>متوسط</option>
              <option>پیشرفته</option>
            </select>
          </label>

          <label className="admin-api-video-field">
            مدت ویدیو
            <input name="duration" value={form.duration} onChange={updateField} placeholder="مثلاً 18:45" dir="ltr" />
          </label>

          <label className="admin-api-video-field admin-api-video-field-wide">
            توضیحات و کپشن
            <textarea name="description" rows={4} value={form.description} onChange={updateField} placeholder="توضیحات ویدیو را بنویس..." />
          </label>

          <label className="admin-api-video-field admin-api-video-field-wide">
            تگ‌ها
            <input name="tags" value={form.tags} onChange={updateField} placeholder="ترید، ICT، پرایس اکشن (با ویرگول جدا کن)" />
            <small><LuTag aria-hidden="true" /> تگ‌ها را با ویرگول از هم جدا کن.</small>
          </label>
        </div>

        <label className="admin-api-video-rights">
          <input type="checkbox" name="rightsConfirmed" checked={form.rightsConfirmed} onChange={updateField} />
          <span><LuShieldCheck aria-hidden="true" /> مجوز انتشار این محتوا بررسی و تأیید شده است.</span>
        </label>

        <div className="admin-api-video-actions">
          <span>ذخیره و انتشار واقعی در این پیش‌نمایش غیرفعال است.</span>
          <button type="submit"><LuSave aria-hidden="true" /> مشاهده پیش‌نمایش اطلاعات</button>
        </div>
      </form>

      {notice && (
        <div className="admin-api-video-result" role="status">
          <div><LuCircleCheck aria-hidden="true" /><strong>پیش‌نمایش به‌روزرسانی شد</strong></div>
          <p>{notice}</p>
          {savedPreview && (
            <dl>
              <div><dt>عنوان</dt><dd>{savedPreview.title}</dd></div>
              <div><dt>دوره</dt><dd>{savedPreview.course}</dd></div>
              <div><dt>مدرس</dt><dd>{savedPreview.instructor || 'ثبت نشده'}</dd></div>
              <div><dt>منبع</dt><dd>{savedPreview.sourceChannel || 'ثبت نشده'}</dd></div>
              <div><dt>مجوز انتشار</dt><dd>{savedPreview.rightsConfirmed ? 'تأیید شده' : 'هنوز تأیید نشده'}</dd></div>
              <div><dt>تگ‌ها</dt><dd>{savedPreview.tags.length ? savedPreview.tags.join('، ') : 'بدون تگ'}</dd></div>
            </dl>
          )}
        </div>
      )}
    </section>
  )
}

export default AdminApiVideoPreview
