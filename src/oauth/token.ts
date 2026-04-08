import { PCO_API_BASE } from '../types/index'
import type { PCOAuthConfig, PCOTokenResponse, PCOTokenIntrospection } from '../types/index'

async function postJson<T>(url: string, body: Record<string, string>): Promise<T> {
  const response = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })

  if (!response.ok) {
    const text = await response.text()
    throw new Error(`HTTP ${response.status}: ${text}`)
  }

  return response.json() as Promise<T>
}

/**
 * Exchanges an authorization code for an access token.
 */
export async function exchangeCodeForToken(
  config: PCOAuthConfig,
  code: string,
  options: { codeVerifier?: string } = {}
): Promise<PCOTokenResponse> {
  const body: Record<string, string> = {
    grant_type: 'authorization_code',
    code,
    client_id: config.clientId,
    client_secret: config.clientSecret,
    redirect_uri: config.redirectUri,
  }

  if (options.codeVerifier !== undefined) {
    body.code_verifier = options.codeVerifier
  }

  return postJson<PCOTokenResponse>(`${PCO_API_BASE}/oauth/token`, body)
}

/**
 * Refreshes an access token using a refresh token.
 */
export async function refreshToken(
  config: PCOAuthConfig,
  token: string
): Promise<PCOTokenResponse> {
  return postJson<PCOTokenResponse>(`${PCO_API_BASE}/oauth/token`, {
    grant_type: 'refresh_token',
    refresh_token: token,
    client_id: config.clientId,
    client_secret: config.clientSecret,
  })
}

/**
 * Revokes an access or refresh token.
 */
export async function revokeToken(
  config: PCOAuthConfig,
  token: string,
  tokenTypeHint?: 'access_token' | 'refresh_token'
): Promise<void> {
  const body: Record<string, string> = {
    token,
    client_id: config.clientId,
    client_secret: config.clientSecret,
  }

  if (tokenTypeHint !== undefined) {
    body.token_type_hint = tokenTypeHint
  }

  const response = await fetch(`${PCO_API_BASE}/oauth/revoke`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })

  if (!response.ok) {
    const text = await response.text()
    throw new Error(`HTTP ${response.status}: ${text}`)
  }
}

/**
 * Introspects a token to check its validity and metadata.
 */
export async function introspectToken(
  config: PCOAuthConfig,
  token: string
): Promise<PCOTokenIntrospection> {
  return postJson<PCOTokenIntrospection>(`${PCO_API_BASE}/oauth/introspect`, {
    token,
    client_id: config.clientId,
    client_secret: config.clientSecret,
  })
}
