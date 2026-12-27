"use strict";
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: true });
};
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  }
  return to;
};
var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);

// src/services/index.ts
var services_exports = {};
__export(services_exports, {
  computeHalftimeGaps: () => computeHalftimeGaps,
  fetchCoffeeTeamMemberIds: () => fetchCoffeeTeamMemberIds,
  fetchPlanTeamMembers: () => fetchPlanTeamMembers,
  fetchPlanTimes: () => fetchPlanTimes,
  fetchServiceTypes: () => fetchServiceTypes,
  fetchTeamPositionAssignments: () => fetchTeamPositionAssignments,
  fetchUpcomingPlans: () => fetchUpcomingPlans,
  parsePCDate: () => parsePCDate
});
module.exports = __toCommonJS(services_exports);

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

// src/services/api.ts
function assertNumericId(id, label) {
  if (!/^\d+$/.test(id)) {
    throw new Error(`Invalid ${label}: expected a numeric ID, got "${id}"`);
  }
}
async function fetchServiceTypes(client) {
  const data = await client.get("/services/v2/service_types");
  return data.data ?? [];
}
async function fetchUpcomingPlans(client, serviceTypeId, count = 4) {
  assertNumericId(serviceTypeId, "serviceTypeId");
  const data = await client.get(
    `/services/v2/service_types/${serviceTypeId}/plans?filter=future&per_page=${count}&fields[Plan]=title,dates,sort_date`
  );
  return data.data ?? [];
}
async function fetchPlanTimes(client, serviceTypeId, planId) {
  assertNumericId(serviceTypeId, "serviceTypeId");
  assertNumericId(planId, "planId");
  const data = await client.get(
    `/services/v2/service_types/${serviceTypeId}/plans/${planId}/plan_times?fields[PlanTime]=starts_at,ends_at,time_type`
  );
  const times = (data.data ?? []).filter(
    (t) => t.attributes.time_type === "service"
  );
  times.sort(
    (a, b) => new Date(a.attributes.starts_at).getTime() - new Date(b.attributes.starts_at).getTime()
  );
  return times;
}
async function fetchPlanTeamMembers(client, serviceTypeId, planId) {
  assertNumericId(serviceTypeId, "serviceTypeId");
  assertNumericId(planId, "planId");
  const url = `/services/v2/service_types/${serviceTypeId}/plans/${planId}/team_members?per_page=100&fields[PlanPerson]=name,status,team_position_name,person`;
  const { data } = await fetchAllPages(client, url);
  return data.filter(
    (m) => m.attributes.status === "C" || m.attributes.status === "U"
  );
}
async function fetchTeamPositionAssignments(client, teamId) {
  assertNumericId(teamId, "teamId");
  const personPositions = /* @__PURE__ */ new Map();
  const all = await fetchAllPages(
    client,
    `/services/v2/teams/${teamId}/person_team_position_assignments?per_page=100&include=team_position&fields[PersonTeamPositionAssignment]=person,team_position&fields[TeamPosition]=name`
  );
  const positionNames = /* @__PURE__ */ new Map();
  for (const item of all.included) {
    positionNames.set(item.id, item.attributes.name);
  }
  for (const assignment of all.data) {
    const positionId = assignment.relationships?.team_position?.data;
    const posId = positionId && !Array.isArray(positionId) ? positionId.id : void 0;
    const positionName = posId ? positionNames.get(posId) : void 0;
    const personData = assignment.relationships?.person?.data;
    const personId = personData && !Array.isArray(personData) ? personData.id : void 0;
    if (personId && positionName) {
      personPositions.set(personId, positionName);
    }
  }
  return personPositions;
}
async function fetchCoffeeTeamMemberIds(client, teamId) {
  const positions = await fetchTeamPositionAssignments(client, teamId);
  const coffeeIds = /* @__PURE__ */ new Set();
  for (const [personId, positionName] of positions) {
    if (positionName.toLowerCase().includes("coffee")) {
      coffeeIds.add(personId);
    }
  }
  return coffeeIds;
}
function computeHalftimeGaps(planTimes) {
  const gaps = [];
  for (let i = 0; i < planTimes.length - 1; i++) {
    const prevEnd = planTimes[i].attributes.ends_at;
    const nextStart = planTimes[i + 1].attributes.starts_at;
    const nextStartDate = new Date(nextStart);
    const halftimeStart = prevEnd ? new Date(prevEnd) : new Date(nextStartDate.getTime() - 30 * 60 * 1e3);
    gaps.push({ sortOrder: i + 1, halftimeStart, halftimeEnd: nextStartDate });
  }
  return gaps;
}
function parsePCDate(rawDates) {
  if (!rawDates) return null;
  const firstPart = rawDates.split(" - ")[0].trim();
  const d = new Date(firstPart);
  if (isNaN(d.getTime())) return null;
  const utc = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
  return utc.toISOString().split("T")[0];
}
// Annotate the CommonJS export names for ESM import in node:
0 && (module.exports = {
  computeHalftimeGaps,
  fetchCoffeeTeamMemberIds,
  fetchPlanTeamMembers,
  fetchPlanTimes,
  fetchServiceTypes,
  fetchTeamPositionAssignments,
  fetchUpcomingPlans,
  parsePCDate
});
//# sourceMappingURL=index.cjs.map