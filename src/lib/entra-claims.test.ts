import { afterEach, describe, expect, it } from 'vitest'
import { isAllowedToSignIn, toExternalIdentity } from './entra-claims'

describe('toExternalIdentity', () => {
  it('prefers the object id, which is stable across apps in the tenant', () => {
    const identity = toExternalIdentity({ oid: 'object-id', sub: 'subject-id', email: 'jo@example.test' })

    expect(identity?.providerUserId).toBe('object-id')
  })

  it('falls back to the subject when Entra sends no object id', () => {
    const identity = toExternalIdentity({ sub: 'subject-id', email: 'jo@example.test' })

    expect(identity?.providerUserId).toBe('subject-id')
  })

  it('takes the email from preferred_username or upn when there is no email claim', () => {
    expect(toExternalIdentity({ oid: 'o', preferred_username: 'jo@example.test' })?.email).toBe('jo@example.test')
    expect(toExternalIdentity({ oid: 'o', upn: 'jo@example.test' })?.email).toBe('jo@example.test')
  })

  it('keeps the display name, and allows it to be missing', () => {
    expect(toExternalIdentity({ oid: 'o', email: 'jo@example.test', name: 'Jo Skydiver' })?.displayName).toBe('Jo Skydiver')
    expect(toExternalIdentity({ oid: 'o', email: 'jo@example.test' })?.displayName).toBeNull()
  })

  it('refuses a profile with no usable id or no email, rather than inventing one', () => {
    expect(toExternalIdentity({ email: 'jo@example.test' })).toBeNull()
    expect(toExternalIdentity({ oid: 'o' })).toBeNull()
    expect(toExternalIdentity({ oid: '   ', email: 'jo@example.test' })).toBeNull()
    expect(toExternalIdentity({ oid: 42, email: 'jo@example.test' })).toBeNull()
  })
})

describe('isAllowedToSignIn', () => {
  const originalAllowlist = process.env.AUTH_ALLOWED_USER_IDS

  afterEach(() => {
    if (originalAllowlist === undefined) delete process.env.AUTH_ALLOWED_USER_IDS
    else process.env.AUTH_ALLOWED_USER_IDS = originalAllowlist
  })

  it('lets anyone the App Registration admits in when no allowlist is set', () => {
    delete process.env.AUTH_ALLOWED_USER_IDS

    expect(isAllowedToSignIn('anybody')).toBe(true)
  })

  it('treats an empty or whitespace-only allowlist the same as none', () => {
    process.env.AUTH_ALLOWED_USER_IDS = '  ,  '

    expect(isAllowedToSignIn('anybody')).toBe(true)
  })

  it('admits only the listed object ids once an allowlist is set', () => {
    process.env.AUTH_ALLOWED_USER_IDS = 'mine, a-friends'

    expect(isAllowedToSignIn('mine')).toBe(true)
    expect(isAllowedToSignIn('a-friends')).toBe(true)
    expect(isAllowedToSignIn('a-stranger')).toBe(false)
  })
})
