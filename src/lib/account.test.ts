import { describe, expect, it } from 'vitest'
import { describeAccount } from './account'

const signedInUser = { id: 'user-1', name: 'Joshua Bourton', email: 'jo@example.test' }

describe('describeAccount', () => {
  it('reports demo mode first, whatever else is configured', () => {
    expect(describeAccount({ isDemo: true, signInConfigured: true, sessionUser: signedInUser })).toEqual({ kind: 'demo' })
  })

  it('reports the development user when sign-in is not configured', () => {
    expect(describeAccount({ isDemo: false, signInConfigured: false, sessionUser: null })).toEqual({ kind: 'development' })
  })

  it('shows the name and email of whoever is signed in', () => {
    expect(describeAccount({ isDemo: false, signInConfigured: true, sessionUser: signedInUser })).toEqual({
      kind: 'signed-in',
      name: 'Joshua Bourton',
      email: 'jo@example.test',
    })
  })

  it('allows either the name or the email to be missing, rather than showing blank text', () => {
    expect(describeAccount({ isDemo: false, signInConfigured: true, sessionUser: { id: 'u', name: '  ', email: 'jo@example.test' } })).toEqual({
      kind: 'signed-in',
      name: null,
      email: 'jo@example.test',
    })
    expect(describeAccount({ isDemo: false, signInConfigured: true, sessionUser: { id: 'u' } })).toEqual({
      kind: 'signed-in',
      name: null,
      email: null,
    })
  })

  it('treats no session as signed out', () => {
    expect(describeAccount({ isDemo: false, signInConfigured: true, sessionUser: null })).toEqual({ kind: 'signed-out' })
  })

  it('does not show a session with no user id as a sign-in', () => {
    expect(describeAccount({ isDemo: false, signInConfigured: true, sessionUser: { name: 'Someone' } })).toEqual({ kind: 'signed-out' })
  })
})
