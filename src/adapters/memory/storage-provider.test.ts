import { describe, expect, it } from 'vitest'
import { InMemoryStorageProvider } from './storage-provider'

const photo = (marker: number) => ({ bytes: new Uint8Array([0xff, 0xd8, 0xff, marker]), contentType: 'image/jpeg' })

describe('InMemoryStorageProvider', () => {
  it('stores, replaces & deletes, & deleting something already gone is fine', async () => {
    const storage = new InMemoryStorageProvider()
    await storage.put('users/u/logbook-pages/a.jpg', photo(1))
    await storage.put('users/u/logbook-pages/a.jpg', photo(2))
    expect(storage.stored('users/u/logbook-pages/a.jpg')?.bytes[3]).toBe(2)

    await storage.delete('users/u/logbook-pages/a.jpg')
    await storage.delete('users/u/logbook-pages/a.jpg')
    expect(storage.stored('users/u/logbook-pages/a.jpg')).toBeNull()
  })

  it('keeps only the newest photos when told to', async () => {
    const storage = new InMemoryStorageProvider({ maxObjects: 2 })
    for (const name of ['a', 'b', 'c']) await storage.put(`users/u/logbook-pages/${name}.jpg`, photo(1))
    expect(storage.keys).toEqual(['users/u/logbook-pages/b.jpg', 'users/u/logbook-pages/c.jpg'])
  })

  it('fails while down, so the app has to cope', async () => {
    const storage = new InMemoryStorageProvider()
    storage.isDown = true
    await expect(storage.put('users/u/logbook-pages/a.jpg', photo(1))).rejects.toThrow('down')
  })
})
