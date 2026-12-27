/**
 * Planning Center API base URL.
 */
export const PCO_API_BASE = 'https://api.planningcenteronline.com'

/**
 * All available PCO OAuth scopes.
 */
export type PCOScope =
  | 'api'
  | 'calendar'
  | 'check_ins'
  | 'giving'
  | 'groups'
  | 'home'
  | 'people'
  | 'publishing'
  | 'registrations'
  | 'resources'
  | 'screens'
  | 'services'
  | 'openid'

/**
 * Configuration for OAuth operations.
 * The library never reads env vars directly — all config is passed explicitly.
 */
export interface PCOAuthConfig {
  clientId: string
  clientSecret: string
  redirectUri: string
  /** User-Agent header value (required by PCO API). */
  userAgent: string
}

/**
 * OAuth token response from PCO.
 */
export interface PCOTokenResponse {
  access_token: string
  token_type: string
  expires_in: number
  refresh_token: string
  scope: string
  created_at: number
  /** Present when openid scope is requested. */
  id_token?: string
}

/**
 * Token introspection response.
 */
export interface PCOTokenIntrospection {
  active: boolean
  scope?: string
  client_id?: string
  token_type?: string
  exp?: number
  iat?: number
}

/**
 * OIDC ID token claims (decoded JWT payload).
 */
export interface PCOIdTokenClaims {
  iss: string
  sub: string
  aud: string | string[]
  name: string
  email: string
  organization_id: number | string
  organization_name: string
  nonce?: string
  exp: number
  iat: number
}

/**
 * OIDC UserInfo response.
 */
export interface PCOUserInfo {
  sub: string
  name: string
  email: string
  organization_id: number
  organization_name: string
}

// ── JSON-API types ──────────────────────────────────────────────────────────

/**
 * A JSON-API resource object.
 */
export interface JsonApiResource<T = Record<string, unknown>> {
  id: string
  type: string
  attributes: T
  relationships?: Record<string, {
    data: { id: string; type: string } | { id: string; type: string }[] | null
  }>
  links?: Record<string, string | null>
}

/**
 * A JSON-API response with a single resource.
 */
export interface JsonApiSingleResponse<T = Record<string, unknown>> {
  data: JsonApiResource<T>
  included?: JsonApiResource[]
  meta?: Record<string, unknown>
}

/**
 * A JSON-API response with a collection of resources.
 */
export interface JsonApiCollectionResponse<T = Record<string, unknown>> {
  data: JsonApiResource<T>[]
  included?: JsonApiResource[]
  meta?: {
    total_count?: number
    count?: number
    next?: { offset: number }
    [key: string]: unknown
  }
  links?: {
    self?: string
    next?: string
    prev?: string
  }
}

// ── PCO API client types ────────────────────────────────────────────────────

/**
 * Authentication method for the API client.
 */
export type PCOAuthMethod =
  | {
      type: 'bearer'
      /**
       * The access token, or a function that returns the current one. Pass a
       * function when the app refreshes tokens: it is called before every
       * request, so a renewed token is picked up without a new client.
       */
      accessToken: string | (() => string | Promise<string>)
    }
  | { type: 'basic'; appId: string; appSecret: string }

/**
 * Configuration for creating a PCO API client.
 */
export interface PCOClientConfig {
  auth: PCOAuthMethod
  /** User-Agent header value (required by PCO API). */
  userAgent: string
  /** Max retries on 429 rate limit, and on 5xx/network errors for GET (default: 5). */
  maxRetries?: number
  /** Give up on a single request after this long (default: 15000 ms). */
  timeoutMs?: number
  /** Longest wait before any one retry, whatever Retry-After says (default: 30000 ms). */
  maxRetryDelayMs?: number
}

/**
 * PCO API client interface.
 */
export interface PCOClient {
  get<T = Record<string, unknown>>(path: string): Promise<T>
  post<T = Record<string, unknown>>(path: string, body?: unknown): Promise<T>
  patch<T = Record<string, unknown>>(path: string, body?: unknown): Promise<T>
  delete(path: string): Promise<void>
}

// ── People API types ────────────────────────────────────────────────────────

export interface PCOPersonAttributes {
  name: string
  first_name: string
  last_name: string
  avatar?: string
  status?: string
  primary_email_address?: string
  [key: string]: unknown
}

export interface PCOPerson extends JsonApiResource<PCOPersonAttributes> {}

export interface PCOEmailAttributes {
  address: string
  primary: boolean
  location: string
  [key: string]: unknown
}

export interface PCOEmail extends JsonApiResource<PCOEmailAttributes> {}

export interface PCOPhoneNumberAttributes {
  number: string
  carrier?: string
  location: string
  primary: boolean
  [key: string]: unknown
}

export interface PCOPhoneNumber extends JsonApiResource<PCOPhoneNumberAttributes> {}

export interface PCOAddressAttributes {
  city: string
  state: string
  street: string
  zip: string
  location: string
  primary: boolean
  [key: string]: unknown
}

export interface PCOAddress extends JsonApiResource<PCOAddressAttributes> {}

export interface PCOHouseholdAttributes {
  name: string
  member_count: number
  primary_contact_id?: string
  [key: string]: unknown
}

export interface PCOHousehold extends JsonApiResource<PCOHouseholdAttributes> {}

// ── Services API types ──────────────────────────────────────────────────────

export interface PCOServiceTypeAttributes {
  name: string
  [key: string]: unknown
}

export interface PCOServiceType extends JsonApiResource<PCOServiceTypeAttributes> {}

export interface PCOPlanAttributes {
  title?: string
  dates?: string
  sort_date?: string
  [key: string]: unknown
}

export interface PCOPlan extends JsonApiResource<PCOPlanAttributes> {}

export interface PCOPlanTimeAttributes {
  starts_at: string
  ends_at: string | null
  time_type: string
  [key: string]: unknown
}

export interface PCOPlanTime extends JsonApiResource<PCOPlanTimeAttributes> {}

export interface PCOTeamMemberAttributes {
  name: string
  status: string
  team_position_name?: string
  [key: string]: unknown
}

export interface PCOTeamMember extends JsonApiResource<PCOTeamMemberAttributes> {}

export interface PCOTeamPositionAttributes {
  name: string
  [key: string]: unknown
}

export interface PCOTeamPosition extends JsonApiResource<PCOTeamPositionAttributes> {}

export interface PCOAssignment extends JsonApiResource<Record<string, unknown>> {}

/**
 * Computed halftime gap between consecutive service time blocks.
 */
export interface HalftimeGap {
  sortOrder: number
  halftimeStart: Date
  halftimeEnd: Date
}

// ── Error types ─────────────────────────────────────────────────────────────

/**
 * PCO API error response body.
 */
export interface PCOApiError {
  errors: Array<{
    code: string
    detail: string
    title?: string
    status?: string
  }>
}

/**
 * Error thrown by the SDK for API failures.
 */
export class PCOError extends Error {
  constructor(
    message: string,
    public readonly statusCode: number,
    public readonly errors: PCOApiError['errors'] = [],
  ) {
    super(message)
    this.name = 'PCOError'
  }
}
