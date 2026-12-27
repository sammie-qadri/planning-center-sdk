import { OIDCConfig } from 'next-auth/providers';

/**
 * Configuration options for the Planning Center Auth.js provider.
 */
interface PlanningCenterProviderConfig {
    /** OAuth client ID from PCO developer account. */
    clientId: string;
    /** OAuth client secret from PCO developer account. */
    clientSecret: string;
    /**
     * The Planning Center organization this app serves. Sign-ins from any other
     * organization are refused. Required on purpose: pass `'any'` only for an
     * app that really is open to every church.
     */
    organizationId: string | number | 'any';
    /**
     * Extra scopes beyond `openid`. Default: none, which asks the person for
     * their identity only and no access to church data.
     */
    scopes?: string[];
}
/**
 * The verified ID token claims Planning Center returns for a sign-in.
 */
interface PCOProfileResponse {
    sub: string;
    name?: string;
    email?: string;
    organization_id?: number | string;
    organization_name?: string;
    [key: string]: unknown;
}
/**
 * Creates an Auth.js v5 OpenID Connect provider for Planning Center Online.
 *
 * Auth.js reads Planning Center's discovery document, and verifies the ID
 * token's signature, issuer, audience, expiry and nonce, with PKCE and state.
 * This provider adds the organization check and refuses a profile without an id.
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
 *       organizationId: process.env.PCO_ORGANIZATION_ID!,
 *     }),
 *   ],
 * }
 * ```
 *
 * The Auth.js user id is `<organization id>:<person id>`, so two people in
 * different organizations can never be mistaken for one another.
 */
declare function PlanningCenterProvider(config: PlanningCenterProviderConfig): OIDCConfig<PCOProfileResponse>;

export { type PCOProfileResponse, PlanningCenterProvider, type PlanningCenterProviderConfig };
