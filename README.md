# planning-center-sdk

TypeScript SDK for [Planning Center Online](https://www.planningcenter.com/) (PCO). Covers OAuth 2.0 / OIDC, the People and Services APIs, webhook signature verification, and an Auth.js v5 provider — with built-in rate-limit handling and full TypeScript types.

## Installation

```bash
# npm / pnpm / bun
npm install github:sammie-qadri/planning-center-sdk
pnpm add github:sammie-qadri/planning-center-sdk
bun add github:sammie-qadri/planning-center-sdk
```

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
      userAgent: 'MyApp/1.0 (contact@example.com)',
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
const members = await fetchPlanTeamMembers(client, serviceTypeId, planId)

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
import { buildOidcAuthorizeUrl, parseIdToken, fetchUserInfo } from 'planning-center-sdk'

// Build OIDC authorize URL (openid scope is added automatically)
const url = buildOidcAuthorizeUrl(config, {
  scopes: ['people'],
  nonce: crypto.randomUUID(),  // store in session; validate against id_token.nonce
  state: crypto.randomUUID(),
})

// After token exchange, parse the ID token payload
// Note: signature is NOT verified — trust the token only when received
// directly from the PCO token endpoint over HTTPS. Never parse tokens
// from untrusted sources.
const claims = parseIdToken(tokens.id_token!)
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
| `auth` | `PCOAuthMethod` | `{ type: 'bearer', accessToken }` or `{ type: 'basic', appId, appSecret }` |
| `userAgent` | `string` | `User-Agent` header |
| `maxRetries` | `number` | Max retries on HTTP 429 (default: 5) |

### `PlanningCenterProviderConfig` (Auth.js)

| Field | Type | Description |
|---|---|---|
| `clientId` | `string` | OAuth client ID |
| `clientSecret` | `string` | OAuth client secret |
| `userAgent` | `string` | `User-Agent` header |
| `scopes` | `string[]` | OAuth scopes (default: `['people']`) |

---

## Security Notes

- **Never expose your `clientSecret` or webhook `authenticity_secret` in client-side code.** All token exchange and webhook verification must happen server-side.
- **`parseIdToken` does not verify the JWT signature.** Only use it on tokens received directly from the PCO token endpoint over HTTPS (i.e., tokens you fetched yourself — not tokens passed in from a client).
- **Webhook secret:** Store the `PCO_WEBHOOK_SECRET` in an environment variable. Rotate it if it is ever exposed.
- **PKCE is strongly recommended** for any OAuth flow that runs in a browser or public client. Use `generateCodeVerifier` + `generateCodeChallenge` and pass the result to `buildAuthorizeUrl`.
- **State parameter:** Always generate a random `state` value, store it in the session, and verify it matches on the callback to prevent CSRF.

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
