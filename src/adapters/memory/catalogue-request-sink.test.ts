import { describe, expect, it } from 'vitest'
import { InMemoryCatalogueRequestSink } from './catalogue-request-sink'

const request = { requestId: '6f1c3c1e-8a5e-4f43-9d55-0f1e2a3b4c5d', name: 'Skydive Strathallan', country: 'United Kingdom' }

describe('InMemoryCatalogueRequestSink', () => {
  it('keeps each request it was sent, once', async () => {
    const sink = new InMemoryCatalogueRequestSink()
    await sink.send(request)
    await sink.send(request)
    expect(sink.sent).toEqual([request])
  })

  it('refuses requests while it is down', async () => {
    const sink = new InMemoryCatalogueRequestSink()
    sink.isDown = true
    await expect(sink.send(request)).rejects.toThrow('down')
    expect(sink.sent).toEqual([])
  })
})
