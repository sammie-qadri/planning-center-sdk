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
export {
  PlanningCenterProvider
};
//# sourceMappingURL=index.js.map