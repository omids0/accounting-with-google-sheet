import { useState } from 'react'

import { getBankSmsPrefs, updateBankSmsPrefs } from '../../services/bankSmsPrefs'
import { useBankSmsStore } from '../../stores/bankSmsStore'
import ToggleSwitch from '../form/ToggleSwitch'
import {
  smsHintClass,
  smsSectionClass,
  smsSectionHeaderClass,
  smsSectionTitleClass
} from '../ui/bankSmsStyles'

/** ⚙ «ارسال پیامک به شیت»: the queue mirrored into «پیامک_ورودی» (on unless turned off). */
export default function SmsInboxSwitch() {
  const [on, setOn] = useState(() => getBankSmsPrefs().inboxEnabled)

  const change = (next: boolean) => {
    setOn(next)
    updateBankSmsPrefs({ inboxEnabled: next })
    // Turned on: send what is queued now instead of waiting for the next resume.
    if (next) void useBankSmsStore.getState().refresh()
  }

  return (
    <section className={smsSectionClass} aria-label="ارسال پیامک به شیت">
      <div className={smsSectionHeaderClass}>
        <h3 className={smsSectionTitleClass}>ارسال پیامک به شیت</h3>
        <ToggleSwitch checked={on} onChange={change} label="ارسال پیامک به شیت" />
      </div>
      <p className={smsHintClass}>
        {on
          ? 'پیامک‌های صف با هر بار باز شدن برنامه در تب «پیامک_ورودی» شیت می‌نشینند و بعد از ثبت یا نادیده از آن پاک می‌شوند؛ بی‌جواب‌ها بعد از ۳۰ روز. پیامک‌های پنهان هرگز فرستاده نمی‌شوند.'
          : 'خاموش است: پیامک تازه‌ای به شیت نمی‌رود و ردیف‌هایی که هست می‌مانند.'}
      </p>
    </section>
  )
}
