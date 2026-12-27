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
export {
  PlanningCenterProvider
};
//# sourceMappingURL=index.js.map