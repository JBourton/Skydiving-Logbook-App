import { describe, expect, it } from 'vitest'
import { isReadablePagePhoto, keepVisibleDropZones, logbookPagePhotoSettings, logbookPageStorageKey, shrunkPhotoSize } from './logbook-page'

const jpegStart = [0xff, 0xd8, 0xff, 0xe0]

describe('logbook page storage keys', () => {
  it("puts every photo under its owner's own folder", () => {
    expect(logbookPageStorageKey('user-1', 'page-9')).toBe('users/user-1/logbook-pages/page-9.jpg')
  })
})

describe('shrinking a page photo', () => {
  it('brings the longest edge down to 2,000 px & keeps the shape', () => {
    expect(shrunkPhotoSize(4032, 3024)).toEqual({ width: 2000, height: 1500 })
    expect(shrunkPhotoSize(3024, 4032)).toEqual({ width: 1500, height: 2000 })
  })

  it('leaves a photo that is already small enough alone', () => {
    expect(shrunkPhotoSize(1200, 900)).toEqual({ width: 1200, height: 900 })
  })
})

describe('which photos get read', () => {
  it('takes a JPEG within the size limit', () => {
    expect(isReadablePagePhoto({ bytes: new Uint8Array([...jpegStart, 1, 2, 3]), contentType: 'image/jpeg' })).toBe(true)
  })

  it("refuses anything that isn't really a JPEG, whatever it says it is", () => {
    expect(isReadablePagePhoto({ bytes: new Uint8Array([0x89, 0x50, 0x4e, 0x47, 1, 2]), contentType: 'image/jpeg' })).toBe(false)
    expect(isReadablePagePhoto({ bytes: new Uint8Array([...jpegStart, 1, 2]), contentType: 'image/png' })).toBe(false)
  })

  it("refuses an empty photo & 1 that wasn't shrunk first", () => {
    expect(isReadablePagePhoto({ bytes: new Uint8Array(), contentType: 'image/jpeg' })).toBe(false)
    const tooBig = new Uint8Array(logbookPagePhotoSettings.maxBytes + 1)
    tooBig.set(jpegStart)
    expect(isReadablePagePhoto({ bytes: tooBig, contentType: 'image/jpeg' })).toBe(false)
  })
})

describe('checking the drop zones a page reader matched', () => {
  it("keeps a drop zone you can see & drops 1 you can't, keeping what the page says", () => {
    const drafts = [
      { jumpNumber: 40, dropZoneId: 'dz-langar', dropZoneWritten: 'Langar' },
      { jumpNumber: 41, dropZoneId: 'someone-elses-request', dropZoneWritten: 'Strathallan' },
      { jumpNumber: 42, dropZoneId: null, dropZoneWritten: null },
    ]
    expect(keepVisibleDropZones(drafts, [{ id: 'dz-langar' }])).toEqual([
      { jumpNumber: 40, dropZoneId: 'dz-langar', dropZoneWritten: 'Langar' },
      { jumpNumber: 41, dropZoneId: null, dropZoneWritten: 'Strathallan' },
      { jumpNumber: 42, dropZoneId: null, dropZoneWritten: null },
    ])
  })
})
