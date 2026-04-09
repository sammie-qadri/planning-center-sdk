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
  verifyWebhookSignature: () => verifyWebhookSignature
});
module.exports = __toCommonJS(webhooks_exports);

// src/webhooks/verify.ts
var import_node_crypto = require("crypto");
function verifyWebhookSignature(secret, body, signature) {
  const computed = (0, import_node_crypto.createHmac)("sha256", secret).update(body).digest("hex");
  if (computed.length !== signature.length) return false;
  const a = Buffer.from(computed);
  const b = Buffer.from(signature);
  return (0, import_node_crypto.timingSafeEqual)(a, b);
}
// Annotate the CommonJS export names for ESM import in node:
0 && (module.exports = {
  verifyWebhookSignature
});
//# sourceMappingURL=index.cjs.map