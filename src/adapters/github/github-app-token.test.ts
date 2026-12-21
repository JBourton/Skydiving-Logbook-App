import { generateKeyPairSync, verify } from 'node:crypto'
import { describe, expect, it } from 'vitest'
import { createAppJwt } from './github-app-token'

// GitHub hands out keys in this PKCS#1 form, so the tests make one the same way
const { privateKey, publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048, privateKeyEncoding: { type: 'pkcs1', format: 'pem' }, publicKeyEncoding: { type: 'spki', format: 'pem' } })

const now = new Date('2026-12-19T12:00:00Z')

function decodePart(part: string | undefined): unknown {
  return JSON.parse(Buffer.from(part ?? '', 'base64url').toString('utf8'))
}

function isSignedBy(jwt: string, publicKeyPem: string): boolean {
  const [header, claims, signature] = jwt.split('.')
  return verify('sha256', Buffer.from(`${header}.${claims}`), publicKeyPem, Buffer.from(signature ?? '', 'base64url'))
}

describe('the GitHub App JWT', () => {
  it("is an RS256 token GitHub can check with the app's public key", () => {
    const jwt = createAppJwt({ appId: '123456', privateKey }, now)
    const [header, claims] = jwt.split('.')

    expect(decodePart(header)).toEqual({ alg: 'RS256', typ: 'JWT' })
    expect(isSignedBy(jwt, publicKey)).toBe(true)
    expect(decodePart(claims)).toEqual({ iat: now.getTime() / 1000 - 60, exp: now.getTime() / 1000 + 9 * 60, iss: '123456' })
  })

  it('reads a private key whose line breaks arrived as \\n', () => {
    const flattenedKey = privateKey.replace(/\n/g, '\\n')
    expect(isSignedBy(createAppJwt({ appId: '123456', privateKey: flattenedKey }, now), publicKey)).toBe(true)
  })
})
