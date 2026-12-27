import { P as PCOScope, a as PCOAuthConfig, b as PCOTokenResponse, c as PCOTokenIntrospection, d as PCOUserInfo, e as PCOIdTokenClaims, f as PCOClientConfig, g as PCOClient, J as JsonApiResource } from './index-C4dvk4ki.cjs';
export { h as JsonApiCollectionResponse, i as JsonApiSingleResponse, j as PCOApiError, k as PCOAuthMethod, l as PCOError, m as PCO_API_BASE } from './index-C4dvk4ki.cjs';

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
 * WARNING: This does NOT verify the signature or any claim. To sign someone
 * in, use `verifyIdToken` (or `createPCOAuth().finish()`), never this.
 */
declare function parseIdToken(idToken: string): PCOIdTokenClaims;
/** Where Planning Center publishes the keys that sign ID tokens. */
declare const PCO_JWKS_URL = "https://api.planningcenteronline.com/oauth/discovery/keys";
type PCOJwk = JsonWebKey & {
    kid?: string;
};
/** Clears the in-memory signing key cache (for tests). */
declare function clearJwksCache(): void;
interface VerifyIdTokenOptions {
    /** Your OAuth client id. The token must have been issued to it. */
    clientId: string;
    /**
     * The Planning Center organization this app serves. A token from any other
     * organization is rejected. Required: an app that accepts every
     * organization must say so with `'any'`.
     */
    organizationId: string | number | 'any';
    /** The nonce sent on the authorize request. When given, the token must carry it. */
    nonce?: string;
    /** Allowed clock difference in seconds (default: 60). */
    clockToleranceSec?: number;
    /** Supplies the signing keys (default: fetch Planning Center's, cached for an hour). */
    getKeys?: () => Promise<PCOJwk[]>;
    /** Current time in ms (default: Date.now()). */
    now?: number;
}
declare class PCOIdTokenError extends Error {
    /** Machine-readable reason, safe to log. */
    readonly reason: 'malformed' | 'algorithm' | 'unknown_key' | 'signature' | 'issuer' | 'audience' | 'expired' | 'issued_in_future' | 'nonce' | 'organization' | 'subject';
    constructor(message: string, 
    /** Machine-readable reason, safe to log. */
    reason: 'malformed' | 'algorithm' | 'unknown_key' | 'signature' | 'issuer' | 'audience' | 'expired' | 'issued_in_future' | 'nonce' | 'organization' | 'subject');
}
/**
 * Verifies a Planning Center ID token and returns its claims.
 *
 * Checks, in order: RS256 signature against Planning Center's published keys,
 * issuer, audience (your client id), expiry, issue time, nonce, organization,
 * and that a subject is present. Throws `PCOIdTokenError` on any failure.
 */
declare function verifyIdToken(idToken: string, options: VerifyIdTokenOptions): Promise<PCOIdTokenClaims>;
/**
 * Fetches the OIDC UserInfo endpoint.
 */
declare function fetchUserInfo(accessToken: string, userAgent: string): Promise<PCOUserInfo>;

/** Name of the cookie that carries the sign-in attempt between start and finish. */
declare const PCO_AUTH_COOKIE = "pco_auth";
interface PCOAuthFlowConfig extends PCOAuthConfig {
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
    scopes?: PCOScope[];
    /** Supplies ID token signing keys (default: Planning Center's, cached). */
    getKeys?: () => Promise<PCOJwk[]>;
}
interface PCOAuthStart {
    /** Send the browser here. */
    url: string;
    /** Store this in the cookie below; hand it back to `finish()`. */
    cookieValue: string;
    /** Settings for that cookie. Always set it httpOnly. */
    cookie: {
        name: string;
        httpOnly: true;
        sameSite: 'lax';
        path: '/';
        maxAge: number;
    };
}
/** A person whose identity Planning Center has vouched for. */
interface PCOIdentity {
    /** Planning Center's stable id for this person (the ID token `sub`). */
    sub: string;
    organizationId: string;
    organizationName: string;
    name: string;
    email: string;
    /** The tokens from the exchange, for apps that go on to call the API. */
    tokens: PCOTokenResponse;
}
type PCOAuthFlowFailure = 'missing_code' | 'missing_cookie' | 'bad_cookie' | 'expired' | 'state_mismatch' | 'no_id_token' | 'id_token';
declare class PCOAuthFlowError extends Error {
    /** Machine-readable reason, safe to log and to map to a user message. */
    readonly reason: PCOAuthFlowFailure;
    /** Set when `reason` is `'id_token'`. */
    readonly idTokenReason?: PCOIdTokenError["reason"] | undefined;
    constructor(message: string, 
    /** Machine-readable reason, safe to log and to map to a user message. */
    reason: PCOAuthFlowFailure, 
    /** Set when `reason` is `'id_token'`. */
    idTokenReason?: PCOIdTokenError["reason"] | undefined);
}
/**
 * Sign-in with Planning Center in two calls.
 *
 * ```ts
 * const auth = createPCOAuth({ clientId, clientSecret, redirectUri, userAgent, organizationId })
 *
 * // 1. On "Sign in": set the cookie, redirect.
 * const { url, cookieValue, cookie } = await auth.start()
 *
 * // 2. On the callback: read the cookie back, then delete it.
 * const person = await auth.finish({ code, state, cookieValue })
 * // person.sub, person.organizationId, person.name, person.email are verified.
 * ```
 *
 * `start()` creates the CSRF state, the PKCE verifier and the nonce.
 * `finish()` checks all three, exchanges the code, verifies the ID token's
 * signature and claims, and enforces the organization. An app cannot forget
 * a check, because there is nothing left for it to check.
 */
declare function createPCOAuth(config: PCOAuthFlowConfig): {
    start(options?: {
        prompt?: "select_account" | "login";
    }): Promise<PCOAuthStart>;
    finish(input: {
        /** `code` from the callback URL. */
        code: string | null | undefined;
        /** `state` from the callback URL. */
        state: string | null | undefined;
        /** The cookie value `start()` returned. */
        cookieValue: string | null | undefined;
    }): Promise<PCOIdentity>;
};

/**
 * Turns a path, or a full URL Planning Center returned (e.g. `links.next`),
 * into the URL to request. Anything that is not on the Planning Center API
 * host is refused, so credentials are never sent elsewhere.
 */
declare function resolvePCOUrl(pathOrUrl: string): string;
declare function createPCOClient(config: PCOClientConfig): PCOClient;

interface FetchAllPagesOptions {
    /**
     * Stop with an error after this many pages (default: 50, i.e. 5,000 rows at
     * per_page=100). A list longer than expected fails loudly instead of being
     * silently cut short or running forever.
     */
    maxPages?: number;
}
interface AllPages {
    data: JsonApiResource[];
    included: JsonApiResource[];
}
/**
 * Fetches every page of a Planning Center list by following `links.next`.
 * Works with any `PCOClient`; the client refuses a next link that points
 * away from the Planning Center API.
 */
declare function fetchAllPages(client: PCOClient, path: string, options?: FetchAllPagesOptions): Promise<AllPages>;

export { type AllPages, type AuthorizeOptions, type FetchAllPagesOptions, JsonApiResource, type OidcOptions, PCOAuthConfig, type PCOAuthFlowConfig, PCOAuthFlowError, type PCOAuthFlowFailure, type PCOAuthStart, PCOClient, PCOClientConfig, PCOIdTokenClaims, PCOIdTokenError, type PCOIdentity, type PCOJwk, PCOScope, PCOTokenIntrospection, PCOTokenResponse, PCOUserInfo, PCO_AUTH_COOKIE, PCO_JWKS_URL, type VerifyIdTokenOptions, buildAuthorizeUrl, buildOidcAuthorizeUrl, clearJwksCache, createPCOAuth, createPCOClient, exchangeCodeForToken, fetchAllPages, fetchUserInfo, generateCodeChallenge, generateCodeVerifier, introspectToken, parseIdToken, refreshToken, resolvePCOUrl, revokeToken, verifyIdToken };
