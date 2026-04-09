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
  PCOError: () => PCOError,
  PCO_API_BASE: () => PCO_API_BASE,
  buildAuthorizeUrl: () => buildAuthorizeUrl,
  buildOidcAuthorizeUrl: () => buildOidcAuthorizeUrl,
  createPCOClient: () => createPCOClient,
  exchangeCodeForToken: () => exchangeCodeForToken,
  fetchUserInfo: () => fetchUserInfo,
  generateCodeChallenge: () => generateCodeChallenge,
  generateCodeVerifier: () => generateCodeVerifier,
  introspectToken: () => introspectToken,
  parseIdToken: () => parseIdToken,
  refreshToken: () => refreshToken,
  revokeToken: () => revokeToken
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
async function postJson(url, body) {
  const response = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body)
  });
  if (!response.ok) {
    const text = await response.text();
    throw new Error(`HTTP ${response.status}: ${text}`);
  }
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
  const response = await fetch(`${PCO_API_BASE}/oauth/revoke`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body)
  });
  if (!response.ok) {
    const text = await response.text();
    throw new Error(`HTTP ${response.status}: ${text}`);
  }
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
  const base64 = parts[1].replace(/-/g, "+").replace(/_/g, "/");
  const padded = base64.padEnd(base64.length + (4 - base64.length % 4) % 4, "=");
  const json = atob(padded);
  return JSON.parse(json);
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
    const text = await response.text();
    throw new Error(`HTTP ${response.status}: ${text}`);
  }
  return response.json();
}

// src/client/client.ts
function createPCOClient(config) {
  const maxRetries = config.maxRetries ?? 5;
  function getAuthHeader() {
    if (config.auth.type === "basic") {
      const credentials = btoa(`${config.auth.appId}:${config.auth.appSecret}`);
      return `Basic ${credentials}`;
    }
    return `Bearer ${config.auth.accessToken}`;
  }
  async function request(method, path, body, retries = 0) {
    const url = `${PCO_API_BASE}${path}`;
    const headers = {
      "Authorization": getAuthHeader(),
      "User-Agent": config.userAgent,
      "Content-Type": "application/json"
    };
    const fetchOptions = {
      method,
      headers
    };
    if (body !== void 0) {
      fetchOptions.body = JSON.stringify(body);
    }
    const response = await globalThis.fetch(url, fetchOptions);
    if (response.status === 429 && retries < maxRetries) {
      const retryAfter = response.headers.get("Retry-After");
      const waitSeconds = retryAfter ? parseFloat(retryAfter) : Math.pow(2, retries);
      await new Promise((resolve) => setTimeout(resolve, waitSeconds * 1e3));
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
// Annotate the CommonJS export names for ESM import in node:
0 && (module.exports = {
  PCOError,
  PCO_API_BASE,
  buildAuthorizeUrl,
  buildOidcAuthorizeUrl,
  createPCOClient,
  exchangeCodeForToken,
  fetchUserInfo,
  generateCodeChallenge,
  generateCodeVerifier,
  introspectToken,
  parseIdToken,
  refreshToken,
  revokeToken
});
//# sourceMappingURL=index.cjs.map