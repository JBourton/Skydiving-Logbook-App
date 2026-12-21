import { generateKeyPairSync, verify } from 'node:crypto'
import { describe, expect, it } from 'vitest'
import { GitHubApiError } from './github-api'
import { GitHubCatalogueRequestSink } from './github-catalogue-request-sink'

const { privateKey, publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048, privateKeyEncoding: { type: 'pkcs1', format: 'pem' }, publicKeyEncoding: { type: 'spki', format: 'pem' } })

const repository = { owner: 'JBourton', name: 'Skydiving-Logbook-App' }
const request = { requestId: '6f1c3c1e-8a5e-4f43-9d55-0f1e2a3b4c5d', name: 'Skydive Strathallan', country: 'United Kingdom' }

type RecordedCall = { method: string; path: string; search: string; headers: Record<string, string>; body: unknown }

// a pretend GitHub that answers the 4 calls the adapter makes & remembers each one, so nothing here touches the network
function fakeGitHub(options: { requestIssueBodies?: string[]; failing?: { method: string; path: string; status: number } } = {}) {
  const calls: RecordedCall[] = []
  const fakeFetch: typeof fetch = async (input, init) => {
    const url = new URL(String(input))
    const method = init?.method ?? 'GET'
    calls.push({ method, path: url.pathname, search: url.search, headers: Object.fromEntries(new Headers(init?.headers).entries()), body: typeof init?.body === 'string' ? JSON.parse(init.body) : undefined })

    if (options.failing && options.failing.method === method && options.failing.path === url.pathname) return Response.json({ message: 'Server Error' }, { status: options.failing.status })
    if (method === 'GET' && url.pathname === '/repos/JBourton/Skydiving-Logbook-App/installation') return Response.json({ id: 42 })
    if (method === 'POST' && url.pathname === '/app/installations/42/access_tokens') return Response.json({ token: 'installation-token' }, { status: 201 })
    if (method === 'GET' && url.pathname === '/repos/JBourton/Skydiving-Logbook-App/issues') return Response.json((options.requestIssueBodies ?? []).map((body) => ({ body })))
    if (method === 'POST' && url.pathname === '/repos/JBourton/Skydiving-Logbook-App/issues') return Response.json({ number: 7 }, { status: 201 })
    return Response.json({ message: 'Not Found' }, { status: 404 })
  }
  return { calls, fakeFetch }
}

function sinkTalkingTo(fakeFetch: typeof fetch) {
  return new GitHubCatalogueRequestSink({ credentials: { appId: '123456', privateKey }, repository, fetch: fakeFetch, now: () => new Date('2026-12-19T12:00:00Z') })
}

function isAppJwt(authorization: string | undefined): boolean {
  const [header, claims, signature] = (authorization ?? '').replace('Bearer ', '').split('.')
  return verify('sha256', Buffer.from(`${header}.${claims}`), publicKey, Buffer.from(signature ?? '', 'base64url'))
}

describe('GitHubCatalogueRequestSink', () => {
  it('opens an issue as the app, with a token for nothing but this repository\'s issues', async () => {
    const github = fakeGitHub()
    await sinkTalkingTo(github.fakeFetch).send(request)

    expect(github.calls.map((call) => `${call.method} ${call.path}`)).toEqual([
      'GET /repos/JBourton/Skydiving-Logbook-App/installation',
      'POST /app/installations/42/access_tokens',
      'GET /repos/JBourton/Skydiving-Logbook-App/issues',
      'POST /repos/JBourton/Skydiving-Logbook-App/issues',
    ])
    const [findInstallation, mintToken, listIssues, openIssue] = github.calls
    expect(isAppJwt(findInstallation?.headers.authorization)).toBe(true)
    expect(isAppJwt(mintToken?.headers.authorization)).toBe(true)
    expect(mintToken?.body).toEqual({ repositories: ['Skydiving-Logbook-App'], permissions: { issues: 'write' } })
    expect(listIssues?.search).toBe('?labels=drop-zone-request&state=all&per_page=100')
    expect(openIssue?.headers.authorization).toBe('Bearer installation-token')
    expect(openIssue?.body).toMatchObject({ title: 'Drop zone request: Skydive Strathallan, United Kingdom', labels: ['drop-zone-request'] })
  })

  it('sends the headers GitHub asks every caller for', async () => {
    const github = fakeGitHub()
    await sinkTalkingTo(github.fakeFetch).send(request)

    for (const call of github.calls) {
      expect(call.headers).toMatchObject({ accept: 'application/vnd.github+json', 'user-agent': 'skydive-log', 'x-github-api-version': '2022-11-28' })
    }
  })

  it("doesn't open a 2nd issue for a request GitHub already has", async () => {
    const github = fakeGitHub({ requestIssueBodies: ['```json\n{ "requestId": "someone-else" }\n```', `\`\`\`json\n{ "requestId": "${request.requestId}" }\n\`\`\``] })
    await sinkTalkingTo(github.fakeFetch).send(request)

    expect(github.calls.some((call) => call.method === 'POST' && call.path.endsWith('/issues'))).toBe(false)
  })

  it('fails when GitHub refuses, so the request stays unsent', async () => {
    const github = fakeGitHub({ failing: { method: 'POST', path: '/repos/JBourton/Skydiving-Logbook-App/issues', status: 503 } })
    const sending = sinkTalkingTo(github.fakeFetch).send(request)

    await expect(sending).rejects.toBeInstanceOf(GitHubApiError)
    await expect(sending).rejects.toMatchObject({ status: 503 })
  })

  it("fails without calling GitHub when the app's credentials aren't set", async () => {
    const github = fakeGitHub()
    const sink = new GitHubCatalogueRequestSink({ credentials: null, repository, fetch: github.fakeFetch })

    await expect(sink.send(request)).rejects.toThrow('GITHUB_APP_ID')
    expect(github.calls).toEqual([])
  })
})
