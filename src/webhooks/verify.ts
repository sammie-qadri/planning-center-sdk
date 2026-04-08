import { createHmac, timingSafeEqual } from 'node:crypto'

/**
 * Verify the authenticity of a Planning Center webhook.
 *
 * @param secret - The authenticity_secret from your webhook subscription
 * @param body - The raw request body string
 * @param signature - The X-PCO-Webhooks-Authenticity header value
 * @returns true if the signature is valid
 */
export function verifyWebhookSignature(
  secret: string,
  body: string,
  signature: string,
): boolean {
  const computed = createHmac('sha256', secret).update(body).digest('hex')
  // Use timing-safe comparison to prevent timing attacks
  if (computed.length !== signature.length) return false

  const a = Buffer.from(computed)
  const b = Buffer.from(signature)
  return timingSafeEqual(a, b)
}
