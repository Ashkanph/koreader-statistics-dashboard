import { dayKey } from './dates.ts'
import type { Book, Library, ReadingEvent } from './types.ts'

/** Share of a book that counts as read: readPages / pages, capped at 1. */
export function readProgress(readPages: number, pages: number): number {
  return pages > 0 ? Math.min(readPages / pages, 1) : 0
}

/** A book counts as fully read above 95% (an ideal way would be readPages >= pages). */
export function isFinished(progress: number): boolean {
  return progress > 0.95
}

/** When the book crossed the "finished" mark: the first read of the page that took it past 95%. */
export function finishedAt(firstReads: number[], pages: number): number | null {
  for (let i = 0; i < firstReads.length; i++) {
    if (isFinished(readProgress(i + 1, pages))) return firstReads[i]
  }
  return null
}

export interface BookActivity {
  totalTime: number
  firstRead: number
  lastRead: number
  readingDays: number
}

/** Reading time, first and last read, and reading days of each book, from sorted events. */
export function bookActivity(events: ReadingEvent[]): Map<number, BookActivity> {
  const result = new Map<number, BookActivity>()
  const days = new Map<number, Set<string>>()
  for (const e of events) {
    let a = result.get(e.bookId)
    let keys = days.get(e.bookId)
    if (!a || !keys) {
      a = { totalTime: 0, firstRead: e.start, lastRead: e.start, readingDays: 0 }
      keys = new Set()
      result.set(e.bookId, a)
      days.set(e.bookId, keys)
    }
    a.totalTime += e.duration
    a.lastRead = e.start
    keys.add(dayKey(e.start))
    a.readingDays = keys.size
  }
  return result
}

/** Unix timestamps (seconds) of local midnight on 1 January of the year and of the next one. */
export function yearRange(year: number): { start: number; end: number } {
  return {
    start: new Date(year, 0, 1).getTime() / 1000,
    end: new Date(year + 1, 0, 1).getTime() / 1000,
  }
}

/** Years with reading activity, most recent first. */
export function readingYears(events: ReadingEvent[]): number[] {
  const years = new Set<number>()
  for (const e of events) years.add(new Date(e.start * 1000).getFullYear())
  return [...years].sort((a, b) => b - a)
}

/**
 * The library as seen from one year: only that year's events, and only the books read in it.
 * Each book's time, days and first/last read cover the year; its read pages are the pages first
 * read during the year, and its progress and "finished" state are as of the end of the year.
 * `firstReads` is kept whole, so the reading pace curves still start where each book started.
 */
export function libraryForYear(library: Library, year: number): Library {
  const { start, end } = yearRange(year)
  const events = library.events.filter((e) => e.start >= start && e.start < end)
  const activity = bookActivity(events)
  const books: Book[] = []
  for (const book of library.books) {
    const a = activity.get(book.id)
    if (!a) continue
    const times = library.firstReads.get(book.id) ?? []
    const readByEnd = times.filter((t) => t < end).length
    const progress = readProgress(readByEnd, book.pages)
    books.push({
      ...book,
      readPages: times.filter((t) => t >= start && t < end).length,
      progress,
      finished: isFinished(progress),
      ...a,
    })
  }
  return { ...library, books, events }
}
