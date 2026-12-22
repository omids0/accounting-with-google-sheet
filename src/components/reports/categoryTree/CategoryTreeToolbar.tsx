import { formatPersianNumber } from '../../../utils/formatMoney'
import AppIcon from '../../AppIcon'
import {
  categoryTreeCaptionClass,
  categoryTreeToggleAllClass,
  categoryTreeToggleIconClass,
  categoryTreeToolbarClass
} from '../../ui/categoryTreeStyles'

/** «باز کردن همه» / «بستن همه» and the number of categories listed. */
export default function CategoryTreeToolbar({
  allExpanded,
  canToggleAll,
  count,
  onToggleAll
}: {
  allExpanded: boolean
  canToggleAll: boolean
  count: number
  onToggleAll: () => void
}) {
  return (
    <div className={categoryTreeToolbarClass}>
      <button
        type="button"
        className={categoryTreeToggleAllClass}
        onClick={onToggleAll}
        disabled={!canToggleAll}
        aria-label={allExpanded ? 'بستن همه دسته‌ها' : 'باز کردن همه دسته‌ها'}
      >
        <span className={categoryTreeToggleIconClass(allExpanded)} aria-hidden="true">
          <AppIcon name="chevron-down" size={14} />
        </span>
        {allExpanded ? 'بستن همه' : 'باز کردن همه'}
      </button>

      <p className={categoryTreeCaptionClass}>
        {formatPersianNumber(count, { useGrouping: false })} دسته
      </p>
    </div>
  )
}
