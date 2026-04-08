import { PCO_API_BASE, PCOClientConfig, PCOClient, PCOError, PCOApiError } from '../types'

export function createPCOClient(config: PCOClientConfig): PCOClient {
  const maxRetries = config.maxRetries ?? 5

  function getAuthHeader(): string {
    if (config.auth.type === 'basic') {
      const credentials = btoa(`${config.auth.appId}:${config.auth.appSecret}`)
      return `Basic ${credentials}`
    }
    return `Bearer ${config.auth.accessToken}`
  }

  async function request<T>(method: string, path: string, body?: unknown, retries = 0): Promise<T> {
    const url = `${PCO_API_BASE}${path}`

    const headers: Record<string, string> = {
      'Authorization': getAuthHeader(),
      'User-Agent': config.userAgent,
      'Content-Type': 'application/json',
    }

    const fetchOptions: RequestInit = {
      method,
      headers,
    }

    if (body !== undefined) {
      fetchOptions.body = JSON.stringify(body)
    }

    const response = await globalThis.fetch(url, fetchOptions)

    if (response.status === 429 && retries < maxRetries) {
      const retryAfter = response.headers.get('Retry-After')
      const waitSeconds = retryAfter ? parseFloat(retryAfter) : Math.pow(2, retries)
      await new Promise((resolve) => setTimeout(resolve, waitSeconds * 1000))
      return request<T>(method, path, body, retries + 1)
    }

    if (!response.ok) {
      let errorBody: PCOApiError = { errors: [] }
      try {
        errorBody = await response.json() as PCOApiError
      } catch {
        // ignore parse errors
      }
      throw new PCOError(
        `PCO API error: ${response.status} ${response.statusText}`,
        response.status,
        errorBody.errors,
      )
    }

    // 204 No Content — return void
    if (response.status === 204 || response.headers.get('Content-Length') === '0') {
      return undefined as T
    }

    return response.json() as Promise<T>
  }

  return {
    get: <T>(path: string) => request<T>('GET', path),
    post: <T>(path: string, body?: unknown) => request<T>('POST', path, body),
    patch: <T>(path: string, body?: unknown) => request<T>('PATCH', path, body),
    delete: (path: string) => request<void>('DELETE', path),
  }
}
