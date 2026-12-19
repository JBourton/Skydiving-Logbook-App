import { describe, expect, it } from 'vitest'
import { canonicalProductionUrl } from '~/lib/canonical-host'

const production = { vercelEnv: 'production', productionHost: 'skydiving-logbook-app.vercel.app' }
const at = (url: string) => new URL(url)

describe('canonicalProductionUrl', () => {
  it("sends a production visit on a deployment's own URL to the production domain, keeping its path & query", () => {
    const visit = at('https://skydiving-logbook-e6sauki7m-jb-ourton.vercel.app/jumps?saved=12')
    expect(canonicalProductionUrl(visit, production)?.href).toBe('https://skydiving-logbook-app.vercel.app/jumps?saved=12')
  })

  it('leaves visits on the production domain alone, so it can never redirect to itself', () => {
    expect(canonicalProductionUrl(at('https://skydiving-logbook-app.vercel.app/login'), production)).toBeNull()
    expect(canonicalProductionUrl({ host: 'skydiving-logbook-app.vercel.app', pathname: '/', search: '' }, production)).toBeNull()
  })

  it('leaves previews on their own URLs, even though Vercel tells them the production domain too', () => {
    const preview = { vercelEnv: 'preview', productionHost: 'skydiving-logbook-app.vercel.app' }
    expect(canonicalProductionUrl(at('https://skydiving-logbook-git-ocr-jb-ourton.vercel.app/'), preview)).toBeNull()
  })

  it("does nothing locally or when Vercel hasn't said where production lives", () => {
    expect(canonicalProductionUrl(at('http://localhost:3000/jumps'), { vercelEnv: undefined, productionHost: undefined })).toBeNull()
    expect(canonicalProductionUrl(at('https://skydiving-logbook-abc123-jb-ourton.vercel.app/'), { vercelEnv: 'production', productionHost: undefined })).toBeNull()
  })
})
