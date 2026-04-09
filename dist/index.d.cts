import { P as PCOScope, a as PCOAuthConfig, b as PCOTokenResponse, c as PCOTokenIntrospection, d as PCOUserInfo, e as PCOIdTokenClaims, f as PCOClientConfig, g as PCOClient } from './index-DP01VBQa.cjs';
export { J as JsonApiCollectionResponse, h as JsonApiResource, i as JsonApiSingleResponse, j as PCOApiError, k as PCOAuthMethod, l as PCOError, m as PCO_API_BASE } from './index-DP01VBQa.cjs';

/**
 * PKCE (Proof Key for Code Exchange) utilities for OAuth 2.0.
 * @see https://tools.ietf.org/html/rfc7636
 */
/**
 * Generates a cryptographically random PKCE code verifier.
 * Length: 128 characters using unreserved URL characters [A-Za-z0-9._~-].
 *
 * Uses rejection sampling to eliminate modular bias — bytes that would
 * produce a non-uniform distribution are discarded and re-sampled.
 */
declare function generateCodeVerifier(): string;
/**
 * Generates a PKCE code challenge from a code verifier.
 * Uses SHA-256 and base64url encoding (no padding).
 */
declare function generateCodeChallenge(verifier: string): Promise<string>;

interface AuthorizeOptions {
    scopes?: PCOScope[];
    state?: string;
    pkce?: {
        codeChallenge: string;
    };
}
/**
 * Builds a PCO OAuth authorize URL.
 *
 * @param config - OAuth client configuration
 * @param options - Optional scopes, state, and PKCE params
 * @returns The full authorization URL to redirect the user to
 */
declare function buildAuthorizeUrl(config: PCOAuthConfig, options?: AuthorizeOptions): string;

/**
 * Exchanges an authorization code for an access token.
 */
declare function exchangeCodeForToken(config: PCOAuthConfig, code: string, options?: {
    codeVerifier?: string;
}): Promise<PCOTokenResponse>;
/**
 * Refreshes an access token using a refresh token.
 */
declare function refreshToken(config: PCOAuthConfig, token: string): Promise<PCOTokenResponse>;
/**
 * Revokes an access or refresh token.
 */
declare function revokeToken(config: PCOAuthConfig, token: string, tokenTypeHint?: 'access_token' | 'refresh_token'): Promise<void>;
/**
 * Introspects a token to check its validity and metadata.
 */
declare function introspectToken(config: PCOAuthConfig, token: string): Promise<PCOTokenIntrospection>;

interface OidcOptions {
    scopes?: PCOScope[];
    state?: string;
    nonce?: string;
    prompt?: 'select_account' | 'login';
    pkce?: {
        codeChallenge: string;
    };
}
/**
 * Builds a PCO OIDC authorize URL.
 * Always includes 'openid' in the scopes.
 */
declare function buildOidcAuthorizeUrl(config: PCOAuthConfig, options?: OidcOptions): string;
/**
 * Decodes a JWT ID token payload without verifying the signature.
 * WARNING: This does NOT verify the signature. Use only after obtaining the
 * token from a trusted source (the PCO token endpoint).
 */
declare function parseIdToken(idToken: string): PCOIdTokenClaims;
/**
 * Fetches the OIDC UserInfo endpoint.
 */
declare function fetchUserInfo(accessToken: string, userAgent: string): Promise<PCOUserInfo>;

declare function createPCOClient(config: PCOClientConfig): PCOClient;

export { type AuthorizeOptions, type OidcOptions, PCOAuthConfig, PCOClient, PCOClientConfig, PCOIdTokenClaims, PCOScope, PCOTokenIntrospection, PCOTokenResponse, PCOUserInfo, buildAuthorizeUrl, buildOidcAuthorizeUrl, createPCOClient, exchangeCodeForToken, fetchUserInfo, generateCodeChallenge, generateCodeVerifier, introspectToken, parseIdToken, refreshToken, revokeToken };
