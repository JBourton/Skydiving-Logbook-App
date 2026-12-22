import { BlobNotFoundError, del, put } from '@vercel/blob'
import type { StorageProvider, StoredObject } from '~/ports/storage-provider'

// stores page photos in a private Vercel Blob store (ADR 0005). Private means every read needs the store's
// credentials, so a photo can only ever reach a browser through the app. Blob's SDK makes its own HTTP calls, so
// the tests stand in for its put & del rather than for a pretend server

export const vercelBlobSettings = {
  // a photo under 1 MB goes up in a second or 2, so anything this slow has gone wrong
  timeoutMs: 15_000,
}

/**
 * How the SDK signs in. On Vercel, a store created in the project only sets BLOB_STORE_ID, & the SDK pairs
 * it with the short-lived OIDC token Vercel gives each function, so there's no long-lived secret. Outside
 * Vercel, a store's read-write token works instead.
 */
export type BlobCredentials = { storeId: string } | { token: string }

type BlobPutOptions = { access: 'private'; contentType: string; addRandomSuffix: boolean; allowOverwrite: boolean; abortSignal: AbortSignal; storeId?: string; token?: string }
type BlobDeleteOptions = { abortSignal: AbortSignal; storeId?: string; token?: string }

/** The 2 calls this adapter makes to Vercel's SDK, so the tests can stand in for them. */
export type BlobClient = {
  put: (pathname: string, body: Buffer, options: BlobPutOptions) => Promise<unknown>
  del: (pathname: string, options: BlobDeleteOptions) => Promise<void>
}

export class VercelBlobStorageProvider implements StorageProvider {
  private readonly client: BlobClient

  constructor(private readonly options: { credentials: BlobCredentials; client?: BlobClient }) {
    this.client = options.client ?? { put, del }
  }

  async put(key: string, object: StoredObject): Promise<void> {
    // the key is used as the pathname exactly, with no random suffix, & a 2nd put replaces the 1st, as the port promises
    await this.client.put(key, Buffer.from(object.bytes), { access: 'private', contentType: object.contentType, addRandomSuffix: false, allowOverwrite: true, ...this.options.credentials, abortSignal: AbortSignal.timeout(vercelBlobSettings.timeoutMs) })
  }

  async delete(key: string): Promise<void> {
    try {
      await this.client.del(key, { ...this.options.credentials, abortSignal: AbortSignal.timeout(vercelBlobSettings.timeoutMs) })
    } catch (deletePhotoError) {
      // the port promises a delete can always be tried again, so a photo that's already gone counts as deleted
      if (deletePhotoError instanceof BlobNotFoundError) return
      throw deletePhotoError
    }
  }
}
