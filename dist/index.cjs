"use strict";
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: true });
};
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  }
  return to;
};
var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);

// src/index.ts
var src_exports = {};
__export(src_exports, {
  PCOAuthFlowError: () => PCOAuthFlowError,
  PCOError: () => PCOError,
  PCOIdTokenError: () => PCOIdTokenError,
  PCO_API_BASE: () => PCO_API_BASE,
  PCO_AUTH_COOKIE: () => PCO_AUTH_COOKIE,
  PCO_JWKS_URL: () => PCO_JWKS_URL,
  buildAuthorizeUrl: () => buildAuthorizeUrl,
  buildOidcAuthorizeUrl: () => buildOidcAuthorizeUrl,
  clearJwksCache: () => clearJwksCache,
  createPCOAuth: () => createPCOAuth,
  createPCOClient: () => createPCOClient,
  exchangeCodeForToken: () => exchangeCodeForToken,
  fetchAllPages: () => fetchAllPages,
  fetchUserInfo: () => fetchUserInfo,
  generateCodeChallenge: () => generateCodeChallenge,
  generateCodeVerifier: () => generateCodeVerifier,
  introspectToken: () => introspectToken,
  parseIdToken: () => parseIdToken,
  refreshToken: () => refreshToken,
  resolvePCOUrl: () => resolvePCOUrl,
  revokeToken: () => revokeToken,
  verifyIdToken: () => verifyIdToken
});
module.exports = __toCommonJS(src_exports);

// src/oauth/pkce.ts
var UNRESERVED_CHARS = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-._~";
function generateCodeVerifier() {
  const length = 128;
  const chars = UNRESERVED_CHARS;
  const limit = 256 - 256 % chars.length;
  const result = [];
  while (result.length < length) {
    const array = new Uint8Array(length * 2);
    crypto.getRandomValues(array);
    for (const byte of array) {
      if (result.length >= length) break;
      if (byte < limit) {
        result.push(chars[byte % chars.length]);
      }
    }
  }
  return result.join("");
}
async function generateCodeChallenge(verifier) {
  const encoder = new TextEncoder();
  const data = encoder.encode(verifier);
  const digest = await crypto.subtle.digest("SHA-256", data);
  return base64urlEncode(new Uint8Array(digest));
}
function base64urlEncode(buffer) {
  const base64 = btoa(String.fromCharCode(...buffer));
  return base64.replace(/\+/g, "-").replace(/\//g, "_").replace(/=/g, "");
}

// src/types/index.ts
var PCO_API_BASE = "https://api.planningcenteronline.com";
var PCOError = class extends Error {
  constructor(message, statusCode, errors = []) {
    super(message);
    this.statusCode = statusCode;
    this.errors = errors;
    this.name = "PCOError";
  }
  statusCode;
  errors;
};

// src/oauth/authorize.ts
function buildAuthorizeUrl(config, options = {}) {
  const { scopes = ["people"], state, pkce } = options;
  const url = new URL(`${PCO_API_BASE}/oauth/authorize`);
  url.searchParams.set("client_id", config.clientId);
  url.searchParams.set("redirect_uri", config.redirectUri);
  url.searchParams.set("response_type", "code");
  url.searchParams.set("scope", scopes.join(" "));
  if (state !== void 0) {
    url.searchParams.set("state", state);
  }
  if (pkce) {
    url.searchParams.set("code_challenge", pkce.codeChallenge);
    url.searchParams.set("code_challenge_method", "S256");
  }
  return url.toString();
}

// src/oauth/token.ts
var OAUTH_TIMEOUT_MS = 15e3;
async function oauthError(response) {
  let code = "oauth_error";
  try {
    const parsed = await response.json();
    if (typeof parsed?.error === "string") code = parsed.error;
  } catch {
  }
  return new PCOError(`PCO OAuth error: ${response.status} (${code})`, response.status, [
    { code, detail: code }
  ]);
}
async function postOAuth(url, body) {
  const response = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(OAUTH_TIMEOUT_MS)
  });
  if (!response.ok) throw await oauthError(response);
  return response;
}
async function postJson(url, body) {
  const response = await postOAuth(url, body);
  return response.json();
}
async function exchangeCodeForToken(config, code, options = {}) {
  const body = {
    grant_type: "authorization_code",
    code,
    client_id: config.clientId,
    client_secret: config.clientSecret,
    redirect_uri: config.redirectUri
  };
  if (options.codeVerifier !== void 0) {
    body.code_verifier = options.codeVerifier;
  }
  return postJson(`${PCO_API_BASE}/oauth/token`, body);
}
async function refreshToken(config, token) {
  return postJson(`${PCO_API_BASE}/oauth/token`, {
    grant_type: "refresh_token",
    refresh_token: token,
    client_id: config.clientId,
    client_secret: config.clientSecret
  });
}
async function revokeToken(config, token, tokenTypeHint) {
  const body = {
    token,
    client_id: config.clientId,
    client_secret: config.clientSecret
  };
  if (tokenTypeHint !== void 0) {
    body.token_type_hint = tokenTypeHint;
  }
  await postOAuth(`${PCO_API_BASE}/oauth/revoke`, body);
}
async function introspectToken(config, token) {
  return postJson(`${PCO_API_BASE}/oauth/introspect`, {
    token,
    client_id: config.clientId,
    client_secret: config.clientSecret
  });
}

// src/oauth/oidc.ts
function buildOidcAuthorizeUrl(config, options = {}) {
  const { scopes = [], state, nonce, prompt, pkce } = options;
  const mergedScopes = scopes.includes("openid") ? scopes : ["openid", ...scopes];
  const url = new URL(
    buildAuthorizeUrl(config, { scopes: mergedScopes, state, pkce })
  );
  if (nonce !== void 0) {
    url.searchParams.set("nonce", nonce);
  }
  if (prompt !== void 0) {
    url.searchParams.set("prompt", prompt);
  }
  return url.toString();
}
function parseIdToken(idToken) {
  const parts = idToken.split(".");
  if (parts.length !== 3) {
    throw new Error('Invalid JWT: expected 3 parts separated by "."');
  }
  return JSON.parse(new TextDecoder().decode(base64urlDecode(parts[1])));
}
function base64urlDecode(value) {
  const base64 = value.replace(/-/g, "+").replace(/_/g, "/");
  const padded = base64.padEnd(base64.length + (4 - base64.length % 4) % 4, "=");
  const binary = atob(padded);
  const bytes = new Uint8Array(new ArrayBuffer(binary.length));
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}
var PCO_JWKS_URL = `${PCO_API_BASE}/oauth/discovery/keys`;
var JWKS_CACHE_MS = 60 * 60 * 1e3;
var JWKS_TIMEOUT_MS = 1e4;
var cachedJwks = null;
async function fetchJwks() {
  const response = await fetch(PCO_JWKS_URL, { signal: AbortSignal.timeout(JWKS_TIMEOUT_MS) });
  if (!response.ok) {
    throw new PCOError(`PCO signing keys request failed: ${response.status}`, response.status);
  }
  const body = await response.json();
  return Array.isArray(body.keys) ? body.keys : [];
}
function clearJwksCache() {
  cachedJwks = null;
}
var PCOIdTokenError = class extends Error {
  constructor(message, reason) {
    super(message);
    this.reason = reason;
    this.name = "PCOIdTokenError";
  }
  reason;
};
function sameString(a, b) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}
async function verifyIdToken(idToken, options) {
  const parts = typeof idToken === "string" ? idToken.split(".") : [];
  if (parts.length !== 3) throw new PCOIdTokenError("ID token is not a JWT", "malformed");
  let header;
  let claims;
  let signature;
  try {
    header = JSON.parse(new TextDecoder().decode(base64urlDecode(parts[0])));
    claims = JSON.parse(new TextDecoder().decode(base64urlDecode(parts[1])));
    signature = base64urlDecode(parts[2]);
  } catch {
    throw new PCOIdTokenError("ID token could not be decoded", "malformed");
  }
  if (!header || typeof header !== "object" || !claims || typeof claims !== "object") {
    throw new PCOIdTokenError("ID token could not be decoded", "malformed");
  }
  if (header.alg !== "RS256") throw new PCOIdTokenError("ID token is not signed with RS256", "algorithm");
  const findKey = (keys) => keys.find((k) => k.kty === "RSA" && (header.kid === void 0 || k.kid === header.kid));
  let jwk;
  if (options.getKeys) {
    jwk = findKey(await options.getKeys());
  } else {
    const now = Date.now();
    if (!cachedJwks || now - cachedJwks.fetchedAt > JWKS_CACHE_MS) {
      cachedJwks = { keys: await fetchJwks(), fetchedAt: now };
    }
    jwk = findKey(cachedJwks.keys);
    if (!jwk) {
      cachedJwks = { keys: await fetchJwks(), fetchedAt: now };
      jwk = findKey(cachedJwks.keys);
    }
  }
  if (!jwk) throw new PCOIdTokenError("ID token was signed with an unknown key", "unknown_key");
  let valid = false;
  try {
    const key = await crypto.subtle.importKey(
      "jwk",
      { kty: jwk.kty, n: jwk.n, e: jwk.e, alg: "RS256", ext: true },
      { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" },
      false,
      ["verify"]
    );
    valid = await crypto.subtle.verify(
      "RSASSA-PKCS1-v1_5",
      key,
      signature,
      new TextEncoder().encode(`${parts[0]}.${parts[1]}`)
    );
  } catch {
    valid = false;
  }
  if (!valid) throw new PCOIdTokenError("ID token signature is not valid", "signature");
  if (claims.iss !== PCO_API_BASE) throw new PCOIdTokenError("ID token has the wrong issuer", "issuer");
  const audiences = Array.isArray(claims.aud) ? claims.aud : [claims.aud];
  if (!audiences.includes(options.clientId)) {
    throw new PCOIdTokenError("ID token was issued to a different app", "audience");
  }
  const nowSec = (options.now ?? Date.now()) / 1e3;
  const tolerance = options.clockToleranceSec ?? 60;
  if (typeof claims.exp !== "number" || claims.exp + tolerance < nowSec) {
    throw new PCOIdTokenError("ID token has expired", "expired");
  }
  if (typeof claims.iat === "number" && claims.iat - tolerance > nowSec) {
    throw new PCOIdTokenError("ID token was issued in the future", "issued_in_future");
  }
  if (options.nonce !== void 0) {
    if (typeof claims.nonce !== "string" || !sameString(claims.nonce, options.nonce)) {
      throw new PCOIdTokenError("ID token nonce does not match", "nonce");
    }
  }
  if (options.organizationId !== "any") {
    if (claims.organization_id === void 0 || claims.organization_id === null || String(claims.organization_id) !== String(options.organizationId)) {
      throw new PCOIdTokenError("ID token is from a different organization", "organization");
    }
  }
  if (typeof claims.sub !== "string" && typeof claims.sub !== "number") {
    throw new PCOIdTokenError("ID token has no subject", "subject");
  }
  if (String(claims.sub).length === 0) throw new PCOIdTokenError("ID token has no subject", "subject");
  return { ...claims, sub: String(claims.sub) };
}
async function fetchUserInfo(accessToken, userAgent) {
  const response = await fetch(`${PCO_API_BASE}/oauth/userinfo`, {
    method: "GET",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "User-Agent": userAgent
    }
  });
  if (!response.ok) {
    throw new PCOError(`PCO userinfo error: ${response.status}`, response.status);
  }
  return response.json();
}

// src/oauth/flow.ts
var PCO_AUTH_COOKIE = "pco_auth";
var FLOW_MAX_AGE_SEC = 10 * 60;
var PCOAuthFlowError = class extends Error {
  constructor(message, reason, idTokenReason) {
    super(message);
    this.reason = reason;
    this.idTokenReason = idTokenReason;
    this.name = "PCOAuthFlowError";
  }
  reason;
  idTokenReason;
};
function randomToken() {
  const bytes = new Uint8Array(32);
  crypto.getRandomValues(bytes);
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=/g, "");
}
function encodeFlow(flow) {
  return btoa(JSON.stringify(flow)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=/g, "");
}
function decodeFlow(value) {
  try {
    const base64 = value.replace(/-/g, "+").replace(/_/g, "/");
    const parsed = JSON.parse(atob(base64.padEnd(base64.length + (4 - base64.length % 4) % 4, "=")));
    if (typeof parsed?.s === "string" && parsed.s.length > 0 && typeof parsed?.v === "string" && parsed.v.length > 0 && typeof parsed?.n === "string" && parsed.n.length > 0 && typeof parsed?.t === "number") {
      return parsed;
    }
    return null;
  } catch {
    return null;
  }
}
function sameString2(a, b) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}
function createPCOAuth(config) {
  if (config.organizationId === void 0 || config.organizationId === null || config.organizationId === "") {
    throw new Error("createPCOAuth: organizationId is required (pass 'any' to accept every organization)");
  }
  return {
    async start(options = {}) {
      const flow = {
        s: randomToken(),
        v: generateCodeVerifier(),
        n: randomToken(),
        t: Math.floor(Date.now() / 1e3)
      };
      const url = buildOidcAuthorizeUrl(config, {
        scopes: config.scopes ?? [],
        state: flow.s,
        nonce: flow.n,
        prompt: options.prompt,
        pkce: { codeChallenge: await generateCodeChallenge(flow.v) }
      });
      return {
        url,
        cookieValue: encodeFlow(flow),
        cookie: {
          name: PCO_AUTH_COOKIE,
          httpOnly: true,
          sameSite: "lax",
          path: "/",
          maxAge: FLOW_MAX_AGE_SEC
        }
      };
    },
    async finish(input) {
      if (!input.code) throw new PCOAuthFlowError("Callback has no code", "missing_code");
      if (!input.cookieValue) throw new PCOAuthFlowError("Sign-in cookie is missing", "missing_cookie");
      const flow = decodeFlow(input.cookieValue);
      if (!flow) throw new PCOAuthFlowError("Sign-in cookie is not valid", "bad_cookie");
      const age = Math.floor(Date.now() / 1e3) - flow.t;
      if (age < -60 || age > FLOW_MAX_AGE_SEC) {
        throw new PCOAuthFlowError("Sign-in attempt has expired", "expired");
      }
      if (!input.state || !sameString2(input.state, flow.s)) {
        throw new PCOAuthFlowError("State does not match", "state_mismatch");
      }
      const tokens = await exchangeCodeForToken(config, input.code, { codeVerifier: flow.v });
      if (!tokens.id_token) {
        throw new PCOAuthFlowError("Planning Center returned no ID token", "no_id_token");
      }
      let claims;
      try {
        claims = await verifyIdToken(tokens.id_token, {
          clientId: config.clientId,
          organizationId: config.organizationId,
          nonce: flow.n,
          getKeys: config.getKeys
        });
      } catch (err) {
        if (err instanceof PCOIdTokenError) {
          throw new PCOAuthFlowError(err.message, "id_token", err.reason);
        }
        throw err;
      }
      return {
        sub: claims.sub,
        organizationId: String(claims.organization_id ?? ""),
        organizationName: String(claims.organization_name ?? ""),
        name: String(claims.name ?? ""),
        email: String(claims.email ?? ""),
        tokens
      };
    }
  };
}

// src/client/client.ts
var DEFAULT_TIMEOUT_MS = 15e3;
var DEFAULT_MAX_RETRY_DELAY_MS = 3e4;
function resolvePCOUrl(pathOrUrl) {
  if (pathOrUrl.startsWith("/") && !pathOrUrl.startsWith("//")) {
    return `${PCO_API_BASE}${pathOrUrl}`;
  }
  let url;
  try {
    url = new URL(pathOrUrl);
  } catch {
    throw new Error('Invalid Planning Center path: expected a path starting with "/"');
  }
  if (url.origin !== PCO_API_BASE) {
    throw new Error("Refusing to call a URL outside the Planning Center API");
  }
  return url.toString();
}
function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
function createPCOClient(config) {
  const maxRetries = config.maxRetries ?? 5;
  const timeoutMs = config.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const maxRetryDelayMs = config.maxRetryDelayMs ?? DEFAULT_MAX_RETRY_DELAY_MS;
  async function getAuthHeader() {
    if (config.auth.type === "basic") {
      const credentials = btoa(`${config.auth.appId}:${config.auth.appSecret}`);
      return `Basic ${credentials}`;
    }
    const token = typeof config.auth.accessToken === "function" ? await config.auth.accessToken() : config.auth.accessToken;
    return `Bearer ${token}`;
  }
  function retryDelayMs(retries, retryAfter) {
    const seconds = retryAfter !== null ? Number.parseFloat(retryAfter) : Number.NaN;
    const wanted = Number.isFinite(seconds) && seconds >= 0 ? seconds * 1e3 : Math.pow(2, retries) * 1e3 * (0.5 + Math.random() / 2);
    return Math.min(wanted, maxRetryDelayMs);
  }
  async function request(method, path, body, retries = 0) {
    const url = resolvePCOUrl(path);
    const safeToRepeat = method === "GET";
    const fetchOptions = {
      method,
      headers: {
        "Authorization": await getAuthHeader(),
        "User-Agent": config.userAgent,
        "Content-Type": "application/json"
      },
      signal: AbortSignal.timeout(timeoutMs)
    };
    if (body !== void 0) {
      fetchOptions.body = JSON.stringify(body);
    }
    let response;
    try {
      response = await globalThis.fetch(url, fetchOptions);
    } catch (err) {
      if (safeToRepeat && retries < maxRetries) {
        await sleep(retryDelayMs(retries, null));
        return request(method, path, body, retries + 1);
      }
      const timedOut = err instanceof Error && (err.name === "TimeoutError" || err.name === "AbortError");
      throw new PCOError(
        timedOut ? `PCO API request timed out after ${timeoutMs} ms` : "PCO API request failed: network error",
        0
      );
    }
    const retryable = response.status === 429 || safeToRepeat && response.status >= 500 && response.status <= 599;
    if (retryable && retries < maxRetries) {
      await sleep(retryDelayMs(retries, response.headers.get("Retry-After")));
      return request(method, path, body, retries + 1);
    }
    if (!response.ok) {
      let errorBody = { errors: [] };
      try {
        errorBody = await response.json();
      } catch {
      }
      throw new PCOError(
        `PCO API error: ${response.status} ${response.statusText}`,
        response.status,
        errorBody.errors
      );
    }
    if (response.status === 204 || response.headers.get("Content-Length") === "0") {
      return void 0;
    }
    return response.json();
  }
  return {
    get: (path) => request("GET", path),
    post: (path, body) => request("POST", path, body),
    patch: (path, body) => request("PATCH", path, body),
    delete: (path) => request("DELETE", path)
  };
}

// src/client/paginate.ts
async function fetchAllPages(client, path, options = {}) {
  const maxPages = options.maxPages ?? 50;
  const data = [];
  const included = [];
  let next = path;
  for (let page = 0; next; page++) {
    if (page >= maxPages) {
      throw new Error(`Planning Center list exceeded ${maxPages} pages`);
    }
    const response = await client.get(next);
    data.push(...response?.data ?? []);
    included.push(...response?.included ?? []);
    next = response?.links?.next ?? null;
  }
  return { data, included };
}
// Annotate the CommonJS export names for ESM import in node:
0 && (module.exports = {
  PCOAuthFlowError,
  PCOError,
  PCOIdTokenError,
  PCO_API_BASE,
  PCO_AUTH_COOKIE,
  PCO_JWKS_URL,
  buildAuthorizeUrl,
  buildOidcAuthorizeUrl,
  clearJwksCache,
  createPCOAuth,
  createPCOClient,
  exchangeCodeForToken,
  fetchAllPages,
  fetchUserInfo,
  generateCodeChallenge,
  generateCodeVerifier,
  introspectToken,
  parseIdToken,
  refreshToken,
  resolvePCOUrl,
  revokeToken,
  verifyIdToken
});
//# sourceMappingURL=index.cjs.map