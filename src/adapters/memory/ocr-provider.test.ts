import { describe, expect, it } from 'vitest'
import { PageReaderBusyError } from '~/ports/ocr-provider'
import { InMemoryOcrProvider } from './ocr-provider'

const photo = { bytes: new Uint8Array([0xff, 0xd8, 0xff, 0xe0]), contentType: 'image/jpeg' }
const dropZones = [{ id: 'dz-langar', name: 'Skydive Langar', country: 'United Kingdom' }]

describe('InMemoryOcrProvider', () => {
  it('reads every photo as the page it was given, & remembers what it was offered', async () => {
    const reader = new InMemoryOcrProvider({ drafts: [{ jumpNumber: 40, dropZoneId: 'dz-langar' }], modelName: 'demo-reader' })

    const drafts = await reader.extractJumpsFromImage(photo, dropZones)
    drafts[0].jumpNumber = 99

    expect(await reader.extractJumpsFromImage(photo, dropZones)).toEqual([{ jumpNumber: 40, dropZoneId: 'dz-langar' }])
    expect(reader.modelName).toBe('demo-reader')
    expect(reader.pagesRead[0]?.dropZones).toEqual(dropZones)
  })

  it('can be busy, which is a reason to try again later, or down', async () => {
    const reader = new InMemoryOcrProvider()
    reader.isBusy = true
    await expect(reader.extractJumpsFromImage(photo, dropZones)).rejects.toBeInstanceOf(PageReaderBusyError)
    reader.isBusy = false
    reader.isDown = true
    await expect(reader.extractJumpsFromImage(photo, dropZones)).rejects.not.toBeInstanceOf(PageReaderBusyError)
  })
})
