// The dashboard's charts as standalone pieces, so ReadingCharts (with its controls) and the image
// page (which picks some of them) render the same thing.
import { useMemo } from 'react'
import type { Granularity } from '../lib/dates.ts'
import { READING_TIME_VIEWS, type ReadingTimeView } from '../lib/readingTime.ts'
import { byHourOfDay, byWeekday, timeSeries } from '../lib/stats.ts'
import type { BookSpan, ProgressCurve } from '../lib/stats.ts'
import type { ReadingEvent } from '../lib/types.ts'
import { BarChart, type BarDatum } from './BarChart.tsx'
import { HeatmapChart } from './HeatmapChart/HeatmapChart.tsx'
import { ProgressChart } from './ProgressChart/ProgressChart.tsx'
import { TimelineChart } from './TimelineChart/TimelineChart.tsx'

const shortDay = new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric' })
// Options spelled out rather than dateStyle ('full'/'medium'), which needs Safari 14.1 / Firefox 79.
const longDay = new Intl.DateTimeFormat(undefined, {
  weekday: 'long',
  year: 'numeric',
  month: 'long',
  day: 'numeric',
})
const shortMonth = new Intl.DateTimeFormat(undefined, { month: 'short', year: '2-digit' })
const longMonth = new Intl.DateTimeFormat(undefined, { month: 'long', year: 'numeric' })
const mediumDay = new Intl.DateTimeFormat(undefined, {
  year: 'numeric',
  month: 'short',
  day: 'numeric',
})
const weekdayLong = new Intl.DateTimeFormat(undefined, { weekday: 'long' })
const weekdayShort = new Intl.DateTimeFormat(undefined, { weekday: 'short' })

// 2024-01-01 was a Monday; used only to get localized weekday names.
const WEEKDAYS = Array.from({ length: 7 }, (_, i) => new Date(2024, 0, 1 + i))

function hourLabel(hour: number): string {
  return `${String(hour).padStart(2, '0')}:00`
}

export function ReadingTimeChart({
  events,
  view,
}: {
  events: ReadingEvent[]
  view: ReadingTimeView
}) {
  const granularity: Granularity = view === 'heatmap' ? 'day' : view
  const buckets = useMemo(() => timeSeries(events, granularity), [events, granularity])

  const series: BarDatum[] = useMemo(
    () =>
      buckets.map((b) => {
        if (granularity === 'month') {
          return {
            label: shortMonth.format(b.start),
            fullLabel: longMonth.format(b.start),
            value: b.seconds,
          }
        }
        if (granularity === 'week') {
          return {
            label: shortDay.format(b.start),
            fullLabel: `Week of ${mediumDay.format(b.start)}`,
            value: b.seconds,
          }
        }
        return {
          label: shortDay.format(b.start),
          fullLabel: longDay.format(b.start),
          value: b.seconds,
        }
      }),
    [buckets, granularity],
  )

  if (view === 'heatmap') {
    return (
      <HeatmapChart
        title="Reading time"
        description="Total reading time on each day. Each column is a week, starting on Monday."
        days={buckets}
      />
    )
  }
  const name = READING_TIME_VIEWS.find((v) => v.value === view)?.label.toLowerCase()
  return (
    <BarChart
      title="Reading time"
      description={`Total reading time, ${name}.`}
      data={series}
      labelHeader={granularity === 'month' ? 'Month' : granularity === 'week' ? 'Week' : 'Day'}
    />
  )
}

export function TimeOfDayChart({ events }: { events: ReadingEvent[] }) {
  const hours: BarDatum[] = useMemo(
    () =>
      byHourOfDay(events).map((value, hour) => ({
        label: String(hour).padStart(2, '0'),
        fullLabel: `${hourLabel(hour)}–${hourLabel((hour + 1) % 24)}`,
        value,
      })),
    [events],
  )
  return (
    <BarChart
      title="Time of day"
      description="Reading time by the hour you started each page."
      data={hours}
      labelHeader="Hour"
    />
  )
}

export function WeekdayChart({ events }: { events: ReadingEvent[] }) {
  const weekdays: BarDatum[] = useMemo(
    () =>
      byWeekday(events).map((value, i) => ({
        label: weekdayShort.format(WEEKDAYS[i]),
        fullLabel: weekdayLong.format(WEEKDAYS[i]),
        value,
      })),
    [events],
  )
  return (
    <BarChart
      title="Day of the week"
      description="Total reading time on each weekday."
      data={weekdays}
      labelHeader="Weekday"
    />
  )
}

export function PaceChart({ curves }: { curves: ProgressCurve[] }) {
  return (
    <ProgressChart
      title="Reading pace: progress by day"
      curves={curves}
      info={
        <>
          <p>
            Compare how quickly you got through the books you've read more than 95% of. Each line is
            one book: it starts on the day you first opened it and rises as you read pages you
            hadn't read before.
          </p>
          <p>
            Steeper lines mean you got through a larger share of the book each day; flat stretches
            are breaks. Because progress is a percentage, a long and a short book finished in the
            same number of days look the same.
          </p>
          <p>
            <strong>About pages:</strong> page counts come from KOReader, not from the printed book.
            They depend on the screen size, font, margins and file format, so the same book can have
            a different number of pages on another device or after you change the font.
          </p>
          <p>Point at or tap a line or a title to highlight that book.</p>
        </>
      }
    />
  )
}

export function PeriodsChart({ spans }: { spans: BookSpan[] }) {
  return (
    <TimelineChart
      title="Reading periods"
      description="When you started and last read each book. The light bar is the whole period; solid marks are the days you read it."
      spans={spans}
    />
  )
}
