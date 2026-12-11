import { describe, expect, it } from 'vitest'
import { executePortfolioAction } from './lunaCapabilities.js'
import { answerDeterministicPortfolioQuestion } from './lunaDeterministicAnswers.js'
import { propertyVoidHistory } from './tenants.js'
import { sanitizeLunaUiContext, applyLunaUiContextActions, validateClientUiAction } from './lunaUiActions.js'

const fixture = () => ({
  properties: [
    { id: 'p1', name: 'BTL1', purchaseDate: '2024-01-01', active: false, gasExpiry: '2024-02-01', factorsFees: 80, depositScheme: 'SafeDeposits Scotland' },
    { id: 'p2', name: 'BTL2', purchaseDate: '2024-01-01', active: true },
  ],
  tenants: [{ id: 't1', name: 'Alex', propertyId: 'p1', moveIn: '2024-01-01', moveOut: '2024-02-01' }],
  loans: [{ id: 'l1', lender: 'Alpha', propertyId: 'p1', principalAmount: 100000, rate: 0.04 }, { id: 'l2', lender: 'Beta', propertyId: 'p2', principalAmount: 200000, rate: 0.05 }],
  settings: { accountType: 'company', companyCosts: [], extractions: [] },
})
const run = (state, operation, target = null, data = {}) => executePortfolioAction(state, { operation, target, data })

describe('Luna interaction parity', () => {
  it('resolves human-readable contractor property and tag references without silently discarding invalid references', () => {
    const state = fixture()
    const created = run(state, 'contractor.create', null, { name: 'Mark', propertyIds: ['BTL 1', 'p2'], tagIds: ['GAS'], status: 'starred' }).state
    expect(created.contractors[0]).toMatchObject({ propertyIds: ['p1', 'p2'], tagIds: ['gas'], status: 'starred' })
    expect(() => run(created, 'contractor.update', 'Mark', { propertyIds: ['BTL99'] })).toThrow()
    expect(() => run(created, 'contractor.update', 'Mark', { status: 'typo' })).toThrow()
    expect(run(created, 'contractor.update', 'Mark', { propertyIds: [], status: 'standard' }).state.contractors[0]).toMatchObject({ propertyIds: [], status: 'standard' })
    expect(run(state, 'contractor_tag.list').result.some(t => t.id === 'gas')).toBe(true)
  })
  it('uses the tenant property alias and refuses to move a legacy property-linked tenant', () => {
    const state = fixture()
    expect(run(state, 'tenant.update', 'Alex', { property: 'BTL 2' }).state.tenants[0].propertyId).toBe('p2')
    expect(state.tenants[0].propertyId).toBe('p1')
    state.tenants[0].importedFromProperty = true
    expect(() => run(state, 'tenant.update', 'Alex', { property: 'BTL2' })).toThrow(/legacy tenancy/)
  })
  it('requires explicit active flags and preserves loan identities when reordering', () => {
    const state = fixture()
    expect(() => run(state, 'property.set_active', 'BTL1', {})).toThrow()
    expect(run(state, 'property.set_active', 'BTL1', { active: true }).state.properties[0].active).toBe(true)
    const next = run(state, 'loan.reorder', 'Alpha', { index: 1 }).state
    expect(next.loans).toEqual([state.loans[1], state.loans[0]])
    expect(() => run(state, 'loan.reorder', 'Alpha', { index: 2 })).toThrow()
    expect(state.loans[0].id).toBe('l1')
  })
  it('uses the existing void engine and reports excluded overdue compliance', () => {
    const state = fixture()
    expect(run(state, 'property.void_history', 'BTL1').result).toMatchObject(propertyVoidHistory(state.properties[0], state.tenants))
    expect(run(state, 'notification.list').result.operationalDiary).toEqual(expect.arrayContaining([expect.objectContaining({ propertyId: 'p1', urgency: 'overdue', type: 'gas' })]))
  })
  it('answers direct administration queries without the model and leaves mutations alone', () => {
    const state = fixture()
    expect(answerDeterministicPortfolioQuestion(state, 'BTL1 factors fees?').message).toContain('£80')
    expect(answerDeterministicPortfolioQuestion(state, 'BTL1 deposit scheme?').message).toContain('SafeDeposits Scotland')
    expect(answerDeterministicPortfolioQuestion(state, 'BTL1 historical void rate?').message).toContain('recorded void history')
    expect(answerDeterministicPortfolioQuestion(state, 'change BTL1 factors fees to 90')).toBeNull()
  })
  it('only accepts allowlisted live UI context and projects queued navigation', () => {
    const state = fixture()
    expect(sanitizeLunaUiContext({ currentWorkspace: 'properties', selectedPropertyId: 'p1', propertyWorkspaceView: 'hub', scenarioPreviewOpen: false, secret: 'x' }, state.properties)).toEqual({ currentWorkspace: 'properties', selectedPropertyId: 'p1', propertyWorkspaceView: 'hub', scenarioPreviewOpen: false })
    expect(sanitizeLunaUiContext({ currentWorkspace: 'bad', selectedPropertyId: 'missing' }, state.properties)).toBeNull()
    expect(applyLunaUiContextActions({ selectedPropertyId: 'p1' }, [{ type: 'navigate', workspace: 'loans' }])).toEqual({ currentWorkspace: 'loans' })
    expect(() => validateClientUiAction({ type: 'set_view_preferences', fields: { propertyWorkspaceView: 'unknown' } })).toThrow()
  })
})
