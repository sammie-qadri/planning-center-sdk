/**
 * Verify the authenticity of a Planning Center webhook.
 *
 * @param secret - The authenticity_secret from your webhook subscription
 * @param body - The raw request body string
 * @param signature - The X-PCO-Webhooks-Authenticity header value
 * @returns true if the signature is valid
 */
declare function verifyWebhookSignature(secret: string, body: string, signature: string): boolean;

export { verifyWebhookSignature };
