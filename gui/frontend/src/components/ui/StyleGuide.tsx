import type { ReactNode } from 'react'
import { ArcGauge } from './ArcGauge'
import { Banner } from './Banner'
import { EventLog } from './EventLog'
import { Button } from './button'
import { HeaderField } from './DetailSection'
import { DetailHeader } from './DetailHeader'
import { DetailsTrigger } from './DetailsTrigger'
import { DataField } from './DataField'
import { Dialog, DialogContent } from './dialog'
import { FreshnessPill } from './FreshnessPill'
import { SectionHeader } from './SectionHeader'
import { StaleDim } from './StaleDim'
import { StatusNote } from './StatusNote'
import { RingGauge } from './RingGauge'
import { StatusPill, type StatusTone } from './StatusPill'

// The style guide shown in Storybook (Design / Style guide). Token values are read live
// from main.css, so this page always matches the theme.

const colorGroups: { title: string; tokens: { name: string; use: string }[] }[] = [
  {
    title: 'Surfaces',
    tokens: [
      { name: 'bg', use: 'App background' },
      { name: 'panel', use: 'Panels, top bar' },
      { name: 'panel-raised', use: 'Hover, selected rows' },
      { name: 'border', use: '1px borders' }
    ]
  },
  {
    title: 'Text',
    tokens: [
      { name: 'fg', use: 'Body text' },
      { name: 'fg-muted', use: 'Labels, secondary text' },
      { name: 'fg-strong', use: 'Values, emphasis' }
    ]
  },
  {
    title: 'Accents (use sparingly)',
    tokens: [
      { name: 'ok', use: 'OK, online, executing' },
      { name: 'primary', use: 'Primary action, selected item' },
      { name: 'caution', use: 'Caution' },
      { name: 'fault', use: 'Stop, cancel, fault' }
    ]
  }
]

const textSizes = ['xs', 'sm', 'base', 'lg', 'xl', '2xl'] as const
const textSizeClass: Record<(typeof textSizes)[number], string> = {
  xs: 'text-xs',
  sm: 'text-sm',
  base: 'text-base',
  lg: 'text-lg',
  xl: 'text-xl',
  '2xl': 'text-2xl'
}

const spacingSteps = [1, 2, 3, 4, 6, 8, 12] as const
const tones: StatusTone[] = ['ok', 'primary', 'caution', 'fault', 'neutral']
const buttonVariants = ['default', 'destructive', 'outline', 'secondary', 'ghost', 'link'] as const

/** Reads a CSS variable from the theme. main.css is loaded before anything renders. */
function readCssVar(name: string): string {
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim()
}

function Section({ title, children }: { title: string; children: ReactNode }): React.JSX.Element {
  return (
    <section className="flex flex-col gap-3">
      <h2 className="border-b border-border pb-1 text-xs font-semibold tracking-wider text-fg-muted uppercase">
        {title}
      </h2>
      {children}
    </section>
  )
}

function Swatch({ name, use }: { name: string; use: string }): React.JSX.Element {
  const value = readCssVar(`--color-${name}`)
  return (
    <div className="flex items-center gap-3">
      <div
        className="size-10 shrink-0 border border-border"
        style={{ background: `var(--color-${name})` }}
      />
      <div className="flex flex-col">
        <span className="font-mono text-sm text-fg-strong">{name}</span>
        <span className="font-mono text-xs text-fg-muted">
          bg-{name} · text-{name} · {value}
        </span>
        <span className="text-xs">{use}</span>
      </div>
    </div>
  )
}

/** The full style guide page. */
/** A fixed time, so the style guide looks the same on every load. */
const logAt = Date.UTC(2027, 4, 30, 15, 0, 0)

export function StyleGuide(): React.JSX.Element {
  return (
    <div className="flex min-h-screen flex-col gap-10 bg-bg p-8 text-fg">
      <header className="flex flex-col gap-1">
        <h1 className="text-xl font-semibold tracking-wider text-fg-strong uppercase">
          Style guide
        </h1>
        <p className="max-w-2xl text-sm text-fg-muted">
          Tokens and base components for the base station GUI. Use these, never raw hex values or
          pixel sizes. Values are placeholders until task A2. Defined in{' '}
          <code className="font-mono text-fg">src/styles/main.css</code>.
        </p>
      </header>

      <Section title="Colors">
        <div className="grid grid-cols-[repeat(auto-fill,minmax(18rem,1fr))] gap-x-8 gap-y-6">
          {colorGroups.map((group) => (
            <div key={group.title} className="flex flex-col gap-3">
              <h3 className="text-xs text-fg-muted">{group.title}</h3>
              {group.tokens.map((token) => (
                <Swatch key={token.name} {...token} />
              ))}
            </div>
          ))}
        </div>
      </Section>

      <Section title="Type">
        <div className="flex flex-col gap-2">
          {textSizes.map((size) => (
            <div key={size} className="flex items-baseline gap-4">
              <span className="w-24 shrink-0 font-mono text-xs text-fg-muted">text-{size}</span>
              <span className={textSizeClass[size]}>Rover 1 · Autonomous · 12.4 V</span>
            </div>
          ))}
          <div className="mt-2 flex items-baseline gap-4">
            <span className="w-24 shrink-0 font-mono text-xs text-fg-muted">font-sans</span>
            <span className="font-sans text-sm">Labels, headers and body text</span>
          </div>
          <div className="flex items-baseline gap-4">
            <span className="w-24 shrink-0 font-mono text-xs text-fg-muted">font-mono</span>
            <span className="font-mono text-sm">14:32:07Z · 33.4511° N · -72 dBm</span>
          </div>
          <div className="flex items-baseline gap-4">
            <span className="w-24 shrink-0 font-mono text-xs text-fg-muted">header</span>
            <span className="text-xs font-semibold tracking-wider text-fg-muted uppercase">
              Drive telemetry
            </span>
          </div>
        </div>
      </Section>

      <Section title="Spacing">
        <div className="flex flex-col gap-2">
          {spacingSteps.map((step) => (
            <div key={step} className="flex items-center gap-4">
              <span className="w-24 shrink-0 font-mono text-xs text-fg-muted">
                {step} · {step * 4}px
              </span>
              <div className="h-3 bg-primary" style={{ width: `calc(var(--spacing) * ${step})` }} />
            </div>
          ))}
        </div>
        <p className="text-xs text-fg-muted">
          Tailwind&apos;s scale: <code className="font-mono">p-2</code>,{' '}
          <code className="font-mono">gap-3</code>, … Borders are 1px (
          <code className="font-mono">border border-border</code>), corners are square.
        </p>
      </Section>

      <Section title="Status pills">
        <div className="flex flex-wrap gap-2">
          {tones.map((tone) => (
            <StatusPill key={tone} tone={tone}>
              {tone}
            </StatusPill>
          ))}
        </div>
      </Section>

      <Section title="Data freshness">
        <div className="flex flex-wrap items-start gap-6">
          {(
            [
              ['No data', 'none', undefined],
              ['Live', 'live', 400],
              ['Stale', 'stale', 14_000],
              ['Degraded link', 'degraded', 2_100],
              ['Lost link', 'lost', 14_000]
            ] as const
          ).map(([title, freshness, ageMs]) => (
            <div key={title} className="w-56 border border-border bg-panel">
              <SectionHeader
                title={title}
                actions={<FreshnessPill freshness={freshness} ageMs={ageMs} />}
              />
              <StaleDim
                stale={freshness === 'stale' || freshness === 'lost'}
                className="grid grid-cols-2 gap-2 p-2"
              >
                <DataField label="Temp" value={ageMs && '48.2'} unit="°C" />
                <DataField label="Power" value={ageMs && '11.6'} unit="W" />
              </StaleDim>
            </div>
          ))}
        </div>
        <p className="text-xs text-fg-muted">
          <code className="font-mono">FreshnessPill</code> in the header and{' '}
          <code className="font-mono">StaleDim</code> around the values, from{' '}
          <code className="font-mono">lib/freshness.ts</code>: no data until the first message,
          stale after 3 missed updates (at least 3 s) or while the 900 MHz link isn&apos;t ok. Link
          panels pass their link state instead: degraded, or lost (dimmed).
        </p>
      </Section>

      <Section title="Detail modal">
        <Dialog>
          <div className="flex max-w-2xl flex-col gap-4">
            <div className="w-56 border border-border bg-panel">
              <SectionHeader title="Widget" actions={<DetailsTrigger />} />
            </div>
            <div className="border border-border bg-panel">
              <DetailHeader
                title="Widget"
                actions={<FreshnessPill freshness="stale" ageMs={14_000} />}
              >
                <HeaderField label="Mode">MAXN_SUPER</HeaderField>
                <HeaderField label="Uptime">1h 05m 39s</HeaderField>
              </DetailHeader>
            </div>
            <div className="border border-border bg-panel">
              <DetailHeader title="Widget" actions={<FreshnessPill freshness="none" />} />
            </div>
          </div>
          <DialogContent>
            <DetailHeader title="Widget">
              <HeaderField label="Uptime">1h 05m 39s</HeaderField>
            </DetailHeader>
            <p className="p-3 text-xs">The widget&apos;s values and graphs.</p>
          </DialogContent>
        </Dialog>
        <p className="text-xs text-fg-muted">
          <code className="font-mono">DetailsTrigger</code> in a widget&apos;s header opens its
          modal; <code className="font-mono">DetailHeader</code> is the modal&apos;s top row.
        </p>
      </Section>

      <Section title="Banners">
        <div className="flex max-w-2xl flex-col gap-2">
          {tones.map((tone) => (
            <Banner key={tone} tone={tone} title={tone}>
              Details of the condition
            </Banner>
          ))}
        </div>
      </Section>

      <Section title="Status notes">
        <div className="flex max-w-2xl flex-col gap-1">
          <StatusNote tone="fault">
            An error: what&apos;s wrong, e.g. a controller not answering
          </StatusNote>
          <StatusNote tone="caution">
            A warning: what needs attention, e.g. a missing radio status
          </StatusNote>
          <StatusNote>A hint: why a value is missing or how something works</StatusNote>
        </div>
        <p className="text-xs text-fg-muted">
          <code className="font-mono">StatusNote</code>: a line explaining an error (red), warning
          (amber) or hint (gray) in a panel or detail modal.
        </p>
      </Section>

      <Section title="Event log">
        <div className="flex h-40 gap-4">
          <EventLog
            title="Log"
            className="w-56"
            entries={[
              { key: '3', text: 'Over current', tone: 'caution', at: logAt + 52_000 },
              {
                key: '2',
                text: 'Motor fault',
                tone: 'fault',
                at: logAt + 31_000,
                clearedAt: logAt + 44_000
              },
              { key: '1', text: 'Idle', tone: 'caution', at: logAt, clearedAt: logAt + 12_000 }
            ]}
          />
          <EventLog title="Empty" className="w-56" entries={[]} />
        </div>
        <p className="text-xs text-fg-muted">
          Newest first. A condition that is still on has a tone bar; a cleared one is dimmed.
        </p>
      </Section>

      <Section title="Gauges">
        <div className="flex flex-wrap items-end gap-6">
          <RingGauge label="Ring %" percent={64} />
          <RingGauge label="Ring" value={14.2} max={20} unit="A" digits={1} />
          <ArcGauge label="Arc" value={14.2} max={20} unit="A" digits={1} />
          <ArcGauge label="Centered +" value={0.81} max={1.15} unit="m/s" digits={2} centered />
          <ArcGauge label="Centered −" value={-0.4} max={1.15} unit="m/s" digits={2} centered />
          <ArcGauge label="Missing" value={null} max={1} />
        </div>
        <p className="text-xs text-fg-muted">
          Ring for a share of a whole (load, buffer), arc for a reading on a scale (speed, current).
        </p>
      </Section>

      <Section title="Buttons (shadcn, not yet restyled)">
        <div className="flex flex-wrap items-center gap-2">
          {buttonVariants.map((variant) => (
            <Button key={variant} variant={variant} size="sm">
              {variant}
            </Button>
          ))}
        </div>
      </Section>
    </div>
  )
}
