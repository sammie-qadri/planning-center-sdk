import { describe, it, expect } from 'vitest'
import { buildAuthorizeUrl } from '../../src/oauth/authorize'
import type { PCOAuthConfig } from '../../src/types/index'

const config: PCOAuthConfig = {
  clientId: 'test-client-id',
  clientSecret: 'test-secret',
  redirectUri: 'https://example.com/callback',
  userAgent: 'TestApp/1.0',
}

describe('buildAuthorizeUrl', () => {
  it('returns a valid URL string', () => {
    const url = buildAuthorizeUrl(config)
    expect(() => new URL(url)).not.toThrow()
  })

  it('uses the correct PCO authorize endpoint', () => {
    const url = buildAuthorizeUrl(config)
    const parsed = new URL(url)
    expect(parsed.origin).toBe('https://api.planningcenteronline.com')
    expect(parsed.pathname).toBe('/oauth/authorize')
  })

  it('includes client_id from config', () => {
    const url = buildAuthorizeUrl(config)
    const parsed = new URL(url)
    expect(parsed.searchParams.get('client_id')).toBe('test-client-id')
  })

  it('includes redirect_uri from config', () => {
    const url = buildAuthorizeUrl(config)
    const parsed = new URL(url)
    expect(parsed.searchParams.get('redirect_uri')).toBe('https://example.com/callback')
  })

  it('sets response_type=code', () => {
    const url = buildAuthorizeUrl(config)
    const parsed = new URL(url)
    expect(parsed.searchParams.get('response_type')).toBe('code')
  })

  it('defaults to people scope when no scopes provided', () => {
    const url = buildAuthorizeUrl(config)
    const parsed = new URL(url)
    expect(parsed.searchParams.get('scope')).toBe('people')
  })

  it('uses provided scopes (space-separated)', () => {
    const url = buildAuthorizeUrl(config, { scopes: ['people', 'services'] })
    const parsed = new URL(url)
    expect(parsed.searchParams.get('scope')).toBe('people services')
  })

  it('includes state when provided', () => {
    const url = buildAuthorizeUrl(config, { state: 'random-state-123' })
    const parsed = new URL(url)
    expect(parsed.searchParams.get('state')).toBe('random-state-123')
  })

  it('does not include state when not provided', () => {
    const url = buildAuthorizeUrl(config)
    const parsed = new URL(url)
    expect(parsed.searchParams.has('state')).toBe(false)
  })

  it('includes code_challenge and code_challenge_method=S256 when pkce provided', () => {
    const url = buildAuthorizeUrl(config, {
      pkce: { codeChallenge: 'E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM' },
    })
    const parsed = new URL(url)
    expect(parsed.searchParams.get('code_challenge')).toBe(
      'E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM'
    )
    expect(parsed.searchParams.get('code_challenge_method')).toBe('S256')
  })

  it('does not include PKCE params when pkce is not provided', () => {
    const url = buildAuthorizeUrl(config)
    const parsed = new URL(url)
    expect(parsed.searchParams.has('code_challenge')).toBe(false)
    expect(parsed.searchParams.has('code_challenge_method')).toBe(false)
  })

  it('combines scopes, state, and pkce options together', () => {
    const url = buildAuthorizeUrl(config, {
      scopes: ['people', 'giving'],
      state: 'my-state',
      pkce: { codeChallenge: 'abc123' },
    })
    const parsed = new URL(url)
    expect(parsed.searchParams.get('scope')).toBe('people giving')
    expect(parsed.searchParams.get('state')).toBe('my-state')
    expect(parsed.searchParams.get('code_challenge')).toBe('abc123')
    expect(parsed.searchParams.get('code_challenge_method')).toBe('S256')
  })
})
