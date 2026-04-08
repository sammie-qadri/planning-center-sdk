import { describe, it, expect, beforeAll, afterEach, afterAll } from 'vitest'
import { http, HttpResponse } from 'msw'
import { setupServer } from 'msw/node'
import {
  exchangeCodeForToken,
  refreshToken,
  revokeToken,
  introspectToken,
} from '../../src/oauth/token'
import type { PCOAuthConfig, PCOTokenResponse, PCOTokenIntrospection } from '../../src/types/index'

const config: PCOAuthConfig = {
  clientId: 'test-client-id',
  clientSecret: 'test-secret',
  redirectUri: 'https://example.com/callback',
  userAgent: 'TestApp/1.0',
}

const mockTokenResponse: PCOTokenResponse = {
  access_token: 'access_abc123',
  token_type: 'Bearer',
  expires_in: 7200,
  refresh_token: 'refresh_xyz789',
  scope: 'people',
  created_at: 1700000000,
}

const server = setupServer()

beforeAll(() => server.listen())
afterEach(() => server.resetHandlers())
afterAll(() => server.close())

describe('exchangeCodeForToken', () => {
  it('sends a POST to /oauth/token and returns token response', async () => {
    server.use(
      http.post('https://api.planningcenteronline.com/oauth/token', async ({ request }) => {
        const body = await request.json() as Record<string, string>
        expect(body.grant_type).toBe('authorization_code')
        expect(body.code).toBe('auth-code-123')
        expect(body.client_id).toBe('test-client-id')
        expect(body.client_secret).toBe('test-secret')
        expect(body.redirect_uri).toBe('https://example.com/callback')
        return HttpResponse.json(mockTokenResponse)
      })
    )

    const result = await exchangeCodeForToken(config, 'auth-code-123')
    expect(result).toEqual(mockTokenResponse)
  })

  it('sends Content-Type: application/json', async () => {
    let capturedContentType: string | null = null
    server.use(
      http.post('https://api.planningcenteronline.com/oauth/token', ({ request }) => {
        capturedContentType = request.headers.get('content-type')
        return HttpResponse.json(mockTokenResponse)
      })
    )

    await exchangeCodeForToken(config, 'auth-code-123')
    expect(capturedContentType).toContain('application/json')
  })

  it('includes code_verifier when provided for PKCE', async () => {
    let capturedBody: Record<string, string> = {}
    server.use(
      http.post('https://api.planningcenteronline.com/oauth/token', async ({ request }) => {
        capturedBody = await request.json() as Record<string, string>
        return HttpResponse.json(mockTokenResponse)
      })
    )

    await exchangeCodeForToken(config, 'auth-code-123', { codeVerifier: 'my-verifier' })
    expect(capturedBody.code_verifier).toBe('my-verifier')
  })

  it('does not include code_verifier when not provided', async () => {
    let capturedBody: Record<string, string> = {}
    server.use(
      http.post('https://api.planningcenteronline.com/oauth/token', async ({ request }) => {
        capturedBody = await request.json() as Record<string, string>
        return HttpResponse.json(mockTokenResponse)
      })
    )

    await exchangeCodeForToken(config, 'auth-code-123')
    expect(capturedBody.code_verifier).toBeUndefined()
  })

  it('throws on non-2xx response', async () => {
    server.use(
      http.post('https://api.planningcenteronline.com/oauth/token', () => {
        return HttpResponse.json({ error: 'invalid_grant' }, { status: 400 })
      })
    )

    await expect(exchangeCodeForToken(config, 'bad-code')).rejects.toThrow()
  })
})

describe('refreshToken', () => {
  it('sends grant_type=refresh_token with the provided refresh token', async () => {
    let capturedBody: Record<string, string> = {}
    server.use(
      http.post('https://api.planningcenteronline.com/oauth/token', async ({ request }) => {
        capturedBody = await request.json() as Record<string, string>
        return HttpResponse.json(mockTokenResponse)
      })
    )

    await refreshToken(config, 'refresh_xyz789')
    expect(capturedBody.grant_type).toBe('refresh_token')
    expect(capturedBody.refresh_token).toBe('refresh_xyz789')
    expect(capturedBody.client_id).toBe('test-client-id')
    expect(capturedBody.client_secret).toBe('test-secret')
  })

  it('returns the new token response', async () => {
    server.use(
      http.post('https://api.planningcenteronline.com/oauth/token', () => {
        return HttpResponse.json(mockTokenResponse)
      })
    )

    const result = await refreshToken(config, 'refresh_xyz789')
    expect(result).toEqual(mockTokenResponse)
  })

  it('throws on non-2xx response', async () => {
    server.use(
      http.post('https://api.planningcenteronline.com/oauth/token', () => {
        return HttpResponse.json({ error: 'invalid_token' }, { status: 401 })
      })
    )

    await expect(refreshToken(config, 'bad-token')).rejects.toThrow()
  })
})

describe('revokeToken', () => {
  it('sends a POST to /oauth/revoke with the token', async () => {
    let capturedBody: Record<string, string> = {}
    server.use(
      http.post('https://api.planningcenteronline.com/oauth/revoke', async ({ request }) => {
        capturedBody = await request.json() as Record<string, string>
        return new HttpResponse(null, { status: 200 })
      })
    )

    await revokeToken(config, 'access_abc123')
    expect(capturedBody.token).toBe('access_abc123')
    expect(capturedBody.client_id).toBe('test-client-id')
    expect(capturedBody.client_secret).toBe('test-secret')
  })

  it('includes token_type_hint when provided', async () => {
    let capturedBody: Record<string, string> = {}
    server.use(
      http.post('https://api.planningcenteronline.com/oauth/revoke', async ({ request }) => {
        capturedBody = await request.json() as Record<string, string>
        return new HttpResponse(null, { status: 200 })
      })
    )

    await revokeToken(config, 'access_abc123', 'access_token')
    expect(capturedBody.token_type_hint).toBe('access_token')
  })

  it('does not include token_type_hint when not provided', async () => {
    let capturedBody: Record<string, string> = {}
    server.use(
      http.post('https://api.planningcenteronline.com/oauth/revoke', async ({ request }) => {
        capturedBody = await request.json() as Record<string, string>
        return new HttpResponse(null, { status: 200 })
      })
    )

    await revokeToken(config, 'access_abc123')
    expect(capturedBody.token_type_hint).toBeUndefined()
  })

  it('resolves to void on success', async () => {
    server.use(
      http.post('https://api.planningcenteronline.com/oauth/revoke', () => {
        return new HttpResponse(null, { status: 200 })
      })
    )

    const result = await revokeToken(config, 'access_abc123')
    expect(result).toBeUndefined()
  })

  it('throws on non-2xx response', async () => {
    server.use(
      http.post('https://api.planningcenteronline.com/oauth/revoke', () => {
        return HttpResponse.json({ error: 'invalid_request' }, { status: 400 })
      })
    )

    await expect(revokeToken(config, 'bad-token')).rejects.toThrow()
  })
})

describe('introspectToken', () => {
  it('sends a POST to /oauth/introspect with the token', async () => {
    let capturedBody: Record<string, string> = {}
    const introspectResponse: PCOTokenIntrospection = {
      active: true,
      scope: 'people',
      client_id: 'test-client-id',
      token_type: 'Bearer',
      exp: 1700010000,
      iat: 1700000000,
    }

    server.use(
      http.post('https://api.planningcenteronline.com/oauth/introspect', async ({ request }) => {
        capturedBody = await request.json() as Record<string, string>
        return HttpResponse.json(introspectResponse)
      })
    )

    const result = await introspectToken(config, 'access_abc123')
    expect(capturedBody.token).toBe('access_abc123')
    expect(result).toEqual(introspectResponse)
  })

  it('returns active: false for an inactive token', async () => {
    server.use(
      http.post('https://api.planningcenteronline.com/oauth/introspect', () => {
        return HttpResponse.json({ active: false })
      })
    )

    const result = await introspectToken(config, 'expired-token')
    expect(result.active).toBe(false)
  })

  it('throws on non-2xx response', async () => {
    server.use(
      http.post('https://api.planningcenteronline.com/oauth/introspect', () => {
        return HttpResponse.json({ error: 'server_error' }, { status: 500 })
      })
    )

    await expect(introspectToken(config, 'any-token')).rejects.toThrow()
  })
})
