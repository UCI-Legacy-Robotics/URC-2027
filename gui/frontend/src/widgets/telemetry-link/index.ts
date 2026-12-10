import { defineWidget } from '@renderer/core/registry'
import { useTelemetry } from '@renderer/data/telemetry'
import type { TelemetryLinkData } from './data'
import { TelemetryLinkPanel } from './TelemetryLink'

function useTelemetryLinkData(): TelemetryLinkData {
  const { link, linkHistory } = useTelemetry()
  return { status: link, history: linkHistory }
}

export default defineWidget<TelemetryLinkData>({
  id: 'telemetry-link',
  title: 'Telemetry link',
  screen: 'main',
  area: 'left',
  // Above the Jetson: everything else on the rover is only as current as this link.
  order: 5,
  component: TelemetryLinkPanel,
  useData: useTelemetryLinkData
})
