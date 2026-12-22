import { useCallback, useEffect, useMemo, useState } from 'react'

import { isCategoryExpandable, useCategoryTreeExpansion } from './useCategoryTreeExpansion'
import { exportCategoryTreeCsv, exportCategoryTreePdf } from '../../../services/categoryTreeExport'
import {
  loadCategoryTreeReport,
  sumCategoryTree,
  type CategoryTreeNode
} from '../../../services/categoryTreeReport'
import { getSettings, isConfigured } from '../../../services/settings'
import { requireAuth } from '../../../utils/authGuard'
import { runExport } from '../../../utils/exportFeedback'
import { handleSheetError } from '../../../utils/sheetError'
import { useReportDateFilter } from '../ReportToolbar'

export type CategoryTreeFilter = 'all' | 'income' | 'expense'

export function useCategoryTreeReport() {
  const [nodes, setNodes] = useState<CategoryTreeNode[]>([])

  const [loading, setLoading] = useState(false)

  const [typeFilter, setTypeFilter] = useState<CategoryTreeFilter>('all')

  const [exporting, setExporting] = useState(false)

  const { datePreset, customRange, handleDateFilterChange, dateRange } = useReportDateFilter()

  const visibleNodes = useMemo(
    () => (typeFilter === 'all' ? nodes : nodes.filter(node => node.type === typeFilter)),
    [nodes, typeFilter]
  )

  const { expanded, allExpanded, canToggleAll, toggleNode, toggleAll, collapseAll } =
    useCategoryTreeExpansion(visibleNodes)

  const load = useCallback(async () => {
    if (!isConfigured() || !requireAuth()) return

    const spreadsheetId = getSettings()?.spreadsheetId

    if (!spreadsheetId) return

    setLoading(true)
    try {
      const data = await loadCategoryTreeReport(spreadsheetId, dateRange)

      setNodes(data.nodes)
      collapseAll()
    } catch (err) {
      if (handleSheetError(err, { fallbackMessage: 'خطا در بارگذاری' })) return
    } finally {
      setLoading(false)
    }
  }, [dateRange.start, dateRange.end])

  useEffect(() => {
    load()
  }, [load])

  const incomeTotal = useMemo(() => sumCategoryTree(nodes, 'income'), [nodes])

  const expenseTotal = useMemo(() => sumCategoryTree(nodes, 'expense'), [nodes])

  const incomeNodes = useMemo(
    () => visibleNodes.filter(node => node.type === 'income'),
    [visibleNodes]
  )

  const expenseNodes = useMemo(
    () => visibleNodes.filter(node => node.type === 'expense'),
    [visibleNodes]
  )

  const exportCsv = useCallback(() => {
    void runExport(() => exportCategoryTreeCsv(visibleNodes), 'خطا در ساخت خروجی CSV', {
      empty: !visibleNodes.length
    })
  }, [visibleNodes])

  const exportPdf = useCallback(async () => {
    setExporting(true)
    try {
      await runExport(() => exportCategoryTreePdf(visibleNodes), 'خطا در ساخت خروجی PDF', {
        empty: !visibleNodes.length
      })
    } finally {
      setExporting(false)
    }
  }, [visibleNodes])

  return {
    nodes: visibleNodes,
    incomeNodes,
    expenseNodes,
    incomeTotal,
    expenseTotal,
    isExpandable: isCategoryExpandable,
    canToggleAll,
    loading,
    exporting,
    typeFilter,
    setTypeFilter,
    expanded,
    allExpanded,
    toggleNode,
    toggleAll,
    datePreset,
    customRange,
    handleDateFilterChange,
    load,
    exportCsv,
    exportPdf
  }
}
