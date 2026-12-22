import type { StorageProvider, StoredObject } from '~/ports/storage-provider'

// stands in for Vercel Blob in the tests & in demo mode. A public demo could be sent photo after photo, so it
// can be told to keep only the newest few, & isDown shows how the app copes when storage can't be reached
export class InMemoryStorageProvider implements StorageProvider {
  private readonly objects = new Map<string, StoredObject>()
  isDown = false

  constructor(private readonly options: { maxObjects?: number } = {}) {}

  async put(key: string, object: StoredObject): Promise<void> {
    if (this.isDown) throw new Error('the stand-in storage is down')
    this.objects.delete(key)
    this.objects.set(key, { bytes: object.bytes.slice(), contentType: object.contentType })
    // a Map keeps the order things went in, so the 1st key is always the oldest
    const maxObjects = this.options.maxObjects ?? Number.POSITIVE_INFINITY
    while (this.objects.size > maxObjects) this.objects.delete(this.objects.keys().next().value as string)
  }

  async delete(key: string): Promise<void> {
    if (this.isDown) throw new Error('the stand-in storage is down')
    this.objects.delete(key)
  }

  /** what's stored under `key`, for tests to check */
  stored(key: string): StoredObject | null {
    return this.objects.get(key) ?? null
  }

  get keys(): string[] {
    return [...this.objects.keys()]
  }
}
