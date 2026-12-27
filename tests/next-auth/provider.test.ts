import { describe, it, expect } from 'vitest'
import { PlanningCenterProvider } from '../../src/next-auth/provider'

describe('PlanningCenterProvider', () => {
  const baseConfig = {
    clientId: 'test-client-id',
    clientSecret: 'test-client-secret',
    organizationId: '4242',
  }

  it('is an OIDC provider on the Planning Center issuer', () => {
    const provider = PlanningCenterProvider(baseConfig)
    expect(provider.id).toBe('planning-center')
    expect(provider.name).toBe('Planning Center')
    expect(provider.type).toBe('oidc')
    expect(provider.issuer).toBe('https://api.planningcenteronline.com')
  })

  it('turns on pkce, state and nonce checks', () => {
    expect(PlanningCenterProvider(baseConfig).checks).toEqual(['pkce', 'state', 'nonce'])
  })

  it('uses client_secret_post auth method and passes credentials through', () => {
    const provider = PlanningCenterProvider(baseConfig)
    expect(provider.client).toEqual({ token_endpoint_auth_method: 'client_secret_post' })
    expect(provider.clientId).toBe('test-client-id')
    expect(provider.clientSecret).toBe('test-client-secret')
  })

  it('asks for identity only by default', () => {
    const auth = PlanningCenterProvider(baseConfig).authorization as { params: { scope: string } }
    expect(auth.params.scope).toBe('openid')
  })

  it('adds extra scopes after openid without duplicating it', () => {
    const provider = PlanningCenterProvider({ ...baseConfig, scopes: ['openid', 'people', 'services'] })
    const auth = provider.authorization as { params: { scope: string } }
    expect(auth.params.scope).toBe('openid people services')
  })

  it('requires an organization id', () => {
    expect(() =>
      PlanningCenterProvider({ clientId: 'a', clientSecret: 'b' } as never),
    ).toThrow(/organizationId is required/)
    expect(() => PlanningCenterProvider({ ...baseConfig, organizationId: '' })).toThrow()
  })

  it('profile() maps verified claims to an Auth.js user keyed by organization and person', () => {
    const result = PlanningCenterProvider(baseConfig).profile!(
      { sub: '12345', name: 'John Doe', email: 'john@example.com', organization_id: 4242 },
      {} as never,
    )
    expect(result).toEqual({
      id: '4242:12345',
      name: 'John Doe',
      email: 'john@example.com',
      image: null,
      pcoPersonId: '12345',
      pcoOrganizationId: '4242',
    })
  })

  it('profile() refuses another organization', () => {
    expect(() =>
      PlanningCenterProvider(baseConfig).profile!(
        { sub: '12345', organization_id: 9999 },
        {} as never,
      ),
    ).toThrow(/different organization/)
  })

  it('profile() refuses a missing organization even when any is allowed', () => {
    expect(() =>
      PlanningCenterProvider({ ...baseConfig, organizationId: 'any' }).profile!(
        { sub: '12345' },
        {} as never,
      ),
    ).toThrow(/no organization/)
  })

  it("profile() accepts every organization with 'any'", async () => {
    const result = await PlanningCenterProvider({ ...baseConfig, organizationId: 'any' }).profile!(
      { sub: '7', organization_id: 9999 },
      {} as never,
    )
    expect(result.id).toBe('9999:7')
    expect(result.email).toBeNull()
  })

  it('profile() refuses a missing or empty person id', () => {
    const provider = PlanningCenterProvider(baseConfig)
    expect(() => provider.profile!({ sub: '', organization_id: 4242 }, {} as never)).toThrow(/no person id/)
    expect(() => provider.profile!({ organization_id: 4242 } as never, {} as never)).toThrow(/no person id/)
  })
})
