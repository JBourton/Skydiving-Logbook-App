import { sign } from 'node:crypto'
import { z } from 'zod'
import type { GitHubCall } from '~/adapters/github/github-api'

// a GitHub App proves who it is with a short JWT signed by its private key, then swaps that for an
// installation token that lasts an hour (ADR 0004). node:crypto does the signing, so there's no SDK.

export type GitHubAppCredentials = {
  /** the app's ID, or its client ID, from the app's settings page */
  appId: string
  /** the .pem file GitHub gave when the key was generated, BEGIN & END lines included */
  privateKey: string
}

export type GitHubRepository = { owner: string; name: string }

const installationShape = z.object({ id: z.number() })
const installationTokenShape = z.object({ token: z.string().min(1) })

function base64UrlJson(value: unknown): string {
  return Buffer.from(JSON.stringify(value)).toString('base64url')
}

// a key pasted into a single-line box sometimes arrives with a literal \n where each line break was
function withLineBreaks(privateKey: string): string {
  return privateKey.replace(/\\n/g, '\n')
}

/** A JWT for the app itself, good for 9 minutes, since GitHub accepts 10 at most. */
export function createAppJwt(credentials: GitHubAppCredentials, now: Date): string {
  // backdated by a minute, so a server clock that runs a little fast still makes a token GitHub accepts
  const issuedAt = Math.floor(now.getTime() / 1000) - 60
  const header = base64UrlJson({ alg: 'RS256', typ: 'JWT' })
  const claims = base64UrlJson({ iat: issuedAt, exp: issuedAt + 10 * 60, iss: credentials.appId })
  const signature = sign('sha256', Buffer.from(`${header}.${claims}`), withLineBreaks(credentials.privateKey)).toString('base64url')
  return `${header}.${claims}.${signature}`
}

/** An installation token that can only touch this 1 repository's issues, whatever else the app might be allowed. */
export async function fetchInstallationToken(callGitHub: GitHubCall, credentials: GitHubAppCredentials, repository: GitHubRepository, now: Date): Promise<string> {
  const appJwt = createAppJwt(credentials, now)
  const installation = await callGitHub('GET', `/repos/${repository.owner}/${repository.name}/installation`, appJwt, installationShape)
  const access = await callGitHub('POST', `/app/installations/${installation.id}/access_tokens`, appJwt, installationTokenShape, { repositories: [repository.name], permissions: { issues: 'write' } })
  return access.token
}
