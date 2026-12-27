/**
 * Verify the authenticity of a Planning Center webhook (Node.js).
 *
 * @param secret - The authenticity_secret from your webhook subscription
 * @param body - The raw request body string, exactly as received
 * @param signature - The X-PCO-Webhooks-Authenticity header value
 * @returns true if the signature is valid; false for anything else (never throws)
 */
declare function verifyWebhookSignature(secret: string, body: string, signature: string): boolean;
/**
 * The same check with Web Crypto, for edge runtimes without `node:crypto`.
 * It returns a promise: always `await` it.
 */
declare function verifyWebhookSignatureAsync(secret: string, body: string, signature: string): Promise<boolean>;

export { verifyWebhookSignature, verifyWebhookSignatureAsync };
