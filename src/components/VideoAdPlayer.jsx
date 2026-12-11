import { useEffect, useRef, useState } from 'react'
import { LuExternalLink, LuMegaphone, LuSkipForward, LuVolume2 } from 'react-icons/lu'
import { getAparatEmbedUrl } from '../data/videos'
import { getActivePreviewAdCampaign, recordPreviewAdMetric } from '../lib/adsPreviewStore'
import './VideoAdPlayer.css'

function formatTime(seconds) {
  if (!Number.isFinite(seconds) || seconds < 0) return '00:00'
  const minutes = Math.floor(seconds / 60)
  const remainder = Math.floor(seconds % 60)
  return String(minutes).padStart(2, '0') + ':' + String(remainder).padStart(2, '0')
}

function VideoAdPlayer({ video }) {
  const [phase, setPhase] = useState('loading')
  const [campaign, setCampaign] = useState(null)
  const [mediaUrl, setMediaUrl] = useState('')
  const [currentTime, setCurrentTime] = useState(0)
  const [duration, setDuration] = useState(0)
  const [canSkip, setCanSkip] = useState(false)
  const videoRef = useRef(null)
  const impressionRecorded = useRef(false)

  useEffect(() => {
    let active = true
    let objectUrl = ''
    let timer = 0
    impressionRecorded.current = false
    // ریست حالت پلیر برای ویدیوی جدید (بدون setState هم‌زمان داخل effect)
    Promise.resolve().then(() => {
      if (!active) return
      setPhase('loading')
      setCampaign(null)
      setMediaUrl('')
      setCurrentTime(0)
      setDuration(0)
      setCanSkip(false)
    })

    // اگر ذخیره‌ساز مرورگر (IndexedDB) جواب ندهد یا بسته باشد، ویدیوی اصلی نباید برای همیشه پشت «در حال آماده‌سازی» بماند.
    timer = window.setTimeout(() => {
      if (active) setPhase((current) => (current === 'loading' ? 'content' : current))
    }, 2000)

    getActivePreviewAdCampaign()
      .then((activeCampaign) => {
        if (!active) return
        window.clearTimeout(timer)
        if (!activeCampaign?.videoBlob) {
          setPhase('content')
          return
        }
        objectUrl = URL.createObjectURL(activeCampaign.videoBlob)
        setCampaign(activeCampaign)
        setMediaUrl(objectUrl)
        setPhase('ad')
      })
      .catch(() => {
        window.clearTimeout(timer)
        if (active) setPhase('content')
      })

    return () => {
      active = false
      window.clearTimeout(timer)
      if (objectUrl) URL.revokeObjectURL(objectUrl)
    }
  }, [video?.id])

  function recordImpression() {
    if (!campaign?.id || impressionRecorded.current) return
    impressionRecorded.current = true
    recordPreviewAdMetric(campaign.id, 'impressions').catch(() => {})
  }

  function showMainVideo(metric) {
    if (metric && campaign?.id) recordPreviewAdMetric(campaign.id, metric).catch(() => {})
    setPhase('content')
  }

  function handleTimeUpdate(event) {
    const nextTime = Number(event.currentTarget.currentTime || 0)
    setCurrentTime(nextTime)
    const threshold = campaign?.skipAfter === 'never' ? Number.POSITIVE_INFINITY : Number(campaign?.skipAfter || 5)
    setCanSkip(nextTime >= threshold)
  }

  function handleLoadedMetadata(event) {
    const nextDuration = Number(event.currentTarget.duration || 0)
    setDuration(Number.isFinite(nextDuration) ? nextDuration : 0)
  }

  function handleAdError() {
    setPhase('content')
  }

  if (phase === 'loading') {
    return (
      <div className="player-frame video-ad-loading" role="status" aria-label="بررسی تبلیغ">
        <span className="video-ad-spinner" aria-hidden="true" />
        <span>در حال آماده‌سازی پخش ویدیو...</span>
      </div>
    )
  }

  if (phase === 'content' || !campaign || !mediaUrl) {
    return (
      <div className="player-frame">
        <iframe
          src={getAparatEmbedUrl(video.aparatId)}
          title={video.title}
          allowFullScreen
          loading="lazy"
          referrerPolicy="strict-origin-when-cross-origin"
        />
      </div>
    )
  }

  const remaining = duration > 0 ? Math.max(0, duration - currentTime) : 0
  const progress = duration > 0 ? Math.min(100, (currentTime / duration) * 100) : 0

  return (
    <div className="player-frame video-ad-frame" dir="rtl">
      <video
        ref={videoRef}
        src={mediaUrl}
        autoPlay
        muted
        playsInline
        controls
        preload="auto"
        onPlay={recordImpression}
        onTimeUpdate={handleTimeUpdate}
        onLoadedMetadata={handleLoadedMetadata}
        onEnded={() => showMainVideo('completed')}
        onError={handleAdError}
        aria-label={'تبلیغ ' + campaign.advertiserName}
      />

      <div className="video-ad-topline">
        <span className="video-ad-label"><LuMegaphone aria-hidden="true" /> تبلیغ</span>
        <span>حامی: {campaign.advertiserName}</span>
      </div>

      <div className="video-ad-bottomline">
        <div className="video-ad-copy">
          <strong>{campaign.campaignName}</strong>
          <span>پیش از شروع ویدیوی آموزشی</span>
        </div>
        <div className="video-ad-actions">
          <a
            href={campaign.destinationUrl}
            target="_blank"
            rel="noreferrer"
            onClick={() => recordPreviewAdMetric(campaign.id, 'clicks').catch(() => {})}
          >
            مشاهده پیشنهاد <LuExternalLink aria-hidden="true" />
          </a>
          {campaign.skipAfter !== 'never' && (
            <button type="button" disabled={!canSkip} onClick={() => showMainVideo('skipped')}>
              <LuSkipForward aria-hidden="true" />
              {canSkip ? 'رد کردن تبلیغ' : 'رد کردن پس از ' + campaign.skipAfter + ' ثانیه'}
            </button>
          )}
        </div>
      </div>

      <div className="video-ad-progress" aria-hidden="true">
        <span style={{ width: progress + '%' }} />
      </div>
      <div className="video-ad-timer">
        {duration > 0 ? 'زمان باقی‌مانده: ' + formatTime(remaining) : 'در حال پخش تبلیغ'}
        <span><LuVolume2 aria-hidden="true" /> برای شنیدن صدا، صدای پلیر را روشن کن.</span>
      </div>
    </div>
  )
}


export default VideoAdPlayer
