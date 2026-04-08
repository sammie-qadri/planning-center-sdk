import { describe, it, expect, beforeAll, afterEach, afterAll } from 'vitest'
import { http, HttpResponse } from 'msw'
import { setupServer } from 'msw/node'
import { buildOidcAuthorizeUrl, parseIdToken, fetchUserInfo } from '../../src/oauth/oidc'
import type { PCOAuthConfig, PCOIdTokenClaims, PCOUserInfo } from '../../src/types/index'

const config: PCOAuthConfig = {
  clientId: 'test-client-id',
  clientSecret: 'test-secret',
  redirectUri: 'https://example.com/callback',
  userAgent: 'TestApp/1.0',
}

// Create a base64url-encoded JWT for testing parseIdToken
function makeJwt(payload: Record<string, unknown>): string {
  const header = btoa(JSON.stringify({ alg: 'RS256', typ: 'JWT' }))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=/g, '')
  const body = btoa(JSON.stringify(payload))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=/g, '')
  return `${header}.${body}.fake-signature`
}

const mockClaims: PCOIdTokenClaims = {
  iss: 'https://api.planningcenteronline.com',
  sub: 'user-123',
  aud: 'test-client-id',
  name: 'John Doe',
  email: 'john@example.com',
  organization_id: 42,
  organization_name: 'First Baptist',
  nonce: 'nonce-abc',
  exp: 1700010000,
  iat: 1700000000,
}

const server = setupServer()

beforeAll(() => server.listen())
afterEach(() => server.resetHandlers())
afterAll(() => server.close())

describe('buildOidcAuthorizeUrl', () => {
  it('returns a valid URL string', () => {
    const url = buildOidcAuthorizeUrl(config)
    expect(() => new URL(url)).not.toThrow()
  })

  it('always includes openid in scopes', () => {
    const url = buildOidcAuthorizeUrl(config)
    const parsed = new URL(url)
    const scopes = parsed.searchParams.get('scope')?.split(' ') ?? []
    expect(scopes).toContain('openid')
  })

  it('combines openid with additional provided scopes', () => {
    const url = buildOidcAuthorizeUrl(config, { scopes: ['people', 'services'] })
    const parsed = new URL(url)
    const scopes = parsed.searchParams.get('scope')?.split(' ') ?? []
    expect(scopes).toContain('openid')
    expect(scopes).toContain('people')
    expect(scopes).toContain('services')
  })

  it('does not duplicate openid if included in provided scopes', () => {
    const url = buildOidcAuthorizeUrl(config, { scopes: ['openid', 'people'] })
    const parsed = new URL(url)
    const scopes = parsed.searchParams.get('scope')?.split(' ') ?? []
    const openidCount = scopes.filter((s) => s === 'openid').length
    expect(openidCount).toBe(1)
  })

  it('uses the correct PCO authorize endpoint', () => {
    const url = buildOidcAuthorizeUrl(config)
    const parsed = new URL(url)
    expect(parsed.origin).toBe('https://api.planningcenteronline.com')
    expect(parsed.pathname).toBe('/oauth/authorize')
  })

  it('includes state when provided', () => {
    const url = buildOidcAuthorizeUrl(config, { state: 'oidc-state' })
    const parsed = new URL(url)
    expect(parsed.searchParams.get('state')).toBe('oidc-state')
  })

  it('includes nonce when provided', () => {
    const url = buildOidcAuthorizeUrl(config, { nonce: 'random-nonce' })
    const parsed = new URL(url)
    expect(parsed.searchParams.get('nonce')).toBe('random-nonce')
  })

  it('does not include nonce when not provided', () => {
    const url = buildOidcAuthorizeUrl(config)
    const parsed = new URL(url)
    expect(parsed.searchParams.has('nonce')).toBe(false)
  })

  it('includes prompt when provided', () => {
    const url = buildOidcAuthorizeUrl(config, { prompt: 'login' })
    const parsed = new URL(url)
    expect(parsed.searchParams.get('prompt')).toBe('login')
  })

  it('includes select_account prompt', () => {
    const url = buildOidcAuthorizeUrl(config, { prompt: 'select_account' })
    const parsed = new URL(url)
    expect(parsed.searchParams.get('prompt')).toBe('select_account')
  })

  it('does not include prompt when not provided', () => {
    const url = buildOidcAuthorizeUrl(config)
    const parsed = new URL(url)
    expect(parsed.searchParams.has('prompt')).toBe(false)
  })

  it('includes PKCE params when pkce is provided', () => {
    const url = buildOidcAuthorizeUrl(config, {
      pkce: { codeChallenge: 'E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM' },
    })
    const parsed = new URL(url)
    expect(parsed.searchParams.get('code_challenge')).toBe(
      'E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM'
    )
    expect(parsed.searchParams.get('code_challenge_method')).toBe('S256')
  })
})

describe('parseIdToken', () => {
  it('decodes the JWT payload and returns claims', () => {
    const jwt = makeJwt(mockClaims)
    const claims = parseIdToken(jwt)
    expect(claims).toEqual(mockClaims)
  })

  it('correctly parses sub and iss', () => {
    const jwt = makeJwt({ iss: 'https://example.com', sub: 'u-999', aud: 'c', name: 'Alice', email: 'a@b.com', organization_id: 1, organization_name: 'Org', exp: 999, iat: 111 })
    const claims = parseIdToken(jwt)
    expect(claims.sub).toBe('u-999')
    expect(claims.iss).toBe('https://example.com')
  })

  it('handles JWTs without a nonce', () => {
    const payloadWithoutNonce = { ...mockClaims }
    delete payloadWithoutNonce.nonce
    const jwt = makeJwt(payloadWithoutNonce)
    const claims = parseIdToken(jwt)
    expect(claims.nonce).toBeUndefined()
  })

  it('throws if the token is malformed (not 3 parts)', () => {
    expect(() => parseIdToken('invalid-token')).toThrow()
  })
})

describe('fetchUserInfo', () => {
  it('sends a GET to /oauth/userinfo with Authorization and User-Agent headers', async () => {
    let capturedHeaders: Headers | null = null
    const mockUserInfo: PCOUserInfo = {
      sub: 'user-123',
      name: 'John Doe',
      email: 'john@example.com',
      organization_id: 42,
      organization_name: 'First Baptist',
    }

    server.use(
      http.get('https://api.planningcenteronline.com/oauth/userinfo', ({ request }) => {
        capturedHeaders = request.headers
        return HttpResponse.json(mockUserInfo)
      })
    )

    await fetchUserInfo('my-access-token', 'TestApp/1.0')
    expect(capturedHeaders?.get('authorization')).toBe('Bearer my-access-token')
    expect(capturedHeaders?.get('user-agent')).toBe('TestApp/1.0')
  })

  it('returns the user info data', async () => {
    const mockUserInfo: PCOUserInfo = {
      sub: 'user-456',
      name: 'Jane Smith',
      email: 'jane@example.com',
      organization_id: 99,
      organization_name: 'Lighthouse Church',
    }

    server.use(
      http.get('https://api.planningcenteronline.com/oauth/userinfo', () => {
        return HttpResponse.json(mockUserInfo)
      })
    )

    const result = await fetchUserInfo('access-token', 'TestApp/1.0')
    expect(result).toEqual(mockUserInfo)
  })

  it('throws on non-2xx response', async () => {
    server.use(
      http.get('https://api.planningcenteronline.com/oauth/userinfo', () => {
        return HttpResponse.json({ error: 'unauthorized' }, { status: 401 })
      })
    )

    await expect(fetchUserInfo('bad-token', 'TestApp/1.0')).rejects.toThrow()
  })
})
