/** Validates that an ID is a safe numeric string before URL interpolation. */
function assertNumericId(id: string, label: string): void {
  if (!/^\d+$/.test(id)) {
    throw new Error(`Invalid ${label}: expected a numeric ID, got "${id}"`)
  }
}

import { fetchAllPages } from '../client/paginate'
import type {
  PCOClient,
  PCOPlan,
  PCOPlanTime,
  PCOTeamMember,
  PCOTeamPosition,
  PCOAssignment,
  HalftimeGap,
  PCOServiceType,
  JsonApiCollectionResponse,
} from '../types'

/**
 * Fetch service types.
 * GET /services/v2/service_types
 */
export async function fetchServiceTypes(client: PCOClient): Promise<PCOServiceType[]> {
  const data = await client.get<JsonApiCollectionResponse>('/services/v2/service_types')
  return (data.data ?? []) as PCOServiceType[]
}

/**
 * Fetch upcoming plans from Planning Center Services API.
 * Returns up to `count` future plans, sorted by date ascending.
 * GET /services/v2/service_types/:serviceTypeId/plans?filter=future&per_page=count
 */
export async function fetchUpcomingPlans(
  client: PCOClient,
  serviceTypeId: string,
  count = 4
): Promise<PCOPlan[]> {
  assertNumericId(serviceTypeId, 'serviceTypeId')
  const data = await client.get<JsonApiCollectionResponse>(
    `/services/v2/service_types/${serviceTypeId}/plans?filter=future&per_page=${count}&fields[Plan]=title,dates,sort_date`
  )
  return (data.data ?? []) as PCOPlan[]
}

/**
 * Fetch plan_times (service time blocks) for a given plan.
 * Filters to only 'service' type, sorted ascending by starts_at.
 */
export async function fetchPlanTimes(
  client: PCOClient,
  serviceTypeId: string,
  planId: string
): Promise<PCOPlanTime[]> {
  assertNumericId(serviceTypeId, 'serviceTypeId')
  assertNumericId(planId, 'planId')
  const data = await client.get<JsonApiCollectionResponse>(
    `/services/v2/service_types/${serviceTypeId}/plans/${planId}/plan_times?fields[PlanTime]=starts_at,ends_at,time_type`
  )
  const times = ((data.data ?? []) as PCOPlanTime[]).filter(
    t => t.attributes.time_type === 'service'
  )
  times.sort(
    (a, b) => new Date(a.attributes.starts_at).getTime() - new Date(b.attributes.starts_at).getTime()
  )
  return times
}

/**
 * Fetch all team members assigned to a plan.
 * Filters to confirmed (C) and unconfirmed (U) statuses. Follows every page.
 */
export async function fetchPlanTeamMembers(
  client: PCOClient,
  serviceTypeId: string,
  planId: string
): Promise<PCOTeamMember[]> {
  assertNumericId(serviceTypeId, 'serviceTypeId')
  assertNumericId(planId, 'planId')
  const url = `/services/v2/service_types/${serviceTypeId}/plans/${planId}/team_members?per_page=100&fields[PlanPerson]=name,status,team_position_name,person`
  const { data } = await fetchAllPages(client, url)
  return (data as PCOTeamMember[]).filter(
    m => m.attributes.status === 'C' || m.attributes.status === 'U'
  )
}

/**
 * Fetch team position assignments.
 * Returns Map of PC person ID → position name.
 */
export async function fetchTeamPositionAssignments(
  client: PCOClient,
  teamId: string
): Promise<Map<string, string>> {
  assertNumericId(teamId, 'teamId')
  const personPositions = new Map<string, string>()
  const all = await fetchAllPages(
    client,
    `/services/v2/teams/${teamId}/person_team_position_assignments?per_page=100&include=team_position&fields[PersonTeamPositionAssignment]=person,team_position&fields[TeamPosition]=name`
  )

  const positionNames = new Map<string, string>()
  for (const item of all.included as PCOTeamPosition[]) {
    positionNames.set(item.id, item.attributes.name)
  }

  for (const assignment of all.data as PCOAssignment[]) {
    const positionId = assignment.relationships?.team_position?.data
    const posId = positionId && !Array.isArray(positionId) ? positionId.id : undefined
    const positionName = posId ? positionNames.get(posId) : undefined
    const personData = assignment.relationships?.person?.data
    const personId = personData && !Array.isArray(personData) ? personData.id : undefined
    if (personId && positionName) {
      personPositions.set(personId, positionName)
    }
  }

  return personPositions
}

/**
 * Fetch team member IDs that have a position containing "coffee" (case-insensitive).
 */
export async function fetchCoffeeTeamMemberIds(
  client: PCOClient,
  teamId: string
): Promise<Set<string>> {
  const positions = await fetchTeamPositionAssignments(client, teamId)
  const coffeeIds = new Set<string>()
  for (const [personId, positionName] of positions) {
    if (positionName.toLowerCase().includes('coffee')) {
      coffeeIds.add(personId)
    }
  }
  return coffeeIds
}

/**
 * Compute halftime gaps between consecutive plan_time blocks.
 * A gap = end of one block → start of the next block.
 * If prev block has no end time, falls back to nextStart - 30 minutes.
 */
export function computeHalftimeGaps(planTimes: PCOPlanTime[]): HalftimeGap[] {
  const gaps: HalftimeGap[] = []
  for (let i = 0; i < planTimes.length - 1; i++) {
    const prevEnd = planTimes[i].attributes.ends_at
    const nextStart = planTimes[i + 1].attributes.starts_at
    const nextStartDate = new Date(nextStart)
    const halftimeStart = prevEnd
      ? new Date(prevEnd)
      : new Date(nextStartDate.getTime() - 30 * 60 * 1000)
    gaps.push({ sortOrder: i + 1, halftimeStart, halftimeEnd: nextStartDate })
  }
  return gaps
}

/**
 * Parse a PC plan dates string (e.g. "Mar 22, 2026") into YYYY-MM-DD.
 * Handles date ranges by taking the first date.
 *
 * The date is rebuilt from its calendar parts in UTC, so the result is the
 * same day on a server in any timezone.
 */
export function parsePCDate(rawDates: string | undefined): string | null {
  if (!rawDates) return null
  const firstPart = rawDates.split(' - ')[0].trim()
  const d = new Date(firstPart)
  if (isNaN(d.getTime())) return null
  const utc = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()))
  return utc.toISOString().split('T')[0]
}
