// Everything the dashboard shows for a year (or all years), shared with the image page.
import { useMemo } from 'react'
import type { Stat } from '../components/StatTiles/StatTiles.tsx'
import { formatDate, formatDuration, formatNumber, formatPercent } from './format.ts'
import { libraryForYear, readingYears, yearRange } from './library.ts'
import { HIGHLIGHTS_INFO, NOTES_INFO, PAGES_INFO, READ_BOOKS_INFO } from './statInfo.ts'
import { bookSpans, progressCurves, summarize, type Summary } from './stats.ts'
import type { Library } from './types.ts'

function days(n: number): string {
  return `${formatNumber(n)} ${n === 1 ? 'day' : 'days'}`
}

function stats(summary: Summary, year: number | null): Stat[] {
  // A streak "up to today" only makes sense when the period includes today.
  const showCurrentStreak = year === null || year === new Date().getFullYear()
  return [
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
}

export function useDashboard(library: Library, year: number | null) {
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
  return { years, view, summary, curves, spans, stats: stats(summary, year) }
}
