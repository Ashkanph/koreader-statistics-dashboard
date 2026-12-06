import { useState } from 'react'
import { READING_TIME_VIEWS, type ReadingTimeView } from '../lib/readingTime.ts'
import type { BookSpan, ProgressCurve } from '../lib/stats.ts'
import type { ReadingEvent } from '../lib/types.ts'
import {
  PaceChart,
  PeriodsChart,
  ReadingTimeChart,
  TimeOfDayChart,
  WeekdayChart,
} from './Charts.tsx'

interface Props {
  events: ReadingEvent[]
  idPrefix: string
  /** Progress curves of finished books; when given, the reading pace charts are shown. */
  curves?: ProgressCurve[]
  /** Reading period of each book; when given, the reading periods timeline is shown. */
  spans?: BookSpan[]
}

export function ReadingCharts({ events, idPrefix, curves, spans }: Props) {
  const [view, setView] = useState<ReadingTimeView>('heatmap')

  return (
    <section className="section" aria-labelledby={`${idPrefix}-charts`}>
      <div className="section-header">
        <h2 id={`${idPrefix}-charts`}>Reading activity</h2>
        <fieldset className="segmented">
          <legend className="visually-hidden">Reading time view</legend>
          {READING_TIME_VIEWS.map((v) => (
            <label key={v.value}>
              <input
                type="radio"
                name={`${idPrefix}-granularity`}
                value={v.value}
                checked={view === v.value}
                onChange={() => setView(v.value)}
              />
              <span>{v.label}</span>
            </label>
          ))}
        </fieldset>
      </div>

      <div className="chart-grid">
        <div className="chart-wide">
          <ReadingTimeChart events={events} view={view} />
        </div>
        <TimeOfDayChart events={events} />
        <WeekdayChart events={events} />
        {curves && (
          <div className="chart-wide">
            <PaceChart curves={curves} />
          </div>
        )}
        {spans && (
          <div className="chart-wide">
            <PeriodsChart spans={spans} />
          </div>
        )}
      </div>
    </section>
  )
}
