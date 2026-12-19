import { useCallback, useEffect, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { getVideoById, getPlaylistForVideo, videos } from '../data/videos'
import { supabase, userAuth, userLearning } from '../lib/supabase'
import NotFound from './NotFound'
import { setPageSeo, getCoursePath } from '../lib/seo'
import { stripIconTokens } from '../lib/iconTokens'
import RichText from '../components/RichText'
import SubtitleTip from '../components/SubtitleTip'
import ShareDialog from '../components/ShareDialog'
import VideoAdPlayer from '../components/VideoAdPlayer'
import useVideoLearningProgress from '../hooks/useVideoLearningProgress'
import { LuShare2, LuHeart, LuCircleCheck } from 'react-icons/lu'
import { formatFileSize } from '../lib/indicators'
import './VideoPage.css'

function VideoPage({ videoId }) {
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const demoVideo = getVideoById(videoId)
  const [databaseVideo, setDatabaseVideo] = useState(null)
  const [databasePlaylists, setDatabasePlaylists] = useState([])
  const [loading, setLoading] = useState(!demoVideo)
  const [isFavorite, setIsFavorite] = useState(false)
  const [isCompleted, setIsCompleted] = useState(false)
  const [learningProgress, setLearningProgress] = useState(null)
  const [learningProgressReady, setLearningProgressReady] = useState(false)
  const [actionLoading, setActionLoading] = useState(false)
  const [actionError, setActionError] = useState('')
  const [shareOpen, setShareOpen] = useState(false)

  useEffect(() => {
    let active = true
    Promise.resolve().then(() => {
      if (!active) return
      setDatabaseVideo(null)
      setDatabasePlaylists([])
      setLoading(!demoVideo)
      setIsFavorite(false)
      setIsCompleted(false)
      setLearningProgress(null)
      setLearningProgressReady(false)
      setActionError('')
    })
    async function loadVideo() {
      try {
        const rows = await supabase.select('videos', '&slug=eq.' + encodeURIComponent(videoId) + '&status=eq.published&limit=1')
        const row = rows && rows[0]
        if (!row || !active) return
        setDatabaseVideo(row)

        const memberships = await supabase.select(
          'playlist_videos',
          '&video_id=eq.' + row.id + '&order=position.asc',
          'playlist_id,position,playlists(id,title,description,status)',
        )
        const publishedMemberships = (memberships || []).filter((item) => item.playlists && item.playlists.status === 'published')
        const details = await Promise.all(publishedMemberships.map(async (membership) => {
          const entries = await supabase.select(
            'playlist_videos',
            '&playlist_id=eq.' + membership.playlist_id + '&order=position.asc',
            'position,videos(id,slug,title,duration,status)',
          )
          const lessons = (entries || [])
            .filter((item) => item.videos && item.videos.status === 'published')
            .map((item) => ({ ...item.videos, id: item.videos.slug }))
          // فایل‌های PDF اختیاری‌اند؛ اگر جدول وجود نداشت یا خطا داد، فقط نمایش داده نمی‌شوند
          const files = await supabase.select('playlist_files', '&playlist_id=eq.' + membership.playlist_id + '&order=position.asc,created_at.asc').catch(() => [])
          const filesWithUrls = await Promise.all((files || []).map(async (file) => ({
            ...file,
            downloadUrl: await supabase.createPlaylistFileSignedUrl(file.file_path, file.file_name).catch(() => ''),
          })))
          return { ...membership.playlists, videos: lessons, files: filesWithUrls.filter((file) => file.downloadUrl) }
        }))
        if (active) setDatabasePlaylists(details)
      } catch {
        // NotFound is shown if the published video cannot be loaded.
      } finally {
        if (active) setLoading(false)
      }
    }
    loadVideo()
    return () => { active = false }
  }, [videoId, demoVideo])

  const video = demoVideo || (databaseVideo ? {
    id: databaseVideo.slug,
    aparatId: databaseVideo.aparat_id,
    provider: databaseVideo.video_provider || 'aparat',
    apiVideoId: databaseVideo.api_video_id || '',
    learningVideoId: databaseVideo.id,
    title: databaseVideo.title,
    description: databaseVideo.description,
    cover: databaseVideo.cover_url || '/covers/cover-1.svg',
    category: '',
    duration: databaseVideo.duration,
    level: databaseVideo.level,
    instructor: databaseVideo.instructor,
    tags: databaseVideo.tags || [],
  } : null)

  useEffect(() => {
    if (!video?.id) return
    document.querySelector('[data-seo-fallback="true"]')?.remove()
  }, [video?.id])

  useEffect(() => {
    if (!databaseVideo?.id) return
    let active = true
    async function trackUserLearning() {
      try {
        const session = await userAuth.getValidSession()
        if (!session?.user) return
        await userLearning.addHistory(databaseVideo.id)
        const status = await userLearning.getVideoStatus(databaseVideo.id)
        if (active) {
          setIsFavorite(status.isFavorite)
          setLearningProgress(status.progress)
          setIsCompleted(Boolean(status.progress?.is_completed))
        }
      } catch {
        // نمایش ویدیو نباید به‌خاطر خطای ثبت سابقه متوقف شود.
      } finally {
        if (active) setLearningProgressReady(true)
      }
    }
    trackUserLearning()
    return () => { active = false }
  }, [databaseVideo?.id])

  const handleLearningProgress = useCallback((progress) => {
    setLearningProgress(progress)
    setIsCompleted(Boolean(progress?.is_completed))
  }, [])

  const {
    handlePlay: handlePlaybackPlay,
    handleTimeUpdate: handlePlaybackTimeUpdate,
    handlePause: handlePlaybackPause,
    handleEnded: handlePlaybackEnded,
  } = useVideoLearningProgress({
    videoId: databaseVideo?.id || null,
    onProgressUpdate: handleLearningProgress,
  })

  async function handleFavorite() {
    const session = await userAuth.getValidSession()
    if (!session?.user) {
      navigate('/login?next=' + encodeURIComponent(pathname))
      return
    }
    setActionLoading(true)
    setActionError('')
    try {
      const nextValue = !isFavorite
      await userLearning.setFavorite(databaseVideo.id, nextValue)
      setIsFavorite(nextValue)
    } catch (error) {
      setActionError(error.message || 'ذخیره علاقه‌مندی انجام نشد.')
    } finally {
      setActionLoading(false)
    }
  }

  async function handleCompletion() {
    const session = await userAuth.getValidSession()
    if (!session?.user) {
      navigate('/login?next=' + encodeURIComponent(pathname))
      return
    }
    setActionLoading(true)
    setActionError('')
    try {
      const nextValue = !isCompleted
      await userLearning.setCompleted(databaseVideo.id, nextValue)
      setIsCompleted(nextValue)
    } catch (error) {
      setActionError(error.message || 'ثبت پیشرفت انجام نشد.')
    } finally {
      setActionLoading(false)
    }
  }

  useEffect(() => {
    if (!video?.id) return
    const description = stripIconTokens(video.description || 'ویدیوی آموزشی بازارهای مالی با ترجمه فارسی در چارت مسترز.')
      .replace(/\\s+/g, ' ')
      .slice(0, 160)
    setPageSeo({
      title: `${video.title} | چارت مسترز`,
      description,
      path: `/video/${encodeURIComponent(video.id)}`,
      image: video.cover,
    })
  }, [video?.id, video?.title, video?.description, video?.cover])

  if (loading) return <main className="page-content video-page"><div className="user-dashboard-loading" role="status" aria-label="در حال بارگذاری ویدیو"><span className="user-dashboard-spinner" aria-hidden="true" /></div></main>
  if (!video) return <NotFound />

  const demoPlaylist = demoVideo ? getPlaylistForVideo(video.id) : null
  const playlist = demoPlaylist || databasePlaylists[0] || null
  const playlistVideos = demoPlaylist
    ? demoPlaylist.videoIds.map((id) => getVideoById(id)).filter(Boolean)
    : (playlist && playlist.videos) || []
  const currentIndex = playlistVideos.findIndex((item) => item.id === video.id)
  const previousVideo = currentIndex > 0 ? playlistVideos[currentIndex - 1] : null
  const nextVideo = currentIndex >= 0 && currentIndex < playlistVideos.length - 1 ? playlistVideos[currentIndex + 1] : null
  const related = demoVideo ? videos.filter((item) => item.id !== video.id && !demoPlaylist?.videoIds.includes(item.id)).slice(0, 3) : []

  return (
    <main className="page-content video-page">
      <Link className="back-link" to="/#videos">→ بازگشت به ویدیوها</Link>
      <div className={'watch-layout ' + (playlist ? 'has-playlist' : '')}>
        <div className="watch-main">
          {playlist && <SubtitleTip />}
          <VideoAdPlayer
            key={video.id}
            video={video}
            learningProgress={learningProgress}
            progressReady={learningProgressReady}
            onPlaybackPlay={handlePlaybackPlay}
            onPlaybackTimeUpdate={handlePlaybackTimeUpdate}
            onPlaybackPause={handlePlaybackPause}
            onPlaybackEnded={handlePlaybackEnded}
          />
          <section className="video-info">
            <div className="video-title-row">
              {video.category && <span className="video-category">{video.category}</span>}
              {demoPlaylist && <span className="watch-playlist-label">پلی‌لیست: {demoPlaylist.title}</span>}
              {!demoVideo && databasePlaylists.map((item) => <Link className="watch-playlist-label" key={item.id} to={getCoursePath(item.id, item.title)}>پلی‌لیست: {item.title}</Link>)}
            </div>
            <h1>{video.title}</h1>
            <div className="video-meta">{video.instructor && <span>مدرس: {video.instructor}</span>}{video.level && <span>سطح: {video.level}</span>}{video.duration && <span>مدت: {video.duration}</span>}</div>
            <div className="video-actions" role="toolbar" aria-label="عملیات ویدیو">
              <button type="button" className="video-action video-action--share" onClick={() => setShareOpen(true)} aria-haspopup="dialog">
                <LuShare2 aria-hidden="true" />
                <span>اشتراک‌گذاری</span>
              </button>
              {databaseVideo && (
                <>
                  <button type="button" className={'video-action' + (isFavorite ? ' is-active' : '')} onClick={handleFavorite} disabled={actionLoading} aria-pressed={isFavorite}>
                    <LuHeart aria-hidden="true" className={isFavorite ? 'is-filled' : ''} />
                    <span>{isFavorite ? 'در علاقه‌مندی‌ها' : 'علاقه‌مندی'}</span>
                  </button>
                  <button type="button" className={'video-action' + (isCompleted ? ' is-active' : '')} onClick={handleCompletion} disabled={actionLoading} aria-pressed={isCompleted}>
                    <LuCircleCheck aria-hidden="true" className={isCompleted ? 'is-filled-check' : ''} />
                    <span>{isCompleted ? 'خوانده‌شده' : 'علامت‌گذاری خوانده‌شده'}</span>
                  </button>
                </>
              )}
              {actionError && <span className="video-user-action-error" role="alert">{actionError}</span>}
            </div>
            {learningProgress?.duration_seconds > 0 && (
              <div className="video-learning-progress" aria-label="پیشرفت تماشای این جلسه">
                <div><span>پیشرفت تماشای جلسه</span><strong>{Math.min(100, Math.round((Number(learningProgress.watched_seconds || 0) / Number(learningProgress.duration_seconds)) * 100)).toLocaleString('fa-IR')}٪</strong></div>
                <div className="video-learning-progress-track"><span style={{ width: Math.min(100, (Number(learningProgress.watched_seconds || 0) / Number(learningProgress.duration_seconds)) * 100) + '%' }} /></div>
                <small>با تماشای ۹۰٪ محتوای ویدیو، جلسه به‌صورت خودکار تکمیل می‌شود.</small>
              </div>
            )}
            <div className="video-description"><h2>درباره این ویدیو</h2><RichText text={video.description} /></div>
            {video.tags.length > 0 && <div className="video-tags" aria-label="برچسب‌های ویدیو">{video.tags.map((tag) => <span key={tag}>#{tag}</span>)}</div>}
          </section>
          {playlist && <nav className="lesson-navigation" aria-label="ناوبری جلسات پلی‌لیست">
            {previousVideo ? <Link className="lesson-nav-card" to={'/video/' + previousVideo.id}><span>← جلسه قبلی</span><strong>{previousVideo.playlistLabel || previousVideo.title}</strong></Link> : <div className="lesson-nav-placeholder" />}
            {nextVideo ? <Link className="lesson-nav-card next-lesson" to={'/video/' + nextVideo.id}><span>جلسه بعدی →</span><strong>{nextVideo.playlistLabel || nextVideo.title}</strong></Link> : <div className="lesson-nav-placeholder" />}
          </nav>}
        </div>
        {playlist && <aside className="playlist-panel">
          <div className="playlist-panel-heading">
            <span className="playlist-eyebrow">مسیر یادگیری</span><h2>{demoPlaylist ? playlist.title : <Link className="playlist-course-link" to={getCoursePath(playlist.id, playlist.title)}>{playlist.title}</Link>}</h2><p>{playlist.description}</p>
            <div className="playlist-progress"><span>{playlistVideos.length} جلسه</span><span>جلسه {currentIndex + 1} از {playlistVideos.length}</span></div>
            <div className="playlist-progress-track"><span style={{ width: (((currentIndex + 1) / playlistVideos.length) * 100) + '%' }} /></div>
          </div>
          <div className="playlist-lessons">{playlistVideos.map((item, index) => {
            const isActive = item.id === video.id
            return <Link key={item.id} to={'/video/' + item.id} className={'playlist-lesson ' + (isActive ? 'active' : '')} aria-current={isActive ? 'page' : undefined}><span className="playlist-lesson-number">{isActive ? '▶' : String(index + 1).padStart(2, '0')}</span><span className="playlist-lesson-copy"><strong>{item.playlistLabel || item.title}</strong><small>{item.duration || 'ویدیوی آموزشی'}</small></span>{isActive && <span className="playlist-now">در حال پخش</span>}</Link>
          })}</div>
          {playlist.files?.length > 0 && (
            <div className="playlist-files">
              <h3>جزوه‌ها و فایل‌های دوره</h3>
              {playlist.files.map((file) => (
                <a key={file.id} className="playlist-file" href={file.downloadUrl} download={file.file_name || true}>
                  <span className="playlist-file-icon" aria-hidden="true">PDF</span>
                  <span className="playlist-file-copy"><strong>{file.title}</strong>{file.file_size > 0 && <small>{formatFileSize(file.file_size)}</small>}</span>
                  <span aria-hidden="true">↓</span>
                </a>
              ))}
            </div>
          )}
        </aside>}
      </div>
      <ShareDialog open={shareOpen} onClose={() => setShareOpen(false)} title={video.title} path={`/video/${encodeURIComponent(video.id)}`} />
      {related.length > 0 && <section className="related-videos"><div className="related-heading"><span className="section-kicker">ادامه یادگیری</span><h2>ویدیوهای مرتبط</h2></div><div className="related-list">{related.map((item) => <Link key={item.id} className="related-item" to={'/video/' + item.id}><img src={item.cover} alt="" loading="lazy" /><span>{item.title}</span>{item.category && <small>{item.category}</small>}</Link>)}</div></section>}
    </main>
  )
}

export default VideoPage
