import { useEffect, useRef, useState } from 'react'
import { LuExternalLink, LuMegaphone, LuSkipForward, LuVolume2 } from 'react-icons/lu'
import { supabase } from '../lib/supabase'
import { getAparatEmbedUrl } from '../data/videos'
import './VideoAdPlayer.css'

let apiVideoSdkPromise = null

function loadApiVideoPlayerSdk() {
  if (typeof window === 'undefined') return Promise.reject(new Error('Player SDK is only available in a browser.'))
  if (typeof window.PlayerSdk === 'function') return Promise.resolve(window.PlayerSdk)
  if (apiVideoSdkPromise) return apiVideoSdkPromise

  apiVideoSdkPromise = new Promise((resolve, reject) => {
    const script = document.createElement('script')
    script.src = 'https://unpkg.com/@api.video/player-sdk'
    script.async = true
    script.onload = () => {
      if (typeof window.PlayerSdk === 'function') resolve(window.PlayerSdk)
      else reject(new Error('api.video Player SDK did not initialize.'))
    }
    script.onerror = () => reject(new Error('api.video Player SDK could not be loaded.'))
    document.head.appendChild(script)
  })

  return apiVideoSdkPromise
}

function isAparatOrigin(origin) {
  try {
    const hostname = new URL(origin).hostname.toLowerCase()
    return hostname === 'aparat.com' || hostname.endsWith('.aparat.com')
  } catch {
    return false
  }
}

// Aparat does not currently publish a documented parent-window player event contract.
// Accept only common time/playback message shapes from the exact Aparat iframe.
function parseAparatPlayerMessage(raw) {
  let payload = raw
  if (typeof payload === 'string') {
    try { payload = JSON.parse(payload) } catch { return null }
  }
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) return null

  const value = payload.value && typeof payload.value === 'object' ? payload.value : {}
  const data = payload.data && typeof payload.data === 'object' ? payload.data : {}
  const answer = payload.answer && typeof payload.answer === 'object' ? payload.answer : {}
  const eventName = String(
    payload.event || payload.type || payload.eventName || payload.action || payload.method || payload.state || '',
  ).toLowerCase().replace(/[^a-z]/g, '')

  const timeCandidates = [
    payload.currentTime, payload.current_time, payload.time, payload.seconds,
    value.currentTime, value.current_time, value.time, value.seconds,
    data.currentTime, data.current_time, data.time, data.seconds,
    answer.currentTime, answer.current_time, answer.time, answer.seconds,
    typeof payload.answer === 'number' ? payload.answer : null,
    typeof payload.value === 'number' ? payload.value : null,
  ]
  const durationCandidates = [
    payload.duration, payload.videoDuration,
    value.duration, data.duration, answer.duration,
  ]
  const currentTime = timeCandidates.map(Number).find((item) => Number.isFinite(item) && item >= 0)
  const duration = durationCandidates.map(Number).find((item) => Number.isFinite(item) && item > 0)

  if (!eventName && currentTime === undefined) return null
  return { eventName, currentTime, duration }
}

function formatTime(seconds) {
  if (!Number.isFinite(seconds) || seconds < 0) return '00:00'
  const minutes = Math.floor(seconds / 60)
  const remainder = Math.floor(seconds % 60)
  return String(minutes).padStart(2, '0') + ':' + String(remainder).padStart(2, '0')
}

function VideoAdPlayer({
  video,
  learningProgress,
  progressReady = true,
  onPlaybackPlay,
  onPlaybackTimeUpdate,
  onPlaybackPause,
  onPlaybackEnded,
}) {
  const [phase, setPhase] = useState('loading')
  const [campaign, setCampaign] = useState(null)
  const [currentTime, setCurrentTime] = useState(0)
  const [duration, setDuration] = useState(0)
  const [canSkip, setCanSkip] = useState(false)
  const impressionRecorded = useRef(false)
  const iframeRef = useRef(null)
  const resumePositionRef = useRef(learningProgress?.last_position_seconds || 0)
  const progressCompletedRef = useRef(Boolean(learningProgress?.is_completed))
  const [visitorId] = useState(() => crypto.randomUUID())

  useEffect(() => {
    resumePositionRef.current = learningProgress?.last_position_seconds || 0
    progressCompletedRef.current = Boolean(learningProgress?.is_completed)
  }, [learningProgress?.last_position_seconds, learningProgress?.is_completed])

  useEffect(() => {
    let active = true
    impressionRecorded.current = false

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

  // Attach api.video's official SDK to the existing iframe; it reports play,
  // pause, ended and timeupdate events without replacing the current embed.
  useEffect(() => {
    if (
      phase !== 'content'
      || video?.provider !== 'api_video'
      || !video?.apiVideoId
      || !video?.learningVideoId
      || !progressReady
      || !iframeRef.current
    ) return undefined

    let active = true
    let player = null
    let playerDuration = 0

    async function attachPlayer() {
      try {
        const PlayerSdk = await loadApiVideoPlayerSdk()
        if (!active || !iframeRef.current) return

        player = new PlayerSdk(iframeRef.current)
        player.addEventListener('ready', async () => {
          if (!active || !player) return
          try {
            playerDuration = Number(await player.getDuration()) || 0
            const current = Number(await player.getCurrentTime()) || 0
            const resumeAt = Number(resumePositionRef.current) || 0
            if (
              !progressCompletedRef.current
              && resumeAt > 5
              && resumeAt < playerDuration - 10
              && current < 3
            ) {
              await player.setCurrentTime(resumeAt)
            }
          } catch (error) {
            console.warn('Restoring api.video playback position failed:', error?.message || error)
          }
        })
        player.addEventListener('play', () => onPlaybackPlay?.())
        player.addEventListener('timeupdate', (event) => {
          const time = Number(event?.currentTime)
          if (Number.isFinite(time)) onPlaybackTimeUpdate?.({ currentTime: time, duration: playerDuration })
        })
        player.addEventListener('pause', async () => {
          if (!player) return
          const time = Number(await player.getCurrentTime().catch(() => currentTime)) || 0
          onPlaybackPause?.({ currentTime: time, duration: playerDuration })
        })
        player.addEventListener('ended', async () => {
          if (!player) return
          const time = Number(await player.getCurrentTime().catch(() => playerDuration)) || playerDuration
          onPlaybackEnded?.({ currentTime: time, duration: playerDuration })
        })
      } catch (error) {
        // The iframe remains playable when the optional tracking SDK is unavailable.
        console.warn('api.video progress tracking is unavailable:', error?.message || error)
      }
    }

    void attachPlayer()
    return () => {
      active = false
      try { player?.destroy() } catch { /* the iframe is removed by React */ }
    }
  }, [
    phase,
    video?.provider,
    video?.apiVideoId,
    video?.learningVideoId,
    progressReady,
    onPlaybackPlay,
    onPlaybackTimeUpdate,
    onPlaybackPause,
    onPlaybackEnded,
  ])

  // Aparat's embed is kept as-is. If its iframe emits playback postMessages,
  // normalize them into the same tracker callbacks used by api.video.
  useEffect(() => {
    if (
      phase !== 'content'
      || video?.provider === 'api_video'
      || !video?.learningVideoId
      || !progressReady
      || !iframeRef.current
    ) return undefined

    const iframe = iframeRef.current
    function handlePlayerMessage(event) {
      if (event.source !== iframe.contentWindow || !isAparatOrigin(event.origin)) return
      const message = parseAparatPlayerMessage(event.data)
      if (!message) return

      const name = message.eventName
      const sample = {
        currentTime: message.currentTime,
        duration: message.duration,
      }

      if (name.includes('ended') || name.includes('finish') || name.includes('complete')) {
        onPlaybackEnded?.(sample)
        return
      }
      if (name.includes('pause')) {
        onPlaybackPause?.(sample)
        return
      }
      if (name.includes('play') || name.includes('start') || name.includes('playing')) {
        onPlaybackPlay?.()
      }
      if (message.currentTime !== undefined) {
        onPlaybackTimeUpdate?.(sample)
      }
    }

    window.addEventListener('message', handlePlayerMessage)
    return () => window.removeEventListener('message', handlePlayerMessage)
  }, [
    phase,
    video?.provider,
    video?.learningVideoId,
    progressReady,
    onPlaybackPlay,
    onPlaybackTimeUpdate,
    onPlaybackPause,
    onPlaybackEnded,
  ])

  function recordMetric(eventType) {
    if (!campaign?.id) return
    supabase.recordAdCampaignEvent(campaign.id, eventType, visitorId).catch(() => {})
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

  function handleAdTimeUpdate(event) {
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
          ref={iframeRef}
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
  const adProgress = duration > 0 ? Math.min(100, (currentTime / duration) * 100) : 0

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
        onTimeUpdate={handleAdTimeUpdate}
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
        <span style={{ width: adProgress + '%' }} />
      </div>
      <div className="video-ad-timer">
        {duration > 0 ? 'زمان باقی‌مانده: ' + formatTime(remaining) : 'در حال پخش تبلیغ'}
        <span><LuVolume2 aria-hidden="true" /> برای شنیدن صدا، صدای پلیر را روشن کن.</span>
      </div>
    </div>
  )
}

export default VideoAdPlayer
