import { useId, useMemo } from 'react'
import { BooksTable } from '../components/BooksTable.tsx'
import { ReadingCharts } from '../components/ReadingCharts.tsx'
import { StatTiles, type Stat } from '../components/StatTiles/StatTiles.tsx'
import { useFocusOnMount } from '../lib/focus.ts'
import { formatDate, formatDuration, formatNumber, formatPercent } from '../lib/format.ts'
import { HIGHLIGHTS_INFO, NOTES_INFO, PAGES_INFO, READ_BOOKS_INFO } from '../lib/statInfo.ts'
import { libraryForYear, readingYears, yearRange } from '../lib/library.ts'
import { bookSpans, progressCurves, summarize } from '../lib/stats.ts'
import type { Library } from '../lib/types.ts'

function days(n: number): string {
  return `${formatNumber(n)} ${n === 1 ? 'day' : 'days'}`
}

interface Props {
  library: Library
  /** Year to show, or null for all years. */
  year: number | null
  onYearChange: (year: number | null) => void
}

export function Dashboard({ library, year, onYearChange }: Props) {
  const headingRef = useFocusOnMount<HTMLHeadingElement>()
  const yearSelectId = useId()
  const years = useMemo(() => readingYears(library.events), [library])
  const view = useMemo(
    () => (year === null ? library : libraryForYear(library, year)),
    [library, year],
  )
  const summary = useMemo(
    () => summarize(view.books, view.events, year === null ? undefined : yearRange(year)),
    [view, year],
  )
  // In a year, the pace chart shows the books finished that year, from wherever they started.
  const curves = useMemo(() => {
    if (year === null) return progressCurves(view.books, library.firstReads)
    const { start, end } = yearRange(year)
    const finished = view.books.filter(
      (b) => b.finishedAt !== null && b.finishedAt >= start && b.finishedAt < end,
    )
    return progressCurves(finished, library.firstReads)
  }, [view, library.firstReads, year])
  const spans = useMemo(() => bookSpans(view.books, view.events), [view])
  // A streak "up to today" only makes sense when the period includes today.
  const showCurrentStreak = year === null || year === new Date().getFullYear()

  const stats: Stat[] = [
    { label: 'Books', icon: 'book', value: formatNumber(summary.books) },
    {
      label: 'Read books (more than 95%)',
      icon: 'book-check',
      value: formatNumber(summary.finishedBooks),
      detail: `${formatPercent(summary.books ? summary.finishedBooks / summary.books : 0)} of books`,
      info: READ_BOOKS_INFO,
    },
    {
      label: 'Total reading time',
      icon: 'clock',
      value: formatDuration(summary.totalTime),
      detail:
        year !== null
          ? `in ${year}`
          : summary.firstRead
            ? `since ${formatDate(summary.firstRead)}`
            : undefined,
    },
    {
      label: 'Pages read',
      icon: 'pages',
      value: formatNumber(summary.readPages),
      detail: year !== null ? `first read in ${year}` : undefined,
      info: PAGES_INFO,
    },
    {
      label: 'Reading days',
      icon: 'calendar',
      value: formatNumber(summary.readingDays),
      detail: summary.lastRead ? `last on ${formatDate(summary.lastRead)}` : undefined,
    },
    {
      label: 'Average per reading day',
      icon: 'gauge',
      value: formatDuration(summary.avgPerReadingDay),
    },
    {
      label: 'Average time per page',
      icon: 'stopwatch',
      value: formatDuration(summary.avgPerPage),
    },
    {
      label: 'Most reading in a day',
      icon: 'trophy',
      value: summary.bestDay ? formatDuration(summary.bestDay.seconds) : '—',
      detail: summary.bestDay ? formatDate(summary.bestDay.date) : undefined,
    },
    { label: 'Longest streak', icon: 'flame', value: days(summary.longestStreak) },
    ...(showCurrentStreak
      ? [{ label: 'Current streak', icon: 'bolt', value: days(summary.currentStreak) } as Stat]
      : []),
    {
      label: 'Highlights',
      icon: 'highlighter',
      value: formatNumber(summary.highlights),
      detail: year !== null ? `in books read in ${year}` : undefined,
      info: HIGHLIGHTS_INFO,
    },
    {
      label: 'Notes',
      icon: 'note',
      value: formatNumber(summary.notes),
      detail: year !== null ? `in books read in ${year}` : undefined,
      info: NOTES_INFO,
    },
  ]

  return (
    <>
      <div className="page-heading page-heading-with-filter">
        <div>
          <h1 ref={headingRef} tabIndex={-1}>
            {year === null ? 'Your reading' : `Your reading in ${year}`}
          </h1>
          <p className="muted">
            From <span className="file-name">{library.fileName}</span>
          </p>
        </div>
        {years.length > 1 && (
          // A separate label: wrapping the select would add the selected option to its name.
          <div className="year-filter">
            <label htmlFor={yearSelectId}>Year</label>
            <select
              id={yearSelectId}
              value={year ?? ''}
              onChange={(e) => onYearChange(e.target.value ? Number(e.target.value) : null)}
            >
              <option value="">All years</option>
              {years.map((y) => (
                <option key={y} value={y}>
                  {y}
                </option>
              ))}
            </select>
          </div>
        )}
      </div>

      <section className="section" aria-labelledby="overview-heading">
        <h2 id="overview-heading" className="visually-hidden">
          Overview
        </h2>
        <StatTiles stats={stats} label="Reading overview" />
      </section>

      {/* Keyed by year so the charts start fresh (heatmap view, scrolled to the end) for the new span. */}
      <ReadingCharts
        key={year ?? 'all'}
        events={view.events}
        idPrefix="all"
        curves={curves}
        spans={spans}
      />

      <BooksTable books={view.books} />
    </>
  )
}
