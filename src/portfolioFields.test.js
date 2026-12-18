import { describe, expect, it } from 'vitest'
import { formatPropertyAddress, formatRateComposition, includedPortfolioProperties, propertyOperatingCashflow, shouldSelectZeroInput, tenantDirectoryScope, tenantsForIncludedProperties, visiblePropertyRows } from './portfolioFields.js'

describe('portfolio field behaviour', () => {
  it('formats addresses without leading or empty separators', () => {
    expect(formatPropertyAddress('', '1/1, 281 Dumbarton Road')).toBe('1/1, 281 Dumbarton Road')
    expect(formatPropertyAddress('1/1', '281 Dumbarton Road')).toBe('1/1, 281 Dumbarton Road')
    expect(formatPropertyAddress('', '', 'G11 6AB')).toBe('G11 6AB')
  })

  it('selects numeric zero values for replacement but preserves other values', () => {
    expect(shouldSelectZeroInput({ type: 'number', value: '0' })).toBe(true)
    expect(shouldSelectZeroInput({ type: 'number', value: '0.00' })).toBe(true)
    expect(shouldSelectZeroInput({ type: 'number', value: '10' })).toBe(false)
    expect(shouldSelectZeroInput({ type: 'text', value: '0' })).toBe(false)
  })

  it('shows the base rate, shock and effective rate without redundant zero shocks', () => {
    expect(formatRateComposition(0.0484, 0.0584)).toBe('4.84% + 1.00% = 5.84%')
    expect(formatRateComposition(0.0484, 0.0484)).toBe('4.84%')
    expect(formatRateComposition(0.0484, 0.0384)).toBe('4.84% − 1.00% = 3.84%')
  })

  it('keeps advanced property metrics out of Basic view', () => {
    const rows = [
      ['Current LTV', () => 0.7, 'percent'],
      ['Expected LTV at remortgage', () => 0.68, 'percent', true],
      ['Releasable equity at 75% LTV', () => 10000, 'money-positive', true],
    ]

    expect(visiblePropertyRows(rows, false).map(([label]) => label)).toEqual(['Current LTV'])
    expect(visiblePropertyRows(rows, true).map(([label]) => label)).toEqual([
      'Current LTV',
      'Expected LTV at remortgage',
      'Releasable equity at 75% LTV',
    ])
  })


  it('derives property operating cash flow from existing monthly model values', () => {
    const property = { rent: 1650, fixedCosts: 920, variableCosts: 130 }
    expect(propertyOperatingCashflow(property, { fullyManaged: false, managementRate: 0.12 })).toBe(600)
  })

  it('includes the property management charge only for fully-managed portfolios', () => {
    const property = { rent: 1650, fixedCosts: 920, variableCosts: 130 }
    expect(propertyOperatingCashflow(property, { fullyManaged: true, managementRate: 0.12 })).toBe(402)
  })

  it('uses the property active flag as the master portfolio inclusion switch', () => {
    const properties = [
      { id: 'one', name: 'BTL1', active: true },
      { id: 'two', name: 'BTL2', active: false },
      { id: 'three', name: 'BTL3', active: true },
    ]
    const tenants = [
      { id: 'tenant-one', propertyId: 'one' },
      { id: 'tenant-two', propertyId: 'two' },
    ]

    expect(includedPortfolioProperties(properties).map((property) => property.id)).toEqual(['one', 'three'])
    expect(tenantsForIncludedProperties(tenants, properties).map((tenant) => tenant.id)).toEqual(['tenant-one'])
  })

})

describe('operational tenant directory', () => {
  const properties = [
    { id: 'one', companyId: 'disabled-company', active: true },
    { id: 'two', companyId: 'disabled-company', active: false },
    { id: 'three', companyId: 'enabled-company', active: true },
  ]
  const tenants = [
    { id: 'live', propertyId: 'one', moveIn: '2025-01-01' },
    { id: 'upcoming', propertyId: 'two', moveIn: '2099-01-03' },
    { id: 'past', propertyId: 'two', moveOut: '2025-01-01' },
    { id: 'other', propertyId: 'three' },
    { id: 'orphan', propertyId: 'missing' },
  ]

  it('keeps existing properties and linked tenants visible regardless of financial inclusion', () => {
    expect(tenantDirectoryScope(properties, tenants)).toEqual({
      properties,
      tenants: tenants.slice(0, 4),
    })
    expect(tenantDirectoryScope(properties.map(p => ({ ...p, active: false })), tenants).tenants).toEqual(tenants.slice(0, 4))
  })

  it('scopes explicit property navigation even when its property is excluded', () => {
    expect(tenantDirectoryScope(properties, tenants, 'two')).toEqual({
      properties: [properties[1]],
      tenants: [tenants[1], tenants[2]],
    })
    expect(tenantDirectoryScope(properties, tenants, 'one').tenants).toEqual([tenants[0]])
  })

  it('falls back to the full directory for a stale selection and excludes orphaned records', () => {
    expect(tenantDirectoryScope(properties, tenants, 'missing')).toEqual(tenantDirectoryScope(properties, tenants))
    expect(tenantDirectoryScope([], tenants)).toEqual({ properties: [], tenants: [] })
  })
})
