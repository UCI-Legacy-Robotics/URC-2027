# GUI design direction

The base station GUI is a dark, dense, map-centered operator console, inspired by the Anduril Lattice UI. It's our own design: we use our own colors, logo and names, and no Anduril branding or assets.

## Look

- Near-black background, dark gray panels, 1px subtle borders, square corners, dense spacing.
- Small UPPERCASE section headers, without collapse arrows: sections stay open.
- Label-over-value data grids.
- Separate values in a row with space and their own labels (`MODE MAXN_SUPER   CLOCKS ON`), not with `·`, `/` or `|`.
- Percentages show as a ring (`RingGauge`) or a bar (`ProgressBar`).
- Graphs are light: a line with a soft fill under it, a few faint horizontal gridlines, small axis labels, and the legend and latest values in the header. The y-axis zooms to the data so small changes are visible.
- Monospace UTC clock and numeric readouts in the top bar.

## Color

Semantic colors, used sparingly:

| Color | Meaning                                |
| ----- | -------------------------------------- |
| Green | OK, online, executing                  |
| Amber | Primary action, selected item, caution |
| Red   | Stop, cancel, fault                    |

- One amber primary-action button per panel.
- Status is shown as small outlined pills, e.g. `ONLINE`, `AUTONOMOUS`.
- Levels (load, fill) in rings and bars: green below 50 %, amber from 50 %, red from 80 % (`levelTone` in `lib/level.ts`). Values with their own limits, such as temperatures, use those instead.

## Data states

Every widget shows the state of its data the same way, so an operator can tell at a glance whether a number is current.

| State          | When                                                 | How it looks                                                                                                 |
| -------------- | ---------------------------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| No data        | Nothing has arrived yet                              | Gray `NO DATA` pill in the header, values `—`, "No data yet" in the detail modal's header                    |
| Live           | Data is arriving                                     | No pill, or the widget's own pill (e.g. `THROTTLED`)                                                         |
| Stale          | Data stopped arriving                                | Amber `STALE 14s` pill with the data's age; values dimmed                                                    |
| Degraded, lost | A radio link isn't OK (the 900 MHz and 5 GHz panels) | Amber `DEGRADED 2.1s` or red `LOST 14s` with the time since the link was last good; values dimmed while lost |

- **When data is stale** is decided in one place, `lib/freshness.ts`: after 3 missed updates, and never sooner than 3 s. A widget gives its source's update period (1 s for `JETSON_STATS`, 200 ms for `WHEEL_STATUS`, 2 s for the 5 GHz radio poll). Data that comes over the 900 MHz link is also stale whenever that link isn't OK (`roverFreshness`), since nothing newer can arrive.
- **One pill next to the title.** The data state comes first; the widget's own pill shows only while its data is live, because a stale warning is old too. A detail modal's header shows the same pill as its panel.
- **Backend down** shows only in the top bar, as a red `BACKEND DOWN` pill. The store drops all telemetry when the connection closes, so the widgets show `NO DATA` rather than old values that look live.
- **Ages** read the same everywhere (`formatAge` in `lib/format.ts`): `4.2s` under 10 s, `42s` under a minute, `3m` under an hour (rounded down), then `1h 05m`.
- **Errors and warnings in words**, such as why a value is missing or what a controller's state means, are a line of small text in the problem's color: red for an error, amber for a warning, gray for a hint (`StatusNote`).

## Layout

- Map first: the map takes the center; everything else is a side panel or overlay.
- Split across screens, one window each, so they can go on separate monitors: the main screen (top status bar, left panel, map, right panel) and a video screen. See [architecture.md](architecture.md#shell-and-screens).
- Every screen shows link state and the current mode (Teleop / Autonomous / Idle) prominently.

## Design tokens

Design tokens are named values (colors, spacing, font sizes, borders) that every widget uses instead of raw values. They're defined once in the Tailwind theme, so the whole app can be restyled in one place. Widgets never hard-code hex values or pixel sizes.

To see every token and base component rendered, open the **style guide** in Storybook (`pnpm storybook`, then _Design / Style guide_). It reads the live values, so it always matches the theme.

The theme is the `@theme` block in `gui/frontend/src/styles/main.css`. Tailwind's default color palette is removed, so only these colors exist: `bg-panel` works, `bg-zinc-900` doesn't. The values are placeholders until task A2.

| Token          | Tailwind classes             | Use                                  |
| -------------- | ---------------------------- | ------------------------------------ |
| `bg`           | `bg-bg`                      | App background                       |
| `panel`        | `bg-panel`                   | Panels, top bar                      |
| `panel-raised` | `bg-panel-raised`            | Hover, selected rows                 |
| `border`       | `border-border`              | 1px borders                          |
| `fg`           | `text-fg`                    | Body text                            |
| `fg-muted`     | `text-fg-muted`              | Labels, secondary text               |
| `fg-strong`    | `text-fg-strong`             | Values, emphasis                     |
| `ok`           | `text-ok`, `bg-ok`           | Green: OK, online, executing         |
| `primary`      | `text-primary`, `bg-primary` | Amber: primary action, selected item |
| `caution`      | `text-caution`, `bg-caution` | Amber: caution                       |
| `fault`        | `text-fault`, `bg-fault`     | Red: stop, cancel, fault             |

Fonts are system stacks (`font-sans`, `font-mono`), because the field has no internet for web fonts. Spacing and text sizes use Tailwind's default scales (`p-2`, `gap-3`, `text-xs`).

## shadcn components

[shadcn](https://ui.shadcn.com/) components are copied into the repo, not installed as a package. To add one, from `gui/frontend`:

```bash
pnpm dlx shadcn@latest add <component>
```

- The source lands in `src/components/ui/` and is committed. It's ours from then on: restyle it there.
- Any packages it needs (Radix primitives, `cn`) are added to `package.json` and bundled at build time, so the app still runs offline. Only adding a component needs internet.
- shadcn's color names (`bg-background`, `bg-card`, `text-muted-foreground`, `bg-destructive`, …) are aliases of our tokens in `main.css`, so its components follow our theme. Use our token names in our own code.
- `cn()` (from shadcn's `cn` package) joins class names and lets later Tailwind classes override earlier ones: `cn('px-2', isWide && 'px-4')`.
- Corner radii are all 0, so `rounded-*` classes give square corners.

## Base components

Widgets are built from these, which live in `gui/frontend/src/components/ui/` (shadcn/Radix, restyled):

| Component         | Use                                                                                                                                                         |
| ----------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Panel             | Container for a widget, with border and header (planned)                                                                                                    |
| `SectionHeader`   | Small uppercase header with optional actions on the right                                                                                                   |
| `StatusPill`      | Outlined status label, optionally followed by an age (`LOST 14s`)                                                                                           |
| `FreshnessPill`   | The header pill for a widget's [data state](#data-states): `NO DATA`, `STALE`, `DEGRADED` or `LOST` with the age, nothing while live                        |
| `StaleDim`        | Wraps a widget's values and dims them while they're stale or the link is lost                                                                               |
| `StatusNote`      | A line of small text explaining an error (red), warning (amber) or hint (gray)                                                                              |
| `DetailsTrigger`  | The **DETAILS** link in a widget's header that opens its detail modal                                                                                       |
| `DetailHeader`    | A detail modal's top row: title, `HeaderField`s (or "No data yet"), and a pill on the right                                                                 |
| `button`          | Primary (amber), destructive (red) and plain variants (shadcn, not yet restyled)                                                                            |
| `DataField`       | Label-over-value cell for data grids; a missing value shows `—`                                                                                             |
| `RingGauge`       | A percentage as a ring with the number inside, colored by level                                                                                             |
| `ProgressBar`     | A thin bar filled to a percentage, colored by level                                                                                                         |
| `TimeSeriesChart` | Scrolling uPlot graph of recent values with the latest in its header and a y-axis that zooms to the data, e.g. the video STATS panel and the Jetson details |
| `UsageBar`        | A `used / total GiB` readout over a bar, e.g. RAM and disk                                                                                                  |
| `Uptime`          | A computer's uptime from its last reading, counting up each second while the data is live                                                                   |
| `DetailSection`   | A titled group of values in a detail modal; `HeaderField` is a label and value in its header row                                                            |
| `dialog`          | Modal over the window, e.g. a widget's detail view. shadcn's Dialog, restyled; its close button matches the window's                                        |
| TopBar            | The top status bar (in `shell/`)                                                                                                                            |
