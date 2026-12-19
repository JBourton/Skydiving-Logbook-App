import { z } from 'zod'
import { gitHubCaller } from '~/adapters/github/github-api'
import { fetchInstallationToken, type GitHubAppCredentials, type GitHubRepository } from '~/adapters/github/github-app-token'
import { dropZoneIssueLabels, dropZoneRequestIssue } from '~/adapters/github/drop-zone-request-issue'
import type { CatalogueRequest, CatalogueRequestSink } from '~/ports/catalogue-request-sink'

// opens a GitHub issue for each drop zone request, as the repository's own GitHub App (ADR 0004)

export type GitHubCatalogueRequestSinkOptions = {
  /** null when GITHUB_APP_ID & GITHUB_APP_PRIVATE_KEY aren't set, which leaves every request unsent */
  credentials: GitHubAppCredentials | null
  repository: GitHubRepository
  fetch?: typeof fetch
  now?: () => Date
}

const requestIssuesShape = z.array(z.object({ body: z.string().nullish() }))
const openedIssueShape = z.object({ number: z.number() })

export class GitHubCatalogueRequestSink implements CatalogueRequestSink {
  constructor(private readonly options: GitHubCatalogueRequestSinkOptions) {}

  async send(request: CatalogueRequest): Promise<void> {
    const { credentials, repository } = this.options
    if (!credentials) throw new Error('GITHUB_APP_ID & GITHUB_APP_PRIVATE_KEY are not set, so drop zone requests stay unsent')

    const callGitHub = gitHubCaller(this.options.fetch ?? ((input, init) => fetch(input, init)))
    const now = this.options.now?.() ?? new Date()
    const token = await fetchInstallationToken(callGitHub, credentials, repository, now)
    const issuesPath = `/repos/${repository.owner}/${repository.name}/issues`

    // a re-send can follow an issue GitHub did open before its answer got lost, so I look for it 1st
    const requestIssues = await callGitHub('GET', `${issuesPath}?labels=${dropZoneIssueLabels.request}&state=all&per_page=100`, token, requestIssuesShape)
    if (requestIssues.some((issue) => issue.body?.includes(request.requestId))) return

    await callGitHub('POST', issuesPath, token, openedIssueShape, dropZoneRequestIssue(request))
  }
}
