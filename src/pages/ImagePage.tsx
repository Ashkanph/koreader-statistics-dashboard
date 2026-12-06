import { useId, useRef, useState } from 'react'
import { BooksTable } from '../components/BooksTable.tsx'
import {
  PaceChart,
  PeriodsChart,
  ReadingTimeChart,
  TimeOfDayChart,
  WeekdayChart,
} from '../components/Charts.tsx'
import { Icon } from '../components/Icon.tsx'
import { SnapshotFrame } from '../components/SnapshotFrame.tsx'
import { StatTiles } from '../components/StatTiles/StatTiles.tsx'
import { YearSelect } from '../components/YearSelect.tsx'
import { useDashboard } from '../lib/dashboard.ts'
import { useFocusOnMount } from '../lib/focus.ts'
import { formatDate } from '../lib/format.ts'
import { READING_TIME_VIEWS, type ReadingTimeView } from '../lib/readingTime.ts'
import { dashboardHref } from '../lib/router.ts'
import { downloadBlob, elementToPng } from '../lib/snapshot.ts'
import type { Library } from '../lib/types.ts'
import './image-page.css'

type Size = 'mobile' | 'desktop'

const SIZES: { value: Size; label: string; width: number }[] = [
  { value: 'mobile', label: 'Mobile', width: 390 },
  { value: 'desktop', label: 'Desktop', width: 1280 },
]

type Part = 'readingTime' | 'timeOfDay' | 'weekday' | 'pace' | 'periods' | 'books'

const PARTS: { value: Part; label: string }[] = [
  { value: 'readingTime', label: 'Reading time' },
  { value: 'timeOfDay', label: 'Time of day' },
  { value: 'weekday', label: 'Day of the week' },
  { value: 'pace', label: 'Reading pace' },
  { value: 'periods', label: 'Reading periods' },
  { value: 'books', label: 'Books table' },
]

interface Props {
  library: Library
  year: number | null
  onYearChange: (year: number | null) => void
}

export function ImagePage({ library, year, onYearChange }: Props) {
  const headingRef = useFocusOnMount<HTMLHeadingElement>()
  const { years, view, curves, spans, stats } = useDashboard(library, year)
  const [size, setSize] = useState<Size>('mobile')
  // null: follow the year ("My reading in 2025"); a string once the reader edits it.
  const [customTitle, setCustomTitle] = useState<string | null>(null)
  // Tiles left out, by label, so tiles that come and go with the year (current streak) start in.
  const [hiddenTiles, setHiddenTiles] = useState<Set<string>>(() => new Set())
  const [parts, setParts] = useState<Set<Part>>(
    () => new Set<Part>(['readingTime', 'timeOfDay', 'weekday', 'pace', 'periods']),
  )
  const [readingView, setReadingView] = useState<ReadingTimeView>('heatmap')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const pictureRef = useRef<HTMLDivElement>(null)
  const titleId = useId()

  const title = customTitle ?? (year === null ? 'My reading' : `My reading in ${year}`)
  const width = SIZES.find((s) => s.value === size)?.width ?? 390
  const tiles = stats
    .filter((s) => !hiddenTiles.has(s.label))
    .map((s) => ({ ...s, info: undefined }))
  const first = view.events[0]
  const last = view.events[view.events.length - 1]
  const period = first ? `${formatDate(first.start)} – ${formatDate(last.start)}` : ''

  const toggleTile = (label: string) =>
    setHiddenTiles((old) => {
      const next = new Set(old)
      if (next.has(label)) next.delete(label)
      else next.add(label)
      return next
    })
  const togglePart = (part: Part) =>
    setParts((old) => {
      const next = new Set(old)
      if (next.has(part)) next.delete(part)
      else next.add(part)
      return next
    })

  const download = async () => {
    const el = pictureRef.current
    if (!el) return
    setBusy(true)
    setError(null)
    try {
      const blob = await elementToPng(el)
      downloadBlob(blob, `reading-${year ?? 'all-years'}-${size}.png`)
    } catch (e) {
      console.error(e)
      setError(e instanceof Error && e.message ? e.message : 'The picture could not be created.')
    } finally {
      setBusy(false)
    }
  }

  const empty = tiles.length === 0 && parts.size === 0 && !title.trim()

  return (
    <>
      <p className="back-link">
        <a href={dashboardHref}>← Back to the dashboard</a>
      </p>
      <div className="page-heading">
        <h1 ref={headingRef} tabIndex={-1}>
          Create an image
        </h1>
        <p className="muted">
          Choose what to show, then download it as a PNG picture. It's made on your device; nothing
          is uploaded.
        </p>
      </div>

      <div className="image-layout">
        <form className="image-options card" onSubmit={(e) => e.preventDefault()}>
          <fieldset className="option-group">
            <legend>Screen size</legend>
            <div className="segmented">
              {SIZES.map((s) => (
                <label key={s.value}>
                  <input
                    type="radio"
                    name="image-size"
                    value={s.value}
                    checked={size === s.value}
                    onChange={() => setSize(s.value)}
                  />
                  <span>{s.label}</span>
                </label>
              ))}
            </div>
          </fieldset>

          {years.length > 1 && <YearSelect years={years} value={year} onChange={onYearChange} />}

          <div className="title-field">
            <label htmlFor={titleId}>Title</label>
            <input
              id={titleId}
              type="text"
              value={title}
              onChange={(e) => setCustomTitle(e.target.value)}
            />
          </div>

          <fieldset className="option-group">
            <legend>Stat tiles</legend>
            <div className="option-actions">
              <button
                type="button"
                className="link-button"
                onClick={() => setHiddenTiles(new Set())}
              >
                Select all
              </button>
              <button
                type="button"
                className="link-button"
                onClick={() => setHiddenTiles(new Set(stats.map((s) => s.label)))}
              >
                Select none
              </button>
            </div>
            <ul className="check-list">
              {stats.map((s) => (
                <li key={s.label}>
                  <label className="check">
                    <input
                      type="checkbox"
                      checked={!hiddenTiles.has(s.label)}
                      onChange={() => toggleTile(s.label)}
                    />
                    {s.label}
                  </label>
                </li>
              ))}
            </ul>
          </fieldset>

          <fieldset className="option-group">
            <legend>Charts and tables</legend>
            <ul className="check-list">
              {PARTS.map((p) => (
                <li key={p.value}>
                  <label className="check">
                    <input
                      type="checkbox"
                      checked={parts.has(p.value)}
                      onChange={() => togglePart(p.value)}
                    />
                    {p.label}
                  </label>
                  {p.value === 'readingTime' && parts.has('readingTime') && (
                    <select
                      className="nested-select"
                      aria-label="Reading time view"
                      value={readingView}
                      onChange={(e) => setReadingView(e.target.value as ReadingTimeView)}
                    >
                      {READING_TIME_VIEWS.map((v) => (
                        <option key={v.value} value={v.value}>
                          {v.label}
                        </option>
                      ))}
                    </select>
                  )}
                </li>
              ))}
            </ul>
          </fieldset>

          <button
            type="button"
            className="button button-primary button-with-icon"
            onClick={download}
            disabled={busy || empty}
          >
            <Icon name="download" />
            {busy ? 'Creating image…' : 'Download image'}
          </button>
          {error && (
            <p className="alert" role="alert">
              {error}
            </p>
          )}
        </form>

        <section className="image-preview" aria-labelledby="preview-heading">
          <h2 id="preview-heading">Preview</h2>
          {/* Keyed by size: a fresh frame lays the charts out again, scrolled to the most recent end. */}
          <SnapshotFrame key={size} width={width} title="Preview of the image">
            <div ref={pictureRef} className={`snapshot snapshot-${size}`}>
              {title.trim() && (
                <header className="snapshot-header">
                  <h1>{title}</h1>
                  {period && <p>{period}</p>}
                </header>
              )}
              {tiles.length > 0 && <StatTiles stats={tiles} label="Reading overview" />}
              <div className="chart-grid">
                {parts.has('readingTime') && (
                  <div className="chart-wide">
                    <ReadingTimeChart key={readingView} events={view.events} view={readingView} />
                  </div>
                )}
                {parts.has('timeOfDay') && (
                  <div className={parts.has('weekday') ? undefined : 'chart-wide'}>
                    <TimeOfDayChart events={view.events} />
                  </div>
                )}
                {parts.has('weekday') && (
                  <div className={parts.has('timeOfDay') ? undefined : 'chart-wide'}>
                    <WeekdayChart events={view.events} />
                  </div>
                )}
                {parts.has('pace') && (
                  <div className="chart-wide">
                    <PaceChart curves={curves} />
                  </div>
                )}
                {parts.has('periods') && (
                  <div className="chart-wide">
                    <PeriodsChart spans={spans} />
                  </div>
                )}
              </div>
              {parts.has('books') && <BooksTable books={view.books} />}
            </div>
          </SnapshotFrame>
        </section>
      </div>
    </>
  )
}
