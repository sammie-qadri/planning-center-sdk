import type { PCOAuthConfig, PCOScope, PCOTokenResponse } from '../types/index'
import { generateCodeVerifier, generateCodeChallenge } from './pkce'
import { buildOidcAuthorizeUrl, verifyIdToken, PCOIdTokenError } from './oidc'
import type { PCOJwk } from './oidc'
import { exchangeCodeForToken } from './token'

/** Name of the cookie that carries the sign-in attempt between start and finish. */
export const PCO_AUTH_COOKIE = 'pco_auth'

/** How long a sign-in attempt stays valid. */
const FLOW_MAX_AGE_SEC = 10 * 60

export interface PCOAuthFlowConfig extends PCOAuthConfig {
  /**
   * The Planning Center organization this app serves. Sign-ins from any other
   * organization are refused. Required on purpose: pass `'any'` only for an
   * app that really is open to every church.
   */
  organizationId: string | number | 'any'
  /**
   * Extra scopes beyond `openid`. Default: none, which asks the person for
   * their identity only and no access to church data.
   */
  scopes?: PCOScope[]
  /** Supplies ID token signing keys (default: Planning Center's, cached). */
  getKeys?: () => Promise<PCOJwk[]>
}

export interface PCOAuthStart {
  /** Send the browser here. */
  url: string
  /** Store this in the cookie below; hand it back to `finish()`. */
  cookieValue: string
  /** Settings for that cookie. Always set it httpOnly. */
  cookie: {
    name: string
    httpOnly: true
    sameSite: 'lax'
    path: '/'
    maxAge: number
  }
}

/** A person whose identity Planning Center has vouched for. */
export interface PCOIdentity {
  /** Planning Center's stable id for this person (the ID token `sub`). */
  sub: string
  organizationId: string
  organizationName: string
  name: string
  email: string
  /** The tokens from the exchange, for apps that go on to call the API. */
  tokens: PCOTokenResponse
}

export type PCOAuthFlowFailure =
  | 'missing_code'
  | 'missing_cookie'
  | 'bad_cookie'
  | 'expired'
  | 'state_mismatch'
  | 'no_id_token'
  | 'id_token'

export class PCOAuthFlowError extends Error {
  constructor(
    message: string,
    /** Machine-readable reason, safe to log and to map to a user message. */
    public readonly reason: PCOAuthFlowFailure,
    /** Set when `reason` is `'id_token'`. */
    public readonly idTokenReason?: PCOIdTokenError['reason'],
  ) {
    super(message)
    this.name = 'PCOAuthFlowError'
  }
}

interface FlowState {
  s: string // state
  v: string // PKCE code verifier
  n: string // nonce
  t: number // created at, seconds
}

function randomToken(): string {
  const bytes = new Uint8Array(32)
  crypto.getRandomValues(bytes)
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=/g, '')
}

function encodeFlow(flow: FlowState): string {
  return btoa(JSON.stringify(flow)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=/g, '')
}

function decodeFlow(value: string): FlowState | null {
  try {
    const base64 = value.replace(/-/g, '+').replace(/_/g, '/')
    const parsed = JSON.parse(atob(base64.padEnd(base64.length + ((4 - (base64.length % 4)) % 4), '=')))
    if (
      typeof parsed?.s === 'string' && parsed.s.length > 0 &&
      typeof parsed?.v === 'string' && parsed.v.length > 0 &&
      typeof parsed?.n === 'string' && parsed.n.length > 0 &&
      typeof parsed?.t === 'number'
    ) {
      return parsed as FlowState
    }
    return null
  } catch {
    return null
  }
}

function sameString(a: string, b: string): boolean {
  if (a.length !== b.length) return false
  let diff = 0
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i)
  return diff === 0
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
export function createPCOAuth(config: PCOAuthFlowConfig) {
  if (config.organizationId === undefined || config.organizationId === null || config.organizationId === '') {
    throw new Error("createPCOAuth: organizationId is required (pass 'any' to accept every organization)")
  }

  return {
    async start(options: { prompt?: 'select_account' | 'login' } = {}): Promise<PCOAuthStart> {
      const flow: FlowState = {
        s: randomToken(),
        v: generateCodeVerifier(),
        n: randomToken(),
        t: Math.floor(Date.now() / 1000),
      }
      const url = buildOidcAuthorizeUrl(config, {
        scopes: config.scopes ?? [],
        state: flow.s,
        nonce: flow.n,
        prompt: options.prompt,
        pkce: { codeChallenge: await generateCodeChallenge(flow.v) },
      })
      return {
        url,
        cookieValue: encodeFlow(flow),
        cookie: {
          name: PCO_AUTH_COOKIE,
          httpOnly: true,
          sameSite: 'lax',
          path: '/',
          maxAge: FLOW_MAX_AGE_SEC,
        },
      }
    },

    async finish(input: {
      /** `code` from the callback URL. */
      code: string | null | undefined
      /** `state` from the callback URL. */
      state: string | null | undefined
      /** The cookie value `start()` returned. */
      cookieValue: string | null | undefined
    }): Promise<PCOIdentity> {
      if (!input.code) throw new PCOAuthFlowError('Callback has no code', 'missing_code')
      if (!input.cookieValue) throw new PCOAuthFlowError('Sign-in cookie is missing', 'missing_cookie')

      const flow = decodeFlow(input.cookieValue)
      if (!flow) throw new PCOAuthFlowError('Sign-in cookie is not valid', 'bad_cookie')

      const age = Math.floor(Date.now() / 1000) - flow.t
      if (age < -60 || age > FLOW_MAX_AGE_SEC) {
        throw new PCOAuthFlowError('Sign-in attempt has expired', 'expired')
      }
      if (!input.state || !sameString(input.state, flow.s)) {
        throw new PCOAuthFlowError('State does not match', 'state_mismatch')
      }

      const tokens = await exchangeCodeForToken(config, input.code, { codeVerifier: flow.v })
      if (!tokens.id_token) {
        throw new PCOAuthFlowError('Planning Center returned no ID token', 'no_id_token')
      }

      let claims
      try {
        claims = await verifyIdToken(tokens.id_token, {
          clientId: config.clientId,
          organizationId: config.organizationId,
          nonce: flow.n,
          getKeys: config.getKeys,
        })
      } catch (err) {
        if (err instanceof PCOIdTokenError) {
          throw new PCOAuthFlowError(err.message, 'id_token', err.reason)
        }
        throw err
      }

      return {
        sub: claims.sub,
        organizationId: String(claims.organization_id ?? ''),
        organizationName: String(claims.organization_name ?? ''),
        name: String(claims.name ?? ''),
        email: String(claims.email ?? ''),
        tokens,
      }
    },
  }
}
