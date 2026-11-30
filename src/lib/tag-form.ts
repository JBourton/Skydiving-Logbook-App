import { z } from 'zod'
import { type NewTag, tagCategories } from '~/domain/tag'

// the 1 place tag names from forms get checked, for adding & renaming alike
const tagNameSchema = z.string().trim().min(1).max(40)

const newTagSchema = z.object({ name: tagNameSchema, category: z.enum(tagCategories) })

export function parseNewTag(input: Record<string, unknown>): NewTag | null {
  const parsed = newTagSchema.safeParse(input)
  return parsed.success ? parsed.data : null
}

export function parseTagName(value: unknown): string | null {
  const parsed = tagNameSchema.safeParse(value)
  return parsed.success ? parsed.data : null
}
