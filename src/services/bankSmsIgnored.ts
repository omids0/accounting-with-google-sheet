import { normalizeSmsText, tokenizeSms } from './bankSmsText'
import { SMS_IGNORED_HEADERS } from './sheetHeaders'
import { SMS_IGNORED_SHEET } from './sheetNames'
import { appendSheetRow, deleteSheetRow, ensureSheetWithHeaders, fetchSheetRows } from './sheets'
import type { SmsIgnoredTemplate, SmsTemplatePart } from '../types'

export type SmsIgnoredWithRow = SmsIgnoredTemplate & { rowNumber: number }

/** Fixed text before the cut: shorter starts («کد 1234») are too common to hide SMS by. */
export const MIN_IGNORED_TEXT = 8

const fixedLength = (parts: SmsTemplatePart[]) =>
  parts.reduce((sum, part) => sum + (part.kind === 'text' ? part.value.trim().length : 0), 0)

/**
 * The start of an unknown SMS to hide its kind by: up to the first number with at least
 * `MIN_IGNORED_TEXT` letters of fixed text before it (the whole SMS when no number has), every
 * number a slot. `null` when the SMS has too little fixed text to tell its kind apart.
 */
export function ignoredPartsFrom(raw: string): SmsTemplatePart[] | null {
  const parts: SmsTemplatePart[] = []

  for (const token of tokenizeSms(normalizeSmsText(raw))) {
    parts.push(
      token.kind === 'text'
        ? { kind: 'text', value: token.value }
        : { kind: 'slot', role: 'ignore' }
    )

    if (token.kind === 'number' && fixedLength(parts) >= MIN_IGNORED_TEXT) return parts
  }

  return fixedLength(parts) >= MIN_IGNORED_TEXT ? parts : null
}

/** What the list shows: the fixed text with «•••» where each number was. */
export function ignoredLabel(parts: SmsTemplatePart[]): string {
  return parts
    .map(part => (part.kind === 'text' ? part.value : '•••'))
    .join('')
    .replace(/\s+/g, ' ')
    .trim()
}

function parseParts(raw: string): SmsTemplatePart[] {
  try {
    const parsed = JSON.parse(raw) as SmsTemplatePart[]

    return Array.isArray(parsed) ? parsed : []
  } catch {
    return []
  }
}

export function rowToSmsIgnored(row: string[], rowNumber: number): SmsIgnoredWithRow | null {
  const id = String(row[0] ?? '').trim()
  const parts = parseParts(row[2] ?? '')

  return id && parts.length ? { rowNumber, id, createdAt: row[1] ?? '', parts } : null
}

export async function fetchSmsIgnored(spreadsheetId: string): Promise<SmsIgnoredWithRow[]> {
  await ensureSheetWithHeaders(spreadsheetId, SMS_IGNORED_SHEET, SMS_IGNORED_HEADERS)

  const rows = await fetchSheetRows(spreadsheetId, SMS_IGNORED_SHEET)

  return rows
    .map((row, index) => rowToSmsIgnored(row, index + 2))
    .filter((item): item is SmsIgnoredWithRow => item !== null)
}

export async function createSmsIgnored(
  spreadsheetId: string,
  parts: SmsTemplatePart[]
): Promise<SmsIgnoredTemplate> {
  const item: SmsIgnoredTemplate = {
    id: crypto.randomUUID(),
    createdAt: new Date().toLocaleString('fa-IR'),
    parts
  }

  await ensureSheetWithHeaders(spreadsheetId, SMS_IGNORED_SHEET, SMS_IGNORED_HEADERS)
  await appendSheetRow(spreadsheetId, SMS_IGNORED_SHEET, [
    item.id,
    item.createdAt,
    JSON.stringify(parts)
  ])

  return item
}

export async function deleteSmsIgnored(spreadsheetId: string, rowNumber: number): Promise<void> {
  await deleteSheetRow(spreadsheetId, SMS_IGNORED_SHEET, rowNumber)
}
