import { describe, expect, it } from 'vitest'

import { fixtureAccount } from './bankSmsFixtures'
import { guessTemplate } from './bankSmsGuess'
import { matchSms } from './bankSmsMatch'
import type { BankSmsItem } from './bankSmsNative'
import { buildReviewItems, reviewSms } from './bankSmsQueue'
import { tokenizeSms } from './bankSmsText'
import type { SmsTemplate } from '../types'

/** Real SMS of one Saman → Blu transfer (2026-12-02), names and digits as the bank sent them. */
const BLU_CREDIT =
  'بلو واریز پول امید عزیز، 100,000,000ریال به حساب شما نشست. موجودی: 100,497,369 ریال ۸:۴۲ ۱۴۰۵.۰۹.۱۱'
const SAMAN_DEBIT =
  'بانك سامان برداشت مبلغ 100,000,000 انتقال وجه از 869-888-3217837-1 مانده 124,979,655 1405/9/11 08:42:51'

/** Both accounts hold only a card number; Saman's SMS names its account number instead. */
const accounts = [
  fixtureAccount('saman', { cardNumber: '6219861000004514' }),
  fixtureAccount('blu', { cardNumber: '6219860000001676' })
]
const templates: SmsTemplate[] = [
  { id: 'tSaman', createdAt: '', accountId: 'saman', ...guessTemplate(SAMAN_DEBIT) },
  { id: 'tBlu', createdAt: '', accountId: 'blu', ...guessTemplate(BLU_CREDIT) }
]
const BASE = new Date(2026, 11, 2, 8, 42).getTime()

function sms(id: string, body: string, receivedAt: number): BankSmsItem {
  return { id, sender: '+98700', body, receivedAt, source: 'live' }
}

function reviewPair(list: SmsTemplate[] = templates) {
  return reviewSms(
    [sms('s', SAMAN_DEBIT, BASE), sms('b', BLU_CREDIT, BASE + 30_000)],
    list,
    accounts,
    'toman'
  )
}

describe('own-account transfer of SMS whose digits name no saved number', () => {
  it('reads a dotted date as a date, not as an account reference', () => {
    const date = tokenizeSms('موجودی: 100 ریال 8:42 1405.09.11').at(-1)

    expect(date).toMatchObject({ kind: 'number', value: '1405.09.11', numberKind: 'date' })
    expect(tokenizeSms('از 205.8000.1234567.1').at(-1)).toMatchObject({ numberKind: 'ref' })
  })

  it('ignores a date a template saved earlier holds as its reference', () => {
    const old: SmsTemplate = {
      id: 'tBluOld',
      createdAt: '',
      accountId: 'blu',
      direction: 'credit',
      unit: 'rial',
      parts: [
        { kind: 'text', value: 'بلو واریز پول امید عزیز، ' },
        { kind: 'slot', role: 'amount' },
        { kind: 'text', value: 'ریال به حساب شما نشست. موجودی: ' },
        { kind: 'slot', role: 'balance' },
        { kind: 'text', value: ' ریال ' },
        { kind: 'slot', role: 'ignore' },
        { kind: 'text', value: ' ' },
        { kind: 'slot', role: 'accountRef' }
      ]
    }

    expect(matchSms(BLU_CREDIT, [old], accounts)).toMatchObject({
      kind: 'matched',
      accountId: 'blu',
      ref: ''
    })
  })

  it('pairs the debit and the credit into one transfer card', () => {
    expect(matchSms(SAMAN_DEBIT, templates, accounts)).toMatchObject({ kind: 'ambiguous' })
    expect(buildReviewItems(reviewPair(), [])).toMatchObject([
      {
        kind: 'transfer',
        // Saman's account number fits no saved number: the pair must not teach it.
        debit: { sms: { id: 's' }, amount: 10_000_000, result: { accountId: 'saman', ref: '' } },
        credit: { sms: { id: 'b' }, amount: 10_000_000, result: { accountId: 'blu' } }
      }
    ])
  })

  it('does not pair an SMS that fits several accounts', () => {
    const twice = [...templates, { ...templates[0], id: 'tSaman2', accountId: 'blu2' }]
    const reviewed = reviewSms(
      [sms('s', SAMAN_DEBIT, BASE), sms('b', BLU_CREDIT, BASE + 30_000)],
      twice,
      [...accounts, fixtureAccount('blu2', { cardNumber: '6037990000001111' })],
      'toman'
    )

    expect(buildReviewItems(reviewed, []).map(item => item.kind)).toEqual(['single', 'single'])
  })
})
