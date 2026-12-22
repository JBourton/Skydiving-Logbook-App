import { createDatabaseClient } from '~/adapters/db/client'
import { DrizzleDropZoneRepository } from '~/adapters/db/drizzle-drop-zone-repository'
import { DrizzleEquipmentRepository } from '~/adapters/db/drizzle-equipment-repository'
import { DrizzleJumpRepository } from '~/adapters/db/drizzle-jump-repository'
import { DrizzleLogbookPageRepository } from '~/adapters/db/drizzle-logbook-page-repository'
import { DrizzleProgressionRepository } from '~/adapters/db/drizzle-progression-repository'
import { DrizzleTagRepository } from '~/adapters/db/drizzle-tag-repository'
import { DrizzleUserRepository } from '~/adapters/db/drizzle-user-repository'
import { GeminiOcrProvider } from '~/adapters/gemini/gemini-ocr-provider'
import type { GitHubAppCredentials } from '~/adapters/github/github-app-token'
import { GitHubCatalogueRequestSink } from '~/adapters/github/github-catalogue-request-sink'
import { InMemoryCatalogueRequestSink } from '~/adapters/memory/catalogue-request-sink'
import { InMemoryDropZoneRepository } from '~/adapters/memory/drop-zone-repository'
import { InMemoryEquipmentRepository } from '~/adapters/memory/equipment-repository'
import { InMemoryJumpRepository } from '~/adapters/memory/jump-repository'
import { InMemoryLogbookPageRepository } from '~/adapters/memory/logbook-page-repository'
import { InMemoryOcrProvider } from '~/adapters/memory/ocr-provider'
import { InMemoryProgressionRepository } from '~/adapters/memory/progression-repository'
import { InMemoryStorageProvider } from '~/adapters/memory/storage-provider'
import { createInMemoryStore } from '~/adapters/memory/store'
import { InMemoryTagRepository } from '~/adapters/memory/tag-repository'
import { InMemoryUserRepository } from '~/adapters/memory/user-repository'
import { VercelBlobStorageProvider } from '~/adapters/vercel-blob/vercel-blob-storage-provider'
import { buildDemoLogbook, emptyPreviewOnlyData, type PreviewOnlyData } from '~/lib/demo-data'
import { todayIsoDate } from '~/lib/format'
import type { CatalogueRequestSink } from '~/ports/catalogue-request-sink'
import type { DropZoneRepository } from '~/ports/drop-zone-repository'
import type { EquipmentRepository } from '~/ports/equipment-repository'
import type { JumpRepository } from '~/ports/jump-repository'
import type { LogbookPageRepository } from '~/ports/logbook-page-repository'
import type { OcrProvider } from '~/ports/ocr-provider'
import type { ProgressionRepository } from '~/ports/progression-repository'
import type { StorageProvider } from '~/ports/storage-provider'
import type { TagRepository } from '~/ports/tag-repository'
import type { UserRepository } from '~/ports/user-repository'

// where drop zone requests become GitHub issues (ADR 0004). Neither part is secret, so they live here
const catalogueRequestSettings = {
  repository: { owner: 'JBourton', name: 'Skydiving-Logbook-App' },
}

// reading logbook pages (ADR 0005). The model isn't secret, so it lives here, & trying another is this 1 line
const pageScanningSettings = {
  ocrModel: 'gemini-3.8-flash',
  // anyone can send a public demo photo after photo, so it only keeps the newest few
  demoPhotosKept: 20,
}

export type Services = {
  jumpRepository: JumpRepository
  dropZoneRepository: DropZoneRepository
  tagRepository: TagRepository
  equipmentRepository: EquipmentRepository
  progressionRepository: ProgressionRepository
  userRepository: UserRepository
  catalogueRequestSink: CatalogueRequestSink
  logbookPageRepository: LogbookPageRepository
  /** null until GEMINI_API_KEY is set, which keeps reading pages switched off */
  ocrProvider: OcrProvider | null
  /** null until BLOB_STORE_ID (or a read-write token) is set, which keeps reading pages switched off too */
  storageProvider: StorageProvider | null
}

type DemoState = { services: Services; previewOnly: PreviewOnlyData }

// DATA_SOURCE=demo swaps the Drizzle adapters for the in-memory ones, seeded with a sample logbook.
// It's the ports-and-adapters payoff in 1 line: the whole UI runs with no database at all.
export function isDemoMode(): boolean {
  return process.env.DATA_SOURCE === 'demo'
}

function getDemoState(): DemoState {
  // I park the demo state on globalThis so Next's hot reload doesn't wipe jumps logged in demo mode
  const globalWithDemo = globalThis as typeof globalThis & { skydiveLogDemoState?: DemoState }
  if (!globalWithDemo.skydiveLogDemoState) {
    const demoLogbook = buildDemoLogbook(todayIsoDate())
    // 1 shared store, like 1 database, so the demo saves a jump & its tags together just as Postgres does
    const store = createInMemoryStore({
      jumps: demoLogbook.jumps,
      tags: demoLogbook.tags,
      jumpTags: demoLogbook.jumpTags,
      equipment: demoLogbook.equipment,
      jumpEquipment: demoLogbook.jumpEquipment,
      qualifications: demoLogbook.qualifications,
      signOffs: demoLogbook.signOffs,
    })
    globalWithDemo.skydiveLogDemoState = {
      services: {
        jumpRepository: new InMemoryJumpRepository(store),
        dropZoneRepository: new InMemoryDropZoneRepository(demoLogbook.dropZones),
        tagRepository: new InMemoryTagRepository(store),
        equipmentRepository: new InMemoryEquipmentRepository(store),
        progressionRepository: new InMemoryProgressionRepository(store),
        userRepository: new InMemoryUserRepository(store),
        // the demo has no token, so requests go to a stand-in that takes them without opening anything
        catalogueRequestSink: new InMemoryCatalogueRequestSink(),
        logbookPageRepository: new InMemoryLogbookPageRepository(store),
        // & no Gemini or Vercel Blob either: any photo reads as the sample page, & photos stay in memory
        ocrProvider: new InMemoryOcrProvider({ drafts: demoLogbook.importDrafts, modelName: 'demo-reader' }),
        storageProvider: new InMemoryStorageProvider({ maxObjects: pageScanningSettings.demoPhotosKept }),
      },
      previewOnly: demoLogbook.previewOnly,
    }
  }
  return globalWithDemo.skydiveLogDemoState
}

export function getServices(): Services {
  if (isDemoMode()) return getDemoState().services

  if (!process.env.DATABASE_URL) {
    throw new Error(
      'DATABASE_URL is not set. Configure it in .env.local (local development) or the hosting provider environment (production).',
    )
  }

  const db = createDatabaseClient(process.env.DATABASE_URL)

  return {
    jumpRepository: new DrizzleJumpRepository(db),
    dropZoneRepository: new DrizzleDropZoneRepository(db),
    tagRepository: new DrizzleTagRepository(db),
    equipmentRepository: new DrizzleEquipmentRepository(db),
    progressionRepository: new DrizzleProgressionRepository(db),
    userRepository: new DrizzleUserRepository(db),
    catalogueRequestSink: new GitHubCatalogueRequestSink({ credentials: gitHubAppCredentials(), repository: catalogueRequestSettings.repository }),
    logbookPageRepository: new DrizzleLogbookPageRepository(db),
    ocrProvider: geminiOcrProvider(),
    storageProvider: vercelBlobStorageProvider(),
  }
}

function geminiOcrProvider(): OcrProvider | null {
  const apiKey = process.env.GEMINI_API_KEY
  return apiKey ? new GeminiOcrProvider({ apiKey, model: pageScanningSettings.ocrModel }) : null
}

// a Blob store created in the Vercel project sets BLOB_STORE_ID, & on Vercel the SDK signs in with that &
// Vercel's OIDC token. A read-write token is for running outside Vercel. With neither, a photo has nowhere to go
function vercelBlobStorageProvider(): StorageProvider | null {
  const token = process.env.BLOB_READ_WRITE_TOKEN
  if (token) return new VercelBlobStorageProvider({ credentials: { token } })
  const storeId = process.env.BLOB_STORE_ID
  return storeId ? new VercelBlobStorageProvider({ credentials: { storeId } }) : null
}

// both or neither: with either missing, a request is still saved & just waits, unsent, until they're set
function gitHubAppCredentials(): GitHubAppCredentials | null {
  const appId = process.env.GITHUB_APP_ID
  const privateKey = process.env.GITHUB_APP_PRIVATE_KEY
  return appId && privateKey ? { appId, privateKey } : null
}

/**
 * Data for features whose ports aren't built yet (partners, weather, OCR drafts, your own goals).
 * Demo mode gets sample data so every screen can be designed & reviewed; real mode gets empty
 * values & the screens show their empty states. Each field goes once its port exists.
 */
export function getPreviewOnlyData(): PreviewOnlyData {
  return isDemoMode() ? getDemoState().previewOnly : emptyPreviewOnlyData
}
