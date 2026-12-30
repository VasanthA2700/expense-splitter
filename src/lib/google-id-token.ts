import { createPublicKey, createVerify, type JsonWebKeyInput } from 'crypto'

// Checks a "Sign in with Google" ID token on the server: Google's signature
// (RS256, keys from Google's published JWKS), that it was issued for our
// client ID, that it hasn't expired, and that Google has verified the email.
// Only the public client ID is needed; there is no client secret.

const JWKS_URL = 'https://www.googleapis.com/oauth2/v3/certs'
const ISSUERS = ['accounts.google.com', 'https://accounts.google.com']
/** Allowed clock difference between us and Google. */
const SKEW_S = 60

type Jwk = JsonWebKeyInput['key'] & { kid?: string }
export type JwksFetcher = () => Promise<Jwk[]>

let cached: { keys: Jwk[]; until: number } | null = null

const fetchGoogleKeys: JwksFetcher = async () => {
  if (cached && cached.until > Date.now()) return cached.keys
  const res = await fetch(JWKS_URL)
  if (!res.ok) throw new Error(`Google keys: HTTP ${res.status}`)
  const { keys } = (await res.json()) as { keys: Jwk[] }
  const maxAge = /max-age=(\d+)/.exec(res.headers.get('cache-control') ?? '')
  cached = {
    keys,
    until: Date.now() + Math.min(Number(maxAge?.[1] ?? 3600), 86400) * 1000,
  }
  return keys
}

export type GoogleIdentity = { email: string; name?: string; sub: string }

function decodePart(part: string) {
  return JSON.parse(Buffer.from(part, 'base64url').toString('utf8'))
}

/** The verified identity, or null for any token that doesn't pass. */
export async function verifyGoogleIdToken(
  token: string,
  clientId: string,
  { getKeys = fetchGoogleKeys, now = Date.now() } = {},
): Promise<GoogleIdentity | null> {
  if (!clientId || typeof token !== 'string') return null
  const parts = token.split('.')
  if (parts.length !== 3) return null
  let header: { alg?: string; kid?: string }
  let claims: Record<string, unknown>
  try {
    header = decodePart(parts[0])
    claims = decodePart(parts[1])
  } catch {
    return null
  }
  if (header.alg !== 'RS256' || !header.kid) return null

  const jwk = (await getKeys()).find((k) => k.kid === header.kid)
  if (!jwk) return null
  const verifier = createVerify('RSA-SHA256')
  verifier.update(`${parts[0]}.${parts[1]}`)
  const key = createPublicKey({ key: jwk, format: 'jwk' })
  if (!verifier.verify(key, Buffer.from(parts[2], 'base64url'))) return null

  const nowS = Math.floor(now / 1000)
  if (!ISSUERS.includes(claims.iss as string)) return null
  if (claims.aud !== clientId) return null
  if (typeof claims.exp !== 'number' || claims.exp + SKEW_S < nowS) return null
  if (typeof claims.iat === 'number' && claims.iat - SKEW_S > nowS) return null
  if (claims.email_verified !== true || typeof claims.email !== 'string')
    return null
  return {
    email: claims.email,
    sub: String(claims.sub),
    name: typeof claims.name === 'string' ? claims.name : undefined,
  }
}
