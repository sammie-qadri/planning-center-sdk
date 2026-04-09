import { OAuthConfig } from 'next-auth/providers';

/**
 * Configuration options for the Planning Center Auth.js provider.
 */
interface PlanningCenterProviderConfig {
    /** OAuth client ID from PCO developer account. */
    clientId: string;
    /** OAuth client secret from PCO developer account. */
    clientSecret: string;
    /** User-Agent header for PCO API requests. */
    userAgent: string;
    /** OAuth scopes to request. Default: ['people'] */
    scopes?: string[];
}
/**
 * PCO profile shape returned by the userinfo request.
 * This is the raw JSON-API response from /people/v2/me.
 */
interface PCOProfileResponse {
    data: {
        id: string;
        type: string;
        attributes: {
            name: string;
            first_name: string;
            last_name: string;
            primary_email_address?: string;
            avatar?: string;
            [key: string]: unknown;
        };
    };
    [key: string]: unknown;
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
declare function PlanningCenterProvider(config: PlanningCenterProviderConfig): OAuthConfig<PCOProfileResponse>;

export { type PCOProfileResponse, PlanningCenterProvider, type PlanningCenterProviderConfig };
