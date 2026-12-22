import type { ReactNode } from 'react'

import { useIsBuildingWorkspace } from '../../../hooks/useWorkspaceType'
import type { CategoryTreeNode, CategoryTreeType } from '../../../services/categoryTreeReport'
import type { PeriodBreakdown } from '../../../services/periodBreakdown'
import { categoryChange, monthlyAverage } from '../../../services/periodBreakdownText'
import { reportWords } from '../../../services/reportWording'
import MoneyText from '../../MoneyText'
import Card from '../../ui/Card'
import { categoryTreeChangeClass } from '../../ui/categoryTreeStyles'
import CategoryTreeSection from '../categoryTree/CategoryTreeSection'
import CategoryTreeToolbar from '../categoryTree/CategoryTreeToolbar'
import {
  useCategoryTreeExpansion,
  isCategoryExpandable
} from '../categoryTree/useCategoryTreeExpansion'

interface BlockProps {
  type: CategoryTreeType
  title: string
  nodes: CategoryTreeNode[]
  total: number
  rowNote: (node: CategoryTreeNode) => ReactNode
  /** No card around the block: it sits inside a card that already exists (a year's card). */
  bare: boolean
}

function BreakdownBlock({ type, title, nodes, total, rowNote, bare }: BlockProps) {
  const tree = useCategoryTreeExpansion(nodes)

  if (!nodes.length) return null

  const content = (
    <>
      <CategoryTreeToolbar
        allExpanded={tree.allExpanded}
        canToggleAll={tree.canToggleAll}
        count={nodes.length}
        onToggleAll={tree.toggleAll}
      />
      <CategoryTreeSection
        type={type}
        title={title}
        nodes={nodes}
        total={total}
        showHeader
        showCount={false}
        expandedIds={tree.expanded}
        isExpandable={isCategoryExpandable}
        onToggle={tree.toggleNode}
        rowNote={rowNote}
      />
    </>
  )

  return bare ? <div>{content}</div> : <Card>{content}</Card>
}

interface PeriodBreakdownCardsProps {
  breakdown: PeriodBreakdown
  /** A month compares each category with the month before; a year shows its monthly average. */
  compare: { kind: 'month' } | { kind: 'year'; activeMonths: number }
  bare?: boolean
}

/** «هزینه‌ها / درآمدها به تفکیک دسته»: categories with their subcategories, expense first. */
export default function PeriodBreakdownCards({
  breakdown,
  compare,
  bare = false
}: PeriodBreakdownCardsProps) {
  const words = reportWords(useIsBuildingWorkspace())

  const rowNote = (node: CategoryTreeNode): ReactNode => {
    if (compare.kind === 'year') {
      return (
        <>
          میانگین ماهانه <MoneyText amount={monthlyAverage(node.total, compare.activeMonths)} />
        </>
      )
    }

    const change = categoryChange(node, breakdown.previous)

    return change ? (
      <span className={categoryTreeChangeClass(change.tone)}>{change.text}</span>
    ) : null
  }

  return (
    <>
      <BreakdownBlock
        type="expense"
        title={`${words.expense} به تفکیک دسته`}
        nodes={breakdown.expense}
        total={breakdown.expenseTotal}
        rowNote={rowNote}
        bare={bare}
      />
      <BreakdownBlock
        type="income"
        title={`${words.income} به تفکیک دسته`}
        nodes={breakdown.income}
        total={breakdown.incomeTotal}
        rowNote={rowNote}
        bare={bare}
      />
    </>
  )
}
