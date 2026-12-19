import type { z } from 'zod'

// the few things every call to GitHub's REST API needs. Plain fetch rather than an SDK, since the app
// only makes 4 kinds of call & an SDK would be a whole dependency for them (ADR 0004).

export const gitHubApiSettings = {
  baseUrl: 'https://api.github.com',
  // the REST API version these calls were written against. GitHub keeps a version working for at
  // least 2 years after the next one comes out
  apiVersion: '2022-11-28',
  // GitHub refuses requests without a User-Agent
  userAgent: 'skydive-log',
  // a slow GitHub gets given up on after this long, so it can never hang the server
  timeoutMs: 5000,
}

export class GitHubApiError extends Error {
  readonly status: number

  constructor(method: string, path: string, status: number, detail: string) {
    super(`GitHub answered ${method} ${path} with ${status}: ${detail}`)
    this.name = 'GitHubApiError'
    this.status = status
  }
}

export type GitHubCall = <Shape extends z.ZodType>(method: 'GET' | 'POST', path: string, token: string, expectedShape: Shape, body?: unknown) => Promise<z.output<Shape>>

/** Builds the function every GitHub call goes through, on whichever fetch it's given, so tests never touch the network. */
export function gitHubCaller(fetchFromGitHub: typeof fetch): GitHubCall {
  return async (method, path, token, expectedShape, body) => {
    const response = await fetchFromGitHub(`${gitHubApiSettings.baseUrl}${path}`, {
      method,
      headers: {
        accept: 'application/vnd.github+json',
        authorization: `Bearer ${token}`,
        'user-agent': gitHubApiSettings.userAgent,
        'x-github-api-version': gitHubApiSettings.apiVersion,
        ...(body === undefined ? {} : { 'content-type': 'application/json' }),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(gitHubApiSettings.timeoutMs),
    })
    // GitHub's error bodies are short JSON messages, but I cap what goes into the logs anyway
    if (!response.ok) throw new GitHubApiError(method, path.split('?')[0] ?? path, response.status, (await response.text()).slice(0, 200))
    // whatever comes back is checked against the shape I expect before anything trusts it
    return expectedShape.parse(await response.json())
  }
}
