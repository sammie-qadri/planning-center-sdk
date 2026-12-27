import { createHmac, timingSafeEqual } from 'node:crypto'

const HEX_SHA256 = /^[0-9a-f]{64}$/i

/**
 * Verify the authenticity of a Planning Center webhook (Node.js).
 *
 * @param secret - The authenticity_secret from your webhook subscription
 * @param body - The raw request body string, exactly as received
 * @param signature - The X-PCO-Webhooks-Authenticity header value
 * @returns true if the signature is valid; false for anything else (never throws)
 */
export function verifyWebhookSignature(
  secret: string,
  body: string,
  signature: string,
): boolean {
  // Anything that is not 64 hex characters cannot be a signature. Checking the
  // shape first also guarantees equal byte lengths for the comparison below.
  if (typeof signature !== 'string' || !HEX_SHA256.test(signature)) return false
  if (typeof secret !== 'string' || secret.length === 0) return false

  const computed = createHmac('sha256', secret).update(body).digest()
  return timingSafeEqual(computed, Buffer.from(signature, 'hex'))
}

/**
 * The same check with Web Crypto, for edge runtimes without `node:crypto`.
 * It returns a promise: always `await` it.
 */
export async function verifyWebhookSignatureAsync(
  secret: string,
  body: string,
  signature: string,
): Promise<boolean> {
  if (typeof signature !== 'string' || !HEX_SHA256.test(signature)) return false
  if (typeof secret !== 'string' || secret.length === 0) return false

  const encoder = new TextEncoder()
  const key = await crypto.subtle.importKey(
    'raw',
    encoder.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['verify'],
  )
  const bytes = new Uint8Array(32)
  for (let i = 0; i < 32; i++) bytes[i] = Number.parseInt(signature.slice(i * 2, i * 2 + 2), 16)
  // subtle.verify compares in constant time.
  return crypto.subtle.verify('HMAC', key, bytes, encoder.encode(body))
}
