import { g as PCOClient, n as PCOPerson, h as JsonApiCollectionResponse, o as PCOEmail, p as PCOAddress, q as PCOHousehold, r as PCOPhoneNumber } from '../index-C4dvk4ki.cjs';

/**
 * Fetch the authenticated user's profile.
 * GET /people/v2/me
 */
declare function fetchCurrentUser(client: PCOClient): Promise<PCOPerson>;
/**
 * Fetch the authenticated user's email addresses.
 * GET /people/v2/me/emails
 */
declare function fetchCurrentUserEmails(client: PCOClient): Promise<PCOEmail[]>;
/**
 * Get the primary email address for the authenticated user.
 * Returns null if no emails found.
 */
declare function fetchCurrentUserPrimaryEmail(client: PCOClient): Promise<string | null>;
/**
 * Fetch ONE page of people (25 by default). Use `fetchAllPeople` for the whole list.
 * GET /people/v2/people
 * Options: where filters, per_page, offset, include
 */
declare function fetchPeople(client: PCOClient, options?: {
    where?: Record<string, string>;
    perPage?: number;
    offset?: number;
    include?: string[];
}): Promise<JsonApiCollectionResponse>;
/**
 * Fetch every person matching the filters, following every page.
 * GET /people/v2/people
 */
declare function fetchAllPeople(client: PCOClient, options?: {
    where?: Record<string, string>;
    include?: string[];
    maxPages?: number;
}): Promise<{
    data: PCOPerson[];
    included: JsonApiCollectionResponse['included'];
}>;
/**
 * Fetch a single person by ID.
 * GET /people/v2/people/:id
 */
declare function fetchPerson(client: PCOClient, personId: string): Promise<PCOPerson>;
/**
 * Fetch emails for a specific person.
 * GET /people/v2/people/:id/emails
 */
declare function fetchPersonEmails(client: PCOClient, personId: string): Promise<PCOEmail[]>;
/**
 * Fetch phone numbers for a specific person.
 * GET /people/v2/people/:id/phone_numbers
 */
declare function fetchPersonPhoneNumbers(client: PCOClient, personId: string): Promise<PCOPhoneNumber[]>;
/**
 * Fetch addresses for a specific person.
 * GET /people/v2/people/:id/addresses
 */
declare function fetchPersonAddresses(client: PCOClient, personId: string): Promise<PCOAddress[]>;
/**
 * Fetch households for a specific person.
 * GET /people/v2/people/:id/households
 */
declare function fetchPersonHouseholds(client: PCOClient, personId: string): Promise<PCOHousehold[]>;

export { PCOAddress, PCOEmail, PCOHousehold, PCOPerson, PCOPhoneNumber, fetchAllPeople, fetchCurrentUser, fetchCurrentUserEmails, fetchCurrentUserPrimaryEmail, fetchPeople, fetchPerson, fetchPersonAddresses, fetchPersonEmails, fetchPersonHouseholds, fetchPersonPhoneNumbers };
