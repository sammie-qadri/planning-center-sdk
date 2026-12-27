# planning-center-sdk

TypeScript SDK for [Planning Center Online](https://www.planningcenter.com/) (PCO). Covers OAuth 2.0 / OIDC, the People and Services APIs, webhook signature verification, and an Auth.js v5 provider — with built-in rate-limit handling and full TypeScript types.

## Installation

```bash
# npm / pnpm / bun
npm install github:sammie-qadri/planning-center-sdk#<tag-or-commit>
pnpm add github:sammie-qadri/planning-center-sdk#<tag-or-commit>
bun add github:sammie-qadri/planning-center-sdk#<tag-or-commit>
```

Pin a tag or a commit, as above. Without one, every install takes whatever is on the default branch that day. This package is not published to npm: `npm install planning-center-sdk` (no `github:`) would fetch someone else's package.

> **Prerequisite:** You need a Planning Center developer account and an OAuth application.  
> Create one at [api.planningcenteronline.com/oauth/applications](https://api.planningcenteronline.com/oauth/applications).

---

## Modules

| Import path | What it provides |
|---|---|
| `planning-center-sdk` | OAuth helpers, API client, shared types |
| `planning-center-sdk/next-auth` | Auth.js v5 provider |
| `planning-center-sdk/people` | People API helpers |
| `planning-center-sdk/services` | Services API helpers |
| `planning-center-sdk/webhooks` | Webhook signature verification |

---

## Quick Start

### Sign in with Planning Center (two calls)

For any server framework. `start()` creates the CSRF state, the PKCE verifier and the nonce. `finish()` checks all three, exchanges the code, verifies the ID token's signature and claims against Planning Center's published keys, and refuses anyone outside your organization.

```ts
import { createPCOAuth, PCOAuthFlowError } from 'planning-center-sdk'

const auth = createPCOAuth({
  clientId: process.env.PCO_CLIENT_ID!,
  clientSecret: process.env.PCO_CLIENT_SECRET!,
  redirectUri: 'https://yourapp.com/auth/callback',
  userAgent: 'MyApp/1.0 (contact@example.com)',
  organizationId: process.env.PCO_ORGANIZATION_ID!, // required
})

// 1. "Sign in" handler
const { url, cookieValue, cookie } = await auth.start()
// set-cookie: cookie.name = cookieValue, with cookie's options plus `secure` in production
// then redirect to url

// 2. Callback handler
try {
  const person = await auth.finish({
    code: searchParams.get('code'),
    state: searchParams.get('state'),
    cookieValue: /* read cookie.name */,
  })
  // person.sub, person.organizationId, person.name, person.email are verified
} catch (err) {
  if (err instanceof PCOAuthFlowError) {
    // err.reason: 'state_mismatch' | 'expired' | 'id_token' | ...
  }
}
// delete the cookie either way
```

By default only the `openid` scope is requested: the person shares who they are and grants no access to church data. Add `scopes: ['people']` (and so on) only if your app calls the API as that person.

`organizationId` is required so that it cannot be forgotten. An app that really is open to every church passes `'any'`.

### Auth.js v5 provider (Next.js)

The simplest way to add PCO login to a Next.js app using [Auth.js v5](https://authjs.dev/).

```ts
// auth.ts
import NextAuth from 'next-auth'
import { PlanningCenterProvider } from 'planning-center-sdk/next-auth'

export const { handlers, auth, signIn, signOut } = NextAuth({
  providers: [
    PlanningCenterProvider({
      clientId: process.env.PCO_CLIENT_ID!,
      clientSecret: process.env.PCO_CLIENT_SECRET!,
      organizationId: process.env.PCO_ORGANIZATION_ID!, // required
    }),
  ],
})
```

```ts
// app/api/auth/[...nextauth]/route.ts
export { GET, POST } from '@/auth'
```

Required environment variables:

```env
PCO_CLIENT_ID=your_client_id
PCO_CLIENT_SECRET=your_client_secret
PCO_ORGANIZATION_ID=your_organization_id
NEXTAUTH_SECRET=generate_with_openssl_rand_base64_32
```

---

### API client

Use the API client to call PCO REST endpoints directly. Supports both OAuth bearer tokens (user auth) and Personal Access Tokens / app credentials (server-to-server).

```ts
import { createPCOClient } from 'planning-center-sdk'

// With an OAuth access token
const client = createPCOClient({
  auth: { type: 'bearer', accessToken: session.accessToken },
  userAgent: 'MyApp/1.0 (contact@example.com)',
})

// With app credentials (Personal Access Token)
const client = createPCOClient({
  auth: { type: 'basic', appId: process.env.PCO_APP_ID!, appSecret: process.env.PCO_APP_SECRET! },
  userAgent: 'MyApp/1.0 (contact@example.com)',
})

// Make requests
const me = await client.get('/people/v2/me')
const plan = await client.get('/services/v2/service_types/123/plans/456')
```

Rate limits (HTTP 429) are handled automatically with exponential backoff. Configure `maxRetries` (default: 5) to adjust.

---

### People API

```ts
import { createPCOClient } from 'planning-center-sdk'
import {
  fetchCurrentUser,
  fetchCurrentUserPrimaryEmail,
  fetchPeople,
  fetchPerson,
  fetchPersonEmails,
  fetchPersonPhoneNumbers,
  fetchPersonAddresses,
  fetchPersonHouseholds,
} from 'planning-center-sdk/people'

const client = createPCOClient({ auth: { type: 'bearer', accessToken }, userAgent: 'MyApp/1.0' })

// Authenticated user
const me = await fetchCurrentUser(client)
const email = await fetchCurrentUserPrimaryEmail(client)

// List people (with optional filters)
const people = await fetchPeople(client, {
  where: { first_name: 'Sam' },
  perPage: 25,
  offset: 0,
  include: ['emails'],
})

// Fetch a single person and their contact details
const person = await fetchPerson(client, '12345678')
const emails = await fetchPersonEmails(client, '12345678')
const phones = await fetchPersonPhoneNumbers(client, '12345678')
const addresses = await fetchPersonAddresses(client, '12345678')
const households = await fetchPersonHouseholds(client, '12345678')
```

---

### Services API

```ts
import { createPCOClient } from 'planning-center-sdk'
import {
  fetchServiceTypes,
  fetchUpcomingPlans,
  fetchPlanTimes,
  fetchPlanTeamMembers,
  fetchTeamPositionAssignments,
  computeHalftimeGaps,
  parsePCDate,
} from 'planning-center-sdk/services'

const client = createPCOClient({ auth: { type: 'bearer', accessToken }, userAgent: 'MyApp/1.0' })

// List service types
const serviceTypes = await fetchServiceTypes(client)

// Upcoming plans (next 4 by default)
const plans = await fetchUpcomingPlans(client, serviceTypeId)

// Plan detail
const times = await fetchPlanTimes(client, serviceTypeId, planId)
const members = await fetchPlanTeamMembers(client, serviceTypeId, planId) // every page

// Team position assignments  (Map of personId → position name)
const positions = await fetchTeamPositionAssignments(client, teamId)

// Compute gaps between consecutive service time blocks
const gaps = computeHalftimeGaps(times)

// Parse PCO plan date strings (e.g. "Mar 22, 2026") to "YYYY-MM-DD"
const date = parsePCDate(plan.attributes.dates)
```

---

### Webhook verification

Verify that incoming webhook payloads are genuinely from Planning Center.

```ts
import { verifyWebhookSignature } from 'planning-center-sdk/webhooks'

// In your webhook handler (e.g. Next.js route handler):
export async function POST(req: Request) {
  const body = await req.text()
  const signature = req.headers.get('X-PCO-Webhooks-Authenticity') ?? ''
  const secret = process.env.PCO_WEBHOOK_SECRET!

  if (!verifyWebhookSignature(secret, body, signature)) {
    return new Response('Unauthorized', { status: 401 })
  }

  const payload = JSON.parse(body)
  // handle payload...
}
```

The `secret` is the `authenticity_secret` from your webhook subscription in the PCO developer console.

On an edge runtime without `node:crypto`, use `verifyWebhookSignatureAsync` and `await` it. Planning Center may deliver the same event more than once; use the delivery `id` in the payload to ignore repeats.

---

### OAuth 2.0 (manual flow)

If you're not using Auth.js, you can drive the OAuth flow manually.

```ts
import {
  buildAuthorizeUrl,
  exchangeCodeForToken,
  refreshToken,
  revokeToken,
} from 'planning-center-sdk'
import { generateCodeVerifier, generateCodeChallenge } from 'planning-center-sdk'

const config = {
  clientId: process.env.PCO_CLIENT_ID!,
  clientSecret: process.env.PCO_CLIENT_SECRET!,
  redirectUri: 'https://yourapp.com/auth/callback',
  userAgent: 'MyApp/1.0 (contact@example.com)',
}

// 1. Generate PKCE verifier and challenge
const verifier = generateCodeVerifier()
const challenge = await generateCodeChallenge(verifier)

// 2. Build the authorize URL and redirect the user
const url = buildAuthorizeUrl(config, {
  scopes: ['people', 'services'],
  state: crypto.randomUUID(),   // store this in session to verify on callback
  pkce: { codeChallenge: challenge },
})

// 3. Exchange the code on callback
const tokens = await exchangeCodeForToken(config, code, { codeVerifier: verifier })

// 4. Refresh when expired
const newTokens = await refreshToken(config, tokens.refresh_token)

// 5. Revoke on logout
await revokeToken(config, tokens.access_token, 'access_token')
```

---

### OIDC

```ts
import { buildOidcAuthorizeUrl, verifyIdToken, fetchUserInfo } from 'planning-center-sdk'

// Prefer createPCOAuth() above. These are the pieces it is built from.

// Build OIDC authorize URL (openid scope is added automatically)
const url = buildOidcAuthorizeUrl(config, {
  nonce,  // random; keep it server-side for the check below
  state,
})

// After token exchange, verify the ID token: signature, issuer, audience,
// expiry, nonce and organization. Throws PCOIdTokenError otherwise.
const claims = await verifyIdToken(tokens.id_token!, {
  clientId: config.clientId,
  organizationId: process.env.PCO_ORGANIZATION_ID!,
  nonce,
})
console.log(claims.organization_name)

// Fetch fresh user info with the access token
const userInfo = await fetchUserInfo(tokens.access_token, 'MyApp/1.0')
```

---

## Configuration Reference

### `PCOAuthConfig`

| Field | Type | Description |
|---|---|---|
| `clientId` | `string` | OAuth application client ID |
| `clientSecret` | `string` | OAuth application client secret |
| `redirectUri` | `string` | Callback URL registered with PCO |
| `userAgent` | `string` | `User-Agent` header (required by PCO API) |

### `PCOClientConfig`

| Field | Type | Description |
|---|---|---|
| `auth` | `PCOAuthMethod` | `{ type: 'bearer', accessToken }` or `{ type: 'basic', appId, appSecret }`. `accessToken` may be a function returning the current token, for apps that refresh tokens |
| `userAgent` | `string` | `User-Agent` header |
| `maxRetries` | `number` | Max retries on HTTP 429, and on 5xx or network errors for GET (default: 5) |
| `timeoutMs` | `number` | Give up on one request after this long (default: 15000) |
| `maxRetryDelayMs` | `number` | Longest wait before a retry, whatever `Retry-After` says (default: 30000) |

`client.get()` also accepts a full Planning Center URL such as `links.next`, and refuses any other host. `fetchAllPages(client, path)` follows `links.next` to the end of a list.

### `PlanningCenterProviderConfig` (Auth.js)

| Field | Type | Description |
|---|---|---|
| `clientId` | `string` | OAuth client ID |
| `clientSecret` | `string` | OAuth client secret |
| `organizationId` | `string \| number \| 'any'` | Required. Sign-ins from other organizations are refused |
| `scopes` | `string[]` | Extra scopes beyond `openid` (default: none) |

The Auth.js user id is `<organization id>:<person id>`.

---

## Security Notes

- **Never expose your `clientSecret` or webhook `authenticity_secret` in client-side code.** All token exchange and webhook verification must happen server-side.
- **Sign people in with `createPCOAuth()` or the Auth.js provider.** Both verify the ID token and enforce your organization. `parseIdToken` only decodes; never use it to decide who someone is.
- **Set the sign-in cookie `httpOnly` and, in production, `secure`.** It holds the PKCE verifier.
- **Webhook secret:** Store the `PCO_WEBHOOK_SECRET` in an environment variable. Rotate it if it is ever exposed.
- **PKCE is strongly recommended** for any OAuth flow that runs in a browser or public client. Use `generateCodeVerifier` + `generateCodeChallenge` and pass the result to `buildAuthorizeUrl`.
- **State parameter:** If you drive the flow by hand, always generate a random `state` value, store it in the session, and verify it matches on the callback to prevent CSRF. `createPCOAuth()` does this for you.
- **Errors never include response bodies.** OAuth failures are `PCOError`s carrying only the status and the standard OAuth error code.

To report a security problem, please contact the maintainer privately rather than opening a public issue.

---

## CI / GitHub Actions

For private deployments, add a `GITHUB_TOKEN` or a [Personal Access Token](https://github.com/settings/tokens) with `read:packages` scope as a repository secret, then configure it in your workflow:

```yaml
- name: Install dependencies
  run: bun install
  env:
    GITHUB_TOKEN: ${{ secrets.GITHUB_TOKEN }}
```

---

## License

MIT
