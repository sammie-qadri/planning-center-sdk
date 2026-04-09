import type { OAuthConfig } from 'next-auth/providers'

/**
 * Configuration options for the Planning Center Auth.js provider.
 */
export interface PlanningCenterProviderConfig {
  /** OAuth client ID from PCO developer account. */
  clientId: string
  /** OAuth client secret from PCO developer account. */
  clientSecret: string
  /** User-Agent header for PCO API requests. */
  userAgent: string
  /** OAuth scopes to request. Default: ['people'] */
  scopes?: string[]
}

/**
 * PCO profile shape returned by the userinfo request.
 * This is the raw JSON-API response from /people/v2/me.
 */
export interface PCOProfileResponse {
  data: {
    id: string
    type: string
    attributes: {
      name: string
      first_name: string
      last_name: string
      primary_email_address?: string
      avatar?: string
      [key: string]: unknown
    }
  }
  [key: string]: unknown
}

/**
 * Creates an Auth.js v5 OAuth provider for Planning Center Online.
 *
 * Usage:
 * ```ts
 * import { PlanningCenterProvider } from 'planning-center-sdk/next-auth'
 *
 * export const authConfig = {
 *   providers: [
 *     PlanningCenterProvider({
 *       clientId: process.env.PCO_CLIENT_ID!,
 *       clientSecret: process.env.PCO_CLIENT_SECRET!,
 *       userAgent: 'My App (internal)',
 *     }),
 *   ],
 * }
 * ```
 */
export function PlanningCenterProvider(
  config: PlanningCenterProviderConfig,
): OAuthConfig<PCOProfileResponse> {
  const scopes = config.scopes ?? ['people']

  return {
    id: 'planning-center',
    name: 'Planning Center',
    type: 'oauth',
    authorization: {
      url: 'https://api.planningcenteronline.com/oauth/authorize',
      params: { scope: scopes.join(' ') },
    },
    token: { url: 'https://api.planningcenteronline.com/oauth/token' },
    userinfo: {
      url: 'https://api.planningcenteronline.com/people/v2/me',
      async request({ tokens }: { tokens: { access_token?: string | null } }) {
        const response = await fetch(
          'https://api.planningcenteronline.com/people/v2/me',
          {
            headers: {
              Authorization: `Bearer ${tokens.access_token}`,
              'User-Agent': config.userAgent,
            },
          },
        )
        if (!response.ok) {
          throw new Error(`PCO userinfo request failed: ${response.status} ${response.statusText}`)
        }
        return response.json()
      },
    },
    clientId: config.clientId,
    clientSecret: config.clientSecret,
    client: { token_endpoint_auth_method: 'client_secret_post' },
    profile(profile: PCOProfileResponse) {
      const data = profile.data
      const attrs = data?.attributes
      return {
        id: String(data?.id ?? ''),
        name: String(attrs?.name ?? ''),
        email: String(attrs?.primary_email_address ?? ''),
        image: attrs?.avatar ?? undefined,
        pcoPersonId: String(data?.id ?? ''),
      }
    },
  }
}
