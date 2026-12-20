import { DataField } from '@renderer/components/ui/DataField'
import { DetailsTrigger } from '@renderer/components/ui/DetailsTrigger'
import { FreshnessPill } from '@renderer/components/ui/FreshnessPill'
import { RingGauge } from '@renderer/components/ui/RingGauge'
import { SectionHeader } from '@renderer/components/ui/SectionHeader'
import { StaleDim } from '@renderer/components/ui/StaleDim'
import { StatusPill } from '@renderer/components/ui/StatusPill'
import { UsageBar } from '@renderer/components/ui/UsageBar'
import { Dialog } from '@renderer/components/ui/dialog'
import { useTelemetry } from '@renderer/data/telemetry'
import type { LinkState, PiName, PiSample, PiStats as Stats } from '@renderer/data/telemetryTypes'
import { ageSince } from '@renderer/lib/freshness'
import { clockTone, piTitles, statsFreshness, tempTone, throttlePill } from './format'
import { PiDetails } from './PiDetails'

/** One Pi's stats. */
export interface PiData {
  /** The latest stats. Missing until the Pi's first arrives. */
  stats?: Stats
  /** Age of `stats`, ms. */
  ageMs?: number
  /** Health of the telemetry link the stats come over; they're stale unless `ok`. */
  link?: LinkState
  /** The last minute of stats, oldest first, about one per second. */
  history: PiSample[]
}

/** Both rover Pis. */
export type PiStatsData = Record<PiName, PiData>

function PiCard({ pi, data }: { pi: PiName; data: PiData | undefined }): React.JSX.Element {
  const stats = data?.stats
  const freshness = statsFreshness(data)
  // Only one pill fits next to the title and DETAILS. Stale wins: the flags are old too.
  const pill = stats && freshness === 'live' && throttlePill(stats)

  return (
    <section>
      <Dialog>
        <SectionHeader
          title={piTitles[pi]}
          actions={
            <>
              <FreshnessPill freshness={freshness} ageMs={data?.ageMs} />
              {pill && <StatusPill tone={pill.tone}>{pill.label}</StatusPill>}
              <DetailsTrigger />
            </>
          }
        />
        <PiDetails pi={pi} data={data} />
      </Dialog>

      <StaleDim stale={freshness === 'stale'} className="flex flex-col gap-3 p-2">
        <div className="grid grid-cols-4 items-center gap-2">
          <RingGauge label="CPU" percent={stats?.cpuPercent} />
          <DataField
            label="Temp"
            value={stats?.cpuTempC?.toFixed(1)}
            unit="°C"
            tone={tempTone(stats?.cpuTempC ?? null)}
          />
          <DataField
            label="Clock"
            value={stats?.cpuFreqMHz}
            unit="MHz"
            tone={stats ? clockTone(stats) : 'neutral'}
          />
          <DataField label="Core" value={stats?.coreVolts?.toFixed(2)} unit="V" />
        </div>
        <UsageBar label="RAM" usedMiB={stats?.ramUsedMiB} totalMiB={stats?.ramTotalMiB} />
      </StaleDim>
    </section>
  )
}

/**
 * The rover's two Raspberry Pis at a glance, one card each: CPU load, SoC temperature, clock,
 * core voltage and RAM, with a pill for under-voltage or throttling. DETAILS opens every value
 * with graphs of the last minute. Read-only: sends no commands.
 */
export function PiStatsPanel({ data }: { data: PiStatsData | undefined }): React.JSX.Element {
  return (
    <>
      <PiCard pi="telem" data={data?.telem} />
      <PiCard pi="can" data={data?.can} />
    </>
  )
}

function usePiStatsData(): PiStatsData {
  const { piStats, piHistory, link, updatedAt } = useTelemetry()
  const pi = (name: PiName): PiData => {
    const latest = piStats[name]
    return {
      stats: latest?.data,
      ageMs: ageSince(latest?.receivedAt, updatedAt),
      link: link?.state,
      history: piHistory[name]
    }
  }
  return { telem: pi('telem'), can: pi('can') }
}

/** `PiStatsPanel` fed from the telemetry store. */
export function PiStats(): React.JSX.Element {
  return <PiStatsPanel data={usePiStatsData()} />
}
