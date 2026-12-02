import { useSmsTemplates } from './useSmsTemplates'
import { ignoredLabel } from '../../services/bankSmsIgnored'
import {
  smsHintClass,
  smsSectionClass,
  smsSectionHeaderClass,
  smsSectionTitleClass,
  smsTemplateItemClass,
  smsTemplateListClass,
  smsTemplateTextClass
} from '../ui/bankSmsStyles'
import Button from '../ui/Button'

/** ⚙ «پیامک‌های پنهان»: kinds hidden from an unknown SMS card's ⋯, each one can come back. */
export default function SmsIgnoredSection() {
  const { ignored, loading, unignore } = useSmsTemplates()

  return (
    <section className={smsSectionClass} aria-label="پیامک‌های پنهان">
      <div className={smsSectionHeaderClass}>
        <h3 className={smsSectionTitleClass}>پیامک‌های پنهان</h3>
      </div>

      <p className={smsHintClass}>
        {ignored.length || loading
          ? 'پیامک‌هایی که این‌طور شروع می‌شوند نه در صف می‌آیند و نه به شیت می‌روند. با «نمایش دوباره» برمی‌گردند.'
          : 'هنوز نوعی پنهان نشده. روی کارت پیامک ناشناخته (مثل رمز پویا) ⋯ ← «این نوع پیامک را دیگر نشان نده» را بزنید.'}
      </p>

      {ignored.length > 0 && (
        <ul className={smsTemplateListClass}>
          {ignored.map(item => (
            <li key={item.id} className={smsTemplateItemClass}>
              <span className={smsTemplateTextClass}>{ignoredLabel(item.parts)}</span>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => void unignore(item)}
                aria-label={`نمایش دوباره: ${ignoredLabel(item.parts)}`}
              >
                نمایش دوباره
              </Button>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
