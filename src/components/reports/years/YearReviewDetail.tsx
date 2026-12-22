import { reportWords } from '../../../services/reportWording'
import type { YearReview } from '../../../services/yearReview'
import { buildJalaliMonthKey } from '../../../utils/dateRange'
import { periodReportSectionClass, yearDetailClass } from '../../ui/periodReportStyles'
import PeriodBreakdownCards from '../breakdown/PeriodBreakdownCards'
import LineItemMonthBars from '../lineItems/LineItemMonthBars'

/** «جزئیات سال»: expense of each month, then every category with its subcategories. */
export default function YearReviewDetail({ review }: { review: YearReview }) {
  const words = reportWords()

  const history = review.expenseByMonth.map((total, index) => ({
    month: buildJalaliMonthKey(review.year, index + 1),
    total
  }))

  return (
    <div className={yearDetailClass} id={`year-detail-${review.year}`}>
      <h3 className={periodReportSectionClass}>{words.expense} هر ماه</h3>
      <LineItemMonthBars history={history} tone="expense" label={`${words.expense} هر ماه`} />
      <PeriodBreakdownCards
        breakdown={review.breakdown}
        compare={{ kind: 'year', activeMonths: review.activeMonths }}
        bare
      />
    </div>
  )
}
