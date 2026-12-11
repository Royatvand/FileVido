import { useCallback, useEffect, useRef } from 'react'
import { userLearning } from '../lib/supabase'

const SAVE_THRESHOLD_SECONDS = 10
const SAVE_INTERVAL_MS = 15000
const MAX_SAMPLE_GAP_SECONDS = 20

// Player adapters send normalized time samples here, regardless of provider.
export default function useVideoLearningProgress({ videoId, onProgressUpdate }) {
  const callbackRef = useRef(onProgressUpdate)
  const isPlayingRef = useRef(false)
  const lastSampleRef = useRef(null)
  const currentTimeRef = useRef(0)
  const durationRef = useRef(0)
  const pendingWatchedSecondsRef = useRef(0)
  const lastPersistAtRef = useRef(Date.now())
  const inFlightRef = useRef(false)
  const queuedForceRef = useRef(false)

  useEffect(() => {
    callbackRef.current = onProgressUpdate
  }, [onProgressUpdate])

  const persist = useCallback(async (force = false) => {
    if (!videoId) return null

    if (inFlightRef.current) {
      queuedForceRef.current = queuedForceRef.current || force
      return null
    }

    const now = Date.now()
    const watchedDelta = Number(pendingWatchedSecondsRef.current.toFixed(2))
    if (!force && watchedDelta < SAVE_THRESHOLD_SECONDS && now - lastPersistAtRef.current < SAVE_INTERVAL_MS) {
      return null
    }

    pendingWatchedSecondsRef.current = 0
    lastPersistAtRef.current = now
    inFlightRef.current = true

    try {
      const row = await userLearning.recordWatchProgress(videoId, {
        currentTime: currentTimeRef.current,
        duration: durationRef.current,
        watchedDelta,
      })
      if (row) callbackRef.current?.(row)
      return row
    } catch (error) {
      pendingWatchedSecondsRef.current += watchedDelta
      console.warn('Saving learning progress failed:', error?.message || error)
      return null
    } finally {
      inFlightRef.current = false
      if (queuedForceRef.current) {
        queuedForceRef.current = false
        void persist(true)
      }
    }
  }, [videoId])

  const handlePlay = useCallback(() => {
    isPlayingRef.current = true
    lastSampleRef.current = null
  }, [])

  const handleTimeUpdate = useCallback((sample) => {
    const currentTime = Number(sample?.currentTime)
    const duration = Number(sample?.duration)
    if (!Number.isFinite(currentTime) || currentTime < 0) return

    currentTimeRef.current = currentTime
    if (Number.isFinite(duration) && duration > 0) durationRef.current = duration

    const now = typeof performance !== 'undefined' ? performance.now() : Date.now()
    const previous = lastSampleRef.current

    if (isPlayingRef.current && previous) {
      const elapsedSeconds = Math.max(0, (now - previous.at) / 1000)
      const mediaDelta = currentTime - previous.currentTime
      const plausibleMaximum = Math.min(MAX_SAMPLE_GAP_SECONDS, elapsedSeconds * 2.75 + 1)

      // Forward jumps and rewinds are treated as seeking, not as watched time.
      if (mediaDelta > 0 && mediaDelta <= plausibleMaximum) {
        pendingWatchedSecondsRef.current += mediaDelta
      }
    }

    isPlayingRef.current = true
    lastSampleRef.current = { currentTime, at: now }

    if (
      pendingWatchedSecondsRef.current >= SAVE_THRESHOLD_SECONDS
      || Date.now() - lastPersistAtRef.current >= SAVE_INTERVAL_MS
    ) {
      void persist()
    }
  }, [persist])

  const handlePause = useCallback((sample) => {
    const currentTime = Number(sample?.currentTime)
    const duration = Number(sample?.duration)
    if (Number.isFinite(currentTime) && currentTime >= 0) currentTimeRef.current = currentTime
    if (Number.isFinite(duration) && duration > 0) durationRef.current = duration
    isPlayingRef.current = false
    lastSampleRef.current = null
    void persist(true)
  }, [persist])

  const handleEnded = useCallback((sample) => {
    handlePause(sample)
  }, [handlePause])

  useEffect(() => {
    isPlayingRef.current = false
    lastSampleRef.current = null
    currentTimeRef.current = 0
    durationRef.current = 0
    pendingWatchedSecondsRef.current = 0
    lastPersistAtRef.current = Date.now()
    return () => {
      void persist(true)
    }
  }, [videoId, persist])

  useEffect(() => {
    const flush = () => { void persist(true) }
    const handleVisibility = () => {
      if (document.visibilityState === 'hidden') flush()
    }
    window.addEventListener('pagehide', flush)
    document.addEventListener('visibilitychange', handleVisibility)
    return () => {
      window.removeEventListener('pagehide', flush)
      document.removeEventListener('visibilitychange', handleVisibility)
    }
  }, [persist])

  return { handlePlay, handleTimeUpdate, handlePause, handleEnded }
}
