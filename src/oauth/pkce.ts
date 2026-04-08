/**
 * PKCE (Proof Key for Code Exchange) utilities for OAuth 2.0.
 * @see https://tools.ietf.org/html/rfc7636
 */

const UNRESERVED_CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-._~'

/**
 * Generates a cryptographically random PKCE code verifier.
 * Length: 43–128 characters using unreserved URL characters [A-Za-z0-9._~-].
 */
export function generateCodeVerifier(): string {
  const length = 128
  const array = new Uint8Array(length)
  crypto.getRandomValues(array)
  return Array.from(array)
    .map((byte) => UNRESERVED_CHARS[byte % UNRESERVED_CHARS.length])
    .join('')
}

/**
 * Generates a PKCE code challenge from a code verifier.
 * Uses SHA-256 and base64url encoding (no padding).
 */
export async function generateCodeChallenge(verifier: string): Promise<string> {
  const encoder = new TextEncoder()
  const data = encoder.encode(verifier)
  const digest = await crypto.subtle.digest('SHA-256', data)
  return base64urlEncode(new Uint8Array(digest))
}

function base64urlEncode(buffer: Uint8Array): string {
  const base64 = btoa(String.fromCharCode(...buffer))
  return base64
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=/g, '')
}
