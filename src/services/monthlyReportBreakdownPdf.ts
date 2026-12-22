import type { CategoryTreeNode } from './categoryTreeReport'
import type { PeriodBreakdown } from './periodBreakdown'
import { categoryChange, sharePercent } from './periodBreakdownText'
import { isOtherCategory } from '../utils/categoryOrdering'
import { formatMoney, formatPersianNumber } from '../utils/formatMoney'
import { escapeHtml, PDF_THEME } from '../utils/pdfRender'

/** A4 height at the PDF page width (794px), less the top padding of the page root. */
const FIRST_PAGE_HEIGHT_PX = 1095

export const MONTHLY_BREAKDOWN_STYLES = `
  .mr-page { min-height: ${FIRST_PAGE_HEIGHT_PX}px; }
  .mr-page2 { padding-top: 28px; }
  .mb-title { display: flex; justify-content: space-between; align-items: baseline;
    margin: 0 0 8px; padding-bottom: 6px; font-size: 15px; font-weight: 700; }
  .mb-title.income { border-bottom: 2px solid #059669; }
  .mb-title.expense { border-bottom: 2px solid ${PDF_THEME.danger}; }
  .mb-table { width: 100%; border-collapse: collapse; font-size: 12px; margin-bottom: 22px; }
  .mb-table th { padding: 4px 6px; font-weight: 400; color: ${PDF_THEME.textMuted};
    text-align: right; border-bottom: 1px solid ${PDF_THEME.border}; }
  .mb-table td { padding: 5px 6px; border-bottom: 1px solid ${PDF_THEME.border}; }
  .mb-cat td { font-weight: 700; background: #f8fafc; }
  .mb-sub td { color: #475569; }
  .mb-sub td:first-child { padding-right: 22px; }
  .mb-num { white-space: nowrap; }
  .mb-good { color: #047857; }
  .mb-bad { color: ${PDF_THEME.danger}; }
`

function percentText(part: number, whole: number): string {
  return `${formatPersianNumber(sharePercent(part, whole), { useGrouping: false })}٪`
}

function countText(count: number): string {
  return formatPersianNumber(count, { useGrouping: false })
}

function rowsOf(node: CategoryTreeNode, total: number, previous: Record<string, number>): string {
  const change = categoryChange(node, previous)

  const head = `<tr class="mb-cat"><td>${escapeHtml(node.category)}</td>
    <td class="mb-num">${percentText(node.total, total)}</td>
    <td class="mb-num">${countText(node.count)}</td>
    <td class="mb-num">${escapeHtml(formatMoney(node.total))}</td>
    ${
      change
        ? `<td class="${change.tone === 'flat' ? '' : `mb-${change.tone}`}">${escapeHtml(
            change.text
          )}</td>`
        : '<td></td>'
    }</tr>`

  // A lone «سایر» subcategory repeats its parent: nothing to open, nothing to list.
  const children =
    node.children.length === 1 && isOtherCategory(node.children[0].name)
      ? []
      : node.children.map(
          child => `<tr class="mb-sub"><td>${escapeHtml(child.name)}</td>
    <td class="mb-num">${percentText(child.total, node.total)}</td>
    <td class="mb-num">${countText(child.count)}</td>
    <td class="mb-num">${escapeHtml(formatMoney(child.total))}</td><td></td></tr>`
        )

  return head + children.join('')
}

function sectionHtml(
  title: string,
  tone: 'income' | 'expense',
  nodes: CategoryTreeNode[],
  total: number,
  previous: Record<string, number>
): string {
  if (!nodes.length) return ''

  const compare = Object.keys(previous).length > 0

  return `<div class="mb-title ${tone}"><span>${escapeHtml(title)}</span><span>${escapeHtml(
    formatMoney(total)
  )}</span></div>
  <table class="mb-table">
    <thead><tr><th>دسته</th><th>سهم</th><th>تعداد ثبت</th><th>مبلغ</th><th>${
      compare ? 'تغییر' : ''
    }</th></tr></thead>
    <tbody>${nodes.map(node => rowsOf(node, total, previous)).join('')}</tbody>
  </table>`
}

/** Page two of the monthly PDF: every category with its subcategories; '' when the month is empty. */
export function monthlyBreakdownHtml(
  breakdown: PeriodBreakdown,
  words: { income: string; expense: string }
): string {
  const { previous } = breakdown

  const body =
    sectionHtml(
      `${words.expense} به تفکیک دسته`,
      'expense',
      breakdown.expense,
      breakdown.expenseTotal,
      previous
    ) +
    sectionHtml(
      `${words.income} به تفکیک دسته`,
      'income',
      breakdown.income,
      breakdown.incomeTotal,
      previous
    )

  return body ? `<div class="mr-page2">${body}</div>` : ''
}
