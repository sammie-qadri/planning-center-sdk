import { describe, it, expect, vi } from 'vitest'
import type { PCOClient } from '../../src/types'
import {
  fetchCurrentUser,
  fetchCurrentUserEmails,
  fetchCurrentUserPrimaryEmail,
  fetchPeople,
  fetchAllPeople,
  fetchPerson,
  fetchPersonEmails,
  fetchPersonPhoneNumbers,
  fetchPersonAddresses,
  fetchPersonHouseholds,
} from '../../src/people/api'

function createMockClient(getImpl: (path: string) => unknown): PCOClient {
  return {
    get: vi.fn(async (path: string) => getImpl(path)),
    post: vi.fn(),
    patch: vi.fn(),
    delete: vi.fn(),
  }
}

const mockPerson = {
  id: '1',
  type: 'Person',
  attributes: {
    name: 'John Doe',
    first_name: 'John',
    last_name: 'Doe',
    avatar: 'https://example.com/avatar.jpg',
    status: 'active',
  },
}

const mockEmail = {
  id: '10',
  type: 'Email',
  attributes: {
    address: 'john@example.com',
    primary: true,
    location: 'Home',
  },
}

const mockEmailSecondary = {
  id: '11',
  type: 'Email',
  attributes: {
    address: 'john.work@example.com',
    primary: false,
    location: 'Work',
  },
}

const mockPhoneNumber = {
  id: '20',
  type: 'PhoneNumber',
  attributes: {
    number: '555-1234',
    carrier: 'Verizon',
    location: 'Mobile',
    primary: true,
  },
}

const mockAddress = {
  id: '30',
  type: 'Address',
  attributes: {
    city: 'Springfield',
    state: 'IL',
    street: '123 Main St',
    zip: '62701',
    location: 'Home',
    primary: true,
  },
}

const mockHousehold = {
  id: '40',
  type: 'Household',
  attributes: {
    name: 'Doe Family',
    member_count: 4,
    primary_contact_id: '1',
  },
}

describe('fetchCurrentUser', () => {
  it('fetches the current user profile from /people/v2/me', async () => {
    const client = createMockClient(() => ({ data: mockPerson }))
    const person = await fetchCurrentUser(client)
    expect(client.get).toHaveBeenCalledWith('/people/v2/me')
    expect(person).toEqual(mockPerson)
  })

  it('returns the data object from the JSON:API single response', async () => {
    const client = createMockClient(() => ({ data: mockPerson, meta: {} }))
    const person = await fetchCurrentUser(client)
    expect(person.id).toBe('1')
    expect(person.attributes.name).toBe('John Doe')
  })
})

describe('fetchCurrentUserEmails', () => {
  it('fetches current user emails from /people/v2/me/emails', async () => {
    const client = createMockClient(() => ({ data: [mockEmail] }))
    const emails = await fetchCurrentUserEmails(client)
    expect(client.get).toHaveBeenCalledWith('/people/v2/me/emails')
    expect(emails).toEqual([mockEmail])
  })

  it('returns an empty array when data is empty', async () => {
    const client = createMockClient(() => ({ data: [] }))
    const emails = await fetchCurrentUserEmails(client)
    expect(emails).toEqual([])
  })
})

describe('fetchCurrentUserPrimaryEmail', () => {
  it('returns the primary email address when one is marked primary', async () => {
    const client = createMockClient(() => ({
      data: [mockEmailSecondary, mockEmail],
    }))
    const email = await fetchCurrentUserPrimaryEmail(client)
    expect(email).toBe('john@example.com')
  })

  it('falls back to the first email address when none is marked primary', async () => {
    const nonPrimaryEmail = { ...mockEmail, attributes: { ...mockEmail.attributes, primary: false } }
    const client = createMockClient(() => ({
      data: [nonPrimaryEmail, mockEmailSecondary],
    }))
    const email = await fetchCurrentUserPrimaryEmail(client)
    expect(email).toBe('john@example.com')
  })

  it('returns null when no emails exist', async () => {
    const client = createMockClient(() => ({ data: [] }))
    const email = await fetchCurrentUserPrimaryEmail(client)
    expect(email).toBeNull()
  })
})

describe('fetchPeople', () => {
  it('fetches people from /people/v2/people with no options', async () => {
    const mockResponse = { data: [mockPerson], meta: { total_count: 1 } }
    const client = createMockClient(() => mockResponse)
    const result = await fetchPeople(client)
    expect(client.get).toHaveBeenCalledWith('/people/v2/people')
    expect(result).toEqual(mockResponse)
  })

  it('appends per_page query param when provided', async () => {
    const client = createMockClient(() => ({ data: [] }))
    await fetchPeople(client, { perPage: 25 })
    expect(client.get).toHaveBeenCalledWith('/people/v2/people?per_page=25')
  })

  it('appends offset query param when provided', async () => {
    const client = createMockClient(() => ({ data: [] }))
    await fetchPeople(client, { offset: 50 })
    expect(client.get).toHaveBeenCalledWith('/people/v2/people?offset=50')
  })

  it('appends include query param as comma-separated list', async () => {
    const client = createMockClient(() => ({ data: [] }))
    await fetchPeople(client, { include: ['emails', 'addresses'] })
    expect(client.get).toHaveBeenCalledWith('/people/v2/people?include=emails%2Caddresses')
  })

  it('appends where filter params', async () => {
    const client = createMockClient(() => ({ data: [] }))
    await fetchPeople(client, { where: { first_name: 'John' } })
    expect(client.get).toHaveBeenCalledWith('/people/v2/people?where%5Bfirst_name%5D=John')
  })

  it('combines multiple query params correctly', async () => {
    const client = createMockClient(() => ({ data: [] }))
    await fetchPeople(client, { perPage: 10, offset: 20 })
    expect(client.get).toHaveBeenCalledWith('/people/v2/people?per_page=10&offset=20')
  })
})

describe('fetchPerson', () => {
  it('fetches a single person by ID from /people/v2/people/:id', async () => {
    const client = createMockClient(() => ({ data: mockPerson }))
    const person = await fetchPerson(client, '1')
    expect(client.get).toHaveBeenCalledWith('/people/v2/people/1')
    expect(person).toEqual(mockPerson)
  })

  it('returns the person data object', async () => {
    const client = createMockClient(() => ({ data: mockPerson }))
    const person = await fetchPerson(client, '42')
    expect(person.attributes.first_name).toBe('John')
    expect(person.attributes.last_name).toBe('Doe')
  })
})

describe('fetchPersonEmails', () => {
  it('fetches emails for a person from /people/v2/people/:id/emails', async () => {
    const client = createMockClient(() => ({ data: [mockEmail] }))
    const emails = await fetchPersonEmails(client, '1')
    expect(client.get).toHaveBeenCalledWith('/people/v2/people/1/emails')
    expect(emails).toEqual([mockEmail])
  })

  it('returns an empty array when no emails exist', async () => {
    const client = createMockClient(() => ({ data: [] }))
    const emails = await fetchPersonEmails(client, '1')
    expect(emails).toEqual([])
  })
})

describe('fetchPersonPhoneNumbers', () => {
  it('fetches phone numbers for a person from /people/v2/people/:id/phone_numbers', async () => {
    const client = createMockClient(() => ({ data: [mockPhoneNumber] }))
    const phones = await fetchPersonPhoneNumbers(client, '1')
    expect(client.get).toHaveBeenCalledWith('/people/v2/people/1/phone_numbers')
    expect(phones).toEqual([mockPhoneNumber])
  })

  it('returns an empty array when no phone numbers exist', async () => {
    const client = createMockClient(() => ({ data: [] }))
    const phones = await fetchPersonPhoneNumbers(client, '1')
    expect(phones).toEqual([])
  })
})

describe('fetchPersonAddresses', () => {
  it('fetches addresses for a person from /people/v2/people/:id/addresses', async () => {
    const client = createMockClient(() => ({ data: [mockAddress] }))
    const addresses = await fetchPersonAddresses(client, '1')
    expect(client.get).toHaveBeenCalledWith('/people/v2/people/1/addresses')
    expect(addresses).toEqual([mockAddress])
  })

  it('returns an empty array when no addresses exist', async () => {
    const client = createMockClient(() => ({ data: [] }))
    const addresses = await fetchPersonAddresses(client, '1')
    expect(addresses).toEqual([])
  })
})

describe('fetchPersonHouseholds', () => {
  it('fetches households for a person from /people/v2/people/:id/households', async () => {
    const client = createMockClient(() => ({ data: [mockHousehold] }))
    const households = await fetchPersonHouseholds(client, '1')
    expect(client.get).toHaveBeenCalledWith('/people/v2/people/1/households')
    expect(households).toEqual([mockHousehold])
  })

  it('returns an empty array when no households exist', async () => {
    const client = createMockClient(() => ({ data: [] }))
    const households = await fetchPersonHouseholds(client, '1')
    expect(households).toEqual([])
  })
})

describe('fetchAllPeople', () => {
  it('follows every page with filters and includes', async () => {
    const get = vi
      .fn()
      .mockResolvedValueOnce({ data: [{ id: '1' }], included: [{ id: 'e1' }], links: { next: '/people/v2/people?offset=100' } })
      .mockResolvedValueOnce({ data: [{ id: '2' }] })
    const client = { get, post: vi.fn(), patch: vi.fn(), delete: vi.fn() } as unknown as PCOClient
    const all = await fetchAllPeople(client, { where: { status: 'active' }, include: ['emails'] })
    expect(all.data.map((p) => p.id)).toEqual(['1', '2'])
    expect(all.included).toHaveLength(1)
    const first = new URL(`https://x${get.mock.calls[0][0]}`)
    expect(first.searchParams.get('per_page')).toBe('100')
    expect(first.searchParams.get('include')).toBe('emails')
    expect(first.searchParams.get('where[status]')).toBe('active')
  })

  it('works with no options', async () => {
    const get = vi.fn().mockResolvedValueOnce({ data: [] })
    const all = await fetchAllPeople({ get } as unknown as PCOClient)
    expect(all.data).toEqual([])
    expect(get).toHaveBeenCalledWith('/people/v2/people?per_page=100')
  })
})
