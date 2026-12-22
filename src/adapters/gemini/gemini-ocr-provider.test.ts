import { describe, expect, it } from 'vitest'
import { PageReaderBusyError } from '~/ports/ocr-provider'
import { GeminiApiError, GeminiOcrProvider } from './gemini-ocr-provider'

const photo = { bytes: new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3]), contentType: 'image/jpeg' }
const dropZones = [
  { id: 'a1f0c1de-6b1e-4d5e-9a63-2c9a1f5b7e01', name: 'Skydive Langar', country: 'United Kingdom' },
  { id: 'b2e1d2ef-7c2f-4e6f-8b74-3d0b2a6c8f12', name: 'Sky High Skydiving', country: 'United Kingdom' },
]

// the parts of a request the tests look at, so nothing has to be typed as any
type SentRequest = {
  systemInstruction: { parts: Array<{ text: string }> }
  contents: Array<{ parts: Array<{ text?: string; inlineData?: unknown; mediaResolution?: unknown }> }>
  generationConfig: {
    responseMimeType: string
    thinkingConfig: unknown
    responseSchema: { properties: { jumps: { items: { properties: Record<string, { enum?: string[] }>; propertyOrdering: string[] } } } }
  }
}

type RecordedCall = { url: string; headers: Record<string, string>; body: SentRequest }

// a pretend Gemini that answers with whatever each test gives it & remembers what it was sent, so nothing here touches the network
function fakeGemini(answer: { status?: number; json?: unknown; text?: string }) {
  const calls: RecordedCall[] = []
  const fakeFetch: typeof fetch = async (input, init) => {
    calls.push({ url: String(input), headers: Object.fromEntries(new Headers(init?.headers).entries()), body: JSON.parse(String(init?.body)) as SentRequest })
    if (answer.text !== undefined) return new Response(answer.text, { status: answer.status ?? 200 })
    return Response.json(answer.json ?? {}, { status: answer.status ?? 200 })
  }
  return { calls, fakeFetch }
}

// what Gemini sends back: the page as JSON text, inside its usual envelope
function replyReading(jumps: unknown[], extraParts: unknown[] = []) {
  return { candidates: [{ content: { parts: [...extraParts, { text: JSON.stringify({ jumps }) }] }, finishReason: 'STOP' }] }
}

function readerTalkingTo(fakeFetch: typeof fetch) {
  return new GeminiOcrProvider({ apiKey: 'test-key', model: 'gemini-3.8-flash', fetch: fakeFetch })
}

describe('GeminiOcrProvider', () => {
  it('sends the photo, your drop zones & the shape the reply has to take, with the key in a header', async () => {
    const gemini = fakeGemini({ json: replyReading([]) })
    await readerTalkingTo(gemini.fakeFetch).extractJumpsFromImage(photo, dropZones)

    const [call] = gemini.calls
    expect(call?.url).toBe('https://generativelanguage.googleapis.com/v1beta/models/gemini-3.8-flash:generateContent')
    expect(call?.url).not.toContain('test-key')
    expect(call?.headers['x-goog-api-key']).toBe('test-key')

    const [imagePart, dropZonePart] = call?.body.contents[0]?.parts ?? []
    expect(imagePart).toEqual({ inlineData: { mimeType: 'image/jpeg', data: Buffer.from(photo.bytes).toString('base64') }, mediaResolution: { level: 'media_resolution_high' } })
    expect(dropZonePart?.text).toContain('"id":"a1f0c1de-6b1e-4d5e-9a63-2c9a1f5b7e01","name":"Skydive Langar"')
    expect(call?.body.systemInstruction.parts[0]?.text).toContain('day first')

    const config = call?.body.generationConfig
    expect(config?.responseMimeType).toBe('application/json')
    expect(config?.thinkingConfig).toEqual({ thinkingLevel: 'low' })
    const jumpFields = config?.responseSchema.properties.jumps.items
    expect(jumpFields?.properties.dropZoneId).toMatchObject({ type: 'STRING', nullable: true, enum: dropZones.map((dropZone) => dropZone.id) })
    expect(jumpFields?.propertyOrdering.indexOf('dropZoneWritten')).toBeLessThan(jumpFields?.propertyOrdering.indexOf('dropZoneId') ?? -1)
  })

  it("doesn't send an empty list for the drop zone to be picked from", async () => {
    const gemini = fakeGemini({ json: replyReading([]) })
    await readerTalkingTo(gemini.fakeFetch).extractJumpsFromImage(photo, [])

    expect(gemini.calls[0]?.body.generationConfig.responseSchema.properties.jumps.items.properties.dropZoneId?.enum).toBeUndefined()
    expect(gemini.calls[0]?.body.contents[0]?.parts[1]?.text).toContain('no drop zones')
  })

  it('turns what it read into drafts, leaving blank anything that is the wrong kind of value', async () => {
    const gemini = fakeGemini({
      json: replyReading([
        { jumpNumber: 41, date: '2026-07-03', dropZoneWritten: ' Langar ', dropZoneId: dropZones[0]?.id, aircraft: 'Skyvan', exitAltitudeFt: 13000, deployAltitudeFt: 3500, delaySeconds: 58, canopySizeFt2: 190, description: '2-way, 5 points', authoriser: 'J. Smith' },
        { jumpNumber: null, date: '3/7/26', dropZoneWritten: 'Strathallan', dropZoneId: null, aircraft: '', exitAltitudeFt: 13000.5, deployAltitudeFt: null, delaySeconds: null, canopySizeFt2: null, description: null, authoriser: null },
      ]),
    })
    const drafts = await readerTalkingTo(gemini.fakeFetch).extractJumpsFromImage(photo, dropZones)

    expect(drafts).toEqual([
      { jumpNumber: 41, date: '2026-07-03', dropZoneWritten: 'Langar', dropZoneId: dropZones[0]?.id, aircraft: 'Skyvan', exitAltitudeFt: 13000, deployAltitudeFt: 3500, delaySeconds: 58, canopySizeFt2: 190, description: '2-way, 5 points', authoriser: 'J. Smith' },
      { dropZoneWritten: 'Strathallan', dropZoneId: null, aircraft: null, exitAltitudeFt: null, deployAltitudeFt: null, delaySeconds: null, canopySizeFt2: null, description: null, authoriser: null },
    ])
  })

  it('leaves out the thinking & reads only the answer', async () => {
    const gemini = fakeGemini({ json: replyReading([{ jumpNumber: 7 }], [{ thought: true, text: 'the 1st column looks like jump numbers' }]) })
    expect(await readerTalkingTo(gemini.fakeFetch).extractJumpsFromImage(photo, dropZones)).toMatchObject([{ jumpNumber: 7 }])
  })

  it('says it is busy when Gemini is rate limited or overloaded, so you can try again later', async () => {
    for (const status of [429, 503]) {
      const gemini = fakeGemini({ status, json: { error: { message: 'Resource has been exhausted' } } })
      await expect(readerTalkingTo(gemini.fakeFetch).extractJumpsFromImage(photo, dropZones)).rejects.toBeInstanceOf(PageReaderBusyError)
    }
  })

  it('fails on any other refusal, a blocked page, a reply cut short or a reply that is not the page', async () => {
    const refused = fakeGemini({ status: 400, json: { error: { message: 'API key not valid' } } })
    await expect(readerTalkingTo(refused.fakeFetch).extractJumpsFromImage(photo, dropZones)).rejects.toBeInstanceOf(GeminiApiError)

    const blocked = fakeGemini({ json: { promptFeedback: { blockReason: 'OTHER' } } })
    await expect(readerTalkingTo(blocked.fakeFetch).extractJumpsFromImage(photo, dropZones)).rejects.toThrow('blocked for OTHER')

    const cutShort = fakeGemini({ json: { candidates: [{ content: { parts: [{ text: '{"jumps": [' }] }, finishReason: 'MAX_TOKENS' }] } })
    await expect(readerTalkingTo(cutShort.fakeFetch).extractJumpsFromImage(photo, dropZones)).rejects.toThrow('MAX_TOKENS')

    const notThePage = fakeGemini({ json: { candidates: [{ content: { parts: [{ text: '{"rows": []}' }] }, finishReason: 'STOP' }] } })
    await expect(readerTalkingTo(notThePage.fakeFetch).extractJumpsFromImage(photo, dropZones)).rejects.toThrow()
  })
})
