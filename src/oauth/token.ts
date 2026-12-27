import { PCO_API_BASE, PCOError } from '../types/index'
import type { PCOAuthConfig, PCOTokenResponse, PCOTokenIntrospection } from '../types/index'

const OAUTH_TIMEOUT_MS = 15_000

/**
 * Builds the error for a failed OAuth call. The response body is NOT put in
 * the message (apps log messages); only the standard OAuth `error` code is
 * kept, on `errors`.
 */
async function oauthError(response: Response): Promise<PCOError> {
  let code = 'oauth_error'
  try {
    const parsed = (await response.json()) as { error?: unknown }
    if (typeof parsed?.error === 'string') code = parsed.error
  } catch {
    // not JSON: keep the generic code
  }
  return new PCOError(`PCO OAuth error: ${response.status} (${code})`, response.status, [
    { code, detail: code },
  ])
}

async function postOAuth(url: string, body: Record<string, string>): Promise<Response> {
  const response = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(OAUTH_TIMEOUT_MS),
  })
  if (!response.ok) throw await oauthError(response)
  return response
}

async function postJson<T>(url: string, body: Record<string, string>): Promise<T> {
  const response = await postOAuth(url, body)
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

  await postOAuth(`${PCO_API_BASE}/oauth/revoke`, body)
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
