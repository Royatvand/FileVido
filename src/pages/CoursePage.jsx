import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { setPageSeo, getCoursePath } from '../lib/seo'
import './CoursePage.css'

function CoursePage({ courseId }) {
  const [course, setCourse] = useState(null)
  const [lessons, setLessons] = useState([])
  const [loading, setLoading] = useState(true)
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
    if (!course) return
    const description = String(course.description || `دوره ${course.title} با آموزش‌های ویدیویی و ترجمه فارسی در چارت مسترز.`)
      .replace(/\s+/g, ' ')
      .slice(0, 160)
    const path = getCoursePath(course.id, course.title)
    setPageSeo({
      title: `${course.title} | آموزش ترید با زیرنویس فارسی - چارت مسترز`,
      description,
      path,
      image: course.cover_url || undefined,
    })

    const schema = {
      '@context': 'https://schema.org',
      '@type': 'Course',
      name: course.title,
      description,
      url: new URL(path, 'https://www.chartmasters.top').toString(),
      inLanguage: 'fa',
      provider: {
        '@type': 'Organization',
        name: 'ChartMasters',
        url: 'https://www.chartmasters.top',
      },
      ...(course.cover_url ? { image: new URL(course.cover_url, 'https://www.chartmasters.top').toString() } : {}),
    }
    const script = document.createElement('script')
    script.type = 'application/ld+json'
    script.dataset.courseSchema = 'true'
    script.textContent = JSON.stringify(schema)
    document.head.querySelectorAll('script[data-course-schema="true"]').forEach((item) => item.remove())
    document.head.appendChild(script)
    return () => script.remove()
  }, [course])

  if (loading) return <main className="page-content course-seo-page"><div className="user-dashboard-loading" role="status" aria-label="در حال بارگذاری دوره"><span className="user-dashboard-spinner" aria-hidden="true" /></div></main>
  if (!course) return <main className="page-content course-seo-page"><h1>دوره پیدا نشد</h1><Link to="/videos">بازگشت به آرشیو آموزش‌ها</Link></main>

  return (
    <main className="page-content course-seo-page">
      <nav className="course-breadcrumb" aria-label="مسیر صفحه">
        <Link to="/">خانه</Link><span>/</span><Link to="/videos">دوره‌های آموزشی</Link><span>/</span><span>{course.title}</span>
      </nav>
      <header className="course-seo-header">
        {course.cover_url && <img className="course-seo-cover" src={course.cover_url} alt={`تصویر دوره ${course.title}`} />}
        <div>
          <span className="course-seo-kicker">دوره آموزشی چارت مسترز</span>
          <h1 dir="auto">{course.title}</h1>
          <div className="course-seo-stats"><span>{lessons.length.toLocaleString('fa-IR')} جلسه آموزشی</span><span>ترجمه و محتوای فارسی</span></div>
          {lessons[0] && <Link className="primary-button course-start" to={`/video/${encodeURIComponent(lessons[0].slug)}`}>شروع یادگیری <span>←</span></Link>}
        </div>
      </header>
      {course.description && (
        <section className="course-about" aria-label="درباره دوره">
          <p className={expanded ? 'is-open' : ''} dir="auto">{course.description}</p>
          {course.description.length > 220 && (
            <button type="button" className="course-about-toggle" onClick={() => setExpanded((value) => !value)} aria-expanded={expanded}>
              {expanded ? 'نمایش کمتر' : 'ادامه توضیحات'}
            </button>
          )}
        </section>
      )}
      <section className="course-seo-lessons" aria-labelledby="course-lessons-title">
        <h2 id="course-lessons-title">جلسات دوره</h2>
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
      <p className="course-seo-note">این دوره در چارت مسترز با هدف دسترسی ساده‌تر فارسی‌زبان‌ها به آموزش‌های تخصصی بازارهای مالی ارائه شده است.</p>
    </main>
  )
}

export default CoursePage
