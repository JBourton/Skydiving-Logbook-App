// where the bytes of photos live (ARCHITECTURE §6). The keys come from the domain & always start with
// their owner's users/{userId}/ prefix, so the store never has to know about users itself

export type StoredObject = { bytes: Uint8Array; contentType: string }

export interface StorageProvider {
  /** Stores the object under `key`, replacing anything already there. */
  put(key: string, object: StoredObject): Promise<void>

  /** Deletes the object under `key`. Deleting 1 that isn't there succeeds, so a delete can always be tried again. */
  delete(key: string): Promise<void>
}
