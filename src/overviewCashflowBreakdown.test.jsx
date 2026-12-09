import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { calculatePortfolio, currency } from './calculations.js'
import { calculateMultiCompanyPortfolio, createPortfolioCompany } from './multiCompany.js'
import { cashflowBreakdown, cashflowBreakdownFor } from './overviewCashflowBreakdown.js'
import { CashFlowDetail } from './OverviewPortfolioDashboard.jsx'

const settings = { accountType: 'company', fullyManaged: true, managementRate: .1,
  companyCosts: [{ amount: 70, enabled: true }], extractions: [{ amount: 90, enabled: true }],
  budgetedPropertyCostsTaxDeductible: true }
const property = (id, rent, loan, options = {}) => ({
  id, name: id, companyId: 'a', active: true, rent, loanAmount: loan, baseRate: .06,
  mortgageInterestOnly: true, factorsFees: 100, repairs: 50, applianceReserve: 15,
  mortgageAdmin: 4, gasCertificate: 9, legionella: 2, eicr: 3, ...options,
})
const p = [property('BTL1', 1000, 100000), property('BTL2', 1600, 200000, { simulatedVoid: true }),
  property('BTL3', 1800, 120000), property('excluded', 9000, 900000, { active: false })]
const now = new Date('2026-12-09T12:00:00Z')
const totals = (portfolio) => {
  const s = portfolio.scenarios[0]
  return { rent: portfolio.rent, voidLoss: s.voidLoss, fixedCosts: portfolio.propertyFixedCosts,
    management: s.management, problemBudget: s.problemBudget, companyCosts: portfolio.companyCosts,
    tax: s.tax, cashflow: s.cashflow, bankCashflow: s.bankCashflow, extractions: portfolio.extractionTotal }
}
function expectReconciled(portfolio) {
  const rows = cashflowBreakdown(portfolio)
  for (const [field, value] of Object.entries(totals(portfolio))) {
    expect(rows.reduce((sum, r) => sum + r[field], 0)).toBeCloseTo(value, 7)
  }
  return rows
}
describe('conservative cash flow contributions', () => {
  it('lists active BTLs including voids, excludes inactive ones, and reconciles every total', () => {
    const portfolio = calculatePortfolio(p, settings, now)
    const rows = expectReconciled(portfolio)
    expect(rows.map(r => r.name)).toEqual(['BTL1', 'BTL2', 'BTL3'])
    expect(rows[1]).toMatchObject({ void: true, rent: 0, voidLoss: 0, problemBudget: 0, management: 0, fixedCosts: 1118 })
    expect(cashflowBreakdownFor(rows, 'fixedCosts').map(r => r.name)).toEqual(['BTL2','BTL3','BTL1'])
    expect(cashflowBreakdownFor(rows, 'rent').map(r => r.name)).toEqual(['BTL3','BTL1','BTL2'])
    expect(rows[0].companyCosts).toBeCloseTo(70 / 3)
  })
  it('keeps all-void properties and zero repairs without losing fixed costs', () => {
    const portfolio = calculatePortfolio(p.map(x => ({ ...x, simulatedVoid: true })), settings, now)
    const rows = expectReconciled(portfolio)
    expect(rows).toHaveLength(3)
    expect(rows.every(r => r.rent === 0 && r.voidLoss === 0 && r.problemBudget === 0 && r.fixedCosts > 0 && r.tax === 0)).toBe(true)
    expect(portfolio.scenarios[0].cashflow).toBeCloseTo(portfolio.scenarios[2].cashflow)
  })
  it('uses each company’s actual totals, including a company with no selected properties', () => {
    const companies = [
      { ...createPortfolioCompany('a','Alpha'), settings },
      { ...createPortfolioCompany('b','Beta'), settings: { ...settings, companyCosts: [{ amount: 20 }] } },
    ]
    const portfolio = calculateMultiCompanyPortfolio(p, companies, settings, now)
    const rows = expectReconciled(portfolio)
    expect(rows.some(r => r.shared && r.companyCosts === 20)).toBe(true)
    expect(rows.filter(r => !r.shared).every(r => Math.abs(r.companyCosts - 70 / 3) < 1e-8)).toBe(true)
  })
  it('reconciles an allowance override larger than collected rent through a separate adjustment', () => {
    const portfolio = calculatePortfolio([property('BTL', 100, 10000, { voidsOverride: 300 })], settings, now)
    const rows = expectReconciled(portfolio)
    expect(rows.find(r => r.name === 'Portfolio adjustment').cashflow).toBeCloseTo(200)
  })
  it('renders accessible native disclosures for all visible fields, sorted rows and allocation notes', () => {
    const portfolio = calculatePortfolio(p, settings, now)
    const html = renderToStaticMarkup(<CashFlowDetail portfolio={portfolio} settings={settings} />)
    expect((html.match(/<summary/g) || []).length).toBe(10)
    expect(html).toContain('Allocated equally across included properties')
    expect(html).toContain('not separate tax liabilities')
    expect(html).toContain('· Void')
    expect(html).toContain(currency(-1118, 2))
    const fixed = html.slice(html.indexOf('Property fixed costs'), html.indexOf('Rent-linked management'))
    expect(fixed.indexOf('BTL2')).toBeLessThan(fixed.indexOf('BTL3'))
    expect(fixed.indexOf('BTL3')).toBeLessThan(fixed.indexOf('BTL1'))
    expect(html).not.toContain('excluded')
  })
})
