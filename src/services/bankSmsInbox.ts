import { fetchSmsIgnored } from './bankSmsIgnored'
import { planInboxSync, type InboxRow } from './bankSmsInboxPlan'
import { markBankSmsHandled, type BankSmsItem } from './bankSmsNative'
import { getBankSmsPrefs, updateBankSmsPrefs } from './bankSmsPrefs'
import type { ReviewedSms } from './bankSmsQueue'
import { reviewSms } from './bankSmsReview'
import { fetchSmsTemplates } from './bankSmsTemplates'
import { SMS_INBOX_HEADERS } from './sheetHeaders'
import { SMS_INBOX_SHEET } from './sheetNames'
import { appendSheetRow, deleteSheetRow, ensureSheetWithHeaders, fetchSheetRows } from './sheets'
import { hasPendingOutbox } from './syncOutbox'
import { fetchWalletAccounts } from './wallet'
import { getCurrency } from '../utils/formatMoney'

/**
 * The inbox is a mirror, not something the user did: it stays out of «گزارش فعالیت», and nothing
 * on this device reads it, so its rows do not reload every open page.
 */
const WRITE_OPTIONS = { skipActivity: true, skipRevision: true } as const

const KIND_LABEL = { matched: 'شناخته‌شده', ambiguous: 'چندحسابی', unknown: 'ناشناخته' } as const

const DIRECTION_LABEL = { debit: 'برداشت', credit: 'واریز' } as const

const cell = (value: number | null) => (value === null ? '' : String(value))

/** One row of «پیامک_ورودی»: the SMS as the phone read it, in `SMS_INBOX_HEADERS` order. */
export function inboxRowOf({ sms, result, amount, balance }: ReviewedSms, now: number): string[] {
  const parsed = result.kind === 'matched' || result.kind === 'ambiguous' ? result : null
  const accounts =
    result.kind === 'matched'
      ? result.accountId
      : result.kind === 'ambiguous'
      ? result.candidates.map(candidate => candidate.accountId).join(',')
      : ''

  return [
    sms.id,
    new Date(sms.receivedAt).toISOString(),
    sms.sender,
    sms.body,
    result.kind === 'irrelevant' ? '' : KIND_LABEL[result.kind],
    accounts,
    parsed ? DIRECTION_LABEL[parsed.direction] : '',
    cell(amount),
    cell(balance),
    parsed?.ref ?? '',
    new Date(now).toISOString()
  ]
}

export function parseInboxRow(row: string[], rowNumber: number): InboxRow | null {
  const id = String(row[0] ?? '').trim()

  return id ? { id, rowNumber, receivedAt: Date.parse(String(row[1] ?? '')) } : null
}

/**
 * Mirror the phone's queue into the personal book's «پیامک_ورودی» (see `planInboxSync`).
 * `pending` = the queue routed to this book. Returns whether SMS left the queue (refresh it).
 */
export async function syncSmsInbox(
  spreadsheetId: string,
  pending: BankSmsItem[],
  now = Date.now()
): Promise<boolean> {
  const [templates, ignored, accounts] = await Promise.all([
    fetchSmsTemplates(spreadsheetId),
    fetchSmsIgnored(spreadsheetId),
    fetchWalletAccounts(spreadsheetId)
  ])
  const prefs = getBankSmsPrefs()
  const reviewed = reviewSms(
    pending,
    templates,
    accounts,
    getCurrency(),
    prefs.refAccounts,
    ignored
  )

  await ensureSheetWithHeaders(spreadsheetId, SMS_INBOX_SHEET, SMS_INBOX_HEADERS)

  const rows = (await fetchSheetRows(spreadsheetId, SMS_INBOX_SHEET))
    .map((row, index) => parseInboxRow(row, index + 2))
    .filter((row): row is InboxRow => row !== null)
  const plan = planInboxSync(
    rows,
    reviewed,
    new Set(pending.map(sms => sms.id)),
    prefs.inboxUploaded[spreadsheetId] ?? {},
    now,
    !hasPendingOutbox(spreadsheetId)
  )
  // An append counts only once it was made: a pass cut short must not forget the rows it wrote.
  const uploaded = { ...plan.uploaded }

  for (const { sms } of plan.append) delete uploaded[sms.id]

  try {
    // Bottom-up so earlier deletes do not shift the rows still to delete; appends go below after.
    for (const row of [...plan.remove].sort((a, b) => b.rowNumber - a.rowNumber)) {
      await deleteSheetRow(spreadsheetId, SMS_INBOX_SHEET, row.rowNumber)
    }

    for (const entry of plan.append) {
      await appendSheetRow(spreadsheetId, SMS_INBOX_SHEET, inboxRowOf(entry, now), WRITE_OPTIONS)
      uploaded[entry.sms.id] = now
    }
  } finally {
    const all = getBankSmsPrefs().inboxUploaded

    updateBankSmsPrefs({ inboxUploaded: { ...all, [spreadsheetId]: uploaded } })
  }

  if (plan.handled.length) await markBankSmsHandled(plan.handled)

  return plan.handled.length > 0
}
