import type { CatalogueRequest, CatalogueRequestSink } from '~/ports/catalogue-request-sink'

// stands in for GitHub in the tests & in demo mode, so neither needs a token or the network. Setting
// isDown shows how the app copes when GitHub can't be reached.
export class InMemoryCatalogueRequestSink implements CatalogueRequestSink {
  readonly sent: CatalogueRequest[] = []
  isDown = false

  async send(request: CatalogueRequest): Promise<void> {
    if (this.isDown) throw new Error('the catalogue request sink is down')
    // like the GitHub adapter, a request that's already arrived isn't added a 2nd time
    if (!this.sent.some((alreadySent) => alreadySent.requestId === request.requestId)) this.sent.push({ ...request })
  }
}
