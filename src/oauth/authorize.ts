import { PCO_API_BASE } from '../types/index'
import type { PCOAuthConfig, PCOScope } from '../types/index'

export interface AuthorizeOptions {
  scopes?: PCOScope[]
  state?: string
  pkce?: { codeChallenge: string }
}

/**
 * Builds a PCO OAuth authorize URL.
 *
 * @param config - OAuth client configuration
 * @param options - Optional scopes, state, and PKCE params
 * @returns The full authorization URL to redirect the user to
 */
export function buildAuthorizeUrl(config: PCOAuthConfig, options: AuthorizeOptions = {}): string {
  const { scopes = ['people'], state, pkce } = options

  const url = new URL(`${PCO_API_BASE}/oauth/authorize`)
  url.searchParams.set('client_id', config.clientId)
  url.searchParams.set('redirect_uri', config.redirectUri)
  url.searchParams.set('response_type', 'code')
  url.searchParams.set('scope', scopes.join(' '))

  if (state !== undefined) {
    url.searchParams.set('state', state)
  }

  if (pkce) {
    url.searchParams.set('code_challenge', pkce.codeChallenge)
    url.searchParams.set('code_challenge_method', 'S256')
  }

  return url.toString()
}
