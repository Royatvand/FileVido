import { useEffect, useRef, useState } from 'react'
import { LuExternalLink, LuMegaphone, LuSkipForward, LuVolume2 } from 'react-icons/lu'
import { supabase } from '../lib/supabase'
import { getAparatEmbedUrl } from '../data/videos'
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
  const [currentTime, setCurrentTime] = useState(0)
  const [duration, setDuration] = useState(0)
  const [canSkip, setCanSkip] = useState(false)
  const impressionRecorded = useRef(false)
  const visitorId = useRef('')

  if (!visitorId.current) visitorId.current = crypto.randomUUID()

  useEffect(() => {
    let active = true
    impressionRecorded.current = false
    setPhase('loading')
    setCampaign(null)
    setCurrentTime(0)
    setDuration(0)
    setCanSkip(false)

    supabase.getActiveAdCampaign()
      .then((activeCampaign) => {
        if (!active) return
        if (!activeCampaign?.video_url) {
          setPhase('content')
          return
        }
        setCampaign({
          ...activeCampaign,
          campaignName: activeCampaign.campaign_name,
          advertiserName: activeCampaign.advertiser_name,
          destinationUrl: activeCampaign.destination_url,
          skipAfter: activeCampaign.skip_after,
        })
        setPhase('ad')
      })
      .catch(() => {
        if (active) setPhase('content')
      })

    return () => { active = false }
  }, [video?.id])

  function recordMetric(eventType) {
    if (!campaign?.id) return
    supabase.recordAdCampaignEvent(campaign.id, eventType, visitorId.current).catch(() => {})
  }

  function recordImpression() {
    if (impressionRecorded.current) return
    impressionRecorded.current = true
    recordMetric('impression')
  }

  function showMainVideo(eventType) {
    if (eventType) recordMetric(eventType)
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

  if (phase === 'content' || !campaign || !campaign.video_url) {
    return (
      <div className="player-frame">
        <iframe
          src={video.provider === 'api_video' && video.apiVideoId
            ? 'https://embed.api.video/vod/' + encodeURIComponent(video.apiVideoId)
            : getAparatEmbedUrl(video.aparatId)}
          title={video.title}
          allow="accelerometer; gyroscope; autoplay; encrypted-media; picture-in-picture; fullscreen"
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
        src={campaign.video_url}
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
          <span>این تبلیغ پیش از شروع ویدیوی آموزشی برای همه کاربران نمایش داده می‌شود.</span>
        </div>
        <div className="video-ad-actions">
          <a
            href={campaign.destinationUrl}
            target="_blank"
            rel="noreferrer"
            onClick={() => recordMetric('click')}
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
