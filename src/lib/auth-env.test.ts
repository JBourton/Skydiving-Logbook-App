import { describe, expect, it } from 'vitest'
import { isPrivatePath } from './auth-env'

describe('isPrivatePath', () => {
  it('protects the dashboard and every logbook route', () => {
    expect(isPrivatePath('/')).toBe(true)
    expect(isPrivatePath('/jumps')).toBe(true)
    expect(isPrivatePath('/jumps/abc-123')).toBe(true)
    expect(isPrivatePath('/jumps/abc-123/edit')).toBe(true)
    expect(isPrivatePath('/settings')).toBe(true)
    expect(isPrivatePath('/gear')).toBe(true)
    expect(isPrivatePath('/progress')).toBe(true)
    expect(isPrivatePath('/stats')).toBe(true)
    expect(isPrivatePath('/wrapped')).toBe(true)
    expect(isPrivatePath('/beta')).toBe(true)
  })

  it('leaves the marketing pages public, so a signed-out visitor can still read them', () => {
    expect(isPrivatePath('/about')).toBe(false)
    expect(isPrivatePath('/contact')).toBe(false)
    expect(isPrivatePath('/login')).toBe(false)
  })

  it('matches on path segments, so a future /jumpsuits route is not caught by /jumps', () => {
    expect(isPrivatePath('/jumpsuits')).toBe(false)
    expect(isPrivatePath('/gearbox')).toBe(false)
  })
})
