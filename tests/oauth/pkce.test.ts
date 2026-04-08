import { describe, it, expect } from 'vitest'
import { generateCodeVerifier, generateCodeChallenge } from '../../src/oauth/pkce'

describe('generateCodeVerifier', () => {
  it('returns a string', () => {
    const verifier = generateCodeVerifier()
    expect(typeof verifier).toBe('string')
  })

  it('returns a string of 43-128 characters', () => {
    const verifier = generateCodeVerifier()
    expect(verifier.length).toBeGreaterThanOrEqual(43)
    expect(verifier.length).toBeLessThanOrEqual(128)
  })

  it('uses only unreserved URL characters [A-Za-z0-9._~-]', () => {
    const verifier = generateCodeVerifier()
    expect(verifier).toMatch(/^[A-Za-z0-9._~-]+$/)
  })

  it('returns a different value each call (random)', () => {
    const v1 = generateCodeVerifier()
    const v2 = generateCodeVerifier()
    expect(v1).not.toBe(v2)
  })
})

describe('generateCodeChallenge', () => {
  it('returns a string', async () => {
    const verifier = generateCodeVerifier()
    const challenge = await generateCodeChallenge(verifier)
    expect(typeof challenge).toBe('string')
  })

  it('returns a base64url-encoded string (no +, /, or = characters)', async () => {
    const verifier = generateCodeVerifier()
    const challenge = await generateCodeChallenge(verifier)
    expect(challenge).toMatch(/^[A-Za-z0-9_-]+$/)
  })

  it('returns a 43-character string for SHA-256 hash', async () => {
    // SHA-256 produces 32 bytes → base64url is ceil(32 * 4/3) = 43 chars (no padding)
    const verifier = generateCodeVerifier()
    const challenge = await generateCodeChallenge(verifier)
    expect(challenge.length).toBe(43)
  })

  it('is deterministic for the same verifier', async () => {
    const verifier = 'dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk'
    const c1 = await generateCodeChallenge(verifier)
    const c2 = await generateCodeChallenge(verifier)
    expect(c1).toBe(c2)
  })

  it('matches the known RFC 7636 test vector', async () => {
    // From RFC 7636 Appendix B:
    // code_verifier = "dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk"
    // code_challenge = "E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM"
    const verifier = 'dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk'
    const challenge = await generateCodeChallenge(verifier)
    expect(challenge).toBe('E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM')
  })
})
