import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { InMemoryCatalogueRequestSink } from '~/adapters/memory/catalogue-request-sink'
import { InMemoryDropZoneRepository } from '~/adapters/memory/drop-zone-repository'
import { type DropZone, dropZoneRequestSettings } from '~/domain/drop-zone'
import { requestDropZone, sendUnsentDropZoneRequests } from './drop-zone-requests'

const addedAt = new Date('2026-05-12T09:00:00Z')
const langar: DropZone = { id: 'dz-langar', name: 'Skydive Langar', country: 'United Kingdom', latitude: 52.891, longitude: -0.906, iataCode: null, createdByUserId: null, createdAt: addedAt, verifiedAt: addedAt }

function freshServices() {
  return { dropZoneRepository: new InMemoryDropZoneRepository([langar]), catalogueRequestSink: new InMemoryCatalogueRequestSink() }
}

const strathallan = { name: 'Skydive Strathallan', country: 'United Kingdom' }
const empuriabrava = { name: 'Skydive Empuriabrava', country: 'Spain' }

let warnings: ReturnType<typeof vi.spyOn>

beforeEach(() => {
  warnings = vi.spyOn(console, 'warn').mockImplementation(() => {})
})

afterEach(() => {
  vi.restoreAllMocks()
})

describe('requesting a drop zone', () => {
  it('saves it straight away, unverified & seen only by whoever asked', async () => {
    const services = freshServices()
    const outcome = await requestDropZone(services, 'charlotte', strathallan)

    expect(outcome).toMatchObject({ kind: 'requested', dropZone: { ...strathallan, verifiedAt: null, createdByUserId: 'charlotte' } })
    expect((await services.dropZoneRepository.listVisibleTo('charlotte')).map((dropZone) => dropZone.name)).toEqual(['Skydive Langar', 'Skydive Strathallan'])
    expect((await services.dropZoneRepository.listVisibleTo('someone-else')).map((dropZone) => dropZone.name)).toEqual(['Skydive Langar'])
  })

  it('picks a drop zone that is already listed instead of requesting it again', async () => {
    const services = freshServices()

    expect(await requestDropZone(services, 'charlotte', { name: 'skydive  LANGAR', country: 'United Kingdom' })).toMatchObject({ kind: 'already-listed', dropZone: { id: 'dz-langar' } })
    expect(await services.dropZoneRepository.listRequestsBy('charlotte')).toEqual([])
  })

  it('picks your own earlier request too', async () => {
    const services = freshServices()
    const first = await requestDropZone(services, 'charlotte', strathallan)
    const second = await requestDropZone(services, 'charlotte', { name: ' skydive strathallan ', country: 'united kingdom' })

    expect(first.kind).toBe('requested')
    expect(second).toMatchObject({ kind: 'already-listed', dropZone: { id: first.kind === 'requested' ? first.dropZone.id : '' } })
  })

  it('stops at the daily limit, for that person only', async () => {
    const services = freshServices()
    for (let requestNumber = 1; requestNumber <= dropZoneRequestSettings.maxRequestsPerDay; requestNumber += 1) {
      await requestDropZone(services, 'charlotte', { name: `Drop zone ${requestNumber}`, country: 'United Kingdom' })
    }

    expect(await requestDropZone(services, 'charlotte', empuriabrava)).toEqual({ kind: 'limit-reached' })
    expect((await requestDropZone(services, 'someone-else', empuriabrava)).kind).toBe('requested')
  })

  it('lets requests through again once a day has passed', async () => {
    const services = freshServices()
    for (let requestNumber = 1; requestNumber <= dropZoneRequestSettings.maxRequestsPerDay; requestNumber += 1) {
      await requestDropZone(services, 'charlotte', { name: `Drop zone ${requestNumber}`, country: 'United Kingdom' })
    }
    const aDayLater = new Date(Date.now() + 25 * 60 * 60 * 1000)

    expect((await requestDropZone(services, 'charlotte', empuriabrava, aDayLater)).kind).toBe('requested')
  })
})

describe('sending requests off to be checked', () => {
  it('sends each unsent request once & marks it sent', async () => {
    const services = freshServices()
    await requestDropZone(services, 'charlotte', strathallan)
    await requestDropZone(services, 'charlotte', empuriabrava)
    const sentAt = new Date('2026-12-19T12:00:00Z')

    expect(await sendUnsentDropZoneRequests(services, 'charlotte', () => sentAt)).toEqual({ sentCount: 2, unsentCount: 0 })
    expect(services.catalogueRequestSink.sent.map((request) => request.name)).toEqual(['Skydive Strathallan', 'Skydive Empuriabrava'])
    expect((await services.dropZoneRepository.listRequestsBy('charlotte')).map((request) => request.sentAt)).toEqual([sentAt, sentAt])
    expect(await sendUnsentDropZoneRequests(services, 'charlotte')).toEqual({ sentCount: 0, unsentCount: 0 })
  })

  it('sends the id, name & country, & nothing about who asked', async () => {
    const services = freshServices()
    const outcome = await requestDropZone(services, 'charlotte', strathallan)
    await sendUnsentDropZoneRequests(services, 'charlotte')

    expect(services.catalogueRequestSink.sent).toEqual([{ requestId: outcome.kind === 'requested' ? outcome.dropZone.id : '', ...strathallan }])
  })

  it('keeps requests unsent & logs it while the sink is down, then sends them once it is back', async () => {
    const services = freshServices()
    await requestDropZone(services, 'charlotte', strathallan)
    await requestDropZone(services, 'charlotte', empuriabrava)
    services.catalogueRequestSink.isDown = true

    expect(await sendUnsentDropZoneRequests(services, 'charlotte')).toEqual({ sentCount: 0, unsentCount: 2 })
    expect(warnings).toHaveBeenCalledTimes(1)
    expect((await services.dropZoneRepository.listRequestsBy('charlotte')).map((request) => request.sentAt)).toEqual([null, null])

    services.catalogueRequestSink.isDown = false
    expect(await sendUnsentDropZoneRequests(services, 'charlotte')).toEqual({ sentCount: 2, unsentCount: 0 })
  })

  it("never sends anyone else's requests", async () => {
    const services = freshServices()
    await requestDropZone(services, 'charlotte', strathallan)
    await requestDropZone(services, 'someone-else', empuriabrava)
    await sendUnsentDropZoneRequests(services, 'charlotte')

    expect(services.catalogueRequestSink.sent.map((request) => request.name)).toEqual(['Skydive Strathallan'])
  })
})
