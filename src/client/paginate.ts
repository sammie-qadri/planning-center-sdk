import type { PCOClient, JsonApiCollectionResponse, JsonApiResource } from '../types'

export interface FetchAllPagesOptions {
  /**
   * Stop with an error after this many pages (default: 50, i.e. 5,000 rows at
   * per_page=100). A list longer than expected fails loudly instead of being
   * silently cut short or running forever.
   */
  maxPages?: number
}

export interface AllPages {
  data: JsonApiResource[]
  included: JsonApiResource[]
}

/**
 * Fetches every page of a Planning Center list by following `links.next`.
 * Works with any `PCOClient`; the client refuses a next link that points
 * away from the Planning Center API.
 */
export async function fetchAllPages(
  client: PCOClient,
  path: string,
  options: FetchAllPagesOptions = {},
): Promise<AllPages> {
  const maxPages = options.maxPages ?? 50
  const data: JsonApiResource[] = []
  const included: JsonApiResource[] = []

  let next: string | null = path
  for (let page = 0; next; page++) {
    if (page >= maxPages) {
      throw new Error(`Planning Center list exceeded ${maxPages} pages`)
    }
    const response: JsonApiCollectionResponse = await client.get<JsonApiCollectionResponse>(next)
    data.push(...(response?.data ?? []))
    included.push(...(response?.included ?? []))
    next = response?.links?.next ?? null
  }

  return { data, included }
}
