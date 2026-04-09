/**
 * PKCE (Proof Key for Code Exchange) utilities for OAuth 2.0.
 * @see https://tools.ietf.org/html/rfc7636
 */

const UNRESERVED_CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-._~'

/**
 * Generates a cryptographically random PKCE code verifier.
 * Length: 128 characters using unreserved URL characters [A-Za-z0-9._~-].
 *
 * Uses rejection sampling to eliminate modular bias — bytes that would
 * produce a non-uniform distribution are discarded and re-sampled.
 */
export function generateCodeVerifier(): string {
  const length = 128
  const chars = UNRESERVED_CHARS
  // Reject bytes >= this threshold to eliminate modular bias.
  // 256 % 66 = 4, so bytes 252–255 would over-represent chars 0–3.
  const limit = 256 - (256 % chars.length)
  const result: string[] = []

  while (result.length < length) {
    // Over-sample to minimise loop iterations after rejection
    const array = new Uint8Array(length * 2)
    crypto.getRandomValues(array)
    for (const byte of array) {
      if (result.length >= length) break
      if (byte < limit) {
        result.push(chars[byte % chars.length])
      }
    }
  }

  return result.join('')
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
