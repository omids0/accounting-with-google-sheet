import {
  buildCategoryTree,
  sumCategoryTree,
  type CategoryTreeEntry,
  type CategoryTreeNode,
  type CategoryTreeType
} from './categoryTreeReport'
import type { ChartsRecords } from './chartsData'
import { filterByDateRange } from './dashboardAggregation'
import { SUBCATEGORY_FIELD_ID } from '../components/form/fieldUtils'
import { getJalaliMonthKey, type DateRange } from '../utils/dateRange'
import { parseNumeric } from '../utils/parseNumeric'
import { normalizeSheetDate } from '../utils/sheetValues'

/** Income and expense of one period by category and subcategory (the «درختواره» shape). */
export interface PeriodBreakdown {
  income: CategoryTreeNode[]
  expense: CategoryTreeNode[]
  incomeTotal: number
  expenseTotal: number
  /** Node id (`type:category`) → the same category's total in the comparison period; empty without one. */
  previous: Record<string, number>
}

type SheetRecord = { values: Record<string, string> }

function entriesOf(
  records: SheetRecord[],
  range: DateRange,
  dateField: string,
  type: CategoryTreeType
): CategoryTreeEntry[] {
  return filterByDateRange(records, range, dateField).map(record => ({
    type,
    category: record.values.category ?? '',
    subCategory: record.values[SUBCATEGORY_FIELD_ID] ?? '',
    amount: parseNumeric(record.values.amount)
  }))
}

function treeOf(records: ChartsRecords, range: DateRange): CategoryTreeNode[] {
  return buildCategoryTree([
    ...entriesOf(records.incomeRecords, range, records.incomeDateField, 'income'),
    ...entriesOf(records.expenseRecords, range, records.expenseDateField, 'expense')
  ])
}

/** Category tree of `range`; `previousRange` (the month before) fills `previous` for the change column. */
export function buildPeriodBreakdown(
  records: ChartsRecords,
  range: DateRange,
  previousRange?: DateRange
): PeriodBreakdown {
  const nodes = treeOf(records, range)

  const previous: Record<string, number> = {}

  if (previousRange) {
    for (const node of treeOf(records, previousRange)) previous[node.id] = node.total
  }

  return {
    income: nodes.filter(node => node.type === 'income'),
    expense: nodes.filter(node => node.type === 'expense'),
    incomeTotal: sumCategoryTree(nodes, 'income'),
    expenseTotal: sumCategoryTree(nodes, 'expense'),
    previous
  }
}

/** A year's expense per month (index 0 = Farvardin) and the months since its first record. */
export interface YearMonthStats {
  expenseByMonth: number[]
  /** 12 for a full year; fewer when the first record of the year is later than Farvardin. */
  activeMonths: number
}

export function yearMonthStats(records: ChartsRecords, year: number): YearMonthStats {
  const expenseByMonth = Array.from({ length: 12 }, () => 0)

  let first = 13

  const visit = (list: SheetRecord[], dateField: string, isExpense: boolean) => {
    for (const record of list) {
      const date = normalizeSheetDate(record.values[dateField] ?? '')

      if (!date) continue

      const [recordYear, month] = getJalaliMonthKey(date).split('-').map(Number)

      if (recordYear !== year || !(month >= 1 && month <= 12)) continue

      first = Math.min(first, month)

      if (isExpense) expenseByMonth[month - 1] += parseNumeric(record.values.amount)
    }
  }

  visit(records.incomeRecords, records.incomeDateField, false)
  visit(records.expenseRecords, records.expenseDateField, true)

  return { expenseByMonth, activeMonths: first > 12 ? 12 : 13 - first }
}
