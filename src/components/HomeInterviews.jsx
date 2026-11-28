import { useEffect, useState } from 'react'
import VideoCard from './VideoCard'
import { supabase } from '../lib/supabase'

// بخش «مصاحبه با تریدرها» در صفحه اصلی؛ اگر مصاحبه‌ای نباشد یا ستون kind هنوز ساخته نشده باشد چیزی نمایش نمی‌دهد
function HomeInterviews() {
  const [items, setItems] = useState([])

  useEffect(() => {
    let active = true
    supabase.select('videos', '&kind=eq.interview&status=eq.published&order=created_at.desc&limit=12')
      .then((rows) => {
        if (!active) return
        setItems((rows || []).map((video) => ({
          id: video.slug,
          title: video.title,
          description: video.description,
          cover: video.cover_url || '/covers/cover-1.svg',
          duration: video.duration,
          category: video.instructor ? `تریدر: ${video.instructor}` : 'مصاحبه',
        })))
      })
      .catch(() => { if (active) setItems([]) })
    return () => { active = false }
  }, [])

  if (items.length === 0) return null

  return (
    <section className="videos-section interviews-section" id="interviews" aria-labelledby="interviews-title">
      <div className="videos-heading">
        <span className="section-kicker">گفت‌وگو با حرفه‌ای‌ها</span>
        <h2 id="interviews-title">مصاحبه با تریدرها</h2>
        <p>تجربه، استراتژی و مسیر معامله‌گران موفق، با زیرنویس فارسی.</p>
      </div>
      <div className="videos-block">
        <div className="videos-grid home-single-videos-grid">
          {items.map((video) => <VideoCard key={video.id} video={video} />)}
        </div>
      </div>
    </section>
  )
}

export default HomeInterviews
