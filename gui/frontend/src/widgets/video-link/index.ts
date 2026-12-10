import { defineWidget } from '@renderer/core/registry'
import { useTelemetry } from '@renderer/data/telemetry'
import type { VideoLinkData } from './data'
import { VideoLinkPanel } from './VideoLink'

function useVideoLinkData(): VideoLinkData {
  const { videoRadio, videoRadioHistory } = useTelemetry()
  return { status: videoRadio, history: videoRadioHistory }
}

export default defineWidget<VideoLinkData>({
  id: 'video-link',
  title: '5 GHz link',
  screen: 'main',
  area: 'left',
  order: 6,
  component: VideoLinkPanel,
  useData: useVideoLinkData
})
