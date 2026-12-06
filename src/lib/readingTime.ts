import type { Granularity } from './dates.ts'

/** How the "Reading time" chart is shown: bars per day/week/month, or a calendar heatmap of days. */
export type ReadingTimeView = Granularity | 'heatmap'

// The heatmap comes first: it's the default view.
export const READING_TIME_VIEWS: { value: ReadingTimeView; label: string }[] = [
  { value: 'heatmap', label: 'Heatmap' },
  { value: 'day', label: 'Daily' },
  { value: 'week', label: 'Weekly' },
  { value: 'month', label: 'Monthly' },
]
