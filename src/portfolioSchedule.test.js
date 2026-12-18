import { describe, expect, it } from 'vitest'
import { buildPortfolioSchedule, scheduleCells, scheduleColumns, validScheduleEdit } from './portfolioSchedule.js'
import { buildPortfolioSchedulePdf } from './portfolioSchedulePdf.js'

const properties = [
  { id: 'a', companyId: 'one', name: 'BTL1', flatNumber: '2/1', address: 'High Street', postcode: 'G1 1AA', latestValuation: 200000, rent: 1000, garageRent: 50, epc: 'B', active: true, tenantName: 'SECRET_TENANT', extraction: 'SECRET_EXTRACTION' },
  { id: 'b', companyId: 'two', name: 'BTL2', address: 'Second Street', latestValuation: 100000, rent: 800, epc: 'C', active: true },
]
const loans = [
  { id: 'l1', propertyId: 'a', principalAmount: 120000, currentBalance: 90000, lender: 'Bank A', mortgageNumber: 'SECRET_ACCOUNT' },
  { id: 'l2', propertyId: 'a', principalAmount: 10000, feeMode: 'percent', feeValue: 2, addFeeToLoan: true, lender: 'Bank B' },
  { id: 'l3', propertyId: 'b', principalAmount: 80000, lender: 'Bank A' },
  { id: 'unlinked', propertyId: '', principalAmount: 999999, lender: 'SECRET_UNLINKED' },
]
describe('broker portfolio schedule', () => {
  it('uses original recorded values, sums included linked balances and weights LTV', () => {
    const schedule = buildPortfolioSchedule({ properties, loans })
    expect(schedule.rows[0]).toEqual({ propertyId: 'a', address: '2/1, High Street, G1 1AA', value: 200000, debt: 100200, ltv: 0.501, rentMonthly: 1050, lender: 'Bank A / Bank B', epc: 'B' })
    expect(schedule.totals).toMatchObject({ value: 300000, debt: 180200, ltv: 180200 / 300000, rentMonthly: 1850 })
    expect(JSON.stringify(schedule)).not.toContain('SECRET_')
    expect(scheduleColumns.map(column => column.key)).toEqual(['address','value','debt','ltv','rentMonthly','lender','epc'])
  })
  it('restricts explicitly chosen company without leaking other companies or treating missing values as zero', () => {
    const schedule = buildPortfolioSchedule({ properties: [...properties, { id: 'c', companyId: 'one', name: 'Incomplete', rent: '', active: true }], loans, companies: [{ id: 'one', name: 'Company One' }], companyId: 'one' })
    expect(schedule.scope).toBe('Company One')
    expect(schedule.rows).toHaveLength(2)
    expect(schedule.rows[1]).toMatchObject({ value: null, debt: 0, ltv: null, rentMonthly: null, lender: 'None recorded', epc: 'Not recorded' })
    expect(schedule.totals).toMatchObject({ value: null, ltv: null, rentMonthly: null })
    expect(scheduleCells(schedule.rows[1])).toContain('Not recorded')
    expect(JSON.stringify(schedule)).not.toContain('Second Street')
  })
  it('uses the exact recorded Property Specs EPC even when a score or qualifier is present', async () => {
    const specs = ['B (82)', 'C - 74', '  D  ', 'b', '', null]
    const schedule = buildPortfolioSchedule({ properties: specs.map((epc, i) => ({ id: String(i), name: 'Property ' + i, epc, active: true })) })
    expect(schedule.rows.map(row => row.epc)).toEqual(['B (82)', 'C - 74', 'D', 'b', 'Not recorded', 'Not recorded'])
    expect(schedule.rows.map(row => scheduleCells(row).at(-1))).toEqual(schedule.rows.map(row => row.epc))
    const output = (await buildPortfolioSchedulePdf(schedule)).output()
    expect(output).toContain('C - 74')
    expect(output).not.toContain('Latest recorded figures')
    expect(output).not.toContain('no linked mortgage')
  })
  it('exports every row, repeats headers across pages and excludes private fields', async () => {
    const many = Array.from({ length: 45 }, (_, i) => ({ ...properties[0], id: String(i), name: 'SECRET_NAME ' + i, address: 'Example Street ' + i }))
    const schedule = buildPortfolioSchedule({ properties: many, loans })
    const doc = await buildPortfolioSchedulePdf(schedule)
    const output = doc.output()
    expect(doc.getNumberOfPages()).toBeGreaterThan(1)
    expect(output).toContain('Example Street 44')
    expect(output).toContain('EPC')
    expect(output).toContain('Portfolio Schedule')
    expect(output).not.toContain('SECRET_')
    expect(output).not.toMatch(/extractions|cash flow|bank transactions/i)
  })
  it('applies report-only edits by property ID, recomputes LTV and totals, and exports the edited fields without internal names', async () => {
    const edited = new Map([['a', { address: 'Corrected Address', value: '250000', debt: '100000', rentMonthly: '1200', lender: 'Correct Lender', epc: 'A', ltv: 0.01, name: 'SECRET_OVERRIDE' }]])
    const schedule = buildPortfolioSchedule({ properties, loans, edits: edited })
    expect(schedule.rows[0]).toEqual({ propertyId: 'a', address: 'Corrected Address', value: 250000, debt: 100000, ltv: 0.4, rentMonthly: 1200, lender: 'Correct Lender', epc: 'A' })
    expect(schedule.totals).toMatchObject({ address: 'Total (2)', value: 350000, debt: 180000, ltv: 180000 / 350000, rentMonthly: 2000 })
    const output = (await buildPortfolioSchedulePdf(schedule)).output()
    expect(output).toContain('Correct Lender')
    expect(output).toContain('Corrected Address')
    expect(output).not.toContain('Bank B')
    expect(output).not.toContain('BTL1')
    expect(output).not.toContain('SECRET_')
    expect(buildPortfolioSchedule({ properties, loans }).rows[0].lender).toBe('Bank A / Bank B')
    expect(buildPortfolioSchedule({ properties, loans, edits: edited, companyId: 'two' }).rows[0].lender).toBe('Bank A')
    expect(properties[0].latestValuation).toBe(200000)
  })
  it('validates numeric edits, keeps blanks unknown and preserves zero debt', () => {
    expect(validScheduleEdit('value', '0')).toBe(false)
    expect(validScheduleEdit('debt', '0')).toBe(true)
    expect(validScheduleEdit('debt', '-20')).toBe(false)
    expect(validScheduleEdit('rentMonthly', '1.2.3')).toBe(false)
    expect(validScheduleEdit('rentMonthly', '1000.25')).toBe(true)
    const schedule = buildPortfolioSchedule({ properties, loans, edits: new Map([['a', { debt: '', rentMonthly: 'invalid' }]]) })
    expect(schedule.rows[0]).toMatchObject({ debt: null, ltv: null, rentMonthly: null })
    expect(schedule.totals).toMatchObject({ debt: null, ltv: null, rentMonthly: null })
  })
  it('removes a row from the report and PDF, recalculates totals, and leaves source records unchanged', async () => {
    const edits = new Map([['a', { value: '0', address: 'Excluded draft', lender: 'Excluded lender' }], ['b', { rentMonthly: '900' }]])
    const excludedIds = new Set(['a'])
    const schedule = buildPortfolioSchedule({ properties, loans, edits, excludedIds })
    expect(schedule.scope).toBe('Selected properties')
    expect(schedule.rows.map(row => row.propertyId)).toEqual(['b'])
    expect(schedule.totals).toMatchObject({ address: 'Total (1)', value: 100000, debt: 80000, ltv: 0.8, rentMonthly: 900 })
    const output = (await buildPortfolioSchedulePdf(schedule)).output()
    expect(output).toContain('Second Street')
    expect(output).not.toContain('Excluded')
    expect(output).not.toContain('High Street')
    expect(output).not.toContain('Bank B')
    expect(buildPortfolioSchedule({ properties, loans }).rows).toHaveLength(2)
    expect(buildPortfolioSchedule({ properties, loans, edits }).rows[0].address).toBe('Excluded draft')
    expect(properties[0].address).toBe('High Street')
    const scoped = buildPortfolioSchedule({ properties, loans, excludedIds, companyId: 'two', companies: [{ id: 'two', name: 'Company Two' }] })
    expect(scoped.scope).toBe('Company Two')
    expect(scoped.rows).toHaveLength(1)
    const empty = buildPortfolioSchedule({ properties, loans, excludedIds: new Set(['a', 'b']) })
    expect(empty.rows).toEqual([])
    expect(empty.totals.ltv).toBeNull()
  })
  it('reacts to property and company inclusion toggles, preserves report edits, and exports only selected rows', async () => {
    const companies = [{ id: 'one', name: 'Company One', enabled: true }, { id: 'two', name: 'Company Two', enabled: true }]
    const edits = new Map([['a', { lender: 'Edited lender' }]])
    const toggled = properties.map(p => p.id === 'b' ? { ...p, active: false } : p)
    const schedule = buildPortfolioSchedule({ properties: toggled, loans, companies, edits })
    expect(schedule.rows.map(row => row.propertyId)).toEqual(['a'])
    expect(schedule.rows[0].lender).toBe('Edited lender')
    expect(schedule.scope).toBe('Selected properties')
    expect(schedule.totals).toMatchObject({ value: 200000, debt: 100200, rentMonthly: 1050, ltv: 0.501 })
    expect((await buildPortfolioSchedulePdf(schedule)).output()).not.toContain('Second Street')
    expect(buildPortfolioSchedule({ properties, loans, companies, edits }).rows).toHaveLength(2)
    const disabled = companies.map(c => c.id === 'one' ? { ...c, enabled: false } : c)
    expect(buildPortfolioSchedule({ properties, loans, companies: disabled }).rows.map(row => row.propertyId)).toEqual(['b'])
    expect(buildPortfolioSchedule({ properties, loans, companies: disabled, companyId: 'one' }).rows).toEqual([])
    expect(buildPortfolioSchedule({ properties: toggled, loans, companies, excludedIds: new Set(['a']) }).rows).toEqual([])
  })
  it('handles an empty portfolio', async () => {
    const schedule = buildPortfolioSchedule()
    expect(schedule.rows).toEqual([])
    expect(schedule.totals.ltv).toBeNull()
    const doc = await buildPortfolioSchedulePdf(schedule)
    expect(doc.output()).toContain('No properties to report.')
  })
})
