import { describe, it, expect } from 'vitest'
import { verifyWebhookSignature, verifyWebhookSignatureAsync } from '../../src/webhooks/verify'
import { createHmac } from 'node:crypto'

describe('verifyWebhookSignature', () => {
  const secret = 'test-webhook-secret-1234567890'
  const body = '{"data":[{"type":"EventDelivery","attributes":{"name":"people.v2.events.person.updated"}}]}'

  it('returns true for valid signature', () => {
    const validSig = createHmac('sha256', secret).update(body).digest('hex')
    expect(verifyWebhookSignature(secret, body, validSig)).toBe(true)
  })

  it('returns false for invalid signature', () => {
    expect(verifyWebhookSignature(secret, body, 'invalid-signature-value')).toBe(false)
  })

  it('returns false for tampered body', () => {
    const validSig = createHmac('sha256', secret).update(body).digest('hex')
    expect(verifyWebhookSignature(secret, body + 'tampered', validSig)).toBe(false)
  })

  it('returns false for wrong secret', () => {
    const validSig = createHmac('sha256', secret).update(body).digest('hex')
    expect(verifyWebhookSignature('wrong-secret', body, validSig)).toBe(false)
  })

  it('returns false for empty signature', () => {
    expect(verifyWebhookSignature(secret, body, '')).toBe(false)
  })

  it('returns false for signature with different length', () => {
    expect(verifyWebhookSignature(secret, body, 'short')).toBe(false)
  })

  // Test with the exact example from PCO docs
  it('validates the PCO documentation example', () => {
    const docSecret = '2608ab74db02d670279278a90585fca300953f0a19fd96529cb61bb92ed39d86'
    const docBody = '{"data":[{"id":"cac783dc-75e7-4c5b-88e8-502d9d8682ae","type":"EventDelivery","attributes":{"name":"people.v2.events.person.updated","attempt":1}}]}'
    const expectedMac = createHmac('sha256', docSecret).update(docBody).digest('hex')
    expect(verifyWebhookSignature(docSecret, docBody, expectedMac)).toBe(true)
  })

  it('returns false, without throwing, for a same-length signature that is not hex', () => {
    const odd = 'é'.repeat(64)
    expect(verifyWebhookSignature('secret', 'body', odd)).toBe(false)
    expect(verifyWebhookSignature('secret', 'body', 'z'.repeat(64))).toBe(false)
  })

  it('returns false for an empty secret', () => {
    expect(verifyWebhookSignature('', 'body', 'a'.repeat(64))).toBe(false)
  })

  it('accepts an uppercase hex signature', () => {
    const sig = createHmac('sha256', 'secret').update('body').digest('hex').toUpperCase()
    expect(verifyWebhookSignature('secret', 'body', sig)).toBe(true)
  })
})

describe('verifyWebhookSignatureAsync', () => {
  const sig = createHmac('sha256', 'secret').update('body').digest('hex')

  it('agrees with the Node version', async () => {
    expect(await verifyWebhookSignatureAsync('secret', 'body', sig)).toBe(true)
    expect(await verifyWebhookSignatureAsync('secret', 'tampered', sig)).toBe(false)
    expect(await verifyWebhookSignatureAsync('other', 'body', sig)).toBe(false)
  })

  it('returns false for malformed input', async () => {
    expect(await verifyWebhookSignatureAsync('secret', 'body', '')).toBe(false)
    expect(await verifyWebhookSignatureAsync('secret', 'body', 'é'.repeat(64))).toBe(false)
    expect(await verifyWebhookSignatureAsync('', 'body', sig)).toBe(false)
  })
})
