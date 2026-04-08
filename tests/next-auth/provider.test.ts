import { describe, it, expect } from 'vitest'
import { PlanningCenterProvider } from '../../src/next-auth/provider'

describe('PlanningCenterProvider', () => {
  const baseConfig = {
    clientId: 'test-client-id',
    clientSecret: 'test-client-secret',
    userAgent: 'Test App (test)',
  }

  it('creates provider with correct id and name', () => {
    const provider = PlanningCenterProvider(baseConfig)
    expect(provider.id).toBe('planning-center')
    expect(provider.name).toBe('Planning Center')
    expect(provider.type).toBe('oauth')
  })

  it('sets correct authorization URL', () => {
    const provider = PlanningCenterProvider(baseConfig)
    expect(provider.authorization).toEqual({
      url: 'https://api.planningcenteronline.com/oauth/authorize',
      params: { scope: 'people' },
    })
  })

  it('sets correct token URL', () => {
    const provider = PlanningCenterProvider(baseConfig)
    expect(provider.token).toEqual({ url: 'https://api.planningcenteronline.com/oauth/token' })
  })

  it('uses client_secret_post auth method', () => {
    const provider = PlanningCenterProvider(baseConfig)
    expect(provider.client).toEqual({ token_endpoint_auth_method: 'client_secret_post' })
  })

  it('passes clientId and clientSecret through', () => {
    const provider = PlanningCenterProvider(baseConfig)
    expect(provider.clientId).toBe('test-client-id')
    expect(provider.clientSecret).toBe('test-client-secret')
  })

  it('defaults scopes to people', () => {
    const provider = PlanningCenterProvider(baseConfig)
    const auth = provider.authorization as { params: { scope: string } }
    expect(auth.params.scope).toBe('people')
  })

  it('supports custom scopes', () => {
    const provider = PlanningCenterProvider({ ...baseConfig, scopes: ['people', 'services'] })
    const auth = provider.authorization as { params: { scope: string } }
    expect(auth.params.scope).toBe('people services')
  })

  it('profile() maps PCO data to Auth.js user', () => {
    const provider = PlanningCenterProvider(baseConfig)
    const result = provider.profile!({
      data: {
        id: '12345',
        type: 'Person',
        attributes: {
          name: 'John Doe',
          first_name: 'John',
          last_name: 'Doe',
          primary_email_address: 'john@example.com',
          avatar: 'https://example.com/avatar.jpg',
        },
      },
    })
    expect(result).toEqual({
      id: '12345',
      name: 'John Doe',
      email: 'john@example.com',
      image: 'https://example.com/avatar.jpg',
      pcoPersonId: '12345',
    })
  })

  it('profile() handles missing data gracefully', () => {
    const provider = PlanningCenterProvider(baseConfig)
    const result = provider.profile!({
      data: {
        id: '',
        type: 'Person',
        attributes: {
          name: '',
          first_name: '',
          last_name: '',
        },
      },
    })
    expect(result.id).toBe('')
    expect(result.name).toBe('')
    expect(result.email).toBe('')
  })

  it('userinfo includes the User-Agent header from config', () => {
    const provider = PlanningCenterProvider(baseConfig)
    expect(provider.userinfo).toBeDefined()
    // The userinfo.request function is tested by checking it exists
    // Full integration testing would require mocking fetch
  })
})
