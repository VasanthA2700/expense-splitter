import { createSign, generateKeyPairSync } from 'crypto'
import { verifyGoogleIdToken } from './google-id-token'

const CLIENT = 'client-123.apps.googleusercontent.com'
const { privateKey, publicKey } = generateKeyPairSync('rsa', {
  modulusLength: 2048,
})
const other = generateKeyPairSync('rsa', { modulusLength: 2048 })
const jwk = { ...publicKey.export({ format: 'jwk' }), kid: 'k1' }
const getKeys = async () => [jwk]
const NOW = Date.UTC(2026, 11, 30, 5, 0, 0)

function token(
  claims: Record<string, unknown>,
  { kid = 'k1', key = privateKey } = {},
) {
  const b64 = (o: object) =>
    Buffer.from(JSON.stringify(o)).toString('base64url')
  const body = `${b64({ alg: 'RS256', kid, typ: 'JWT' })}.${b64(claims)}`
  const sig = createSign('RSA-SHA256').update(body).sign(key, 'base64url')
  return `${body}.${sig}`
}

const good = {
  iss: 'https://accounts.google.com',
  aud: CLIENT,
  sub: '42',
  email: 'priya@example.com',
  email_verified: true,
  name: 'Priya',
  iat: NOW / 1000 - 10,
  exp: NOW / 1000 + 3600,
}

const verify = (t: string) =>
  verifyGoogleIdToken(t, CLIENT, { getKeys, now: NOW })

describe('verifyGoogleIdToken', () => {
  it('accepts a valid token', async () => {
    expect(await verify(token(good))).toEqual({
      email: 'priya@example.com',
      sub: '42',
      name: 'Priya',
    })
  })

  it.each([
    ['another app', { aud: 'someone-else' }],
    ['another issuer', { iss: 'https://evil.example' }],
    ['an expired token', { exp: NOW / 1000 - 3600 }],
    ['an unverified email', { email_verified: false }],
  ])('rejects %s', async (_, patch) => {
    expect(await verify(token({ ...good, ...patch }))).toBeNull()
  })

  it('rejects a token signed by a different key', async () => {
    expect(await verify(token(good, { key: other.privateKey }))).toBeNull()
  })

  it('rejects an unknown key id and garbage', async () => {
    expect(await verify(token(good, { kid: 'nope' }))).toBeNull()
    expect(await verify('not.a.token')).toBeNull()
    expect(await verify('')).toBeNull()
  })

  it('rejects a tampered payload', async () => {
    const [h, , s] = token(good).split('.')
    const forged = Buffer.from(
      JSON.stringify({ ...good, email: 'boss@example.com' }),
    ).toString('base64url')
    expect(await verify(`${h}.${forged}.${s}`)).toBeNull()
  })
})
