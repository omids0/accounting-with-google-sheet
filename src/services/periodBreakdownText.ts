import type { CategoryTreeNode } from './categoryTreeReport'
import { formatPersianNumber } from '../utils/formatMoney'

/** How a category moved against last month; `tone` says whether that is good news for the user. */
export interface CategoryChange {
  text: string
  tone: 'good' | 'bad' | 'flat'
}

/** Whole percent a part is of its whole (0 without a whole), capped at 100. */
export function sharePercent(part: number, whole: number): number {
  if (whole <= 0) return 0

  return Math.min(100, Math.round((part / whole) * 100))
}

/**
 * «↑ ۱۲٪ نسبت به ماه قبل». More spending is bad news and more income is good news. Null when last
 * month has no records at all (the first month of a book): a note on every row would only be noise.
 */
export function categoryChange(
  node: Pick<CategoryTreeNode, 'id' | 'type' | 'total'>,
  previous: Record<string, number>
): CategoryChange | null {
  if (!Object.keys(previous).length) return null

  const before = previous[node.id]

  if (!(before > 0)) return { text: 'جدید این ماه', tone: 'flat' }

  const percent = Math.round(((node.total - before) / before) * 100)

  if (percent === 0) return { text: 'بدون تغییر', tone: 'flat' }

  const up = percent > 0

  const good = node.type === 'income' ? up : !up

  return {
    text: `${up ? '↑' : '↓'} ${formatPersianNumber(Math.abs(percent), {
      useGrouping: false
    })}٪ نسبت به ماه قبل`,
    tone: good ? 'good' : 'bad'
  }
}

/** The monthly average of a year's category over the months the year has data for. */
export function monthlyAverage(total: number, months: number): number {
  return months > 0 ? Math.round(total / months) : 0
}
