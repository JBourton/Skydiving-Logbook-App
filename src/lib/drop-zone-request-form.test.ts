import { describe, expect, it } from 'vitest'
import { parseDropZoneRequest } from './drop-zone-request-form'

describe('the drop zone request form', () => {
  it('tidies the spacing it was typed with', () => {
    expect(parseDropZoneRequest({ name: '  Skydive   Strathallan ', country: ' United Kingdom' })).toEqual({ ok: true, details: { name: 'Skydive Strathallan', country: 'United Kingdom' } })
  })

  it('takes accents & the punctuation real names have', () => {
    expect(parseDropZoneRequest({ name: 'Aérodrome de Pujaut (Avignon)', country: 'France' }).ok).toBe(true)
  })

  it('says which field is wrong & how', () => {
    const tooShort = parseDropZoneRequest({ name: 'X', country: 'United Kingdom' })
    expect(tooShort).toEqual({ ok: false, fieldErrors: { name: expect.stringContaining('Give the name') } })

    const bothWrong = parseDropZoneRequest({ name: '@someone', country: '' })
    expect(bothWrong).toEqual({ ok: false, fieldErrors: { name: expect.stringContaining('Give the name'), country: expect.stringContaining('Give the country') } })
  })

  it('refuses names that are too long, or not text at all', () => {
    expect(parseDropZoneRequest({ name: 'A'.repeat(81), country: 'Spain' }).ok).toBe(false)
    expect(parseDropZoneRequest({ name: 42, country: 'Spain' })).toEqual({ ok: false, fieldErrors: { name: expect.stringContaining('Give the name') } })
    expect(parseDropZoneRequest(null).ok).toBe(false)
  })
})
