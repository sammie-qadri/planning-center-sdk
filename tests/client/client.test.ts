import { describe, it, expect, beforeAll, afterAll, afterEach, vi } from 'vitest'
import { setupServer } from 'msw/node'
import { http, HttpResponse } from 'msw'
import { createPCOClient } from '../../src/client/client'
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
