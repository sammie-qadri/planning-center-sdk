// src/webhooks/verify.ts
import { createHmac, timingSafeEqual } from "crypto";
function verifyWebhookSignature(secret, body, signature) {
  const computed = createHmac("sha256", secret).update(body).digest("hex");
  if (computed.length !== signature.length) return false;
  const a = Buffer.from(computed);
  const b = Buffer.from(signature);
  return timingSafeEqual(a, b);
}
export {
  verifyWebhookSignature
};
//# sourceMappingURL=index.js.map