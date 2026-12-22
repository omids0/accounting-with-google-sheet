import { useCallback, useMemo, useState } from 'react'

import type { CategoryTreeNode } from '../../../services/categoryTreeReport'
import { isOtherCategory } from '../../../utils/categoryOrdering'

/** A category whose only subcategory is the «سایر» fallback has nothing to open. */
export function isCategoryExpandable(node: CategoryTreeNode): boolean {
  if (node.children.length > 1) return true

  return node.children.length === 1 && !isOtherCategory(node.children[0].name)
}

/** Which categories of `nodes` are open, with «باز کردن همه» / «بستن همه». */
export function useCategoryTreeExpansion(nodes: CategoryTreeNode[]) {
  const [expandedIds, setExpandedIds] = useState<string[]>([])

  const expandableNodes = useMemo(() => nodes.filter(isCategoryExpandable), [nodes])

  const expanded = useMemo(() => new Set(expandedIds), [expandedIds])

  const allExpanded =
    expandableNodes.length > 0 && expandableNodes.every(node => expanded.has(node.id))

  const toggleNode = useCallback((id: string) => {
    setExpandedIds(current =>
      current.includes(id) ? current.filter(item => item !== id) : [...current, id]
    )
  }, [])

  const toggleAll = useCallback(() => {
    setExpandedIds(allExpanded ? [] : expandableNodes.map(node => node.id))
  }, [allExpanded, expandableNodes])

  const collapseAll = useCallback(() => setExpandedIds([]), [])

  return {
    expanded,
    allExpanded,
    canToggleAll: expandableNodes.length > 0,
    toggleNode,
    toggleAll,
    collapseAll
  }
}
