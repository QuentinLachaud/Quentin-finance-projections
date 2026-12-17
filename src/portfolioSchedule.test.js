import { describe, expect, it } from 'vitest'
import { buildPortfolioSchedule, scheduleCells, scheduleColumns } from './portfolioSchedule.js'
import { buildPortfolioSchedulePdf } from './portfolioSchedulePdf.js'

const properties = [
  { id: 'a', companyId: 'one', name: 'BTL1', flatNumber: '2/1', address: 'High Street', postcode: 'G1 1AA', latestValuation: 200000, rent: 1000, garageRent: 50, epc: 'B', active: false, tenantName: 'SECRET_TENANT', extraction: 'SECRET_EXTRACTION' },
  { id: 'b', companyId: 'two', name: 'BTL2', address: 'Second Street', latestValuation: 100000, rent: 800, epc: 'C' },
]
const loans = [
  { id: 'l1', propertyId: 'a', principalAmount: 120000, currentBalance: 90000, lender: 'Bank A', mortgageNumber: 'SECRET_ACCOUNT' },
  { id: 'l2', propertyId: 'a', principalAmount: 10000, feeMode: 'percent', feeValue: 2, addFeeToLoan: true, lender: 'Bank B' },
  { id: 'l3', propertyId: 'b', principalAmount: 80000, lender: 'Bank A' },
  { id: 'unlinked', propertyId: '', principalAmount: 999999, lender: 'SECRET_UNLINKED' },
]
describe('broker portfolio schedule', () => {
  it('uses original recorded values, includes excluded scenario properties, sums linked balances and weights LTV', () => {
    const schedule = buildPortfolioSchedule({ properties, loans })
    expect(schedule.rows[0]).toEqual({ name: 'BTL1', address: '2/1, High Street, G1 1AA', value: 200000, debt: 100200, ltv: 0.501, rentMonthly: 1050, lender: 'Bank A / Bank B', epc: 'B' })
    expect(schedule.totals).toMatchObject({ value: 300000, debt: 180200, ltv: 180200 / 300000, rentMonthly: 1850 })
    expect(JSON.stringify(schedule)).not.toContain('SECRET_')
    expect(scheduleColumns.map(column => column.key)).toEqual(['name','address','value','debt','ltv','rentMonthly','lender','epc'])
  })
  it('restricts explicitly chosen company without leaking other companies or treating missing values as zero', () => {
    const schedule = buildPortfolioSchedule({ properties: [...properties, { id: 'c', companyId: 'one', name: 'Incomplete', rent: '' }], loans, companies: [{ id: 'one', name: 'Company One' }], companyId: 'one' })
    expect(schedule.scope).toBe('Company One')
    expect(schedule.rows).toHaveLength(2)
    expect(schedule.rows[1]).toMatchObject({ value: null, debt: 0, ltv: null, rentMonthly: null, lender: 'None recorded', epc: 'Not recorded' })
    expect(schedule.totals).toMatchObject({ value: null, ltv: null, rentMonthly: null })
    expect(scheduleCells(schedule.rows[1])).toContain('Not recorded')
    expect(JSON.stringify(schedule)).not.toContain('Second Street')
  })
  it('uses the exact recorded Property Specs EPC even when a score or qualifier is present', async () => {
    const specs = ['B (82)', 'C - 74', '  D  ', 'b', '', null]
    const schedule = buildPortfolioSchedule({ properties: specs.map((epc, i) => ({ id: String(i), name: 'Property ' + i, epc })) })
    expect(schedule.rows.map(row => row.epc)).toEqual(['B (82)', 'C - 74', 'D', 'b', 'Not recorded', 'Not recorded'])
    expect(schedule.rows.map(row => scheduleCells(row).at(-1))).toEqual(schedule.rows.map(row => row.epc))
    const output = (await buildPortfolioSchedulePdf(schedule)).output()
    expect(output).toContain('C - 74')
    expect(output).not.toContain('Latest recorded figures')
    expect(output).not.toContain('no linked mortgage')
  })
  it('exports every row, repeats headers across pages and excludes private fields', async () => {
    const many = Array.from({ length: 45 }, (_, i) => ({ ...properties[0], id: String(i), name: 'Property ' + i }))
    const schedule = buildPortfolioSchedule({ properties: many, loans })
    const doc = await buildPortfolioSchedulePdf(schedule)
    const output = doc.output()
    expect(doc.getNumberOfPages()).toBeGreaterThan(1)
    expect(output).toContain('Property 44')
    expect(output).toContain('EPC')
    expect(output).toContain('Portfolio Schedule')
    expect(output).not.toContain('SECRET_')
    expect(output).not.toMatch(/extractions|cash flow|bank transactions/i)
  })
  it('handles an empty portfolio', async () => {
    const schedule = buildPortfolioSchedule()
    expect(schedule.rows).toEqual([])
    expect(schedule.totals.ltv).toBeNull()
    const doc = await buildPortfolioSchedulePdf(schedule)
    expect(doc.output()).toContain('No properties to report.')
  })
})
