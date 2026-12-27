import { PCO_API_BASE, PCOError } from '../types/index'
import type { PCOAuthConfig, PCOScope, PCOIdTokenClaims, PCOUserInfo } from '../types/index'
import { buildAuthorizeUrl } from './authorize'

export interface OidcOptions {
  scopes?: PCOScope[]
  state?: string
  nonce?: string
  prompt?: 'select_account' | 'login'
  pkce?: { codeChallenge: string }
}

/**
 * Builds a PCO OIDC authorize URL.
 * Always includes 'openid' in the scopes.
 */
export function buildOidcAuthorizeUrl(config: PCOAuthConfig, options: OidcOptions = {}): string {
  const { scopes = [], state, nonce, prompt, pkce } = options

  // Ensure openid is in scopes without duplicating it
  const mergedScopes: PCOScope[] = scopes.includes('openid')
    ? scopes
    : ['openid', ...scopes]

  const url = new URL(
    buildAuthorizeUrl(config, { scopes: mergedScopes, state, pkce })
  )

  if (nonce !== undefined) {
    url.searchParams.set('nonce', nonce)
  }

  if (prompt !== undefined) {
    url.searchParams.set('prompt', prompt)
  }

  return url.toString()
}

/**
 * Decodes a JWT ID token payload without verifying the signature.
 * WARNING: This does NOT verify the signature or any claim. To sign someone
 * in, use `verifyIdToken` (or `createPCOAuth().finish()`), never this.
 */
export function parseIdToken(idToken: string): PCOIdTokenClaims {
  const parts = idToken.split('.')
  if (parts.length !== 3) {
    throw new Error('Invalid JWT: expected 3 parts separated by "."')
  }

  return JSON.parse(new TextDecoder().decode(base64urlDecode(parts[1]))) as PCOIdTokenClaims
}

function base64urlDecode(value: string): Uint8Array<ArrayBuffer> {
  const base64 = value.replace(/-/g, '+').replace(/_/g, '/')
  const padded = base64.padEnd(base64.length + ((4 - (base64.length % 4)) % 4), '=')
  const binary = atob(padded)
  const bytes = new Uint8Array(new ArrayBuffer(binary.length))
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i)
  return bytes
}

// ── ID token verification ───────────────────────────────────────────────────

/** Where Planning Center publishes the keys that sign ID tokens. */
export const PCO_JWKS_URL = `${PCO_API_BASE}/oauth/discovery/keys`

const JWKS_CACHE_MS = 60 * 60 * 1000
const JWKS_TIMEOUT_MS = 10_000

export type PCOJwk = JsonWebKey & { kid?: string }

let cachedJwks: { keys: PCOJwk[]; fetchedAt: number } | null = null

async function fetchJwks(): Promise<PCOJwk[]> {
  const response = await fetch(PCO_JWKS_URL, { signal: AbortSignal.timeout(JWKS_TIMEOUT_MS) })
  if (!response.ok) {
    throw new PCOError(`PCO signing keys request failed: ${response.status}`, response.status)
  }
  const body = (await response.json()) as { keys?: PCOJwk[] }
  return Array.isArray(body.keys) ? body.keys : []
}

/** Clears the in-memory signing key cache (for tests). */
export function clearJwksCache(): void {
  cachedJwks = null
}

export interface VerifyIdTokenOptions {
  /** Your OAuth client id. The token must have been issued to it. */
  clientId: string
  /**
   * The Planning Center organization this app serves. A token from any other
   * organization is rejected. Required: an app that accepts every
   * organization must say so with `'any'`.
   */
  organizationId: string | number | 'any'
  /** The nonce sent on the authorize request. When given, the token must carry it. */
  nonce?: string
  /** Allowed clock difference in seconds (default: 60). */
  clockToleranceSec?: number
  /** Supplies the signing keys (default: fetch Planning Center's, cached for an hour). */
  getKeys?: () => Promise<PCOJwk[]>
  /** Current time in ms (default: Date.now()). */
  now?: number
}

export class PCOIdTokenError extends Error {
  constructor(
    message: string,
    /** Machine-readable reason, safe to log. */
    public readonly reason:
      | 'malformed'
      | 'algorithm'
      | 'unknown_key'
      | 'signature'
      | 'issuer'
      | 'audience'
      | 'expired'
      | 'issued_in_future'
      | 'nonce'
      | 'organization'
      | 'subject',
  ) {
    super(message)
    this.name = 'PCOIdTokenError'
  }
}

function sameString(a: string, b: string): boolean {
  if (a.length !== b.length) return false
  let diff = 0
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i)
  return diff === 0
}

/**
 * Verifies a Planning Center ID token and returns its claims.
 *
 * Checks, in order: RS256 signature against Planning Center's published keys,
 * issuer, audience (your client id), expiry, issue time, nonce, organization,
 * and that a subject is present. Throws `PCOIdTokenError` on any failure.
 */
export async function verifyIdToken(
  idToken: string,
  options: VerifyIdTokenOptions,
): Promise<PCOIdTokenClaims> {
  const parts = typeof idToken === 'string' ? idToken.split('.') : []
  if (parts.length !== 3) throw new PCOIdTokenError('ID token is not a JWT', 'malformed')

  let header: { alg?: string; kid?: string }
  let claims: PCOIdTokenClaims
  let signature: Uint8Array<ArrayBuffer>
  try {
    header = JSON.parse(new TextDecoder().decode(base64urlDecode(parts[0])))
    claims = JSON.parse(new TextDecoder().decode(base64urlDecode(parts[1])))
    signature = base64urlDecode(parts[2])
  } catch {
    throw new PCOIdTokenError('ID token could not be decoded', 'malformed')
  }
  if (!header || typeof header !== 'object' || !claims || typeof claims !== 'object') {
    throw new PCOIdTokenError('ID token could not be decoded', 'malformed')
  }

  // Only the algorithm Planning Center documents. Never trust the header to choose.
  if (header.alg !== 'RS256') throw new PCOIdTokenError('ID token is not signed with RS256', 'algorithm')

  const findKey = (keys: PCOJwk[]) =>
    keys.find((k) => k.kty === 'RSA' && (header.kid === undefined || k.kid === header.kid))

  let jwk: PCOJwk | undefined
  if (options.getKeys) {
    jwk = findKey(await options.getKeys())
  } else {
    const now = Date.now()
    if (!cachedJwks || now - cachedJwks.fetchedAt > JWKS_CACHE_MS) {
      cachedJwks = { keys: await fetchJwks(), fetchedAt: now }
    }
    jwk = findKey(cachedJwks.keys)
    if (!jwk) {
      // Keys rotate: one fresh fetch before giving up.
      cachedJwks = { keys: await fetchJwks(), fetchedAt: now }
      jwk = findKey(cachedJwks.keys)
    }
  }
  if (!jwk) throw new PCOIdTokenError('ID token was signed with an unknown key', 'unknown_key')

  let valid = false
  try {
    const key = await crypto.subtle.importKey(
      'jwk',
      { kty: jwk.kty, n: jwk.n, e: jwk.e, alg: 'RS256', ext: true },
      { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
      false,
      ['verify'],
    )
    valid = await crypto.subtle.verify(
      'RSASSA-PKCS1-v1_5',
      key,
      signature,
      new TextEncoder().encode(`${parts[0]}.${parts[1]}`),
    )
  } catch {
    valid = false
  }
  if (!valid) throw new PCOIdTokenError('ID token signature is not valid', 'signature')

  if (claims.iss !== PCO_API_BASE) throw new PCOIdTokenError('ID token has the wrong issuer', 'issuer')

  const audiences = Array.isArray(claims.aud) ? claims.aud : [claims.aud]
  if (!audiences.includes(options.clientId)) {
    throw new PCOIdTokenError('ID token was issued to a different app', 'audience')
  }

  const nowSec = (options.now ?? Date.now()) / 1000
  const tolerance = options.clockToleranceSec ?? 60
  if (typeof claims.exp !== 'number' || claims.exp + tolerance < nowSec) {
    throw new PCOIdTokenError('ID token has expired', 'expired')
  }
  if (typeof claims.iat === 'number' && claims.iat - tolerance > nowSec) {
    throw new PCOIdTokenError('ID token was issued in the future', 'issued_in_future')
  }

  if (options.nonce !== undefined) {
    if (typeof claims.nonce !== 'string' || !sameString(claims.nonce, options.nonce)) {
      throw new PCOIdTokenError('ID token nonce does not match', 'nonce')
    }
  }

  if (options.organizationId !== 'any') {
    if (
      claims.organization_id === undefined ||
      claims.organization_id === null ||
      String(claims.organization_id) !== String(options.organizationId)
    ) {
      throw new PCOIdTokenError('ID token is from a different organization', 'organization')
    }
  }

  if (typeof claims.sub !== 'string' && typeof claims.sub !== 'number') {
    throw new PCOIdTokenError('ID token has no subject', 'subject')
  }
  if (String(claims.sub).length === 0) throw new PCOIdTokenError('ID token has no subject', 'subject')

  return { ...claims, sub: String(claims.sub) }
}

/**
 * Fetches the OIDC UserInfo endpoint.
 */
export async function fetchUserInfo(accessToken: string, userAgent: string): Promise<PCOUserInfo> {
  const response = await fetch(`${PCO_API_BASE}/oauth/userinfo`, {
    method: 'GET',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'User-Agent': userAgent,
    },
  })

  if (!response.ok) {
    throw new PCOError(`PCO userinfo error: ${response.status}`, response.status)
  }

  return response.json() as Promise<PCOUserInfo>
}
