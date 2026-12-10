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
  /**
   * Draw each line as the mean of the last this many seconds, so sensor steps and noise
   * don't hide the trend. The header still shows the latest raw value.
   */
  smoothSeconds?: number
}

/** Theme colors, read from the CSS variables the Tailwind theme defines. */
function themeColor(token: ChartColor | 'fg-muted' | 'border'): string {
  return getComputedStyle(document.documentElement).getPropertyValue(`--color-${token}`).trim()
}

/** `#rrggbb` with an alpha channel; the theme's colors are all hex. Other formats get no fill. */
function withAlpha(color: string, alpha: number): string {
  if (!/^#[0-9a-f]{6}$/i.test(color)) return 'transparent'
  return `${color}${Math.round(alpha * 255)
    .toString(16)
    .padStart(2, '0')}`
}

/** A fill under the line that fades from the line's color to nothing. */
function areaFill(color: string): uPlot.Series.Fill {
  return (u) => {
    const gradient = u.ctx.createLinearGradient(0, u.bbox.top, 0, u.bbox.top + u.bbox.height)
    gradient.addColorStop(0, withAlpha(color, 0.25))
    gradient.addColorStop(1, withAlpha(color, 0))
    return gradient
  }
}

/**
 * The y-axis range for the visible data: zoomed to it, so small changes fill the plot, but
 * never narrower than `minSpan`, and never below 0 unless the data is.
 */
function fitRange<T>(
  spec: ChartSpec<T>,
  min: number | null,
  max: number | null
): uPlot.Range.MinMax {
  if (min === null || max === null) return [0, spec.minSpan]
  if (spec.zeroBased) return [0, Math.max(max, spec.minSpan) * 1.08]
  const span = Math.max(max - min, spec.minSpan)
  const pad = span * 0.08
  const centered = (min + max) / 2 - span / 2 - pad
  const low = min >= 0 ? Math.max(0, centered) : centered
  return [low, low + span + 2 * pad]
}

/** The mean of each value and the non-null values within `seconds` before it. */
function rollingMean(
  times: number[],
  values: (number | null)[],
  seconds: number
): (number | null)[] {
  let start = 0
  let sum = 0
  let count = 0
  return values.map((value, i) => {
    if (value !== null) {
      sum += value
      count += 1
    }
    while (times[start] < times[i] - seconds) {
      const old = values[start]
      if (old !== null) {
        sum -= old
        count -= 1
      }
      start += 1
    }
    return value === null || count === 0 ? null : sum / count
  })
}

function toData<T>(
  spec: ChartSpec<T>,
  samples: T[],
  time: (sample: T) => number
): uPlot.AlignedData {
  const times = samples.map(time)
  return [
    times,
    ...spec.lines.map((line) => {
      const values = samples.map(line.value)
      return spec.smoothSeconds ? rollingMean(times, values, spec.smoothSeconds) : values
    })
  ]
}

/**
 * A scrolling uPlot graph of the last `windowSeconds` of one or more values, with the latest
 * values in its header. The y-axis zooms to the data on every update. Size it with
 * `className`; the plot fills what's left under the header.
 */
export function TimeSeriesChart<T>({
  spec,
  samples,
  time,
  windowSeconds,
  syncKey,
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
    const chart = new uPlot(
      {
        width: el.clientWidth,
        height: el.clientHeight,
        padding: [4, 4, 2, 0],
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
          { show: false },
          {
            stroke: themeColor('fg-muted'),
            grid: { stroke: themeColor('border'), width: 1 },
            ticks: { show: false },
            font: '9px ui-monospace, monospace',
            size: 32,
            gap: 4,
            space: 28
          }
        ],
        series: [
          {},
          ...spec.lines.map((line) => {
            const color = themeColor(line.color)
            return {
              label: line.label,
              stroke: color,
              fill: areaFill(color),
              // To the bottom of the plot, not to 0, so negative values (dBm) fill below the line.
              fillTo: (u: uPlot) => u.scales.y.min ?? 0,
              width: 1.5,
              points: { show: false }
            }
          })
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
  const named = spec.lines.length > 1
  return (
    <div className={cn('flex min-w-0 flex-col', className)}>
      <div className="flex flex-wrap items-baseline gap-x-3 px-2 pt-1 text-xs">
        <span className="max-w-full truncate tracking-wider text-fg-muted uppercase">
          {spec.title}
        </span>
        <span className="ml-auto flex flex-wrap items-baseline justify-end gap-x-3 font-mono whitespace-nowrap">
          {spec.lines.map((line) => {
            const value = latest ? line.value(latest) : null
            return (
              <span key={line.label} className="flex items-baseline gap-1">
                {named && (
                  <>
                    <span
                      className={cn('inline-block h-0.5 w-2 self-center', swatchClass[line.color])}
                    />
                    <span className="text-fg-muted">{line.label}</span>
                  </>
                )}
                <span className="text-fg-strong">
                  {value === null ? '—' : value.toFixed(spec.digits ?? 0)}
                </span>
              </span>
            )
          })}
          <span className="-ml-2 text-fg-muted">{spec.unit}</span>
        </span>
      </div>
      <div ref={plotRef} className="min-h-0 min-w-0 flex-1 overflow-hidden" />
    </div>
  )
}
