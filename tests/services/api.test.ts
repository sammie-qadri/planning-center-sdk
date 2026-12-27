import { describe, it, expect, vi } from 'vitest'
import type { PCOClient, PCOPlanTime } from '../../src/types'
import {
  fetchServiceTypes,
  fetchUpcomingPlans,
  fetchPlanTimes,
  fetchPlanTeamMembers,
  fetchTeamPositionAssignments,
  fetchCoffeeTeamMemberIds,
  computeHalftimeGaps,
  parsePCDate,
} from '../../src/services/api'

// ── Test fixtures ─────────────────────────────────────────────────────────────

const mockPCPlan = {
  id: '99001',
  type: 'Plan',
  attributes: {
    title: 'Sunday Morning Service',
    dates: 'Mar 16, 2026',
    sort_date: '2026-03-16',
  },
}

/** Two service slots → one halftime gap between them */
const mockPCPlanTimes = [
  {
    id: 'pc-time-1',
    type: 'PlanTime',
    attributes: {
      starts_at: '2026-03-16T09:00:00Z',
      ends_at: '2026-03-16T10:00:00Z',
      time_type: 'service',
    },
  },
  {
    id: 'pc-time-2',
    type: 'PlanTime',
    attributes: {
      starts_at: '2026-03-16T10:15:00Z',
      ends_at: '2026-03-16T11:15:00Z',
      time_type: 'service',
    },
  },
]

const mockPCTeamMembers = [
  {
    id: 'pc-member-1',
    type: 'TeamMember',
    attributes: { name: 'Sam Volunteer', status: 'C' },
    relationships: {
      person: { data: { id: '88001', type: 'Person' } },
    },
  },
  {
    id: 'pc-member-2',
    type: 'TeamMember',
    attributes: { name: 'Alex Barista', status: 'C' },
    relationships: {
      person: { data: { id: 'pc-barista-1', type: 'Person' } },
    },
  },
]

const mockPCTeamPositions = [
  { id: 'pos-coffee', type: 'TeamPosition', attributes: { name: 'coffee team' } },
  { id: 'pos-halftime', type: 'TeamPosition', attributes: { name: 'half-time' } },
]

const mockPCCoffeeTeamAssignments = [
  {
    id: 'pc-assign-1',
    type: 'PersonTeamPositionAssignment',
    relationships: {
      person: { data: { id: 'pc-barista-1', type: 'Person' } },
      team_position: { data: { id: 'pos-coffee', type: 'TeamPosition' } },
    },
  },
]

// ── Mock client helper ────────────────────────────────────────────────────────

function createMockClient(getImpl: (path: string) => unknown): PCOClient {
  return {
    get: vi.fn(async (path: string) => getImpl(path)),
    post: vi.fn(),
    patch: vi.fn(),
    delete: vi.fn(),
  }
}

// ── fetchServiceTypes ─────────────────────────────────────────────────────────

describe('fetchServiceTypes', () => {
  it('returns array of service types', async () => {
    const serviceTypes = [
      { id: 'st-1', type: 'ServiceType', attributes: { name: 'Sunday Morning' } },
      { id: 'st-2', type: 'ServiceType', attributes: { name: 'Sunday Evening' } },
    ]
    const client = createMockClient(() => ({ data: serviceTypes }))
    const result = await fetchServiceTypes(client)

    expect(result).toHaveLength(2)
    expect(result[0].id).toBe('st-1')
    expect(result[1].id).toBe('st-2')
  })

  it('calls the correct endpoint', async () => {
    const client = createMockClient(() => ({ data: [] }))
    await fetchServiceTypes(client)
    expect(client.get).toHaveBeenCalledWith('/services/v2/service_types')
  })

  it('returns empty array when no service types', async () => {
    const client = createMockClient(() => ({ data: [] }))
    const result = await fetchServiceTypes(client)
    expect(result).toHaveLength(0)
  })
})

// ── fetchUpcomingPlans ────────────────────────────────────────────────────────

describe('fetchUpcomingPlans', () => {
  it('fetches plans with correct count parameter', async () => {
    const client = createMockClient(() => ({ data: [mockPCPlan] }))
    const plans = await fetchUpcomingPlans(client, '12300', 4)

    expect(plans).toHaveLength(1)
    expect(plans[0].id).toBe('99001')
    expect(client.get).toHaveBeenCalledWith(
      '/services/v2/service_types/12300/plans?filter=future&per_page=4&fields[Plan]=title,dates,sort_date'
    )
  })

  it('returns empty array when no plans', async () => {
    const client = createMockClient(() => ({ data: [] }))
    const plans = await fetchUpcomingPlans(client, '12300')
    expect(plans).toHaveLength(0)
  })

  it('returns all plans from the API response', async () => {
    const multiplePlans = [
      { id: '1', type: 'Plan', attributes: { title: 'Service 1' } },
      { id: '2', type: 'Plan', attributes: { title: 'Service 2' } },
      { id: '3', type: 'Plan', attributes: { title: 'Service 3' } },
    ]
    const client = createMockClient(() => ({ data: multiplePlans }))
    const plans = await fetchUpcomingPlans(client, '12300')
    expect(plans).toHaveLength(3)
    expect(plans.map(p => p.id)).toEqual(['1', '2', '3'])
  })

  it('uses default count of 4', async () => {
    const client = createMockClient(() => ({ data: [] }))
    await fetchUpcomingPlans(client, '12300')
    expect(client.get).toHaveBeenCalledWith(
      '/services/v2/service_types/12300/plans?filter=future&per_page=4&fields[Plan]=title,dates,sort_date'
    )
  })
})

// ── fetchPlanTimes ────────────────────────────────────────────────────────────

describe('fetchPlanTimes', () => {
  it('fetches and sorts plan times by start time', async () => {
    // Return them in reverse order to test sorting
    const reversed = [...mockPCPlanTimes].reverse()
    const client = createMockClient(() => ({ data: reversed }))
    const times = await fetchPlanTimes(client, '12300', '10001')

    expect(times).toHaveLength(2)
    // Should be sorted ascending
    expect(new Date(times[0].attributes.starts_at).getTime())
      .toBeLessThan(new Date(times[1].attributes.starts_at).getTime())
  })

  it('filters out non-service time blocks', async () => {
    const mixed = [
      { id: '1', type: 'PlanTime', attributes: { starts_at: '2026-03-22T13:15:00Z', ends_at: '2026-03-22T14:00:00Z', time_type: 'service' } },
      { id: '2', type: 'PlanTime', attributes: { starts_at: '2026-03-22T11:00:00Z', ends_at: '2026-03-22T12:00:00Z', time_type: 'rehearsal' } },
      { id: '3', type: 'PlanTime', attributes: { starts_at: '2026-03-22T15:00:00Z', ends_at: '2026-03-22T16:00:00Z', time_type: 'service' } },
    ]
    const client = createMockClient(() => ({ data: mixed }))
    const times = await fetchPlanTimes(client, '12300', '10001')

    expect(times).toHaveLength(2)
    expect(times.map(t => t.id)).toEqual(['1', '3'])
  })

  it('passes sparse fields parameter in the API URL', async () => {
    const client = createMockClient(() => ({ data: [] }))
    await fetchPlanTimes(client, '12300', '10001')
    expect(client.get).toHaveBeenCalledWith(
      '/services/v2/service_types/12300/plans/10001/plan_times?fields[PlanTime]=starts_at,ends_at,time_type'
    )
  })
})

// ── fetchPlanTeamMembers ──────────────────────────────────────────────────────

describe('fetchPlanTeamMembers', () => {
  it('fetches team members for a plan', async () => {
    const client = createMockClient(() => ({ data: mockPCTeamMembers }))
    const members = await fetchPlanTeamMembers(client, '12300', '10001')

    expect(members).toHaveLength(2)
    expect(members[0].attributes.name).toBe('Sam Volunteer')
  })

  it('excludes declined members but keeps confirmed and unconfirmed', async () => {
    const mixed = [
      { id: 'm-1', type: 'TeamMember', attributes: { name: 'Confirmed Person', status: 'C' }, relationships: { person: { data: { id: 'pc-1', type: 'Person' } } } },
      { id: 'm-2', type: 'TeamMember', attributes: { name: 'Unconfirmed Person', status: 'U' }, relationships: { person: { data: { id: 'pc-2', type: 'Person' } } } },
      { id: 'm-3', type: 'TeamMember', attributes: { name: 'Declined Person', status: 'D' }, relationships: { person: { data: { id: 'pc-3', type: 'Person' } } } },
    ]
    const client = createMockClient(() => ({ data: mixed }))
    const members = await fetchPlanTeamMembers(client, '12300', '10001')

    expect(members).toHaveLength(2)
    expect(members.map(m => m.attributes.name)).toEqual(['Confirmed Person', 'Unconfirmed Person'])
    expect(members.find(m => m.attributes.status === 'D')).toBeUndefined()
  })

  it('passes per_page and sparse fields parameters in the API URL', async () => {
    const client = createMockClient(() => ({ data: [] }))
    await fetchPlanTeamMembers(client, '12300', '10001')
    expect(client.get).toHaveBeenCalledWith(
      '/services/v2/service_types/12300/plans/10001/team_members?per_page=100&fields[PlanPerson]=name,status,team_position_name,person'
    )
  })
})

describe('fetchPlanTeamMembers pagination', () => {
  it('follows every page, so a team over 100 is not cut short', async () => {
    const person = (n: number) => ({
      id: `m-${n}`, type: 'PlanPerson', attributes: { name: `P${n}`, status: 'C' },
    })
    const page1 = Array.from({ length: 100 }, (_, i) => person(i))
    const page2 = Array.from({ length: 30 }, (_, i) => person(100 + i))
    const get = vi
      .fn()
      .mockResolvedValueOnce({ data: page1, links: { next: 'https://api.planningcenteronline.com/services/v2/next?offset=100' } })
      .mockResolvedValueOnce({ data: page2, links: {} })
    const members = await fetchPlanTeamMembers({ get } as unknown as PCOClient, '12300', '10001')
    expect(members).toHaveLength(130)
    expect(get).toHaveBeenCalledTimes(2)
  })
})

describe('fetchTeamPositionAssignments pagination', () => {
  it('resolves positions included on a later page', async () => {
    const assignment = (person: string, position: string) => ({
      id: `a-${person}`, type: 'PersonTeamPositionAssignment', attributes: {},
      relationships: {
        person: { data: { id: person, type: 'Person' } },
        team_position: { data: { id: position, type: 'TeamPosition' } },
      },
    })
    const get = vi
      .fn()
      .mockResolvedValueOnce({
        data: [assignment('1', 'pos-b')],
        included: [{ id: 'pos-a', type: 'TeamPosition', attributes: { name: 'Greeter' } }],
        links: { next: '/services/v2/teams/45600/person_team_position_assignments?offset=100' },
      })
      .mockResolvedValueOnce({
        data: [assignment('2', 'pos-a')],
        included: [{ id: 'pos-b', type: 'TeamPosition', attributes: { name: 'Coffee Team' } }],
      })
    const positions = await fetchTeamPositionAssignments({ get } as unknown as PCOClient, '45600')
    expect(positions.get('1')).toBe('Coffee Team')
    expect(positions.get('2')).toBe('Greeter')
  })
})

// ── fetchTeamPositionAssignments ──────────────────────────────────────────────

describe('fetchTeamPositionAssignments', () => {
  it('returns person ID to position name mapping', async () => {
    const client = createMockClient(() => ({
      data: mockPCCoffeeTeamAssignments,
      included: mockPCTeamPositions,
    }))
    const positions = await fetchTeamPositionAssignments(client, '45600')

    expect(positions).toBeInstanceOf(Map)
    expect(positions.size).toBe(1)
    expect(positions.get('pc-barista-1')).toBe('coffee team')
  })

  it('skips assignments missing person or position data', async () => {
    const client = createMockClient(() => ({
      data: [
        {
          id: 'assign-no-pos',
          type: 'PersonTeamPositionAssignment',
          relationships: {
            person: { data: { id: 'pc-1', type: 'Person' } },
          },
        },
      ],
      included: mockPCTeamPositions,
    }))
    const positions = await fetchTeamPositionAssignments(client, '45600')
    expect(positions.size).toBe(0)
  })

  it('returns empty map when no assignments exist', async () => {
    const client = createMockClient(() => ({ data: [], included: [] }))
    const positions = await fetchTeamPositionAssignments(client, '45600')
    expect(positions.size).toBe(0)
  })

  it('passes per_page and sparse fields parameters in the API URL', async () => {
    const client = createMockClient(() => ({ data: [], included: [] }))
    await fetchTeamPositionAssignments(client, '45600')
    expect(client.get).toHaveBeenCalledWith(
      '/services/v2/teams/45600/person_team_position_assignments?per_page=100&include=team_position&fields[PersonTeamPositionAssignment]=person,team_position&fields[TeamPosition]=name'
    )
  })
})

// ── fetchCoffeeTeamMemberIds ──────────────────────────────────────────────────

describe('fetchCoffeeTeamMemberIds', () => {
  it('returns person IDs with coffee team position', async () => {
    const client = createMockClient(() => ({
      data: mockPCCoffeeTeamAssignments,
      included: mockPCTeamPositions,
    }))
    const ids = await fetchCoffeeTeamMemberIds(client, '45600')

    expect(ids.size).toBe(1)
    expect(ids.has('pc-barista-1')).toBe(true)
  })

  it('excludes half-time position members', async () => {
    const client = createMockClient(() => ({
      data: [
        ...mockPCCoffeeTeamAssignments,
        {
          id: 'assign-ht',
          type: 'PersonTeamPositionAssignment',
          relationships: {
            person: { data: { id: 'pc-halftime-person', type: 'Person' } },
            team_position: { data: { id: 'pos-halftime', type: 'TeamPosition' } },
          },
        },
      ],
      included: mockPCTeamPositions,
    }))
    const ids = await fetchCoffeeTeamMemberIds(client, '45600')

    expect(ids.has('pc-halftime-person')).toBe(false)
    expect(ids.has('pc-barista-1')).toBe(true)
  })

  it('returns empty set when no assignments match coffee', async () => {
    const client = createMockClient(() => ({
      data: [
        {
          id: 'assign-ht',
          type: 'PersonTeamPositionAssignment',
          relationships: {
            person: { data: { id: 'pc-halftime-person', type: 'Person' } },
            team_position: { data: { id: 'pos-halftime', type: 'TeamPosition' } },
          },
        },
      ],
      included: mockPCTeamPositions,
    }))
    const ids = await fetchCoffeeTeamMemberIds(client, '45600')
    expect(ids.size).toBe(0)
  })
})

// ── computeHalftimeGaps ───────────────────────────────────────────────────────

describe('computeHalftimeGaps', () => {
  it('computes gap between two consecutive plan times', () => {
    const gaps = computeHalftimeGaps(mockPCPlanTimes as PCOPlanTime[])

    expect(gaps).toHaveLength(1)
    expect(gaps[0].sortOrder).toBe(1)
    expect(gaps[0].halftimeStart.toISOString()).toBe('2026-03-16T10:00:00.000Z')
    expect(gaps[0].halftimeEnd.toISOString()).toBe('2026-03-16T10:15:00.000Z')
  })

  it('returns empty when fewer than 2 plan times', () => {
    const gaps = computeHalftimeGaps([mockPCPlanTimes[0]] as PCOPlanTime[])
    expect(gaps).toHaveLength(0)
  })

  it('returns empty array for empty input', () => {
    const gaps = computeHalftimeGaps([])
    expect(gaps).toHaveLength(0)
  })

  it('uses 30-min fallback gap when prev block has no ends_at', () => {
    const times: PCOPlanTime[] = [
      { id: '1', type: 'PlanTime', attributes: { starts_at: '2026-03-16T09:00:00Z', ends_at: null, time_type: 'service' } },
      { id: '2', type: 'PlanTime', attributes: { starts_at: '2026-03-16T10:30:00Z', ends_at: '2026-03-16T11:00:00Z', time_type: 'service' } },
    ]
    const gaps = computeHalftimeGaps(times)
    // Fallback: halftimeStart = nextStart - 30min = 10:00, halftimeEnd = nextStart = 10:30
    expect(gaps).toHaveLength(1)
    expect(gaps[0].halftimeStart.toISOString()).toBe('2026-03-16T10:00:00.000Z')
    expect(gaps[0].halftimeEnd.toISOString()).toBe('2026-03-16T10:30:00.000Z')
  })

  it('computes multiple gaps for 3+ plan times', () => {
    const times: PCOPlanTime[] = [
      { id: '1', type: 'PlanTime', attributes: { starts_at: '2026-03-16T09:00:00Z', ends_at: '2026-03-16T09:45:00Z', time_type: 'service' } },
      { id: '2', type: 'PlanTime', attributes: { starts_at: '2026-03-16T10:00:00Z', ends_at: '2026-03-16T10:45:00Z', time_type: 'service' } },
      { id: '3', type: 'PlanTime', attributes: { starts_at: '2026-03-16T11:00:00Z', ends_at: '2026-03-16T11:45:00Z', time_type: 'service' } },
    ]
    const gaps = computeHalftimeGaps(times)

    expect(gaps).toHaveLength(2)
    expect(gaps[0].sortOrder).toBe(1)
    expect(gaps[1].sortOrder).toBe(2)
  })
})

// ── parsePCDate ───────────────────────────────────────────────────────────────

describe('parsePCDate', () => {
  it('parses simple date string', () => {
    expect(parsePCDate('Mar 16, 2026')).toBe('2026-03-16')
  })

  it('takes first date from range', () => {
    expect(parsePCDate('Mar 16, 2026 - Mar 17, 2026')).toBe('2026-03-16')
  })

  it('returns null for undefined', () => {
    expect(parsePCDate(undefined)).toBeNull()
  })

  it('returns null for unparseable string', () => {
    expect(parsePCDate('not a date')).toBeNull()
  })

  it('returns null for empty string', () => {
    expect(parsePCDate('')).toBeNull()
  })

  it.each(['Pacific/Auckland', 'America/Los_Angeles', 'UTC'])(
    'returns the same calendar day on a server in %s',
    (tz) => {
      const before = process.env.TZ
      process.env.TZ = tz
      try {
        expect(parsePCDate('Mar 16, 2026')).toBe('2026-03-16')
        expect(parsePCDate('Jan 1, 2027')).toBe('2027-01-01')
      } finally {
        if (before === undefined) delete process.env.TZ
        else process.env.TZ = before
      }
    },
  )
})
