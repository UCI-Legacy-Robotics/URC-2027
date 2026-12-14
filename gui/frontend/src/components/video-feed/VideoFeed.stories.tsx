import { useEffect, useState } from 'react'
import type { Decorator, Meta, StoryObj } from '@storybook/react-vite'
import type { VideoFeedData, StatsSample } from './types'
import { StatsPanel } from './StatsPanel'
import { VideoFeed, VideoFeedTile } from './VideoFeed'

const whepUrl = 'http://localhost:8889/rover/front/whep'

/**
 * Fake states for Storybook. They have no `stream`; the stories add a moving test
 * pattern to the playing ones.
 */

/** Playing at the rover's settings: 1280×720, 30 fps, 2 Mbit/s. */
const normal: VideoFeedData = {
  state: 'playing',
  whepUrl,
  stats: {
    fps: 30,
    width: 1280,
    height: 720,
    bitrateKbps: 2010,
    freezeCount: 0,
    framesDropped: 0,
    jitterBufferMs: 18
  }
}

/** Playing, but the 5 GHz link is struggling: low frame rate, freezes, lost packets. */
const warning: VideoFeedData = {
  state: 'playing',
  whepUrl,
  stats: {
    fps: 9,
    width: 1280,
    height: 720,
    bitrateKbps: 640,
    freezeCount: 7,
    framesDropped: 4,
    jitterBufferMs: 140
  }
}

/** The stream was playing and dropped, e.g. the rover pipeline restarted. */
const linkLost: VideoFeedData = {
  state: 'reconnecting',
  whepUrl,
  error: 'Video stalled'
}

/** MediaMTX is up but nothing publishes the path yet (it answers 404). */
const noPublisher: VideoFeedData = {
  state: 'failed',
  whepUrl,
  error: 'No stream at rover/front yet',
  retryAt: Date.now() + 4000
}

/** The base pulls from the rover, but the rover doesn't answer over 5 GHz. */
const roverUnreachable: VideoFeedData = {
  state: 'failed',
  whepUrl: 'http://localhost:18889/rover/front/whep',
  error: 'No answer from localhost:18889',
  retryAt: Date.now() + 4000,
  cause: 'rover-unreachable',
  roverHost: '192.168.1.67'
}

/** The rover answers, but its MediaMTX has no stream: the ROS video launch isn't running. */
const roverNoStream: VideoFeedData = {
  state: 'failed',
  whepUrl: 'http://localhost:18889/rover/front/whep',
  error: "source of path 'rover/front' has timed out",
  retryAt: Date.now() + 4000,
  cause: 'no-stream',
  roverHost: '192.168.1.67'
}

/** The backend isn't running, so neither is the base MediaMTX. */
const backendDown: VideoFeedData = {
  state: 'failed',
  whepUrl: 'http://localhost:18889/rover/front/whep',
  error: "Can't reach localhost:18889",
  retryAt: Date.now() + 2000,
  cause: 'backend-down'
}

/** Nothing answers at the server address. */
const serverUnreachable: VideoFeedData = {
  state: 'failed',
  whepUrl,
  error: "Can't reach localhost:8889",
  retryAt: Date.now() + 5000
}

/** First attempt, nothing received yet. */
const missingData: VideoFeedData = {
  state: 'connecting',
  whepUrl
}

function history(freezeAt?: number): StatsSample[] {
  const start = 1_795_000_000
  return Array.from({ length: 60 }, (_, i) => {
    const wobble = Math.sin(i / 3)
    const sample: StatsSample = {
      t: start + i,
      fps: 30 + Math.round(wobble * 0.6),
      bitrateKbps: 1900 + wobble * 150,
      maxFrameGapMs: 40 + Math.abs(wobble) * 12,
      jitterBufferMs: 12 + Math.abs(wobble) * 4,
      framesDropped: 0,
      radioPacketsLost: i % 11 === 0 ? 1 : 0,
      radioFramesInError: 0
    }
    if (freezeAt !== undefined && i >= freezeAt && i < freezeAt + 2) {
      // Radio holds packets for ~1.5 s, then delivers them in a burst.
      return { ...sample, fps: 6, bitrateKbps: 120, maxFrameGapMs: 1450, radioPacketsLost: 0 }
    }
    if (freezeAt !== undefined && i === freezeAt + 2) {
      return { ...sample, fps: 52, bitrateKbps: 4100, maxFrameGapMs: 4, jitterBufferMs: 95 }
    }
    return sample
  })
}

/** A minute of steady playback with occasional single lost packets. */
const statsNormal = history()

/** As normal, with the radio holding packets for 1.5 s and then delivering them at once. */
const statsFreeze = history(40)

/** Just opened: no samples yet. */
const statsEmpty: StatsSample[] = []

/** A moving test pattern as a MediaStream, standing in for the camera. */
function createTestPattern(): { stream: MediaStream; stop: () => void } {
  const canvas = document.createElement('canvas')
  canvas.width = 1280
  canvas.height = 720
  const ctx = canvas.getContext('2d')!
  const styles = getComputedStyle(document.documentElement)
  const bars = ['--color-fg-strong', '--color-primary', '--color-ok', '--color-fault'].map(
    (token) => styles.getPropertyValue(token)
  )
  let frame = 0
  let raf = 0
  const draw = (): void => {
    bars.forEach((color, i) => {
      ctx.fillStyle = color
      ctx.fillRect((i * canvas.width) / bars.length, 0, canvas.width / bars.length, canvas.height)
    })
    ctx.fillStyle = styles.getPropertyValue('--color-bg')
    ctx.fillRect((frame * 8) % canvas.width, 0, 40, canvas.height)
    frame += 1
    raf = requestAnimationFrame(draw)
  }
  draw()
  const stream = canvas.captureStream(30)
  return {
    stream,
    stop: () => {
      cancelAnimationFrame(raf)
      stream.getTracks().forEach((track) => track.stop())
    }
  }
}

/** Widget tile at a video-screen-like size. */
const tile: Decorator = (Story) => (
  <div className="h-96 w-160 border border-border">
    <Story />
  </div>
)

const meta = {
  title: 'Widgets/Video feed',
  component: VideoFeedTile,
  decorators: [tile],
  parameters: { layout: 'padded' }
} satisfies Meta<typeof VideoFeedTile>

export default meta
type Story = StoryObj<typeof meta>

/** Playing fixtures get the test pattern as their stream. */
function WithPattern({ data }: { data: VideoFeedData }): React.JSX.Element {
  const [pattern] = useState(createTestPattern)
  useEffect(() => pattern.stop, [pattern])
  return <VideoFeedTile data={{ ...data, stream: pattern.stream }} />
}

/** Failed fixtures count down from when the story opens. */
function Retrying({ data, inMs }: { data: VideoFeedData; inMs: number }): React.JSX.Element {
  const [retryAt] = useState(() => Date.now() + inMs)
  return <VideoFeedTile data={{ ...data, retryAt }} />
}

export const Normal: Story = {
  args: { data: normal },
  render: (args) => <WithPattern data={args.data!} />
}

export const Warning: Story = {
  args: { data: warning },
  render: (args) => <WithPattern data={args.data!} />
}

export const LinkLost: Story = { args: { data: linkLost } }

export const NoPublisher: Story = {
  args: { data: noPublisher },
  render: (args) => <Retrying data={args.data!} inMs={4000} />
}

export const ServerUnreachable: Story = {
  args: { data: serverUnreachable },
  render: (args) => <Retrying data={args.data!} inMs={5000} />
}

export const RoverUnreachable: Story = {
  args: { data: roverUnreachable },
  render: (args) => <Retrying data={args.data!} inMs={4000} />
}

export const RoverNoStream: Story = {
  args: { data: roverNoStream },
  render: (args) => <Retrying data={args.data!} inMs={4000} />
}

export const BackendDown: Story = {
  args: { data: backendDown },
  render: (args) => <Retrying data={args.data!} inMs={2000} />
}

export const MissingData: Story = { args: { data: missingData } }

/**
 * Connects for real, to the source set with the SOURCE button (default
 * `http://localhost:18889`, path `rover/front`). Shows "failed" with retries if nothing
 * is running there.
 */
export const LiveStream: Story = {
  args: { data: undefined },
  render: () => <VideoFeed tile="front" />
}

/** The STATS panel on its own, with fixture history, at its default width. */
export const StatsSteady: Story = {
  args: { data: undefined },
  render: () => (
    <div className="flex h-full justify-end">
      <StatsPanel samples={statsNormal} side="right" />
    </div>
  )
}

/** The panel underneath, as in a tile taller than its video (e.g. two tiles side by side). */
export const StatsUnderneath: Story = {
  args: { data: undefined },
  render: () => (
    <div className="flex h-full flex-col justify-end">
      <StatsPanel samples={statsNormal} side="bottom" />
    </div>
  )
}

export const StatsFreezeThenBurst: Story = {
  args: { data: undefined },
  render: () => (
    <div className="flex h-full justify-end">
      <StatsPanel samples={statsFreeze} side="right" />
    </div>
  )
}

export const StatsNoSamplesYet: Story = {
  args: { data: undefined },
  render: () => (
    <div className="flex h-full justify-end">
      <StatsPanel samples={statsEmpty} side="right" />
    </div>
  )
}
