import { PCO_API_BASE, PCOClientConfig, PCOClient, PCOError, PCOApiError } from '../types'

const DEFAULT_TIMEOUT_MS = 15_000
const DEFAULT_MAX_RETRY_DELAY_MS = 30_000

/**
 * Turns a path, or a full URL Planning Center returned (e.g. `links.next`),
 * into the URL to request. Anything that is not on the Planning Center API
 * host is refused, so credentials are never sent elsewhere.
 */
export function resolvePCOUrl(pathOrUrl: string): string {
  if (pathOrUrl.startsWith('/') && !pathOrUrl.startsWith('//')) {
    return `${PCO_API_BASE}${pathOrUrl}`
  }
  let url: URL
  try {
    url = new URL(pathOrUrl)
  } catch {
    throw new Error('Invalid Planning Center path: expected a path starting with "/"')
  }
  if (url.origin !== PCO_API_BASE) {
    throw new Error('Refusing to call a URL outside the Planning Center API')
  }
  return url.toString()
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

export function createPCOClient(config: PCOClientConfig): PCOClient {
  const maxRetries = config.maxRetries ?? 5
  const timeoutMs = config.timeoutMs ?? DEFAULT_TIMEOUT_MS
  const maxRetryDelayMs = config.maxRetryDelayMs ?? DEFAULT_MAX_RETRY_DELAY_MS

  async function getAuthHeader(): Promise<string> {
    if (config.auth.type === 'basic') {
      const credentials = btoa(`${config.auth.appId}:${config.auth.appSecret}`)
      return `Basic ${credentials}`
    }
    const token =
      typeof config.auth.accessToken === 'function'
        ? await config.auth.accessToken()
        : config.auth.accessToken
    return `Bearer ${token}`
  }

  /** Wait before retry number `retries + 1`: Retry-After if usable, else backoff with jitter. */
  function retryDelayMs(retries: number, retryAfter: string | null): number {
    const seconds = retryAfter !== null ? Number.parseFloat(retryAfter) : Number.NaN
    const wanted =
      Number.isFinite(seconds) && seconds >= 0
        ? seconds * 1000
        : Math.pow(2, retries) * 1000 * (0.5 + Math.random() / 2)
    return Math.min(wanted, maxRetryDelayMs)
  }

  async function request<T>(method: string, path: string, body?: unknown, retries = 0): Promise<T> {
    const url = resolvePCOUrl(path)
    // Only reads are repeated after a failure that may have reached the server.
    const safeToRepeat = method === 'GET'

    const fetchOptions: RequestInit = {
      method,
      headers: {
        'Authorization': await getAuthHeader(),
        'User-Agent': config.userAgent,
        'Content-Type': 'application/json',
      },
      signal: AbortSignal.timeout(timeoutMs),
    }

    if (body !== undefined) {
      fetchOptions.body = JSON.stringify(body)
    }

    let response: Response
    try {
      response = await globalThis.fetch(url, fetchOptions)
    } catch (err) {
      if (safeToRepeat && retries < maxRetries) {
        await sleep(retryDelayMs(retries, null))
        return request<T>(method, path, body, retries + 1)
      }
      const timedOut = err instanceof Error && (err.name === 'TimeoutError' || err.name === 'AbortError')
      throw new PCOError(
        timedOut ? `PCO API request timed out after ${timeoutMs} ms` : 'PCO API request failed: network error',
        0,
      )
    }

    const retryable =
      response.status === 429 || (safeToRepeat && response.status >= 500 && response.status <= 599)
    if (retryable && retries < maxRetries) {
      await sleep(retryDelayMs(retries, response.headers.get('Retry-After')))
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
