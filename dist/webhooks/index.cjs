"use strict";
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: true });
};
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  }
  return to;
};
var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);

// src/webhooks/index.ts
var webhooks_exports = {};
__export(webhooks_exports, {
  verifyWebhookSignature: () => verifyWebhookSignature,
  verifyWebhookSignatureAsync: () => verifyWebhookSignatureAsync
});
module.exports = __toCommonJS(webhooks_exports);

// src/webhooks/verify.ts
var import_node_crypto = require("crypto");
var HEX_SHA256 = /^[0-9a-f]{64}$/i;
function verifyWebhookSignature(secret, body, signature) {
  if (typeof signature !== "string" || !HEX_SHA256.test(signature)) return false;
  if (typeof secret !== "string" || secret.length === 0) return false;
  const computed = (0, import_node_crypto.createHmac)("sha256", secret).update(body).digest();
  return (0, import_node_crypto.timingSafeEqual)(computed, Buffer.from(signature, "hex"));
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
// Annotate the CommonJS export names for ESM import in node:
0 && (module.exports = {
  verifyWebhookSignature,
  verifyWebhookSignatureAsync
});
//# sourceMappingURL=index.cjs.map