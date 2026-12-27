// src/client/paginate.ts
async function fetchAllPages(client, path, options = {}) {
  const maxPages = options.maxPages ?? 50;
  const data = [];
  const included = [];
  let next = path;
  for (let page = 0; next; page++) {
    if (page >= maxPages) {
      throw new Error(`Planning Center list exceeded ${maxPages} pages`);
    }
    const response = await client.get(next);
    data.push(...response?.data ?? []);
    included.push(...response?.included ?? []);
    next = response?.links?.next ?? null;
  }
  return { data, included };
}

// src/people/api.ts
function assertNumericId(id, label) {
  if (!/^\d+$/.test(id)) {
    throw new Error(`Invalid ${label}: expected a numeric ID, got "${id}"`);
  }
}
async function fetchCurrentUser(client) {
  const response = await client.get("/people/v2/me");
  return response.data;
}
async function fetchCurrentUserEmails(client) {
  const response = await client.get("/people/v2/me/emails");
  return response.data ?? [];
}
async function fetchCurrentUserPrimaryEmail(client) {
  const emails = await fetchCurrentUserEmails(client);
  const primary = emails.find((e) => e.attributes.primary);
  return primary?.attributes.address ?? emails[0]?.attributes.address ?? null;
}
async function fetchPeople(client, options) {
  const params = new URLSearchParams();
  if (options?.perPage) params.set("per_page", String(options.perPage));
  if (options?.offset) params.set("offset", String(options.offset));
  if (options?.include?.length) params.set("include", options.include.join(","));
  if (options?.where) {
    for (const [key, value] of Object.entries(options.where)) {
      params.set(`where[${key}]`, value);
    }
  }
  const query = params.toString();
  return client.get(`/people/v2/people${query ? `?${query}` : ""}`);
}
async function fetchAllPeople(client, options) {
  const params = new URLSearchParams({ per_page: "100" });
  if (options?.include?.length) params.set("include", options.include.join(","));
  for (const [key, value] of Object.entries(options?.where ?? {})) {
    params.set(`where[${key}]`, value);
  }
  const all = await fetchAllPages(client, `/people/v2/people?${params.toString()}`, {
    maxPages: options?.maxPages
  });
  return { data: all.data, included: all.included };
}
async function fetchPerson(client, personId) {
  assertNumericId(personId, "personId");
  const response = await client.get(`/people/v2/people/${personId}`);
  return response.data;
}
async function fetchPersonEmails(client, personId) {
  assertNumericId(personId, "personId");
  const response = await client.get(`/people/v2/people/${personId}/emails`);
  return response.data ?? [];
}
async function fetchPersonPhoneNumbers(client, personId) {
  assertNumericId(personId, "personId");
  const response = await client.get(`/people/v2/people/${personId}/phone_numbers`);
  return response.data ?? [];
}
async function fetchPersonAddresses(client, personId) {
  assertNumericId(personId, "personId");
  const response = await client.get(`/people/v2/people/${personId}/addresses`);
  return response.data ?? [];
}
async function fetchPersonHouseholds(client, personId) {
  assertNumericId(personId, "personId");
  const response = await client.get(`/people/v2/people/${personId}/households`);
  return response.data ?? [];
}
export {
  fetchAllPeople,
  fetchCurrentUser,
  fetchCurrentUserEmails,
  fetchCurrentUserPrimaryEmail,
  fetchPeople,
  fetchPerson,
  fetchPersonAddresses,
  fetchPersonEmails,
  fetchPersonHouseholds,
  fetchPersonPhoneNumbers
};
//# sourceMappingURL=index.js.map