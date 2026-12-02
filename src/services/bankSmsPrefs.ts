import type { LearnedSmsRefs } from './bankSmsMatch'
import type { AccountBalanceState } from './bankSmsQueue'
import { DEFAULT_SMS_RANGE_DAYS } from './bankSmsRange'
import { getItem, setItem } from './storage'

/**
 * Device-level state for bank SMS capture. SMS only reach this phone; only the queue itself is
 * mirrored to the sheet («پیامک_ورودی», `bankSmsInbox`), none of this state.
 */
/** One SMS closed as a part of a payment record (see `bankSmsCoverage`). */
export interface SmsCoverageEntry {
  recordId: string
  amount: number
  /** Epoch ms of the close; old entries are dropped. */
  at: number
}

export interface BankSmsPrefs {
  enabled: boolean
  /** Inbox catch-up resumes from here (epoch ms). */
  lastScanAt: number
  /** Per account: which SMS the balance already includes (see `nextAccountBalance`). */
  balanceStates: Record<string, AccountBalanceState>
  /** Card/account digits seen in SMS → the account the user tied them to. */
  refAccounts: LearnedSmsRefs
  /** «Show SMS from» range on the page, in calendar days counting today. */
  viewDays: number
  /** Per template: the category last chosen for it, offered as the next default. */
  lastCategory: Record<string, { category: string; subCategory: string }>
  /** Per sender and type (`smsSenderKey`): the category last chosen for its SMS. */
  lastCategoryBySender: Record<string, { category: string; subCategory: string }>
  /** SMS id → the payment record it was closed as a part of. Nothing of it is in the sheet. */
  smsCoverage: Record<string, SmsCoverageEntry>
  /** «ارسال پیامک به شیت»: mirror the queue into the «پیامک_ورودی» tab of the personal book. */
  inboxEnabled: boolean
  /**
   * Spreadsheet id → (SMS id → epoch ms this phone put it in that book's inbox tab). Per book:
   * every personal book gets the unowned SMS, and one book's rows say nothing about another's.
   */
  inboxUploaded: Record<string, Record<string, number>>
}

export const BANK_SMS_PREFS_KEY = 'accounting_bank_sms'

const DEFAULT_PREFS: BankSmsPrefs = {
  enabled: false,
  lastScanAt: 0,
  balanceStates: {},
  refAccounts: {},
  viewDays: DEFAULT_SMS_RANGE_DAYS,
  lastCategory: {},
  lastCategoryBySender: {},
  smsCoverage: {},
  inboxEnabled: true,
  inboxUploaded: {}
}

export function getBankSmsPrefs(): BankSmsPrefs {
  return { ...DEFAULT_PREFS, ...getItem<Partial<BankSmsPrefs>>(BANK_SMS_PREFS_KEY) }
}

export function updateBankSmsPrefs(patch: Partial<BankSmsPrefs>): BankSmsPrefs {
  const next = { ...getBankSmsPrefs(), ...patch }

  setItem(BANK_SMS_PREFS_KEY, next)

  return next
}

/** Remember that SMS showing `ref` belong to `accountId`. */
export function learnSmsRef(ref: string | undefined, accountId: string): void {
  if (!ref || !accountId) return

  const prefs = getBankSmsPrefs()

  if (prefs.refAccounts[ref] === accountId) return

  updateBankSmsPrefs({ refAccounts: { ...prefs.refAccounts, [ref]: accountId } })
}
