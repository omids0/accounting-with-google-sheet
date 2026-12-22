import { describe, expect, it } from 'vitest'

import type { ChartsRecords } from './chartsData'
import { buildMonthlyReport } from './monthlyReport'
import { monthlyReportHtml } from './monthlyReportPdf'
import { buildPeriodBreakdown, yearMonthStats } from './periodBreakdown'
import { categoryChange, monthlyAverage, sharePercent } from './periodBreakdownText'
import { getJalaliMonthRange } from '../utils/dateRange'
import { jalaliToIso } from '../utils/jalaliDate'

const j = jalaliToIso

function rec(date: string, amount: number, category: string, subCategory = '') {
  return { values: { date, amount: String(amount), category, subCategory } }
}

const records: ChartsRecords = {
  incomeDateField: 'date',
  expenseDateField: 'date',
  incomeRecords: [
    rec(j(1405, 8, 5), 9_000_000, 'حقوق', 'پایه'),
    rec(j(1405, 9, 5), 9_500_000, 'حقوق', 'پایه')
  ],
  expenseRecords: [
    rec(j(1405, 8, 6), 1_000_000, 'خوراک', 'سوپرمارکت'),
    rec(j(1405, 9, 2), 1_500_000, 'خوراک', 'سوپرمارکت'),
    rec(j(1405, 9, 9), 500_000, 'خوراک', 'رستوران'),
    rec(j(1405, 9, 12), 700_000, 'حمل‌ونقل', ''),
    rec(j(1405, 10, 1), 999, 'خوراک', 'سوپرمارکت')
  ]
}

const range = getJalaliMonthRange('1405-09')!
const before = getJalaliMonthRange('1405-08')!

describe('buildPeriodBreakdown', () => {
  const breakdown = buildPeriodBreakdown(records, range, before)

  it('groups the month by category and subcategory, biggest first', () => {
    expect(breakdown.expense.map(node => [node.category, node.total, node.count])).toEqual([
      ['خوراک', 2_000_000, 2],
      ['حمل‌ونقل', 700_000, 1]
    ])
    expect(breakdown.expense[0].children.map(child => [child.name, child.total])).toEqual([
      ['سوپرمارکت', 1_500_000],
      ['رستوران', 500_000]
    ])
    expect(breakdown.expenseTotal).toBe(2_700_000)
    expect(breakdown.incomeTotal).toBe(9_500_000)
  })

  it('keeps last month totals by node id for the change column', () => {
    expect(breakdown.previous).toEqual({ 'expense:خوراک': 1_000_000, 'income:حقوق': 9_000_000 })
  })

  it('has no comparison without a previous range', () => {
    expect(buildPeriodBreakdown(records, range).previous).toEqual({})
  })
})

describe('categoryChange', () => {
  const previous = { 'expense:خوراک': 1_000_000, 'income:حقوق': 8_000_000 }

  it('reads more spending as bad and more income as good', () => {
    expect(
      categoryChange({ id: 'expense:خوراک', type: 'expense', total: 1_200_000 }, previous)
    ).toEqual({
      text: '↑ ۲۰٪ نسبت به ماه قبل',
      tone: 'bad'
    })
    expect(
      categoryChange({ id: 'income:حقوق', type: 'income', total: 6_000_000 }, previous)?.tone
    ).toBe('bad')
    expect(
      categoryChange({ id: 'income:حقوق', type: 'income', total: 10_000_000 }, previous)?.tone
    ).toBe('good')
    expect(
      categoryChange({ id: 'expense:خوراک', type: 'expense', total: 500_000 }, previous)?.tone
    ).toBe('good')
  })

  it('says «جدید» for a category last month lacked and stays silent without a last month', () => {
    expect(categoryChange({ id: 'expense:سفر', type: 'expense', total: 5 }, previous)).toEqual({
      text: 'جدید این ماه',
      tone: 'flat'
    })
    expect(categoryChange({ id: 'expense:سفر', type: 'expense', total: 5 }, {})).toBeNull()
  })

  it('reports an unchanged total as flat', () => {
    expect(
      categoryChange({ id: 'expense:خوراک', type: 'expense', total: 1_000_000 }, previous)
    ).toEqual({
      text: 'بدون تغییر',
      tone: 'flat'
    })
  })
})

describe('share and average', () => {
  it('rounds a share and guards an empty whole', () => {
    expect(sharePercent(1, 3)).toBe(33)
    expect(sharePercent(5, 0)).toBe(0)
  })

  it('averages over the months with data', () => {
    expect(monthlyAverage(1200, 12)).toBe(100)
    expect(monthlyAverage(1000, 0)).toBe(0)
  })
})

describe('yearMonthStats', () => {
  it('sums expense per month and counts months from the first record', () => {
    const stats = yearMonthStats(records, 1405)

    expect(stats.expenseByMonth.slice(7, 10)).toEqual([1_000_000, 2_700_000, 999])
    expect(stats.activeMonths).toBe(5)
  })

  it('counts twelve months for a year without records', () => {
    expect(yearMonthStats(records, 1399).activeMonths).toBe(12)
  })
})

describe('monthly report PDF', () => {
  const input = {
    records,
    budgets: [],
    installmentPlans: [],
    checks: [],
    snapshots: []
  }

  it('moves categories to a second page with every subcategory', () => {
    const html = monthlyReportHtml(buildMonthlyReport('1405-09', input), null)

    expect(html).toContain('mr-page2')
    expect(html).toContain('سوپرمارکت')
    expect(html).toContain('رستوران')
    expect(html).toContain('↑')
  })

  it('stays one page for a month without records', () => {
    const html = monthlyReportHtml(buildMonthlyReport('1405-03', input), null)

    expect(html).not.toContain('mr-page2')
    expect(html).not.toContain('mr-page"')
  })
})
