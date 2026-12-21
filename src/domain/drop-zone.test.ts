import { describe, expect, it } from 'vitest'
import { type DropZone, type DropZoneRequest, dropZoneRequestSettings, dropZoneTextPattern, findMatchingDropZone, isVisibleTo, requestsLeftToday, unsentRequests } from './drop-zone'

const createdAt = new Date('2026-12-01T09:00:00Z')

function dropZone(overrides: Partial<DropZone> = {}): DropZone {
  return { id: 'dz-langar', name: 'Skydive Langar', country: 'United Kingdom', latitude: null, longitude: null, iataCode: null, createdByUserId: null, createdAt, verifiedAt: createdAt, ...overrides }
}

describe('who can see a drop zone', () => {
  it('shows a verified drop zone to everyone', () => {
    expect(isVisibleTo(dropZone(), 'anyone')).toBe(true)
    expect(isVisibleTo(dropZone({ createdByUserId: 'requester' }), 'anyone')).toBe(true)
  })

  it('shows an unverified request only to the person who asked for it', () => {
    const request = dropZone({ createdByUserId: 'requester', verifiedAt: null })
    expect(isVisibleTo(request, 'requester')).toBe(true)
    expect(isVisibleTo(request, 'someone-else')).toBe(false)
  })
})

describe('spotting a drop zone that is already listed', () => {
  const listed = [dropZone(), dropZone({ id: 'dz-empuriabrava', name: 'Skydive Empuriabrava', country: 'Spain' })]

  it('matches the same name & country whatever the case & spacing', () => {
    expect(findMatchingDropZone(listed, { name: '  skydive   LANGAR ', country: 'united kingdom' })?.id).toBe('dz-langar')
  })

  it('matches an accent typed as a separate mark', () => {
    const aerodrome = dropZone({ id: 'dz-pujaut', name: 'Aérodrome de Pujaut', country: 'France' })
    expect(findMatchingDropZone([aerodrome], { name: 'Ae\u0301rodrome de Pujaut', country: 'France' })?.id).toBe('dz-pujaut')
  })

  it("doesn't match the same name in a different country", () => {
    expect(findMatchingDropZone(listed, { name: 'Skydive Langar', country: 'Spain' })).toBeNull()
  })

  it("doesn't match a different name", () => {
    expect(findMatchingDropZone(listed, { name: 'Skydive Langer', country: 'United Kingdom' })).toBeNull()
  })
})

describe('the daily request limit', () => {
  const now = new Date('2026-12-19T12:00:00Z')
  const hoursAgo = (hours: number) => ({ createdAt: new Date(now.getTime() - hours * 60 * 60 * 1000) })

  it('allows the full number when nothing was requested in the last 24 hours', () => {
    expect(requestsLeftToday([hoursAgo(25), hoursAgo(48)], now)).toBe(dropZoneRequestSettings.maxRequestsPerDay)
  })

  it('counts only the requests made in the last 24 hours', () => {
    expect(requestsLeftToday([hoursAgo(1), hoursAgo(23), hoursAgo(30)], now)).toBe(dropZoneRequestSettings.maxRequestsPerDay - 2)
  })

  it('stops at 0 once the limit is reached', () => {
    const recentRequests = Array.from({ length: dropZoneRequestSettings.maxRequestsPerDay + 2 }, () => hoursAgo(1))
    expect(requestsLeftToday(recentRequests, now)).toBe(0)
  })
})

describe('requests still to send', () => {
  it('keeps the unverified requests that have never been sent', () => {
    const requests: DropZoneRequest[] = [
      { dropZone: dropZone({ id: 'never-sent', verifiedAt: null }), sentAt: null },
      { dropZone: dropZone({ id: 'already-sent', verifiedAt: null }), sentAt: createdAt },
      { dropZone: dropZone({ id: 'verified-before-sending' }), sentAt: null },
    ]
    expect(unsentRequests(requests).map((request) => request.dropZone.id)).toEqual(['never-sent'])
  })
})

describe('the characters a requested name may use', () => {
  it('takes the names real drop zones have', () => {
    for (const name of ['Skydive Langar', 'Aérodrome de Pujaut', 'St Andrew’s', "St Andrew's", 'Black Knights (Lancs)', 'Skydive 2000 - Sibson', 'R&R Skydiving', 'Côte d’Azur/Gap']) {
      expect(dropZoneTextPattern.test(name), name).toBe(true)
    }
  })

  it('refuses anything that could ping someone or break a public GitHub issue', () => {
    for (const name of ['@someone', 'a ``` b', '<script>', '[link](http://x)', '# heading', 'line\nbreak', '*bold*']) {
      expect(dropZoneTextPattern.test(name), name).toBe(false)
    }
  })
})
