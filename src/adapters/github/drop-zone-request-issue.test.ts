import { describe, expect, it } from 'vitest'
import { dropZoneIssueLabels, dropZoneRequestIssue, readVerifiedDropZone } from './drop-zone-request-issue'

const request = { requestId: '6f1c3c1e-8a5e-4f43-9d55-0f1e2a3b4c5d', name: 'Skydive Strathallan', country: 'United Kingdom' }

function jsonBlockOf(body: string): unknown {
  return JSON.parse(/```json\n([\s\S]*?)\n```/.exec(body)?.[1] ?? 'null')
}

describe('a drop zone request as a GitHub issue', () => {
  it('names the drop zone in the title & carries the request label', () => {
    const issue = dropZoneRequestIssue(request)
    expect(issue.title).toBe('Drop zone request: Skydive Strathallan, United Kingdom')
    expect(issue.labels).toEqual([dropZoneIssueLabels.request])
  })

  it('holds the details & request id in a json block, & nothing about who asked', () => {
    const issue = dropZoneRequestIssue(request)
    expect(jsonBlockOf(issue.body)).toEqual({ ...request, latitude: null, longitude: null, iataCode: null })
    expect(issue.body).toContain(`\`${dropZoneIssueLabels.verified}\` label`)
  })

  it('reads an untouched issue straight back', () => {
    expect(readVerifiedDropZone(dropZoneRequestIssue(request).body)).toEqual({ ok: true, details: { ...request, latitude: null, longitude: null, iataCode: null } })
  })

  it('reads back what the maintainer corrected & added, even with Windows line endings', () => {
    const enriched = { requestId: request.requestId, name: 'Skydive Strathallan ', country: 'United Kingdom', latitude: 56.326, longitude: -3.749, iataCode: 'zqz' }
    const body = `Some notes.\r\n\r\n\`\`\`json\r\n${JSON.stringify(enriched, null, 2).replace(/\n/g, '\r\n')}\r\n\`\`\`\r\n`

    expect(readVerifiedDropZone(body)).toEqual({ ok: true, details: { ...enriched, name: 'Skydive Strathallan', iataCode: 'ZQZ' } })
  })

  it('treats a coordinate or code left out as unknown', () => {
    const body = `\`\`\`json\n${JSON.stringify({ requestId: request.requestId, name: 'Skydive Strathallan', country: 'United Kingdom' })}\n\`\`\``
    expect(readVerifiedDropZone(body)).toEqual({ ok: true, details: { ...request, latitude: null, longitude: null, iataCode: null } })
  })

  it('says what is wrong rather than reading a broken issue', () => {
    expect(readVerifiedDropZone('no block here')).toMatchObject({ ok: false, problem: expect.stringContaining('json block') })
    expect(readVerifiedDropZone('```json\n{ "name": \n```')).toMatchObject({ ok: false, problem: expect.stringContaining('valid JSON') })

    const withValues = (overrides: Record<string, unknown>) => `\`\`\`json\n${JSON.stringify({ ...request, latitude: null, longitude: null, iataCode: null, ...overrides })}\n\`\`\``
    expect(readVerifiedDropZone(withValues({ latitude: 95 })).ok).toBe(false)
    expect(readVerifiedDropZone(withValues({ longitude: '3.1' })).ok).toBe(false)
    expect(readVerifiedDropZone(withValues({ name: '@someone' })).ok).toBe(false)
    expect(readVerifiedDropZone(withValues({ iataCode: 'ZQZZ' })).ok).toBe(false)
    expect(readVerifiedDropZone(withValues({ requestId: 'dz-langar' })).ok).toBe(false)
  })
})
