# timer-widget

Mission countdown timer in the top bar. Displays the current mission name, timer state, and remaining time in MM:SS format. States are shown as pills: neutral when idle, green when running, amber when paused, and red when expired. Missing timer data displays a placeholder.

- **Area:** `top-bar`
- **Data:** [`data.ts`](data.ts), about 1 Hz
- **Commands:** none from this widget; timer control is handled by the mission flow
