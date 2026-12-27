/**
 * Planning Center API base URL.
 */
declare const PCO_API_BASE = "https://api.planningcenteronline.com";
/**
 * All available PCO OAuth scopes.
 */
type PCOScope = 'api' | 'calendar' | 'check_ins' | 'giving' | 'groups' | 'home' | 'people' | 'publishing' | 'registrations' | 'resources' | 'screens' | 'services' | 'openid';
/**
 * Configuration for OAuth operations.
 * The library never reads env vars directly — all config is passed explicitly.
 */
interface PCOAuthConfig {
    clientId: string;
    clientSecret: string;
    redirectUri: string;
    /** User-Agent header value (required by PCO API). */
    userAgent: string;
}
/**
 * OAuth token response from PCO.
 */
interface PCOTokenResponse {
    access_token: string;
    token_type: string;
    expires_in: number;
    refresh_token: string;
    scope: string;
    created_at: number;
    /** Present when openid scope is requested. */
    id_token?: string;
}
/**
 * Token introspection response.
 */
interface PCOTokenIntrospection {
    active: boolean;
    scope?: string;
    client_id?: string;
    token_type?: string;
    exp?: number;
    iat?: number;
}
/**
 * OIDC ID token claims (decoded JWT payload).
 */
interface PCOIdTokenClaims {
    iss: string;
    sub: string;
    aud: string | string[];
    name: string;
    email: string;
    organization_id: number | string;
    organization_name: string;
    nonce?: string;
    exp: number;
    iat: number;
}
/**
 * OIDC UserInfo response.
 */
interface PCOUserInfo {
    sub: string;
    name: string;
    email: string;
    organization_id: number;
    organization_name: string;
}
/**
 * A JSON-API resource object.
 */
interface JsonApiResource<T = Record<string, unknown>> {
    id: string;
    type: string;
    attributes: T;
    relationships?: Record<string, {
        data: {
            id: string;
            type: string;
        } | {
            id: string;
            type: string;
        }[] | null;
    }>;
    links?: Record<string, string | null>;
}
/**
 * A JSON-API response with a single resource.
 */
interface JsonApiSingleResponse<T = Record<string, unknown>> {
    data: JsonApiResource<T>;
    included?: JsonApiResource[];
    meta?: Record<string, unknown>;
}
/**
 * A JSON-API response with a collection of resources.
 */
interface JsonApiCollectionResponse<T = Record<string, unknown>> {
    data: JsonApiResource<T>[];
    included?: JsonApiResource[];
    meta?: {
        total_count?: number;
        count?: number;
        next?: {
            offset: number;
        };
        [key: string]: unknown;
    };
    links?: {
        self?: string;
        next?: string;
        prev?: string;
    };
}
/**
 * Authentication method for the API client.
 */
type PCOAuthMethod = {
    type: 'bearer';
    /**
     * The access token, or a function that returns the current one. Pass a
     * function when the app refreshes tokens: it is called before every
     * request, so a renewed token is picked up without a new client.
     */
    accessToken: string | (() => string | Promise<string>);
} | {
    type: 'basic';
    appId: string;
    appSecret: string;
};
/**
 * Configuration for creating a PCO API client.
 */
interface PCOClientConfig {
    auth: PCOAuthMethod;
    /** User-Agent header value (required by PCO API). */
    userAgent: string;
    /** Max retries on 429 rate limit, and on 5xx/network errors for GET (default: 5). */
    maxRetries?: number;
    /** Give up on a single request after this long (default: 15000 ms). */
    timeoutMs?: number;
    /** Longest wait before any one retry, whatever Retry-After says (default: 30000 ms). */
    maxRetryDelayMs?: number;
}
/**
 * PCO API client interface.
 */
interface PCOClient {
    get<T = Record<string, unknown>>(path: string): Promise<T>;
    post<T = Record<string, unknown>>(path: string, body?: unknown): Promise<T>;
    patch<T = Record<string, unknown>>(path: string, body?: unknown): Promise<T>;
    delete(path: string): Promise<void>;
}
interface PCOPersonAttributes {
    name: string;
    first_name: string;
    last_name: string;
    avatar?: string;
    status?: string;
    primary_email_address?: string;
    [key: string]: unknown;
}
interface PCOPerson extends JsonApiResource<PCOPersonAttributes> {
}
interface PCOEmailAttributes {
    address: string;
    primary: boolean;
    location: string;
    [key: string]: unknown;
}
interface PCOEmail extends JsonApiResource<PCOEmailAttributes> {
}
interface PCOPhoneNumberAttributes {
    number: string;
    carrier?: string;
    location: string;
    primary: boolean;
    [key: string]: unknown;
}
interface PCOPhoneNumber extends JsonApiResource<PCOPhoneNumberAttributes> {
}
interface PCOAddressAttributes {
    city: string;
    state: string;
    street: string;
    zip: string;
    location: string;
    primary: boolean;
    [key: string]: unknown;
}
interface PCOAddress extends JsonApiResource<PCOAddressAttributes> {
}
interface PCOHouseholdAttributes {
    name: string;
    member_count: number;
    primary_contact_id?: string;
    [key: string]: unknown;
}
interface PCOHousehold extends JsonApiResource<PCOHouseholdAttributes> {
}
interface PCOServiceTypeAttributes {
    name: string;
    [key: string]: unknown;
}
interface PCOServiceType extends JsonApiResource<PCOServiceTypeAttributes> {
}
interface PCOPlanAttributes {
    title?: string;
    dates?: string;
    sort_date?: string;
    [key: string]: unknown;
}
interface PCOPlan extends JsonApiResource<PCOPlanAttributes> {
}
interface PCOPlanTimeAttributes {
    starts_at: string;
    ends_at: string | null;
    time_type: string;
    [key: string]: unknown;
}
interface PCOPlanTime extends JsonApiResource<PCOPlanTimeAttributes> {
}
interface PCOTeamMemberAttributes {
    name: string;
    status: string;
    team_position_name?: string;
    [key: string]: unknown;
}
interface PCOTeamMember extends JsonApiResource<PCOTeamMemberAttributes> {
}
/**
 * Computed halftime gap between consecutive service time blocks.
 */
interface HalftimeGap {
    sortOrder: number;
    halftimeStart: Date;
    halftimeEnd: Date;
}
/**
 * PCO API error response body.
 */
interface PCOApiError {
    errors: Array<{
        code: string;
        detail: string;
        title?: string;
        status?: string;
    }>;
}
/**
 * Error thrown by the SDK for API failures.
 */
declare class PCOError extends Error {
    readonly statusCode: number;
    readonly errors: PCOApiError['errors'];
    constructor(message: string, statusCode: number, errors?: PCOApiError['errors']);
}

export { type HalftimeGap as H, type JsonApiResource as J, type PCOScope as P, type PCOAuthConfig as a, type PCOTokenResponse as b, type PCOTokenIntrospection as c, type PCOUserInfo as d, type PCOIdTokenClaims as e, type PCOClientConfig as f, type PCOClient as g, type JsonApiCollectionResponse as h, type JsonApiSingleResponse as i, type PCOApiError as j, type PCOAuthMethod as k, PCOError as l, PCO_API_BASE as m, type PCOPerson as n, type PCOEmail as o, type PCOAddress as p, type PCOHousehold as q, type PCOPhoneNumber as r, type PCOPlanTime as s, type PCOTeamMember as t, type PCOServiceType as u, type PCOPlan as v };
