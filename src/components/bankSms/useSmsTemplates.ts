import { useCallback, useEffect, useState } from 'react'

import { useDataRefresh } from '../../hooks/useDataRefresh'
import { guessTemplate } from '../../services/bankSmsGuess'
import {
  createSmsIgnored,
  deleteSmsIgnored,
  fetchSmsIgnored,
  ignoredPartsFrom,
  type SmsIgnoredWithRow
} from '../../services/bankSmsIgnored'
import { sampleRefDigits } from '../../services/bankSmsMatch'
import { learnSmsRef } from '../../services/bankSmsPrefs'
import {
  createSmsTemplate,
  deleteSmsTemplate,
  fetchSmsTemplates,
  type SmsTemplateWithRow
} from '../../services/bankSmsTemplates'
import { getSettings } from '../../services/settings'
import { getActiveWorkspaceResolution } from '../../services/workspace'
import type { SmsTemplate } from '../../types'
import { requireSpreadsheetId } from '../../utils/authGuard'
import { confirmDelete } from '../../utils/confirmDelete'
import { haptic } from '../../utils/haptics'
import { handleSheetError } from '../../utils/sheetError'
import { showError, showSuccess } from '../../utils/toast'

/** Known to be a personal book: an unresolved type must not create «قالب_نادیده» in a building. */
const isPersonalBook = () => getActiveWorkspaceResolution() === 'personal'

/** All saved SMS templates of the current spreadsheet (and the ignored kinds), with add/remove. */
export function useSmsTemplates() {
  const [templates, setTemplates] = useState<SmsTemplateWithRow[]>([])
  const [ignored, setIgnored] = useState<SmsIgnoredWithRow[]>([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)

  const reload = useCallback(async () => {
    const spreadsheetId = getSettings()?.spreadsheetId

    if (!spreadsheetId) return

    setLoading(true)
    try {
      // Ignored kinds exist in personal books only; elsewhere nothing is hidden.
      const [saved, hidden] = await Promise.all([
        fetchSmsTemplates(spreadsheetId),
        isPersonalBook() ? fetchSmsIgnored(spreadsheetId) : []
      ])

      setTemplates(saved)
      setIgnored(hidden)
    } catch (err) {
      handleSheetError(err, { fallbackMessage: 'خطا در خواندن قالب‌های پیامک' })
    } finally {
      setLoading(false)
    }
  }, [])

  // Also after a sync: templates may arrive from another device or a revived write.
  const dataRevision = useDataRefresh()

  useEffect(() => {
    void reload()
  }, [reload, dataRevision])

  /** `sampleRef`: digits shown in the sample SMS, tied to the account on save. */
  const add = async ({
    sampleRef,
    ...input
  }: Omit<SmsTemplate, 'id' | 'createdAt'> & { sampleRef?: string }) => {
    const spreadsheetId = requireSpreadsheetId()

    if (!spreadsheetId) return null

    setSaving(true)
    try {
      const template = await createSmsTemplate(spreadsheetId, input)

      learnSmsRef(sampleRef, input.accountId)

      await reload()

      return template
    } catch (err) {
      handleSheetError(err, { fallbackMessage: 'خطا در ذخیره قالب پیامک' })

      return null
    } finally {
      setSaving(false)
    }
  }

  const remove = async (template: SmsTemplateWithRow) => {
    const spreadsheetId = requireSpreadsheetId()

    if (!spreadsheetId) return

    const confirmed = await confirmDelete({
      label: 'قالب پیامک',
      message:
        'پیامک‌هایی به این شکل دیگر خودکار شناخته نمی‌شوند؛ هر وقت خواستی می‌توانی دوباره قالب بسازی.'
    })

    if (!confirmed) return

    try {
      await deleteSmsTemplate(spreadsheetId, template.rowNumber)
      await reload()
    } catch (err) {
      handleSheetError(err, { fallbackMessage: 'خطا در حذف قالب پیامک' })
    }
  }

  /** Unknown SMS: the tapped number is the amount; SMS of the same shape are recognised once it is saved. */
  const teachAmount = async (body: string, tokenIndex: number, accountId: string) => {
    const guess = guessTemplate(body, templates, tokenIndex)
    const saved = await add({ ...guess, accountId, sampleRef: sampleRefDigits(guess.parts, body) })

    if (saved) {
      haptic('light')
      showSuccess('قالب ساخته شد؛ پیامک‌های هم‌شکل شناخته شدند')
    }
  }

  /** ⋯ «این نوع پیامک را دیگر نشان نده» on an unknown SMS; false when its start is too short. */
  const ignore = async (body: string): Promise<boolean> => {
    const spreadsheetId = requireSpreadsheetId()
    const parts = ignoredPartsFrom(body)

    if (!spreadsheetId) return false

    if (!parts) {
      showError('متن ثابت این پیامک کوتاه است؛ نمی‌شود نوعش را از بقیه جدا کرد. «نادیده» را بزنید.')

      return false
    }

    setSaving(true)
    try {
      await createSmsIgnored(spreadsheetId, parts)
      await reload()
      haptic('light')
      showSuccess('پیامک‌های این نوع دیگر نمایش داده نمی‌شوند؛ از ⚙ می‌شود برگرداند')

      return true
    } catch (err) {
      handleSheetError(err, { fallbackMessage: 'خطا در ذخیره پیامک نادیده' })

      return false
    } finally {
      setSaving(false)
    }
  }

  const unignore = async (item: SmsIgnoredWithRow) => {
    const spreadsheetId = requireSpreadsheetId()

    if (!spreadsheetId) return

    try {
      await deleteSmsIgnored(spreadsheetId, item.rowNumber)
      await reload()
      showSuccess('پیامک‌های تازهٔ این نوع دوباره نمایش داده می‌شوند')
    } catch (err) {
      handleSheetError(err, { fallbackMessage: 'خطا در برگرداندن پیامک نادیده' })
    }
  }

  const canIgnore = isPersonalBook()

  return {
    templates,
    ignored,
    canIgnore,
    loading,
    saving,
    reload,
    add,
    remove,
    teachAmount,
    ignore,
    unignore
  }
}
