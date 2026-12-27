/** Validates that an ID is a safe numeric string before URL interpolation. */
function assertNumericId(id: string, label: string): void {
  if (!/^\d+$/.test(id)) {
    throw new Error(`Invalid ${label}: expected a numeric ID, got "${id}"`)
  }
}

import { fetchAllPages } from '../client/paginate'
import type {
  PCOClient,
  PCOPerson,
  PCOEmail,
  PCOPhoneNumber,
  PCOAddress,
  PCOHousehold,
  JsonApiSingleResponse,
  JsonApiCollectionResponse,
} from '../types'

/**
 * Fetch the authenticated user's profile.
 * GET /people/v2/me
 */
export async function fetchCurrentUser(client: PCOClient): Promise<PCOPerson> {
  const response = await client.get<JsonApiSingleResponse>('/people/v2/me')
  return response.data as PCOPerson
}

/**
 * Fetch the authenticated user's email addresses.
 * GET /people/v2/me/emails
 */
export async function fetchCurrentUserEmails(client: PCOClient): Promise<PCOEmail[]> {
  const response = await client.get<JsonApiCollectionResponse>('/people/v2/me/emails')
  return (response.data ?? []) as PCOEmail[]
}

/**
 * Get the primary email address for the authenticated user.
 * Returns null if no emails found.
 */
export async function fetchCurrentUserPrimaryEmail(client: PCOClient): Promise<string | null> {
  const emails = await fetchCurrentUserEmails(client)
  const primary = emails.find(e => e.attributes.primary)
  return primary?.attributes.address ?? emails[0]?.attributes.address ?? null
}

/**
 * Fetch ONE page of people (25 by default). Use `fetchAllPeople` for the whole list.
 * GET /people/v2/people
 * Options: where filters, per_page, offset, include
 */
export async function fetchPeople(
  client: PCOClient,
  options?: {
    where?: Record<string, string>
    perPage?: number
    offset?: number
    include?: string[]
  },
): Promise<JsonApiCollectionResponse> {
  const params = new URLSearchParams()
  if (options?.perPage) params.set('per_page', String(options.perPage))
  if (options?.offset) params.set('offset', String(options.offset))
  if (options?.include?.length) params.set('include', options.include.join(','))
  if (options?.where) {
    for (const [key, value] of Object.entries(options.where)) {
      params.set(`where[${key}]`, value)
    }
  }
  const query = params.toString()
  return client.get(`/people/v2/people${query ? `?${query}` : ''}`)
}

/**
 * Fetch every person matching the filters, following every page.
 * GET /people/v2/people
 */
export async function fetchAllPeople(
  client: PCOClient,
  options?: {
    where?: Record<string, string>
    include?: string[]
    maxPages?: number
  },
): Promise<{ data: PCOPerson[]; included: JsonApiCollectionResponse['included'] }> {
  const params = new URLSearchParams({ per_page: '100' })
  if (options?.include?.length) params.set('include', options.include.join(','))
  for (const [key, value] of Object.entries(options?.where ?? {})) {
    params.set(`where[${key}]`, value)
  }
  const all = await fetchAllPages(client, `/people/v2/people?${params.toString()}`, {
    maxPages: options?.maxPages,
  })
  return { data: all.data as PCOPerson[], included: all.included }
}

/**
 * Fetch a single person by ID.
 * GET /people/v2/people/:id
 */
export async function fetchPerson(client: PCOClient, personId: string): Promise<PCOPerson> {
  assertNumericId(personId, 'personId')
  const response = await client.get<JsonApiSingleResponse>(`/people/v2/people/${personId}`)
  return response.data as PCOPerson
}

/**
 * Fetch emails for a specific person.
 * GET /people/v2/people/:id/emails
 */
export async function fetchPersonEmails(client: PCOClient, personId: string): Promise<PCOEmail[]> {
  assertNumericId(personId, 'personId')
  const response = await client.get<JsonApiCollectionResponse>(`/people/v2/people/${personId}/emails`)
  return (response.data ?? []) as PCOEmail[]
}

/**
 * Fetch phone numbers for a specific person.
 * GET /people/v2/people/:id/phone_numbers
 */
export async function fetchPersonPhoneNumbers(client: PCOClient, personId: string): Promise<PCOPhoneNumber[]> {
  assertNumericId(personId, 'personId')
  const response = await client.get<JsonApiCollectionResponse>(`/people/v2/people/${personId}/phone_numbers`)
  return (response.data ?? []) as PCOPhoneNumber[]
}

/**
 * Fetch addresses for a specific person.
 * GET /people/v2/people/:id/addresses
 */
export async function fetchPersonAddresses(client: PCOClient, personId: string): Promise<PCOAddress[]> {
  assertNumericId(personId, 'personId')
  const response = await client.get<JsonApiCollectionResponse>(`/people/v2/people/${personId}/addresses`)
  return (response.data ?? []) as PCOAddress[]
}

/**
 * Fetch households for a specific person.
 * GET /people/v2/people/:id/households
 */
export async function fetchPersonHouseholds(client: PCOClient, personId: string): Promise<PCOHousehold[]> {
  assertNumericId(personId, 'personId')
  const response = await client.get<JsonApiCollectionResponse>(`/people/v2/people/${personId}/households`)
  return (response.data ?? []) as PCOHousehold[]
}
