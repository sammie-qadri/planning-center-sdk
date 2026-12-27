// src/webhooks/verify.ts
import { createHmac, timingSafeEqual } from "crypto";
var HEX_SHA256 = /^[0-9a-f]{64}$/i;
function verifyWebhookSignature(secret, body, signature) {
  if (typeof signature !== "string" || !HEX_SHA256.test(signature)) return false;
  if (typeof secret !== "string" || secret.length === 0) return false;
  const computed = createHmac("sha256", secret).update(body).digest();
  return timingSafeEqual(computed, Buffer.from(signature, "hex"));
}
async function verifyWebhookSignatureAsync(secret, body, signature) {
  if (typeof signature !== "string" || !HEX_SHA256.test(signature)) return false;
  if (typeof secret !== "string" || secret.length === 0) return false;
  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["verify"]
  );
  const bytes = new Uint8Array(32);
  for (let i = 0; i < 32; i++) bytes[i] = Number.parseInt(signature.slice(i * 2, i * 2 + 2), 16);
  return crypto.subtle.verify("HMAC", key, bytes, encoder.encode(body));
}
export {
  verifyWebhookSignature,
  verifyWebhookSignatureAsync
};
//# sourceMappingURL=index.js.map