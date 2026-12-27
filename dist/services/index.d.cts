import { s as PCOPlanTime, H as HalftimeGap, g as PCOClient, t as PCOTeamMember, u as PCOServiceType, v as PCOPlan } from '../index-C4dvk4ki.cjs';

/**
 * Fetch service types.
 * GET /services/v2/service_types
 */
declare function fetchServiceTypes(client: PCOClient): Promise<PCOServiceType[]>;
/**
 * Fetch upcoming plans from Planning Center Services API.
 * Returns up to `count` future plans, sorted by date ascending.
 * GET /services/v2/service_types/:serviceTypeId/plans?filter=future&per_page=count
 */
declare function fetchUpcomingPlans(client: PCOClient, serviceTypeId: string, count?: number): Promise<PCOPlan[]>;
/**
 * Fetch plan_times (service time blocks) for a given plan.
 * Filters to only 'service' type, sorted ascending by starts_at.
 */
declare function fetchPlanTimes(client: PCOClient, serviceTypeId: string, planId: string): Promise<PCOPlanTime[]>;
/**
 * Fetch all team members assigned to a plan.
 * Filters to confirmed (C) and unconfirmed (U) statuses. Follows every page.
 */
declare function fetchPlanTeamMembers(client: PCOClient, serviceTypeId: string, planId: string): Promise<PCOTeamMember[]>;
/**
 * Fetch team position assignments.
 * Returns Map of PC person ID → position name.
 */
declare function fetchTeamPositionAssignments(client: PCOClient, teamId: string): Promise<Map<string, string>>;
/**
 * Fetch team member IDs that have a position containing "coffee" (case-insensitive).
 */
declare function fetchCoffeeTeamMemberIds(client: PCOClient, teamId: string): Promise<Set<string>>;
/**
 * Compute halftime gaps between consecutive plan_time blocks.
 * A gap = end of one block → start of the next block.
 * If prev block has no end time, falls back to nextStart - 30 minutes.
 */
declare function computeHalftimeGaps(planTimes: PCOPlanTime[]): HalftimeGap[];
/**
 * Parse a PC plan dates string (e.g. "Mar 22, 2026") into YYYY-MM-DD.
 * Handles date ranges by taking the first date.
 *
 * The date is rebuilt from its calendar parts in UTC, so the result is the
 * same day on a server in any timezone.
 */
declare function parsePCDate(rawDates: string | undefined): string | null;

export { computeHalftimeGaps, fetchCoffeeTeamMemberIds, fetchPlanTeamMembers, fetchPlanTimes, fetchServiceTypes, fetchTeamPositionAssignments, fetchUpcomingPlans, parsePCDate };
