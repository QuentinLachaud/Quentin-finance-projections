import { describe, expect, it } from 'vitest'
import { executePortfolioAction } from './lunaCapabilities.js'
import { calculateMultiCompanyPortfolio } from './multiCompany.js'
import { withPropertyLoans } from './loans.js'
const run = (state, operation, target = null, data = {}, options = {}) => executePortfolioAction(state, { operation, target, data }, options)
const fixture = () => ({
  settings: { accountType: 'company', activeCompanyId: 'c2', cashHeld: 999999, companyCosts: [{ id: 'legacy', name: 'Legacy', amount: 999 }], extractions: [], appreciationRate: 0.03 },
  companies: [
    { id: 'c1', name: 'Quark', enabled: true, settings: { cashHeld: 12000, companyCosts: [{ id: 'a', name: 'Accountant', amount: 20, enabled: true }], extractions: [] } },
    { id: 'c2', name: 'Felix', enabled: true, settings: { cashHeld: 4000, companyCosts: [{ id: 'b', name: 'Accountant', amount: 30, enabled: true }], extractions: [] } },
  ],
  properties: [{ id: 'p1', name: 'BTL1', companyId: 'c1', active: true, rent: 1200, latestValuation: 200000 }],
  loans: [], tenants: [], expenses: [],
})
describe('Luna company-specific persistence parity', () => {
  it('updates only the named company and reads the active company by default', () => {
    const input = fixture()
    const updated = run(input, 'settings.update', 'Quark', { cashHeld: 15000, associatedCompanies: 1 }).state
    expect(updated.companies[0].settings).toMatchObject({ cashHeld: 15000, associatedCompanies: 1 })
    expect(updated.companies[1]).toEqual(input.companies[1])
    expect(updated.settings.cashHeld).toBe(999999)
    expect(run(updated, 'settings.get', 'Quark').result.cashHeld).toBe(15000)
    expect(run(updated, 'settings.get').result.cashHeld).toBe(4000)
    expect(run(updated, 'portfolio.summary').result.cashHeld).toBe(19000)
    const active = run(updated, 'settings.update', null, { cashHeld: 5000, appreciationRate: 4 }).state
    expect(active.companies[1].settings.cashHeld).toBe(5000)
    expect(active.settings.appreciationRate).toBeCloseTo(.04)
    expect(() => run(input, 'settings.update', 'Quark', { appreciationRate: 5 })).toThrow(/Global settings/)
    expect(() => run(input, 'settings.update', 'Quark', { cashHeld: -1 })).toThrow(/Invalid numeric/)
    expect(() => run(input, 'settings.update', 'Quark', { cashHeld: 'unknown' })).toThrow(/Invalid numeric/)
    expect(() => run(input, 'settings.update', null, { companyName: 'Wrong' })).toThrow(/company.update/)
  })
  it('isolates duplicate line item names by company and confirms deletion', () => {
    const input = fixture()
    let state = run(input, 'company_cost.update', 'Accountant', { company: 'Quark', amount: 55 }).state
    expect(run(state, 'company_cost.list', 'Quark').result[0].amount).toBe(55)
    expect(run(state, 'company_cost.list').result[0].amount).toBe(30)
    expect(state.settings.companyCosts).toEqual(input.settings.companyCosts)
    state = run(state, 'extraction.create', null, { company: 'Felix', name: 'Director loan repayment', amount: 500 }).state
    expect(run(state, 'extraction.list', 'Felix').result[0].amount).toBe(500)
    expect(run(state, 'extraction.list', 'Quark').result).toEqual([])
    expect(run(state, 'company_cost.delete', 'Accountant', { company: 'Quark' }).confirmationPrompt).toContain('Quark')
    state = run(state, 'company_cost.delete', 'Accountant', { company: 'Quark' }, { confirmed: true }).state
    expect(run(state, 'company_cost.list', 'Quark').result).toEqual([])
    expect(run(state, 'company_cost.list', 'Felix').result[0].amount).toBe(30)
    expect(() => run(input, 'company_cost.update', 'Accountant', { company: 'Felix', amount: 'bad' })).toThrow(/Invalid numeric/)
    expect(() => run(input, 'company_cost.create', null, { name: 'Cost', company: 'missing', amount: 10 })).toThrow(/not found/)
  })
  it('routes property creation to the active or explicitly named company and confirms ownership transfers', () => {
    let current = fixture()
    current = run(current, 'property.create', null, { name: 'BTL2', rent: 1000 }).state
    expect(current.properties.at(-1).companyId).toBe('c2')
    current = run(current, 'property.create', null, { name: 'BTL3', company: 'Quark' }).state
    expect(current.properties.at(-1).companyId).toBe('c1')
    const pending = run(current, 'property.set_company', 'BTL1', { company: 'Felix' })
    expect(pending.confirmationPrompt).toContain('from Quark to Felix')
    expect(pending.state.properties[0].companyId).toBe('c1')
    current = run(current, 'property.set_company', 'BTL1', { company: 'Felix' }, { confirmed: true }).state
    expect(current.properties[0].companyId).toBe('c2')
    expect(() => run(current, 'property.update', 'BTL1', { companyId: 'c1' })).toThrow(/Unsupported/)
    expect(run(current, 'company.get', 'Felix').result.properties.map(p => p.name)).toEqual(['BTL1', 'BTL2'])
  })
  it('supports company lifecycle, blocks removal with owned properties and preserves legacy records', () => {
    let current = fixture()
    expect(() => run(current, 'company.delete', 'Quark')).toThrow(/Reassign/)
    expect(() => run(current, 'company.create', null, { name: 'quark' })).toThrow(/already exists/)
    current = run(current, 'company.create', null, { name: 'New SPV', companyNumber: 'sc123456' }).state
    const id = current.companies.at(-1).id
    expect(current.settings.activeCompanyId).toBe(id)
    expect(current.companies.at(-1).companyNumber).toBe('SC123456')
    current = run(current, 'company.set_active', 'New SPV', { enabled: false }).state
    expect(current.companies.at(-1).enabled).toBe(false)
    expect(run(current, 'company.delete', 'New SPV').confirmationRequired).toBe(true)
    current = run(current, 'company.delete', 'New SPV', {}, { confirmed: true }).state
    expect(current.companies).toHaveLength(2)
    expect(current.settings.activeCompanyId).toBe('c1')
    const legacy = run({ settings: { companyName: 'Original', cashHeld: 8000 }, properties: [{ id: 'p', name: 'Existing' }] }, 'company.create', null, { name: 'Second' }).state
    expect(legacy.companies[0].settings.cashHeld).toBe(8000)
    expect(legacy.properties[0].companyId).toBe('legacy-company')
    expect(legacy.companies[1].settings.cashHeld).toBe(0)
    expect(() => run({ settings: { accountType: 'private' } }, 'company.create', null, { name: 'No' })).toThrow(/private landlords/)
  })
  it('atomically batches independent entity changes and matches the canonical portfolio calculator', () => {
    const input = fixture()
    const result = run(input, 'portfolio.batch', null, { actions: [
      { operation: 'settings.update', target: 'Quark', data: { cashHeld: 17000 } },
      { operation: 'company_cost.update', target: 'Accountant', data: { company: 'Felix', amount: 45 } },
    ] }).state
    const expected = calculateMultiCompanyPortfolio(withPropertyLoans(result.properties, result.loans), result.companies, result.settings)
    expect(run(result, 'portfolio.financial_summary').result.portfolioCashHeld).toBe(expected.cashHeld)
    expect(input.companies[0].settings.cashHeld).toBe(12000)
    expect(() => run(input, 'portfolio.batch', null, { actions: [
      { operation: 'settings.update', target: 'Quark', data: { cashHeld: 17000 } },
      { operation: 'company_cost.update', target: 'Missing', data: { company: 'Felix', amount: 45 } },
    ] })).toThrow()
    expect(input.companies[0].settings.cashHeld).toBe(12000)
  })
})
