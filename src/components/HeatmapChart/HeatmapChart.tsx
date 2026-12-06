import {
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent,
} from 'react'
import { daysBetween, startOfWeek } from '../../lib/dates.ts'
import { formatDuration } from '../../lib/format.ts'
import { heatLevel, heatThresholds, type Bucket } from '../../lib/stats.ts'
import './heatmap-chart.css'

interface Props {
  title: string
  description: string
  /** Daily buckets, one per calendar day from the first to the last reading day. */
  days: Bucket[]
}

const GAP = 3
/** Cells shrink to this before the chart scrolls sideways instead. */
const MIN_CELL = 10
const MAX_CELL = 16
const MONTH_H = 20
const WEEKDAY_W = 32
/** Padding of the scroll box (heatmap-chart.css), so the active day's outline isn't clipped. */
const INSET = 2
/** Rough width of one character of an 11px tick label, to tell whether a label fits. */
const LABEL_CHAR_W = 7

const longDay = new Intl.DateTimeFormat(undefined, {
  weekday: 'long',
  year: 'numeric',
  month: 'long',
  day: 'numeric',
})
const monthLabel = new Intl.DateTimeFormat(undefined, { month: 'short' })
const monthYearLabel = new Intl.DateTimeFormat(undefined, { month: 'short', year: 'numeric' })
const weekdayShort = new Intl.DateTimeFormat(undefined, { weekday: 'short' })

// 2024-01-01 was a Monday. Label every other row, like most calendar heatmaps.
const WEEKDAY_LABELS = [0, 2, 4].map((row) => ({
  row,
  label: weekdayShort.format(new Date(2024, 0, 1 + row)),
}))

function levelLabels(thresholds: number[]): string[] {
  const [a, b, c] = thresholds.map(formatDuration)
  return ['No reading', `Under ${a}`, `${a}–${b}`, `${b}–${c}`, `${c} or more`]
}

export function HeatmapChart({ title, description, days }: Props) {
  const frameRef = useRef<HTMLDivElement>(null)
  const scrollRef = useRef<HTMLDivElement>(null)
  const scrolledToEnd = useRef(false)
  const [width, setWidth] = useState(0)
  const [scrollLeft, setScrollLeft] = useState(0)
  const [active, setActive] = useState<number | null>(null)
  const [tableOpen, setTableOpen] = useState(false)
  const titleId = useId()
  const descId = useId()
  const hintId = useId()
  const legendId = useId()

  useEffect(() => {
    const el = frameRef.current
    if (!el) return
    const observer = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width))
    observer.observe(el)
    return () => observer.disconnect()
  }, [])

  const n = days.length
  const gridStart = useMemo(() => startOfWeek(days.length ? days[0].start : new Date()), [days])
  /** Days between the Monday of the first column and the first day with data. */
  const lead = n ? daysBetween(gridStart, days[0].start) : 0
  const weeks = Math.max(1, Math.ceil((lead + n) / 7))
  const cell = Math.min(
    MAX_CELL,
    Math.max(MIN_CELL, Math.floor((width - WEEKDAY_W - 2 * INSET) / weeks) - GAP),
  )
  const pitch = cell + GAP
  const plotW = weeks * pitch
  const height = MONTH_H + 7 * pitch - GAP

  const thresholds = useMemo(() => heatThresholds(days.map((d) => d.seconds)), [days])
  const labels = levelLabels(thresholds)

  const position = (i: number) => {
    const offset = lead + i
    return { col: Math.floor(offset / 7), row: offset % 7 }
  }

  const months = useMemo(() => {
    const result: { col: number; label: string }[] = []
    days.forEach((d, i) => {
      const date = d.start
      // The first partial month gets a label only if it has room before the next one.
      const isFirst = i === 0 && date.getDate() <= 21
      if (!isFirst && date.getDate() !== 1) return
      const withYear = result.length === 0 || date.getMonth() === 0
      result.push({
        col: Math.floor((lead + i) / 7),
        label: (withYear ? monthYearLabel : monthLabel).format(date),
      })
    })
    return result
  }, [days, lead])

  // Thousands of cells: build them once per layout, not on every pointer move.
  const cells = useMemo(
    () =>
      days.map((d, i) => {
        const offset = lead + i
        return (
          <rect
            key={i}
            className={`heatmap-cell level-${heatLevel(d.seconds, thresholds)}`}
            x={Math.floor(offset / 7) * pitch}
            y={MONTH_H + (offset % 7) * pitch}
            width={cell}
            height={cell}
            rx={2}
          />
        )
      }),
    [days, lead, thresholds, pitch, cell],
  )

  // Open on the most recent weeks, which are at the right end.
  useLayoutEffect(() => {
    const el = scrollRef.current
    if (!el || width === 0 || scrolledToEnd.current) return
    scrolledToEnd.current = true
    el.scrollLeft = el.scrollWidth
    setScrollLeft(el.scrollLeft)
  }, [width])

  const scrollIntoView = (i: number) => {
    const el = scrollRef.current
    if (!el) return
    const x = position(i).col * pitch
    if (x < el.scrollLeft) el.scrollLeft = Math.max(0, x - pitch)
    else if (x + cell > el.scrollLeft + el.clientWidth)
      el.scrollLeft = x + cell - el.clientWidth + pitch
  }

  const onKeyDown = (event: KeyboardEvent) => {
    if (!n) return
    const delta: Record<string, number> = {
      ArrowUp: -1,
      ArrowDown: 1,
      ArrowLeft: -7,
      ArrowRight: 7,
    }
    let next: number | null = null
    if (event.key in delta) {
      // The first key press starts on the most recent day, which is in view.
      next = active === null ? n - 1 : Math.min(n - 1, Math.max(0, active + delta[event.key]))
    } else if (event.key === 'Home') next = 0
    else if (event.key === 'End') next = n - 1
    if (next === null) return
    event.preventDefault()
    setActive(next)
    scrollIntoView(next)
  }

  const onPointerMove = (event: PointerEvent<SVGSVGElement>) => {
    const rect = event.currentTarget.getBoundingClientRect()
    const col = Math.floor((event.clientX - rect.left) / pitch)
    const row = Math.floor((event.clientY - rect.top - MONTH_H) / pitch)
    const i = col * 7 + row - lead
    setActive(row >= 0 && row < 7 && i >= 0 && i < n ? i : null)
  }

  const activeDay = active !== null ? days[active] : undefined
  const activePos = active !== null ? position(active) : null
  const tooltipX = activePos ? WEEKDAY_W + INSET + activePos.col * pitch + cell / 2 - scrollLeft : 0
  const tooltipVisible = activePos && tooltipX >= WEEKDAY_W && tooltipX <= width
  const tooltipAlign = tooltipX < width * 0.2 ? 'start' : tooltipX > width * 0.8 ? 'end' : 'center'
  const readingDays = days.filter((d) => d.seconds > 0)

  return (
    <figure className="chart card heatmap-chart">
      <figcaption>
        <h3 id={titleId}>{title}</h3>
        <p id={descId} className="chart-description">
          {description}
        </p>
      </figcaption>

      {n === 0 ? (
        <p className="chart-empty">No reading activity yet.</p>
      ) : (
        <>
          <div ref={frameRef} className="heatmap-frame">
            <svg className="heatmap-weekdays" width={WEEKDAY_W} height={height} aria-hidden="true">
              {WEEKDAY_LABELS.map(({ row, label }) => (
                <text
                  key={row}
                  className="chart-tick"
                  x={0}
                  y={MONTH_H + row * pitch + cell / 2}
                  dy="0.32em"
                >
                  {label}
                </text>
              ))}
            </svg>
            <div
              ref={scrollRef}
              className="heatmap-scroll"
              tabIndex={0}
              role="group"
              aria-labelledby={titleId}
              aria-describedby={`${descId} ${legendId} ${hintId}`}
              aria-roledescription="calendar heatmap"
              onKeyDown={onKeyDown}
              onScroll={(e) => setScrollLeft(e.currentTarget.scrollLeft)}
              onBlur={() => setActive(null)}
              onPointerLeave={() => setActive(null)}
            >
              {width > 0 && (
                <svg width={plotW} height={height} aria-hidden="true" onPointerMove={onPointerMove}>
                  {months.map((m) => {
                    // A label near the end would run past the grid and be clipped: end it at
                    // the grid's edge instead.
                    const overflows = m.col * pitch + m.label.length * LABEL_CHAR_W > plotW
                    return (
                      <text
                        key={m.col}
                        className="chart-tick"
                        x={overflows ? plotW : m.col * pitch}
                        y={MONTH_H - 8}
                        textAnchor={overflows ? 'end' : 'start'}
                      >
                        {m.label}
                      </text>
                    )
                  })}
                  {cells}
                  {activePos && (
                    <rect
                      className="heatmap-active"
                      x={activePos.col * pitch - 1}
                      y={MONTH_H + activePos.row * pitch - 1}
                      width={cell + 2}
                      height={cell + 2}
                      rx={3}
                    />
                  )}
                </svg>
              )}
            </div>

            {activeDay && activePos && tooltipVisible && (
              <div
                className={`chart-tooltip align-${tooltipAlign}`}
                style={{ left: tooltipX, top: INSET + MONTH_H + activePos.row * pitch }}
                aria-hidden="true"
              >
                <strong>
                  {activeDay.seconds > 0 ? formatDuration(activeDay.seconds) : 'No reading'}
                </strong>
                <span>{longDay.format(activeDay.start)}</span>
              </div>
            )}
          </div>

          <ul id={legendId} className="heatmap-legend" aria-label="Color key">
            {labels.map((label, level) => (
              <li key={level}>
                <svg width={12} height={12} aria-hidden="true">
                  <rect className={`heatmap-cell level-${level}`} width={12} height={12} rx={2} />
                </svg>
                {label}
              </li>
            ))}
          </ul>

          <p id={hintId} className="visually-hidden">
            Use the arrow keys to move between days: up and down for the previous and next day, left
            and right for the previous and next week. Or open the data table below.
          </p>
          <p className="visually-hidden" aria-live="polite">
            {activeDay
              ? `${longDay.format(activeDay.start)}: ${
                  activeDay.seconds > 0 ? formatDuration(activeDay.seconds) : 'no reading'
                }`
              : ''}
          </p>

          <details className="chart-table" onToggle={(e) => setTableOpen(e.currentTarget.open)}>
            <summary>Show data table</summary>
            {tableOpen && (
              <div className="table-scroll" tabIndex={0} role="region" aria-label={`${title} data`}>
                <table className="data-table">
                  <caption className="visually-hidden">Days with reading</caption>
                  <thead>
                    <tr>
                      <th scope="col">Day</th>
                      <th scope="col" className="num">
                        Reading time
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {readingDays.map((d) => (
                      <tr key={d.key}>
                        <th scope="row">{longDay.format(d.start)}</th>
                        <td className="num">{formatDuration(d.seconds)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </details>
        </>
      )}
    </figure>
  )
}
