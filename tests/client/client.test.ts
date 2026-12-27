import { describe, it, expect, beforeAll, afterAll, afterEach, vi } from 'vitest'
import { setupServer } from 'msw/node'
import { http, HttpResponse } from 'msw'
import { createPCOClient, resolvePCOUrl } from '../../src/client/client'
import { fetchAllPages } from '../../src/client/paginate'
import { PCOError } from '../../src/types'

const server = setupServer()

beforeAll(() => server.listen({ onUnhandledRequest: 'error' }))
afterEach(() => server.resetHandlers())
afterAll(() => server.close())

const BASE = 'https://api.planningcenteronline.com'

describe('createPCOClient - bearer auth', () => {
  it('makes a GET request with Bearer auth header', async () => {
    let capturedAuth: string | null = null

    server.use(
      http.get(`${BASE}/people/v2/people`, ({ request }) => {
        capturedAuth = request.headers.get('Authorization')
        return HttpResponse.json({ data: [] })
      }),
    )

    const client = createPCOClient({
      auth: { type: 'bearer', accessToken: 'test-access-token' },
      userAgent: 'TestApp/1.0',
    })

    await client.get('/people/v2/people')

    expect(capturedAuth).toBe('Bearer test-access-token')
  })
})

describe('createPCOClient - basic auth (PAT)', () => {
  it('makes a GET request with Basic auth header', async () => {
    let capturedAuth: string | null = null

    server.use(
      http.get(`${BASE}/people/v2/people`, ({ request }) => {
        capturedAuth = request.headers.get('Authorization')
        return HttpResponse.json({ data: [] })
      }),
    )

    const client = createPCOClient({
      auth: { type: 'basic', appId: 'my-app-id', appSecret: 'my-app-secret' },
      userAgent: 'TestApp/1.0',
    })

    await client.get('/people/v2/people')

    const expected = `Basic ${btoa('my-app-id:my-app-secret')}`
    expect(capturedAuth).toBe(expected)
  })
})

describe('createPCOClient - required headers', () => {
  it('includes User-Agent header on all requests', async () => {
    let capturedUserAgent: string | null = null

    server.use(
      http.get(`${BASE}/people/v2/people`, ({ request }) => {
        capturedUserAgent = request.headers.get('User-Agent')
        return HttpResponse.json({ data: [] })
      }),
    )

    const client = createPCOClient({
      auth: { type: 'bearer', accessToken: 'tok' },
      userAgent: 'MyApp/2.0',
    })

    await client.get('/people/v2/people')

    expect(capturedUserAgent).toBe('MyApp/2.0')
  })

  it('includes Content-Type: application/json on all requests', async () => {
    let capturedContentType: string | null = null

    server.use(
      http.post(`${BASE}/people/v2/people`, ({ request }) => {
        capturedContentType = request.headers.get('Content-Type')
        return HttpResponse.json({ data: { id: '1', type: 'Person', attributes: {} } }, { status: 201 })
      }),
    )

    const client = createPCOClient({
      auth: { type: 'bearer', accessToken: 'tok' },
      userAgent: 'MyApp/2.0',
    })

    await client.post('/people/v2/people', { data: {} })

    expect(capturedContentType).toContain('application/json')
  })
})

describe('createPCOClient - error handling', () => {
  it.each([
    [400, 'Bad Request'],
    [401, 'Unauthorized'],
    [403, 'Forbidden'],
    [404, 'Not Found'],
    [422, 'Unprocessable Entity'],
    [500, 'Internal Server Error'],
  ])('throws PCOError on %i response', async (status, detail) => {
    server.use(
      http.get(`${BASE}/people/v2/people`, () => {
        return HttpResponse.json(
          { errors: [{ code: String(status), detail }] },
          { status },
        )
      }),
    )

    const client = createPCOClient({
      auth: { type: 'bearer', accessToken: 'tok' },
      userAgent: 'TestApp/1.0',
      maxRetries: 0,
    })

    await expect(client.get('/people/v2/people')).rejects.toThrow(PCOError)
    await expect(client.get('/people/v2/people')).rejects.toMatchObject({
      statusCode: status,
    })
  })
})

describe('createPCOClient - rate limiting', () => {
  it('auto-retries on 429 with Retry-After header and eventually succeeds', async () => {
    let callCount = 0

    server.use(
      http.get(`${BASE}/people/v2/people`, () => {
        callCount++
        if (callCount < 3) {
          return HttpResponse.json(
            { errors: [{ code: '429', detail: 'Rate limit exceeded' }] },
            {
              status: 429,
              headers: { 'Retry-After': '0' },
            },
          )
        }
        return HttpResponse.json({ data: [] })
      }),
    )

    const client = createPCOClient({
      auth: { type: 'bearer', accessToken: 'tok' },
      userAgent: 'TestApp/1.0',
      maxRetries: 5,
    })

    const result = await client.get('/people/v2/people')

    expect(callCount).toBe(3)
    expect(result).toEqual({ data: [] })
  })

  it('throws PCOError after maxRetries on persistent 429', async () => {
    server.use(
      http.get(`${BASE}/people/v2/people`, () => {
        return HttpResponse.json(
          { errors: [{ code: '429', detail: 'Rate limit exceeded' }] },
          {
            status: 429,
            headers: { 'Retry-After': '0' },
          },
        )
      }),
    )

    const client = createPCOClient({
      auth: { type: 'bearer', accessToken: 'tok' },
      userAgent: 'TestApp/1.0',
      maxRetries: 2,
    })

    await expect(client.get('/people/v2/people')).rejects.toThrow(PCOError)
    await expect(client.get('/people/v2/people')).rejects.toMatchObject({
      statusCode: 429,
    })
  })
})

describe('createPCOClient - HTTP methods', () => {
  it('POST sends JSON body correctly', async () => {
    let capturedBody: unknown = null

    server.use(
      http.post(`${BASE}/people/v2/people`, async ({ request }) => {
        capturedBody = await request.json()
        return HttpResponse.json(
          { data: { id: '1', type: 'Person', attributes: { name: 'Test' } } },
          { status: 201 },
        )
      }),
    )

    const client = createPCOClient({
      auth: { type: 'bearer', accessToken: 'tok' },
      userAgent: 'TestApp/1.0',
    })

    await client.post('/people/v2/people', { data: { type: 'Person', attributes: { name: 'Test' } } })

    expect(capturedBody).toEqual({ data: { type: 'Person', attributes: { name: 'Test' } } })
  })

  it('PATCH sends JSON body correctly', async () => {
    let capturedBody: unknown = null

    server.use(
      http.patch(`${BASE}/people/v2/people/1`, async ({ request }) => {
        capturedBody = await request.json()
        return HttpResponse.json({ data: { id: '1', type: 'Person', attributes: { name: 'Updated' } } })
      }),
    )

    const client = createPCOClient({
      auth: { type: 'bearer', accessToken: 'tok' },
      userAgent: 'TestApp/1.0',
    })

    await client.patch('/people/v2/people/1', { data: { id: '1', type: 'Person', attributes: { name: 'Updated' } } })

    expect(capturedBody).toEqual({ data: { id: '1', type: 'Person', attributes: { name: 'Updated' } } })
  })

  it('DELETE returns void on success (204 No Content)', async () => {
    server.use(
      http.delete(`${BASE}/people/v2/people/1`, () => {
        return new HttpResponse(null, { status: 204 })
      }),
    )

    const client = createPCOClient({
      auth: { type: 'bearer', accessToken: 'tok' },
      userAgent: 'TestApp/1.0',
    })

    const result = await client.delete('/people/v2/people/1')

    expect(result).toBeUndefined()
  })

  it('parses JSON response body correctly', async () => {
    const mockData = {
      data: [
        { id: '1', type: 'Person', attributes: { name: 'Alice', first_name: 'Alice', last_name: 'Smith' } },
      ],
      meta: { total_count: 1 },
    }

    server.use(
      http.get(`${BASE}/people/v2/people`, () => {
        return HttpResponse.json(mockData)
      }),
    )

    const client = createPCOClient({
      auth: { type: 'bearer', accessToken: 'tok' },
      userAgent: 'TestApp/1.0',
    })

    const result = await client.get('/people/v2/people')

    expect(result).toEqual(mockData)
  })
})

describe('createPCOClient - resilience', () => {
  const make = (extra = {}) =>
    createPCOClient({
      auth: { type: 'bearer', accessToken: 'tok' },
      userAgent: 'TestApp/1.0',
      maxRetryDelayMs: 5,
      ...extra,
    })

  it('retries a GET after a 5xx and succeeds', async () => {
    let calls = 0
    server.use(
      http.get(`${BASE}/people/v2/people`, () => {
        calls++
        return calls < 3
          ? HttpResponse.json({ errors: [] }, { status: 503 })
          : HttpResponse.json({ data: [{ id: '1' }] })
      }),
    )
    const result = await make().get<{ data: unknown[] }>('/people/v2/people')
    expect(result.data).toHaveLength(1)
    expect(calls).toBe(3)
  })

  it('does not repeat a POST after a 5xx', async () => {
    let calls = 0
    server.use(
      http.post(`${BASE}/people/v2/people`, () => {
        calls++
        return HttpResponse.json({ errors: [] }, { status: 500 })
      }),
    )
    await expect(make().post('/people/v2/people', {})).rejects.toMatchObject({ statusCode: 500 })
    expect(calls).toBe(1)
  })

  it('retries a GET after a network error, then reports it without detail', async () => {
    let calls = 0
    server.use(
      http.get(`${BASE}/people/v2/people`, () => {
        calls++
        return HttpResponse.error()
      }),
    )
    const err = await make({ maxRetries: 2 }).get('/people/v2/people').catch((e) => e)
    expect(err).toBeInstanceOf(PCOError)
    expect(err.statusCode).toBe(0)
    expect(err.message).toBe('PCO API request failed: network error')
    expect(calls).toBe(3)
  })

  it('caps a huge Retry-After at maxRetryDelayMs', async () => {
    let calls = 0
    server.use(
      http.get(`${BASE}/people/v2/people`, () => {
        calls++
        return calls === 1
          ? HttpResponse.json({ errors: [] }, { status: 429, headers: { 'Retry-After': '3600' } })
          : HttpResponse.json({ data: [] })
      }),
    )
    const started = Date.now()
    await make().get('/people/v2/people')
    expect(Date.now() - started).toBeLessThan(2000)
    expect(calls).toBe(2)
  })

  it('ignores an unusable Retry-After and still backs off within the cap', async () => {
    let calls = 0
    server.use(
      http.get(`${BASE}/people/v2/people`, () => {
        calls++
        return calls === 1
          ? HttpResponse.json({ errors: [] }, { status: 429, headers: { 'Retry-After': 'soon' } })
          : HttpResponse.json({ data: [] })
      }),
    )
    await make().get('/people/v2/people')
    expect(calls).toBe(2)
  })

  it('times out a request that never answers', async () => {
    server.use(
      http.get(`${BASE}/people/v2/people`, async () => {
        await new Promise((r) => setTimeout(r, 500))
        return HttpResponse.json({ data: [] })
      }),
    )
    const err = await make({ timeoutMs: 20, maxRetries: 0 }).get('/people/v2/people').catch((e) => e)
    expect(err).toBeInstanceOf(PCOError)
    expect(err.message).toMatch(/timed out after 20 ms/)
  })

  it('asks a token function for the current token on every request', async () => {
    const seen: (string | null)[] = []
    server.use(
      http.get(`${BASE}/people/v2/me`, ({ request }) => {
        seen.push(request.headers.get('Authorization'))
        return HttpResponse.json({ data: {} })
      }),
    )
    let n = 0
    const client = createPCOClient({
      auth: { type: 'bearer', accessToken: async () => `tok-${++n}` },
      userAgent: 'TestApp/1.0',
    })
    await client.get('/people/v2/me')
    await client.get('/people/v2/me')
    expect(seen).toEqual(['Bearer tok-1', 'Bearer tok-2'])
  })
})

describe('resolvePCOUrl', () => {
  it('prefixes a path with the API base', () => {
    expect(resolvePCOUrl('/people/v2/me')).toBe(`${BASE}/people/v2/me`)
  })

  it('accepts a full Planning Center API URL', () => {
    expect(resolvePCOUrl(`${BASE}/people/v2/people?offset=100`)).toBe(`${BASE}/people/v2/people?offset=100`)
  })

  it.each([
    'https://evil.example/people/v2/me',
    'https://api.planningcenteronline.com.evil.example/x',
    'http://api.planningcenteronline.com/people/v2/me',
    '//evil.example/x',
    'people/v2/me',
  ])('refuses %s', (value) => {
    expect(() => resolvePCOUrl(value)).toThrow()
  })

  it('never sends credentials to another host', async () => {
    const client = createPCOClient({ auth: { type: 'bearer', accessToken: 'tok' }, userAgent: 'T/1' })
    await expect(client.get('https://evil.example/steal')).rejects.toThrow(/outside the Planning Center API/)
  })
})

describe('fetchAllPages', () => {
  it('follows links.next across pages and merges data and included', async () => {
    const get = vi
      .fn()
      .mockResolvedValueOnce({
        data: [{ id: '1' }],
        included: [{ id: 'a' }],
        links: { next: `${BASE}/services/v2/x?offset=100` },
      })
      .mockResolvedValueOnce({ data: [{ id: '2' }], included: [{ id: 'b' }], links: {} })
    const all = await fetchAllPages({ get } as never, '/services/v2/x?per_page=100')
    expect(all.data.map((d) => d.id)).toEqual(['1', '2'])
    expect(all.included.map((d) => d.id)).toEqual(['a', 'b'])
    expect(get).toHaveBeenNthCalledWith(2, `${BASE}/services/v2/x?offset=100`)
  })

  it('handles a page with no data or links', async () => {
    const get = vi.fn().mockResolvedValueOnce({})
    expect(await fetchAllPages({ get } as never, '/x')).toEqual({ data: [], included: [] })
  })

  it('fails loudly past maxPages', async () => {
    const get = vi.fn().mockResolvedValue({ data: [{ id: '1' }], links: { next: '/x?offset=1' } })
    await expect(fetchAllPages({ get } as never, '/x', { maxPages: 3 })).rejects.toThrow(/exceeded 3 pages/)
    expect(get).toHaveBeenCalledTimes(3)
  })
})
