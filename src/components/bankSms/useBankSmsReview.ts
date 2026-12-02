import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router'

import { knownSubCategory } from './smsSubCategory'
import { useBankSmsContext } from './useBankSmsContext'
import { useBuildingSmsUnits } from './useBuildingSmsUnits'
import { useSmsChoices } from './useSmsChoices'
import { useSmsTemplates } from './useSmsTemplates'
import { useBuildingAccess } from '../../hooks/useBuildingAccess'
import type { LinkRecordInput } from '../../hooks/useLinkTarget'
import { useRoutedPendingSms } from '../../hooks/useRoutedPendingSms'
import { useUndoableDelete } from '../../hooks/useUndoableDelete'
import { getPathForTab } from '../../routes/paths'
import {
  confirmSmsEntry,
  confirmSmsEntryWithId,
  confirmSmsTransfer,
  dismissSms,
  smsLinkedRecord,
  suggestedSmsRecord,
  type ConfirmableSms,
  type SmsRecordInput
} from '../../services/bankSmsApply'
import { closeAsRecorded, smsCoverage } from '../../services/bankSmsCoverage'
import { buildBankSmsEntryState, type BankSmsEntryOptions } from '../../services/bankSmsEntry'
import { localLinkedRecords } from '../../services/bankSmsLinked'
import { matchSms } from '../../services/bankSmsMatch'
import { getBankSmsPrefs } from '../../services/bankSmsPrefs'
import { buildReviewItems, reviewSms, type BankSmsReviewItem } from '../../services/bankSmsQueue'
import type { SmsCategoryChoice, SmsCategorySuggestion } from '../../services/bankSmsSuggest'
import { confirmSmsVehicleExpense, type SmsVehicleInput } from '../../services/bankSmsVehicle'
import { readBridgePrefs } from '../../services/bridgePrefs'
import { personalBridgeId } from '../../services/bridgeTarget'
import type { SmsUnitInput } from '../../services/buildingSmsMatch'
import { payUnitFromSms } from '../../services/buildingSmsPayment'
import { useBankSmsStore } from '../../stores/bankSmsStore'
import { requireSpreadsheetId } from '../../utils/authGuard'
import { getCurrency } from '../../utils/formatMoney'
import { haptic } from '../../utils/haptics'
import { isLinkTargetCategory } from '../../utils/linkTargetKinds'
import { toPersianDigits } from '../../utils/normalizeDigits'
import { createRunGuard } from '../../utils/runGuard'
import { handleSheetError } from '../../utils/sheetError'
import { showError, showSuccess } from '../../utils/toast'
import { isVehicleExpenseCategory } from '../../utils/vehicleExpenseUtils'
import type { BuildingSetupData } from '../buildings/useBuildingSetupData'
import { VEHICLE_EXPENSE_CATEGORY } from '../vehicles/constants'

/** The card's category: the suggestion, or what the user picked instead (no `source`). */
export type SmsChoice = SmsCategoryChoice & Partial<Omit<SmsCategorySuggestion, 'category'>>

/**
 * Quiet time after an SMS action finished and the list shifted: a tap this soon cannot be an answer
 * to the new list (nobody reacts to a change in 0.3 s), only the second half of a double tap.
 */
const LIST_SHIFT_QUIET_MS = 300

export const smsRecordType = (entry: ConfirmableSms) =>
  entry.result.direction === 'debit' ? ('expense' as const) : ('income' as const)

/** Everything the «پیامک‌های بانکی» page shows and does. */
/** `sinceMs`: only SMS received from this moment on are listed (older ones stay queued). */
export function useBankSmsReview(sinceMs: number, building: BuildingSetupData | null = null) {
  const pending = useRoutedPendingSms()
  const queueLoading = useBankSmsStore(state => state.loading)
  const refresh = useBankSmsStore(state => state.refresh)
  const scanFrom = useBankSmsStore(state => state.scanFrom)
  const templatesApi = useSmsTemplates()
  const {
    accounts,
    ledger,
    recurring,
    transfers,
    loaded: accountsLoaded,
    reload: loadContext
  } = useBankSmsContext()
  const [noPair, setNoPair] = useState<ReadonlySet<string>>(new Set())
  const [busyKey, setBusyKey] = useState<string | null>(null)
  // One save/close at a time (the other cards are shown disabled meanwhile), and none for 0.3 s
  // after the list shifted: a double tap must not also close the next SMS that slides under the
  // finger (the second tap has no undo).
  const guard = useRef(createRunGuard(LIST_SHIFT_QUIET_MS)).current
  const [picked, setPicked] = useState<Record<string, SmsChoice>>({})
  const undoable = useUndoableDelete()
  const navigate = useNavigate()
  const { can } = useBuildingAccess()
  const units = useBuildingSmsUnits(building, accounts)

  useEffect(() => {
    void refresh()
  }, [refresh])

  const currency = getCurrency()
  const { templates, ignored, loading: templatesLoading } = templatesApi

  // Not bank-like (or a kind the user hid) and fitting no template: drop it from the native queue.
  useEffect(() => {
    if (templatesLoading) return

    const stale = pending
      .filter(sms => matchSms(sms.body, templates, accounts, {}, ignored).kind === 'irrelevant')
      .map(sms => sms.id)

    if (stale.length) void dismissSms(stale).then(() => refresh())
  }, [pending, templates, ignored, accounts, templatesLoading, refresh])

  const allItems = useMemo(() => {
    // Prefs change when a template is saved or an SMS confirmed, which also changes these deps.
    const reviewed = reviewSms(
      pending.filter(sms => sms.receivedAt >= sinceMs),
      templates,
      accounts,
      currency,
      getBankSmsPrefs().refAccounts,
      ignored
    )
    // Records that are a debt/receivable payment (local mirror; none in buildings and shared books),
    // and how much of each the SMS closed so far already covered.
    const linked = localLinkedRecords(reviewed, ledger)

    return buildReviewItems(
      reviewed,
      ledger,
      noPair,
      linked,
      smsCoverage(Date.now(), new Set(reviewed.map(item => item.sms.id))),
      transfers
    )
  }, [pending, sinceMs, templates, ignored, accounts, currency, ledger, noPair, transfers])
  // The SMS waiting out its «نادیده» undo window is already gone from the list.
  const items = allItems.filter(item => item.key !== undoable.pendingId)

  const { plainChoiceFor, choiceFor } = useSmsChoices(picked, { recurring, ledger }, pending, units)

  const titleOf = (accountId: string) =>
    accounts.find(account => account.id === accountId)?.title ?? 'حساب'

  const run = async (
    key: string,
    message: string,
    task: (spreadsheetId: string) => Promise<unknown>
  ) => {
    const spreadsheetId = requireSpreadsheetId()

    if (!spreadsheetId) return

    await guard.run(async () => {
      setBusyKey(key)
      try {
        await task(spreadsheetId)
        showSuccess(message)
        haptic('light')
      } catch (err) {
        haptic('error')
        handleSheetError(err, { fallbackMessage: 'خطا در ثبت تراکنش پیامکی' })
      } finally {
        // Also after a failure: part of the task may have been written already.
        await Promise.all([refresh(), loadContext()])
        setBusyKey(null)
      }
    })
  }

  const record = (entry: ConfirmableSms, choice: SmsChoice): SmsRecordInput =>
    suggestedSmsRecord(
      { ...choice, subCategory: knownSubCategory(smsRecordType(entry), choice) },
      titleOf(entry.result.accountId)
    )

  /** A building deposit paid for a unit: `payUnitFromSms` writes the record and the payment. */
  const payForUnit = (spreadsheetId: string, entry: ConfirmableSms, unit: SmsUnitInput) => {
    if (!can('record')) {
      showError('دسترسی ندارید')

      return Promise.resolve()
    }

    return payUnitFromSms(spreadsheetId, entry, {
      unit: { id: unit.id, number: unit.number },
      debtor: unit.debtorId ? { id: unit.debtorId, name: unit.name } : null,
      accountTitle: titleOf(entry.result.accountId),
      // Bridge B: the manager's own unit, with the remembered tick on (single pay and bulk alike).
      bridgeOwn: unit.me === true && personalBridgeId() !== null && readBridgePrefs().ownUnit
    })
  }

  const openEntry = (entry: ConfirmableSms, options: BankSmsEntryOptions = {}) => {
    const state = buildBankSmsEntryState(entry, options)

    navigate(getPathForTab('entry', { formType: state.bankSmsEntry.formType }), { state })
  }

  /** Saves a deposit/withdrawal with its round-6 category, or opens the form when unsure. */
  const incomeFlow = (entry: ConfirmableSms, probableDuplicate: boolean) => {
    const choice = plainChoiceFor(entry)

    // «خودرو» and «بدهی»/«طلب» need answers (vehicle, debt) that only the card and the form ask.
    if (
      probableDuplicate ||
      !choice ||
      isVehicleExpenseCategory(choice.category) ||
      isLinkTargetCategory(smsRecordType(entry), choice.category)
    ) {
      openEntry(entry, { choice })

      return
    }
    void run(entry.sms.id, `ثبت شد · ${choice.category}`, id =>
      confirmSmsEntry(id, entry, record(entry, choice))
    )
  }

  const payUnit = (entry: ConfirmableSms, unit: SmsUnitInput) =>
    run(entry.sms.id, `پرداخت واحد ${toPersianDigits(unit.number)} ثبت شد`, id =>
      payForUnit(id, entry, unit)
    )

  return {
    items,
    /** The building whose units deposits are matched to; null in a personal workspace. */
    building,
    accounts,
    /** The accounts were read once (there may be none). */
    accountsLoaded,
    busyKey,
    /** A «نادیده» is waiting out its undo toast (the SMS is already hidden). */
    dismissing: undoable.pendingId !== null,
    loading: queueLoading,
    templatesApi,
    refresh,
    scanFrom,
    choiceFor,
    pick: (smsId: string, choice: SmsChoice) => setPicked(prev => ({ ...prev, [smsId]: choice })),
    openEntry,
    offerFor: units.offerFor,
    /**
     * Swipe / table button. A deposit that is a unit's payment (card matched) pays the unit; one
     * with only an amount match opens the form (a unit has to be picked on the card).
     */
    primary: (entry: ConfirmableSms, probableDuplicate: boolean) => {
      const offer = units.offerFor(entry)

      if (!offer) return incomeFlow(entry, probableDuplicate)
      if (offer.kind === 'card' && !probableDuplicate)
        return void payUnit(entry, offer.candidate.unit)

      openEntry(entry, { choice: choiceFor(entry) })
    },
    /** The category a deposit would be saved with as plain income («درآمد دیگر» opens the form). */
    plainChoiceFor,
    payUnit,
    /**
     * «بدهی»/«طلب» saved from the card: the record, then (when one was picked) its payment on the
     * debt or receivable, right after the record exists. `link` never throws.
     */
    saveLinked: (
      entry: ConfirmableSms,
      choice: SmsChoice,
      link: (record: LinkRecordInput) => Promise<boolean>
    ) =>
      run(entry.sms.id, `ثبت شد · ${choice.category}`, id =>
        confirmSmsEntryWithId(id, entry, record(entry, choice), {
          afterRecord: async recordId => void (await link(smsLinkedRecord(entry, recordId)))
        })
      ),
    /** «خودرو» saved from the card, with the vehicle fields asked on it. */
    saveVehicle: (entry: ConfirmableSms, vehicle: SmsVehicleInput) =>
      run(entry.sms.id, `ثبت شد · ${VEHICLE_EXPENSE_CATEGORY}`, id =>
        confirmSmsVehicleExpense(id, entry, vehicle)
      ),
    balanceOnly: (entry: ConfirmableSms) =>
      run(entry.sms.id, 'موجودی به‌روز شد', id => confirmSmsEntry(id, entry, null)),
    confirmTransfer: (key: string, debit: ConfirmableSms, credit: ConfirmableSms) =>
      run(key, 'انتقال داخلی ثبت شد', id => confirmSmsTransfer(id, debit, credit)),
    /** «قبلاً ثبت شده»: leaves the list at once, nothing else changes. */
    alreadyRecorded: (key: string, ids: string[]) =>
      run(key, 'از لیست خارج شد', () => dismissSms(ids)),
    /** «قبلاً ثبت شده» on a transfer pair (legs recorded by hand): both SMS leave, each leg covers its record. */
    closeTransferAsRecorded: (item: Extract<BankSmsReviewItem, { kind: 'transfer' }>) =>
      run(item.key, 'از لیست خارج شد', () => closeAsRecorded(item)),
    /** The main button of a card whose record exists: the SMS leaves and stands for that record, whole or in part. */
    closeAsRecorded: (item: Extract<BankSmsReviewItem, { kind: 'single' }>) =>
      run(item.key, 'از لیست خارج شد', () => closeAsRecorded(item)),
    /** «نادیده» with a five-second «بازگردانی». */
    dismiss: (key: string, ids: string[]) =>
      void undoable.schedule({
        id: key,
        label: 'پیامک',
        message: 'پیامک نادیده گرفته شد',
        errorMessage: 'خطا در نادیده گرفتن پیامک',
        commit: async () => {
          await dismissSms(ids)
          await refresh()
        }
      }),
    splitTransfer: (ids: string[]) => setNoPair(prev => new Set([...prev, ...ids]))
  }
}

export type BankSmsReview = ReturnType<typeof useBankSmsReview>
