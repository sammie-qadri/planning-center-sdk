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

// src/next-auth/index.ts
var next_auth_exports = {};
__export(next_auth_exports, {
  PlanningCenterProvider: () => PlanningCenterProvider
});
module.exports = __toCommonJS(next_auth_exports);

// src/next-auth/provider.ts
function PlanningCenterProvider(config) {
  const scopes = config.scopes ?? ["people"];
  return {
    id: "planning-center",
    name: "Planning Center",
    type: "oauth",
    authorization: {
      url: "https://api.planningcenteronline.com/oauth/authorize",
      params: { scope: scopes.join(" ") }
    },
    token: { url: "https://api.planningcenteronline.com/oauth/token" },
    userinfo: {
      url: "https://api.planningcenteronline.com/people/v2/me",
      async request({ tokens }) {
        const response = await fetch(
          "https://api.planningcenteronline.com/people/v2/me",
          {
            headers: {
              Authorization: `Bearer ${tokens.access_token}`,
              "User-Agent": config.userAgent
            }
          }
        );
        if (!response.ok) {
          throw new Error(`PCO userinfo request failed: ${response.status} ${response.statusText}`);
        }
        return response.json();
      }
    },
    clientId: config.clientId,
    clientSecret: config.clientSecret,
    client: { token_endpoint_auth_method: "client_secret_post" },
    profile(profile) {
      const data = profile.data;
      const attrs = data?.attributes;
      return {
        id: String(data?.id ?? ""),
        name: String(attrs?.name ?? ""),
        email: String(attrs?.primary_email_address ?? ""),
        image: attrs?.avatar ?? void 0,
        pcoPersonId: String(data?.id ?? "")
      };
    }
  };
}
// Annotate the CommonJS export names for ESM import in node:
0 && (module.exports = {
  PlanningCenterProvider
});
//# sourceMappingURL=index.cjs.map