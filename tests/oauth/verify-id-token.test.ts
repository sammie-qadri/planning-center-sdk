import { describe, it, expect, beforeAll, afterAll, afterEach } from 'vitest'
import { setupServer } from 'msw/node'
import { http, HttpResponse } from 'msw'
import { verifyIdToken, clearJwksCache, PCOIdTokenError, PCO_JWKS_URL } from '../../src/oauth/oidc'
import type { PCOJwk } from '../../src/oauth/oidc'
import { createPCOAuth, PCOAuthFlowError, PCO_AUTH_COOKIE } from '../../src/oauth/flow'

const ISS = 'https://api.planningcenteronline.com'
const CLIENT_ID = 'client-123'
const ORG = 4242

const b64url = (bytes: Uint8Array | string) =>
  Buffer.from(bytes as never).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=/g, '')

interface TestKey { privateKey: CryptoKey; jwk: PCOJwk }

async function makeKey(kid: string): Promise<TestKey> {
  const pair = await crypto.subtle.generateKey(
    { name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' },
    true,
    ['sign', 'verify'],
  )
  const jwk = (await crypto.subtle.exportKey('jwk', pair.publicKey)) as PCOJwk
  return { privateKey: pair.privateKey, jwk: { ...jwk, kid } }
}

async function sign(
  key: TestKey,
  claims: Record<string, unknown>,
  header: Record<string, unknown> = { alg: 'RS256', kid: key.jwk.kid },
): Promise<string> {
  const head = b64url(JSON.stringify(header))
  const body = b64url(JSON.stringify(claims))
  const sig = await crypto.subtle.sign('RSASSA-PKCS1-v1_5', key.privateKey, new TextEncoder().encode(`${head}.${body}`))
  return `${head}.${body}.${b64url(new Uint8Array(sig))}`
}

const nowSec = () => Math.floor(Date.now() / 1000)
const goodClaims = (extra: Record<string, unknown> = {}) => ({
  iss: ISS,
  sub: '777',
  aud: CLIENT_ID,
  name: 'Ada Volunteer',
  email: 'ada@example.com',
  organization_id: ORG,
  organization_name: 'First Church',
  nonce: 'nonce-1',
  iat: nowSec(),
  exp: nowSec() + 300,
  ...extra,
})

let key: TestKey
let otherKey: TestKey
const server = setupServer()

beforeAll(async () => {
  key = await makeKey('k1')
  otherKey = await makeKey('k2')
  server.listen({ onUnhandledRequest: 'error' })
})
afterEach(() => {
  server.resetHandlers()
  clearJwksCache()
})
afterAll(() => server.close())

const opts = (extra = {}) => ({
  clientId: CLIENT_ID,
  organizationId: ORG,
  nonce: 'nonce-1',
  getKeys: async () => [key.jwk],
  ...extra,
})

const reasonOf = async (p: Promise<unknown>) => {
  const err = await p.catch((e) => e)
  expect(err).toBeInstanceOf(PCOIdTokenError)
  return (err as PCOIdTokenError).reason
}

describe('verifyIdToken', () => {
  it('returns the claims of a valid token', async () => {
    const claims = await verifyIdToken(await sign(key, goodClaims()), opts())
    expect(claims.sub).toBe('777')
    expect(claims.email).toBe('ada@example.com')
    expect(claims.organization_id).toBe(ORG)
  })

  it('accepts the organization as a string or number, and an audience array', async () => {
    const token = await sign(key, goodClaims({ organization_id: String(ORG), aud: ['other', CLIENT_ID] }))
    await expect(verifyIdToken(token, opts({ organizationId: String(ORG) }))).resolves.toBeTruthy()
  })

  it('turns a numeric subject into a string', async () => {
    const claims = await verifyIdToken(await sign(key, goodClaims({ sub: 777 })), opts())
    expect(claims.sub).toBe('777')
  })

  it.each(['', 'a.b', 'a.b.c.d', '!!.!!.!!'])('rejects malformed token %j', async (token) => {
    expect(await reasonOf(verifyIdToken(token, opts()))).toBe('malformed')
  })

  it('rejects a token whose header or payload is not an object', async () => {
    const token = `${b64url('null')}.${b64url('null')}.${b64url('x')}`
    expect(await reasonOf(verifyIdToken(token, opts()))).toBe('malformed')
  })

  it('rejects alg none and HS256', async () => {
    const none = `${b64url(JSON.stringify({ alg: 'none' }))}.${b64url(JSON.stringify(goodClaims()))}.`
    expect(await reasonOf(verifyIdToken(none, opts()))).toBe('algorithm')
    const hs = await sign(key, goodClaims(), { alg: 'HS256', kid: 'k1' })
    expect(await reasonOf(verifyIdToken(hs, opts()))).toBe('algorithm')
  })

  it('rejects a token signed by a key Planning Center does not publish', async () => {
    const token = await sign(otherKey, goodClaims())
    expect(await reasonOf(verifyIdToken(token, opts()))).toBe('unknown_key')
  })

  it('rejects a forged signature under a published key id', async () => {
    const token = await sign(otherKey, goodClaims(), { alg: 'RS256', kid: 'k1' })
    expect(await reasonOf(verifyIdToken(token, opts()))).toBe('signature')
  })

  it('rejects a payload changed after signing', async () => {
    const token = await sign(key, goodClaims())
    const [h, , s] = token.split('.')
    const forged = `${h}.${b64url(JSON.stringify(goodClaims({ sub: '1' })))}.${s}`
    expect(await reasonOf(verifyIdToken(forged, opts()))).toBe('signature')
  })

  it('rejects a published key that cannot be imported', async () => {
    const token = await sign(key, goodClaims())
    const broken = { kty: 'RSA', kid: 'k1', n: '!!', e: 'AQAB' } as PCOJwk
    expect(await reasonOf(verifyIdToken(token, opts({ getKeys: async () => [broken] })))).toBe('signature')
  })

  it.each([
    ['issuer', { iss: 'https://evil.example' }],
    ['audience', { aud: 'someone-else' }],
    ['expired', { exp: nowSec() - 3600 }],
    ['expired', { exp: 'tomorrow' }],
    ['issued_in_future', { iat: nowSec() + 3600 }],
    ['nonce', { nonce: 'another' }],
    ['nonce', { nonce: undefined }],
    ['organization', { organization_id: 9999 }],
    ['organization', { organization_id: undefined }],
    ['subject', { sub: '' }],
    ['subject', { sub: undefined }],
  ])('rejects a bad %s', async (reason, change) => {
    const token = await sign(key, goodClaims(change as Record<string, unknown>))
    expect(await reasonOf(verifyIdToken(token, opts()))).toBe(reason)
  })

  it("accepts any organization only when told 'any'", async () => {
    const token = await sign(key, goodClaims({ organization_id: 9999 }))
    await expect(verifyIdToken(token, opts({ organizationId: 'any' }))).resolves.toBeTruthy()
  })

  it('skips the nonce check only when no nonce was expected', async () => {
    const token = await sign(key, goodClaims({ nonce: undefined }))
    await expect(verifyIdToken(token, opts({ nonce: undefined }))).resolves.toBeTruthy()
  })

  it('allows a small clock difference', async () => {
    const token = await sign(key, goodClaims({ exp: nowSec() - 30 }))
    await expect(verifyIdToken(token, opts())).resolves.toBeTruthy()
    expect(await reasonOf(verifyIdToken(token, opts({ clockToleranceSec: 0 })))).toBe('expired')
  })

  it('fetches and caches the published keys, and refetches once for a new key id', async () => {
    let calls = 0
    let keys = [key.jwk]
    server.use(
      http.get(PCO_JWKS_URL, () => {
        calls++
        return HttpResponse.json({ keys })
      }),
    )
    const base = { clientId: CLIENT_ID, organizationId: ORG, nonce: 'nonce-1' }
    await verifyIdToken(await sign(key, goodClaims()), base)
    await verifyIdToken(await sign(key, goodClaims()), base)
    expect(calls).toBe(1)

    keys = [key.jwk, otherKey.jwk] // rotation
    await verifyIdToken(await sign(otherKey, goodClaims()), base)
    expect(calls).toBe(2)
  })

  it('fails when the published keys cannot be fetched or are empty', async () => {
    server.use(http.get(PCO_JWKS_URL, () => HttpResponse.json({}, { status: 503 })))
    const base = { clientId: CLIENT_ID, organizationId: ORG }
    await expect(verifyIdToken(await sign(key, goodClaims()), base)).rejects.toMatchObject({ statusCode: 503 })

    server.use(http.get(PCO_JWKS_URL, () => HttpResponse.json({ nope: true })))
    expect(await reasonOf(verifyIdToken(await sign(key, goodClaims()), base))).toBe('unknown_key')
  })
})

describe('createPCOAuth', () => {
  const config = () => ({
    clientId: CLIENT_ID,
    clientSecret: 'secret',
    redirectUri: 'https://app.example/callback',
    userAgent: 'Test/1.0',
    organizationId: ORG,
    getKeys: async () => [key.jwk],
  })

  /** Planning Center stand-in: checks PKCE and issues an ID token with the nonce it was sent. */
  function mockTokenEndpoint(nonce: string, challenge: string, claims: Record<string, unknown> = {}, withIdToken = true) {
    const seen: Record<string, string>[] = []
    server.use(
      http.post(`${ISS}/oauth/token`, async ({ request }) => {
        const body = (await request.json()) as Record<string, string>
        seen.push(body)
        const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(body.code_verifier ?? ''))
        if (b64url(new Uint8Array(digest)) !== challenge) {
          return HttpResponse.json({ error: 'invalid_grant' }, { status: 400 })
        }
        return HttpResponse.json({
          access_token: 'at', token_type: 'Bearer', expires_in: 7200, refresh_token: 'rt',
          scope: 'openid', created_at: nowSec(),
          ...(withIdToken ? { id_token: await sign(key, goodClaims({ nonce, ...claims })) } : {}),
        })
      }),
    )
    return seen
  }

  it('requires an organization id', () => {
    expect(() => createPCOAuth({ ...config(), organizationId: undefined as never })).toThrow(/organizationId is required/)
    expect(() => createPCOAuth({ ...config(), organizationId: '' })).toThrow()
  })

  it('start() asks for identity only, with state, nonce and PKCE, and a safe cookie', async () => {
    const started = await createPCOAuth(config()).start()
    const url = new URL(started.url)
    expect(url.origin + url.pathname).toBe(`${ISS}/oauth/authorize`)
    expect(url.searchParams.get('scope')).toBe('openid')
    expect(url.searchParams.get('code_challenge_method')).toBe('S256')
    expect(url.searchParams.get('code_challenge')).toMatch(/^[A-Za-z0-9_-]{43}$/)
    expect(url.searchParams.get('state')).toMatch(/^[A-Za-z0-9_-]{43}$/)
    expect(url.searchParams.get('nonce')).toMatch(/^[A-Za-z0-9_-]{43}$/)
    expect(url.searchParams.get('state')).not.toBe(url.searchParams.get('nonce'))
    expect(started.cookie).toEqual({ name: PCO_AUTH_COOKIE, httpOnly: true, sameSite: 'lax', path: '/', maxAge: 600 })
    // The PKCE verifier stays out of the URL.
    const flow = JSON.parse(Buffer.from(started.cookieValue, 'base64url').toString())
    expect(started.url).not.toContain(flow.v)
  })

  it('start() passes prompt and extra scopes, and two starts never share secrets', async () => {
    const auth = createPCOAuth({ ...config(), scopes: ['people'] })
    const a = new URL((await auth.start({ prompt: 'login' })).url)
    const b = new URL((await auth.start()).url)
    expect(a.searchParams.get('scope')).toBe('openid people')
    expect(a.searchParams.get('prompt')).toBe('login')
    expect(a.searchParams.get('state')).not.toBe(b.searchParams.get('state'))
  })

  it('finish() returns a verified identity', async () => {
    const auth = createPCOAuth(config())
    const started = await auth.start()
    const url = new URL(started.url)
    const seen = mockTokenEndpoint(url.searchParams.get('nonce')!, url.searchParams.get('code_challenge')!)

    const person = await auth.finish({
      code: 'the-code',
      state: url.searchParams.get('state'),
      cookieValue: started.cookieValue,
    })

    expect(person).toMatchObject({
      sub: '777',
      organizationId: String(ORG),
      organizationName: 'First Church',
      name: 'Ada Volunteer',
      email: 'ada@example.com',
    })
    expect(person.tokens.access_token).toBe('at')
    expect(seen[0].code).toBe('the-code')
    expect(seen[0].redirect_uri).toBe('https://app.example/callback')
  })

  const flowReason = async (p: Promise<unknown>) => {
    const err = await p.catch((e) => e)
    expect(err).toBeInstanceOf(PCOAuthFlowError)
    return err as PCOAuthFlowError
  }

  it('finish() refuses before calling Planning Center when the callback is not ours', async () => {
    const auth = createPCOAuth(config())
    const started = await auth.start()
    const state = new URL(started.url).searchParams.get('state')
    // No token handler is registered: any network call would fail the test.
    expect((await flowReason(auth.finish({ code: '', state, cookieValue: started.cookieValue }))).reason).toBe('missing_code')
    expect((await flowReason(auth.finish({ code: 'c', state, cookieValue: null }))).reason).toBe('missing_cookie')
    expect((await flowReason(auth.finish({ code: 'c', state, cookieValue: 'not-a-cookie' }))).reason).toBe('bad_cookie')
    expect((await flowReason(auth.finish({ code: 'c', state, cookieValue: b64url('{"s":"x"}') }))).reason).toBe('bad_cookie')
    expect((await flowReason(auth.finish({ code: 'c', state: 'wrong', cookieValue: started.cookieValue }))).reason).toBe('state_mismatch')
    expect((await flowReason(auth.finish({ code: 'c', state: null, cookieValue: started.cookieValue }))).reason).toBe('state_mismatch')
  })

  it('finish() refuses an attempt older than ten minutes', async () => {
    const auth = createPCOAuth(config())
    const started = await auth.start()
    const flow = JSON.parse(Buffer.from(started.cookieValue, 'base64url').toString())
    const old = b64url(JSON.stringify({ ...flow, t: flow.t - 601 }))
    expect((await flowReason(auth.finish({ code: 'c', state: flow.s, cookieValue: old }))).reason).toBe('expired')
  })

  it('finish() refuses a sign-in from another organization', async () => {
    const auth = createPCOAuth(config())
    const started = await auth.start()
    const url = new URL(started.url)
    mockTokenEndpoint(url.searchParams.get('nonce')!, url.searchParams.get('code_challenge')!, { organization_id: 9999 })
    const err = await flowReason(
      auth.finish({ code: 'c', state: url.searchParams.get('state'), cookieValue: started.cookieValue }),
    )
    expect(err.reason).toBe('id_token')
    expect(err.idTokenReason).toBe('organization')
  })

  it('finish() refuses an ID token minted for a different sign-in attempt', async () => {
    const auth = createPCOAuth(config())
    const started = await auth.start()
    const url = new URL(started.url)
    mockTokenEndpoint('some-other-nonce', url.searchParams.get('code_challenge')!)
    const err = await flowReason(
      auth.finish({ code: 'c', state: url.searchParams.get('state'), cookieValue: started.cookieValue }),
    )
    expect(err.idTokenReason).toBe('nonce')
  })

  it('finish() refuses when Planning Center returns no ID token', async () => {
    const auth = createPCOAuth(config())
    const started = await auth.start()
    const url = new URL(started.url)
    mockTokenEndpoint(url.searchParams.get('nonce')!, url.searchParams.get('code_challenge')!, {}, false)
    const err = await flowReason(
      auth.finish({ code: 'c', state: url.searchParams.get('state'), cookieValue: started.cookieValue }),
    )
    expect(err.reason).toBe('no_id_token')
  })

  it('finish() passes a failed code exchange through as a PCOError', async () => {
    const auth = createPCOAuth(config())
    const started = await auth.start()
    const url = new URL(started.url)
    mockTokenEndpoint(url.searchParams.get('nonce')!, 'a-different-challenge')
    await expect(
      auth.finish({ code: 'c', state: url.searchParams.get('state'), cookieValue: started.cookieValue }),
    ).rejects.toMatchObject({ name: 'PCOError', statusCode: 400 })
  })
})
