import { useCallback, useEffect, useRef, useState, type RefObject } from 'react'
import { useTelemetryStore } from '@renderer/data/telemetry'
import type { VideoStreamStats } from '@renderer/data/telemetryTypes'
import type { StatsSample, VideoFeedData } from './types'

/** How much history the stats panel keeps and shows, seconds. */
export const historySeconds = 60

/** The stream path a WHEP URL plays, e.g. `rover/front`, or undefined if unparsable. */
function streamPathFor(whepUrl: string): string | undefined {
  try {
    return new URL(whepUrl).pathname.replace(/^\/|\/whep$/g, '')
  } catch {
    return undefined
  }
}

/**
 * Tracks the longest gap between frames shown by `video`, using the browser's per-frame
 * callback. `take()` returns the longest gap since the last call, counting a frame that's
 * still overdue, and starts a new interval.
 */
function useFrameGaps(videoRef: RefObject<HTMLVideoElement | null>): () => number | null {
  const state = useRef({ lastFrameAt: 0, maxGap: 0 })

  useEffect(() => {
    const video = videoRef.current
    if (!video) return
    let handle = 0
    const onFrame = (now: DOMHighResTimeStamp): void => {
      const s = state.current
      if (s.lastFrameAt) s.maxGap = Math.max(s.maxGap, now - s.lastFrameAt)
      s.lastFrameAt = now
      handle = video.requestVideoFrameCallback(onFrame)
    }
    handle = video.requestVideoFrameCallback(onFrame)
    return () => video.cancelVideoFrameCallback(handle)
  }, [videoRef])

  return useCallback(() => {
    const s = state.current
    if (!s.lastFrameAt) return null
    const gap = Math.max(s.maxGap, performance.now() - s.lastFrameAt)
    s.maxGap = 0
    return gap
  }, [])
}

/**
 * One sample per second of the widget's stats, the last `historySeconds` of them. A new
 * `resetKey` (e.g. after a reload) starts the history over.
 */
export function useStatsHistory(
  data: VideoFeedData | undefined,
  videoRef: RefObject<HTMLVideoElement | null>,
  resetKey: number
): StatsSample[] {
  const [history, setHistory] = useState({ key: resetKey, samples: [] as StatsSample[] })
  const dataRef = useRef(data)
  const keyRef = useRef(resetKey)
  const takeGap = useFrameGaps(videoRef)

  useEffect(() => {
    dataRef.current = data
    keyRef.current = resetKey
  })

  useEffect(() => {
    let lastRadio: VideoStreamStats | undefined
    let lastRadioPath: string | undefined

    const tick = (): void => {
      const current = dataRef.current
      const playing = current?.state === 'playing'
      const stats = playing ? current.stats : undefined
      const gap = takeGap()
      const path = current ? streamPathFor(current.whepUrl) : undefined
      const radio = path ? useTelemetryStore.getState().videoStats[path] : undefined
      const sameSource = path === lastRadioPath && lastRadio && radio
      const sample: StatsSample = {
        t: Date.now() / 1000,
        fps: stats?.fps ?? null,
        bitrateKbps: stats?.bitrateKbps ?? null,
        // Hidden windows don't draw frames, so their gaps would look like freezes.
        maxFrameGapMs: playing && !document.hidden ? gap : null,
        jitterBufferMs: stats?.jitterBufferMs ?? null,
        framesDropped: stats?.framesDropped ?? null,
        radioPacketsLost: sameSource ? radio.rtpPacketsLost - lastRadio!.rtpPacketsLost : null,
        radioFramesInError:
          sameSource && radio.inboundFramesInError !== undefined
            ? radio.inboundFramesInError - (lastRadio!.inboundFramesInError ?? 0)
            : null
      }
      lastRadio = radio
      lastRadioPath = path
      const key = keyRef.current
      setHistory((prev) => ({
        key,
        samples: prev.key === key ? [...prev.samples.slice(1 - historySeconds), sample] : [sample]
      }))
    }

    const timer = setInterval(tick, 1000)
    return () => clearInterval(timer)
  }, [takeGap])

  return history.key === resetKey ? history.samples : []
}
