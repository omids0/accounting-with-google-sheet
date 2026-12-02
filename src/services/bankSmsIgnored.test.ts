import { describe, expect, it } from 'vitest'

import { fixtureAccount } from './bankSmsFixtures'
import { guessTemplate } from './bankSmsGuess'
import { ignoredLabel, ignoredPartsFrom } from './bankSmsIgnored'
import { matchSms } from './bankSmsMatch'
import type { SmsIgnoredTemplate, SmsTemplate } from '../types'

const OTP = 'بانک سامان\nرمز دوم پویا: 654321\nمبلغ: 1,000,000 ریال\nپذیرنده: فروشگاه الف'
const NEXT_OTP = 'بانک سامان\nرمز دوم پویا: 112233\nمبلغ: 25,000 ریال\nپذیرنده: کافه ب'
const DEBIT = 'بانک سامان برداشت مبلغ 100,000 انتقال وجه از 869-888-3217837-1 مانده 124,979'

function hidden(raw: string): SmsIgnoredTemplate {
  const parts = ignoredPartsFrom(raw)

  if (!parts) throw new Error('expected parts')

  return { id: 'i1', createdAt: '', parts }
}

describe('hidden SMS kinds', () => {
  it('keeps the start up to the first number, never the code itself', () => {
    const parts = ignoredPartsFrom(OTP)

    expect(parts?.at(-1)).toEqual({ kind: 'slot', role: 'ignore' })
    expect(JSON.stringify(parts)).not.toContain('654321')
    expect(ignoredLabel(parts ?? [])).toBe('بانک سامان رمز دوم پویا: •••')
  })

  it('refuses a start too short to tell one kind of SMS from another', () => {
    expect(ignoredPartsFrom('کد 1234')).toBeNull()
  })

  it('takes the whole text when the number comes first', () => {
    expect(ignoredLabel(ignoredPartsFrom('123456 رمز یکبار مصرف شماست') ?? [])).toBe(
      '••• رمز یکبار مصرف شماست'
    )
  })

  it('turns the next SMS of that kind from unknown into irrelevant', () => {
    expect(matchSms(NEXT_OTP, [], []).kind).toBe('unknown')
    expect(matchSms(NEXT_OTP, [], [], {}, [hidden(OTP)]).kind).toBe('irrelevant')
  })

  it('never hides an SMS a template recognises, nor another kind of the same bank', () => {
    const template: SmsTemplate = {
      id: 't',
      createdAt: '',
      accountId: 'saman',
      ...guessTemplate(DEBIT)
    }
    const accounts = [fixtureAccount('saman')]
    const broad = hidden('بانک سامان برداشت مبلغ 5,000')

    expect(matchSms(DEBIT, [template], accounts, {}, [broad]).kind).toBe('matched')
    expect(matchSms(DEBIT, [], [], {}, [hidden(OTP)]).kind).toBe('unknown')
  })
})
