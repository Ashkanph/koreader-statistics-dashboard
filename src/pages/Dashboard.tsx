import { BooksTable } from '../components/BooksTable.tsx'
import { Icon } from '../components/Icon.tsx'
import { ReadingCharts } from '../components/ReadingCharts.tsx'
import { StatTiles } from '../components/StatTiles/StatTiles.tsx'
import { YearSelect } from '../components/YearSelect.tsx'
import { useDashboard } from '../lib/dashboard.ts'
import { useFocusOnMount } from '../lib/focus.ts'
import { imageHref } from '../lib/router.ts'
import type { Library } from '../lib/types.ts'

interface Props {
  library: Library
  /** Year to show, or null for all years. */
  year: number | null
  onYearChange: (year: number | null) => void
}

export function Dashboard({ library, year, onYearChange }: Props) {
  const headingRef = useFocusOnMount<HTMLHeadingElement>()
  const { years, view, curves, spans, stats } = useDashboard(library, year)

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
        <div className="page-heading-actions">
          {years.length > 1 && <YearSelect years={years} value={year} onChange={onYearChange} />}
          <a href={imageHref} className="button">
            <Icon name="image" />
            Create image
          </a>
        </div>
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
