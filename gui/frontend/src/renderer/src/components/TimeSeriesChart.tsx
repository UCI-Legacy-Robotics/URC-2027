import 'uplot/dist/uPlot.min.css'
import { useEffect, useRef } from 'react'
import { cn } from 'cn'
import uPlot from 'uplot'

/** Theme colors a chart line can use. */
export type ChartColor = 'ok' | 'primary' | 'caution' | 'fault' | 'fg-strong'

const swatchClass: Record<ChartColor, string> = {
  ok: 'bg-ok',
  primary: 'bg-primary',
  caution: 'bg-caution',
  fault: 'bg-fault',
  'fg-strong': 'bg-fg-strong'
}

export interface ChartLine<T> {
  label: string
  value: (sample: T) => number | null
  color: ChartColor
}

export interface ChartSpec<T> {
  title: string
  unit: string
  lines: ChartLine<T>[]
  digits?: number
  /** Keeps 0 at the bottom of the y-axis, e.g. for counts. */
  zeroBased?: boolean
  /** A y-axis range from the latest sample, e.g. 0–100 for loads. Otherwise it fits the data. */
  range?: (latest: T | undefined) => uPlot.Range.MinMax
  /** Smallest y-axis span when fitting, so small noise doesn't look like big swings. */
  minSpan: number
}

/** Theme colors, read from the CSS variables the Tailwind theme defines. */
function themeColor(token: ChartColor | 'fg-muted' | 'border'): string {
  return getComputedStyle(document.documentElement).getPropertyValue(`--color-${token}`).trim()
}

/** The y-axis range for the visible data. Values are assumed non-negative. */
function fitRange<T>(
  spec: ChartSpec<T>,
  min: number | null,
  max: number | null
): uPlot.Range.MinMax {
  if (min === null || max === null) return [0, spec.minSpan]
  if (spec.zeroBased) return [0, Math.max(max, spec.minSpan) * 1.1]
  const span = Math.max(max - min, spec.minSpan)
  const pad = span * 0.15
  const low = Math.max(0, (min + max) / 2 - span / 2 - pad)
  return [low, low + span + 2 * pad]
}

function toData<T>(
  spec: ChartSpec<T>,
  samples: T[],
  time: (sample: T) => number
): uPlot.AlignedData {
  return [samples.map(time), ...spec.lines.map((line) => samples.map(line.value))]
}

/**
 * A scrolling uPlot graph of the last `windowSeconds` of one or more values, with the latest
 * values in its header. Size it with `className`; the plot fills what's left under the header.
 */
export function TimeSeriesChart<T>({
  spec,
  samples,
  time,
  windowSeconds,
  syncKey,
  legend = false,
  className
}: {
  spec: ChartSpec<T>
  /** Oldest first. */
  samples: T[]
  /** A sample's time, seconds. */
  time: (sample: T) => number
  windowSeconds: number
  /** Charts with the same key share a hover cursor. */
  syncKey: string
  /** Show each line's label and color under the title. */
  legend?: boolean
  className?: string
}): React.JSX.Element {
  const plotRef = useRef<HTMLDivElement>(null)
  const chartRef = useRef<uPlot>(null)
  const samplesRef = useRef(samples)
  const timeRef = useRef(time)

  useEffect(() => {
    samplesRef.current = samples
    timeRef.current = time
    chartRef.current?.setData(toData(spec, samples, time))
  }, [spec, samples, time])

  useEffect(() => {
    const el = plotRef.current
    if (!el) return
    const axis: uPlot.Axis = {
      stroke: themeColor('fg-muted'),
      grid: { stroke: themeColor('border'), width: 1 },
      ticks: { show: false },
      font: '10px ui-monospace, monospace',
      size: 40
    }
    const chart = new uPlot(
      {
        width: el.clientWidth,
        height: el.clientHeight,
        legend: { show: false },
        cursor: { sync: { key: syncKey }, points: { size: 4 } },
        scales: {
          // A fixed window that scrolls, so a short history isn't stretched across the plot.
          x: { range: (_u, _min, max) => (max === null ? [0, 1] : [max - windowSeconds, max]) },
          y: {
            range: (_u, min, max) =>
              spec.range ? spec.range(samplesRef.current.at(-1)) : fitRange(spec, min, max)
          }
        },
        axes: [
          { ...axis, size: 18, space: 60, values: (_u, ticks) => ticks.map(() => '') },
          { ...axis, space: 14 }
        ],
        series: [
          {},
          ...spec.lines.map((line) => ({
            label: line.label,
            stroke: themeColor(line.color),
            width: 1.5,
            points: { show: false }
          }))
        ]
      },
      toData(spec, samplesRef.current, timeRef.current),
      el
    )
    chartRef.current = chart
    const resize = new ResizeObserver(() =>
      chart.setSize({ width: el.clientWidth, height: el.clientHeight })
    )
    resize.observe(el)
    return () => {
      resize.disconnect()
      chart.destroy()
      chartRef.current = null
    }
  }, [spec, windowSeconds, syncKey])

  const latest = samples.at(-1)
  return (
    <div className={cn('flex min-w-0 flex-col', className)}>
      <div className="flex items-baseline gap-2 px-2 pt-1 text-xs">
        <span className="truncate tracking-wider text-fg-muted uppercase">{spec.title}</span>
        <span className="ml-auto font-mono whitespace-nowrap text-fg-strong">
          {spec.lines
            .map((line) => {
              const value = latest ? line.value(latest) : null
              return value === null ? '—' : value.toFixed(spec.digits ?? 0)
            })
            .join(' / ')}{' '}
          <span className="text-fg-muted">{spec.unit}</span>
        </span>
      </div>
      {legend && (
        <div className="flex gap-2 px-2 text-xs">
          {spec.lines.map((line) => (
            <span key={line.label} className="flex items-center gap-1 text-fg-muted">
              <span className={cn('inline-block h-0.5 w-2', swatchClass[line.color])} />
              {line.label}
            </span>
          ))}
        </div>
      )}
      <div ref={plotRef} className="min-h-0 min-w-0 flex-1 overflow-hidden" />
    </div>
  )
}
