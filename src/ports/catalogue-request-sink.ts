// where a drop zone request goes to be checked (ADR 0004). In production that's a GitHub issue, which
// anyone can read, so a request carries the drop zone's details & id & has no field for who asked.

export type CatalogueRequest = {
  /** the requested drop zone's own id, which is how the verify step finds it again */
  requestId: string
  name: string
  country: string
}

export interface CatalogueRequestSink {
  /**
   * Hands a request over to be checked. Resolves once it's been accepted & rejects if it couldn't be,
   * so the caller can keep it to send again. Sending the same request twice mustn't make 2 of it.
   */
  send(request: CatalogueRequest): Promise<void>
}
