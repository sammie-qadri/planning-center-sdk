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
  if (config.organizationId === void 0 || config.organizationId === null || config.organizationId === "") {
    throw new Error("PlanningCenterProvider: organizationId is required (pass 'any' to accept every organization)");
  }
  const extra = (config.scopes ?? []).filter((s) => s !== "openid");
  const scope = ["openid", ...extra].join(" ");
  return {
    id: "planning-center",
    name: "Planning Center",
    type: "oidc",
    issuer: "https://api.planningcenteronline.com",
    authorization: { params: { scope } },
    checks: ["pkce", "state", "nonce"],
    clientId: config.clientId,
    clientSecret: config.clientSecret,
    client: { token_endpoint_auth_method: "client_secret_post" },
    profile(profile) {
      const sub = profile?.sub === void 0 || profile?.sub === null ? "" : String(profile.sub);
      if (sub.length === 0) {
        throw new Error("Planning Center sign-in returned no person id");
      }
      const org = profile.organization_id === void 0 || profile.organization_id === null ? "" : String(profile.organization_id);
      if (org.length === 0) {
        throw new Error("Planning Center sign-in returned no organization");
      }
      if (config.organizationId !== "any" && org !== String(config.organizationId)) {
        throw new Error("Planning Center sign-in is from a different organization");
      }
      return {
        id: `${org}:${sub}`,
        name: profile.name ? String(profile.name) : null,
        email: profile.email ? String(profile.email) : null,
        image: null,
        pcoPersonId: sub,
        pcoOrganizationId: org
      };
    }
  };
}
// Annotate the CommonJS export names for ESM import in node:
0 && (module.exports = {
  PlanningCenterProvider
});
//# sourceMappingURL=index.cjs.map