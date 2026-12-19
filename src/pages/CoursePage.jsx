import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { setPageSeo } from '../lib/seo'
import { getCoursePath, buildCourseSeoTitle, buildCourseSeoDescription, buildCourseJsonLd } from '../lib/courseSeo'
import './CoursePage.css'

// api/page.js اطلاعات دوره را داخل HTML اولیه می‌گذارد؛ با آن، همان رندر اول H1 و فهرست جلسات را دارد
function readInitialCourse(courseId) {
  try {
    const raw = document.getElementById('course-initial-data')?.textContent
    const data = raw ? JSON.parse(raw) : null
    if (data?.course?.id === courseId && Array.isArray(data.lessons)) return data
  } catch {
    // داده‌ی اولیه خراب یا موجود نیست؛ از Supabase خوانده می‌شود
  }
  return null
}

function CoursePage({ courseId, fallbackTitle = '' }) {
  const [initial] = useState(() => readInitialCourse(courseId))
  const [course, setCourse] = useState(initial?.course ?? null)
  const [lessons, setLessons] = useState(initial?.lessons ?? [])
  const [loading, setLoading] = useState(!initial)
  const [expanded, setExpanded] = useState(false)

  useEffect(() => {
    let active = true
    async function loadCourse() {
      try {
        const rows = await supabase.select(
          'playlists',
          '&id=eq.' + encodeURIComponent(courseId) + '&status=eq.published&limit=1',
        )
        const publishedCourse = rows?.[0]
        if (!publishedCourse || !active) return
        const memberships = await supabase.select(
          'playlist_videos',
          '&playlist_id=eq.' + encodeURIComponent(publishedCourse.id) + '&order=position.asc',
          'position,videos(id,slug,title,description,duration,instructor,status,cover_url)',
        )
        const publishedLessons = (memberships || [])
          .filter((item) => item.videos?.status === 'published')
          .map((item) => ({ ...item.videos, position: item.position }))
        if (active) {
          setCourse(publishedCourse)
          setLessons(publishedLessons)
        }
      } catch (error) {
        console.error('Course page could not be loaded:', error)
      } finally {
        if (active) setLoading(false)
      }
    }
    loadCourse()
    return () => { active = false }
  }, [courseId])

  useEffect(() => {
    if (!course) return undefined
    const path = getCoursePath(course.id, course.title)
    const description = buildCourseSeoDescription({ title: course.title, description: course.description, lessonCount: lessons.length })
    setPageSeo({ title: buildCourseSeoTitle(course.title), description, path, image: course.cover_url || undefined })

    // اسکیمای سمت سرور را با نسخه‌ی هم‌ارز جایگزین می‌کنیم (هنگام خروج از صفحه هم پاک می‌شود)
    document.head.querySelectorAll('script[data-course-schema="true"]').forEach((item) => item.remove())
    const scripts = buildCourseJsonLd({ course, lessons, path, description }).map((schema) => {
      const script = document.createElement('script')
      script.type = 'application/ld+json'
      script.dataset.courseSchema = 'true'
      script.textContent = JSON.stringify(schema)
      document.head.appendChild(script)
      return script
    })
    return () => scripts.forEach((script) => script.remove())
  }, [course, lessons])

  if (loading && !course) return <main className="page-content course-seo-page"><h1 className="sr-only">{fallbackTitle || 'دوره آموزشی'}</h1><div className="user-dashboard-loading" role="status" aria-label="در حال بارگذاری دوره"><span className="user-dashboard-spinner" aria-hidden="true" /></div></main>
  if (!course) return <main className="page-content course-seo-page"><h1>دوره پیدا نشد</h1><Link to="/videos">بازگشت به آرشیو آموزش‌ها</Link></main>

  return (
    <main className="page-content course-seo-page">
      <nav className="course-breadcrumb" aria-label="مسیر صفحه">
        <Link to="/">خانه</Link><span aria-hidden="true">/</span><Link to="/videos">دوره‌های آموزشی</Link><span aria-hidden="true">/</span><span aria-current="page" dir="auto">{course.title}</span>
      </nav>
      <header className="course-seo-header">
        {course.cover_url && <img className="course-seo-cover" src={course.cover_url} alt={`تصویر دوره ${course.title}`} fetchPriority="high" decoding="async" />}
        <div>
          <span className="course-seo-kicker">دوره آموزشی چارت مسترز</span>
          <h1 dir="auto">{course.title}</h1>
          <div className="course-seo-stats"><span>{lessons.length.toLocaleString('fa-IR')} جلسه آموزشی</span><span>ترجمه و محتوای فارسی</span></div>
          {lessons[0] && <Link className="primary-button course-start" to={`/video/${encodeURIComponent(lessons[0].slug)}`}>شروع یادگیری <span>←</span></Link>}
        </div>
      </header>
      {course.description && (
        <section className="course-about" aria-labelledby="course-about-title">
          <h2 id="course-about-title">درباره این دوره</h2>
          <p className={expanded ? 'is-open' : ''} dir="auto">{course.description}</p>
          {(course.description.length > 220 || course.description.split(/\r?\n/).length > 4) && (
            <button type="button" className="course-about-toggle" onClick={() => setExpanded((value) => !value)} aria-expanded={expanded}>
              {expanded ? 'نمایش کمتر' : 'ادامه توضیحات'}
            </button>
          )}
        </section>
      )}
      <section className="course-seo-lessons" aria-labelledby="course-lessons-title">
        <h2 id="course-lessons-title">جلسات دوره <bdi>{course.title}</bdi></h2>
        {lessons.length ? (
          <ol>
            {lessons.map((lesson, index) => (
              <li key={lesson.id}>
                <Link to={`/video/${encodeURIComponent(lesson.slug)}`}>
                  <span className="course-lesson-number">{(index + 1).toLocaleString('fa-IR')}</span>
                  {lesson.cover_url && <img className="course-lesson-thumb" src={lesson.cover_url} alt="" loading="lazy" />}
                  <span className="course-lesson-copy"><strong>{lesson.title}</strong>{lesson.description && <small>{lesson.description}</small>}</span>
                  {lesson.duration && <span className="course-lesson-duration">{lesson.duration}</span>}
                </Link>
              </li>
            ))}
          </ol>
        ) : <p>جلسات این دوره هنوز منتشر نشده‌اند.</p>}
      </section>
      <p className="course-seo-note">این دوره در چارت مسترز با هدف دسترسی ساده‌تر فارسی‌زبان‌ها به آموزش‌های تخصصی بازارهای مالی ارائه شده است. <Link to="/videos">مشاهده همه دوره‌های آموزش ترید</Link></p>
    </main>
  )
}

export default CoursePage
