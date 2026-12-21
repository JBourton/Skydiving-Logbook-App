import { z } from 'zod'
import { draftsFromReading, dropZoneListText, pageReadingInstructions, pageReadingSchema, pageReadingShape } from '~/adapters/gemini/logbook-page-reading'
import type { JumpDraft } from '~/domain/jump'
import type { PagePhoto } from '~/domain/logbook-page'
import { type DropZoneChoice, type OcrProvider, PageReaderBusyError } from '~/ports/ocr-provider'

// reads logbook pages with Gemini (ADR 0005). Plain fetch rather than Google's SDK, since this is the
// only call the app makes, & every reply is checked by Zod before anything trusts it

export const geminiSettings = {
  baseUrl: 'https://generativelanguage.googleapis.com/v1beta',
  // a page usually comes back in well under this, & Vercel lets a function run for 300 s
  timeoutMs: 60_000,
  // reading handwriting is careful copying rather than reasoning, so a low level keeps it quick
  thinkingLevel: 'low',
  // the most detail Gemini gives an image short of ultra high, which faint handwriting needs
  mediaResolution: 'media_resolution_high',
}

export class GeminiApiError extends Error {
  readonly status: number

  constructor(status: number, detail: string) {
    super(`Gemini answered ${status}: ${detail}`)
    this.name = 'GeminiApiError'
    this.status = status
  }
}

export type GeminiOcrProviderOptions = {
  apiKey: string
  /** the model id, such as gemini-3.8-flash */
  model: string
  fetch?: typeof fetch
}

const generateContentReplyShape = z.object({
  candidates: z
    .array(
      z.object({
        content: z.object({ parts: z.array(z.object({ text: z.string().optional(), thought: z.boolean().optional() })).optional() }).optional(),
        finishReason: z.string().optional(),
      }),
    )
    .optional(),
  promptFeedback: z.object({ blockReason: z.string().optional() }).optional(),
})

export class GeminiOcrProvider implements OcrProvider {
  readonly modelName: string

  constructor(private readonly options: GeminiOcrProviderOptions) {
    this.modelName = options.model
  }

  async extractJumpsFromImage(photo: PagePhoto, dropZones: readonly DropZoneChoice[]): Promise<JumpDraft[]> {
    const fetchFromGemini = this.options.fetch ?? ((input, init) => fetch(input, init))
    // the key goes in a header rather than the URL, so it can't turn up in anything that logs URLs
    const response = await fetchFromGemini(`${geminiSettings.baseUrl}/models/${encodeURIComponent(this.options.model)}:generateContent`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-goog-api-key': this.options.apiKey },
      body: JSON.stringify(this.requestFor(photo, dropZones)),
      signal: AbortSignal.timeout(geminiSettings.timeoutMs),
    })

    // 429 is a rate limit or a used-up free allowance, & 503 an overloaded model, so both can work later
    if (response.status === 429 || response.status === 503) throw new PageReaderBusyError(`Gemini answered ${response.status}`)
    // gemini's error bodies are short JSON messages, but I cap what goes into the logs anyway
    if (!response.ok) throw new GeminiApiError(response.status, (await response.text()).slice(0, 200))

    const reply = generateContentReplyShape.parse(await response.json())
    const candidate = reply.candidates?.[0]
    if (!candidate) throw new Error(`Gemini gave no reply${reply.promptFeedback?.blockReason ? `, blocked for ${reply.promptFeedback.blockReason}` : ''}`)
    if (candidate.finishReason && candidate.finishReason !== 'STOP') throw new Error(`Gemini stopped reading early: ${candidate.finishReason}`)

    // thinking can come back as parts of its own, & only the answer itself is the page
    const answer = (candidate.content?.parts ?? []).filter((part) => !part.thought).map((part) => part.text ?? '').join('')
    return draftsFromReading(pageReadingShape.parse(JSON.parse(answer)))
  }

  private requestFor(photo: PagePhoto, dropZones: readonly DropZoneChoice[]) {
    return {
      systemInstruction: { parts: [{ text: pageReadingInstructions }] },
      contents: [
        {
          role: 'user',
          parts: [
            { inlineData: { mimeType: photo.contentType, data: Buffer.from(photo.bytes).toString('base64') }, mediaResolution: { level: geminiSettings.mediaResolution } },
            { text: dropZoneListText(dropZones) },
          ],
        },
      ],
      generationConfig: {
        responseMimeType: 'application/json',
        responseSchema: pageReadingSchema(dropZones),
        thinkingConfig: { thinkingLevel: geminiSettings.thinkingLevel },
      },
    }
  }
}
