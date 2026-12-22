import { BlobNotFoundError } from '@vercel/blob'
import { describe, expect, it } from 'vitest'
import { type BlobClient, VercelBlobStorageProvider } from './vercel-blob-storage-provider'

const key = 'users/2f1c3c1e-8a5e-4f43-9d55-0f1e2a3b4c5d/logbook-pages/6f1c3c1e-8a5e-4f43-9d55-0f1e2a3b4c5d.jpg'
const photo = { bytes: new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 9, 8, 7]), contentType: 'image/jpeg' }

// stands in for Vercel's SDK, remembering every call, so nothing here touches the network
function fakeBlob(failWith?: Error) {
  const calls: Array<{ call: 'put' | 'del'; pathname: string; body?: Buffer; options: Record<string, unknown> }> = []
  const client: BlobClient = {
    put: async (pathname, body, options) => {
      calls.push({ call: 'put', pathname, body, options })
      if (failWith) throw failWith
      return { pathname }
    },
    del: async (pathname, options) => {
      calls.push({ call: 'del', pathname, options })
      if (failWith) throw failWith
    },
  }
  return { calls, client }
}

describe('VercelBlobStorageProvider', () => {
  it("puts a photo privately at its own key, with the store's token, replacing anything already there", async () => {
    const blob = fakeBlob()
    await new VercelBlobStorageProvider({ credentials: { token: 'test-token' }, client: blob.client }).put(key, photo)

    const [call] = blob.calls
    expect(call?.pathname).toBe(key)
    expect(new Uint8Array(call?.body ?? [])).toEqual(photo.bytes)
    expect(call?.options).toMatchObject({ access: 'private', contentType: 'image/jpeg', addRandomSuffix: false, allowOverwrite: true, token: 'test-token' })
    expect(call?.options.abortSignal).toBeInstanceOf(AbortSignal)
  })

  it("on Vercel signs in with the store's id, which the SDK pairs with Vercel's OIDC token, so no token is passed", async () => {
    const blob = fakeBlob()
    const storage = new VercelBlobStorageProvider({ credentials: { storeId: 'store_test123' }, client: blob.client })
    await storage.put(key, photo)
    await storage.delete(key)

    for (const call of blob.calls) {
      expect(call.options.storeId).toBe('store_test123')
      expect(call.options).not.toHaveProperty('token')
    }
  })

  it('deletes a photo by its key, with the token too', async () => {
    const blob = fakeBlob()
    await new VercelBlobStorageProvider({ credentials: { token: 'test-token' }, client: blob.client }).delete(key)

    expect(blob.calls).toMatchObject([{ call: 'del', pathname: key, options: { token: 'test-token' } }])
  })

  it("counts deleting a photo that's already gone as done, so a delete can be tried again", async () => {
    const storage = new VercelBlobStorageProvider({ credentials: { token: 'test-token' }, client: fakeBlob(new BlobNotFoundError()).client })
    await expect(storage.delete(key)).resolves.toBeUndefined()
  })

  it('passes a failure on, so nothing goes on as if the photo were stored or gone', async () => {
    const storage = new VercelBlobStorageProvider({ credentials: { token: 'test-token' }, client: fakeBlob(new Error('Vercel Blob: Access denied')).client })

    await expect(storage.put(key, photo)).rejects.toThrow('Access denied')
    await expect(storage.delete(key)).rejects.toThrow('Access denied')
  })
})
