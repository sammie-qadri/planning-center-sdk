import { PCO_API_BASE } from '../types/index'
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
 * WARNING: This does NOT verify the signature. Use only after obtaining the
 * token from a trusted source (the PCO token endpoint).
 */
export function parseIdToken(idToken: string): PCOIdTokenClaims {
  const parts = idToken.split('.')
  if (parts.length !== 3) {
    throw new Error('Invalid JWT: expected 3 parts separated by "."')
  }

  // Decode base64url to base64
  const base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/')
  // Pad to 4-char boundary
  const padded = base64.padEnd(base64.length + ((4 - (base64.length % 4)) % 4), '=')
  const json = atob(padded)
  return JSON.parse(json) as PCOIdTokenClaims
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
    const text = await response.text()
    throw new Error(`HTTP ${response.status}: ${text}`)
  }

  return response.json() as Promise<PCOUserInfo>
}
