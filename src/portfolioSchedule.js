// Deliberately allowlist only the broker-facing fields. No model variations,
// scenario voids, banking, tenant identifiers, loan account numbers or settings.
import { effectiveLoanAmount } from './loans.js'
import { formatPropertyAddress } from './portfolioFields.js'

const clean = value => String(value ?? '').trim()
const amount = value => value == null || clean(value) === '' || !Number.isFinite(Number(value)) || Number(value) < 0 ? null : Number(value)
const valuation = value => amount(value) > 0 ? amount(value) : null
const total = (rows, key) => rows.length && rows.every(row => row[key] != null) ? rows.reduce((sum, row) => sum + row[key], 0) : null
const money = value => value == null ? 'Not recorded' : new Intl.NumberFormat('en-GB', { style: 'currency', currency: 'GBP', maximumFractionDigits: 0 }).format(value)
const percent = value => value == null ? 'Not recorded' : (value * 100).toFixed(1) + '%'
// Property Specs stores EPC as free text; preserve the recorded rating, including score/qualifiers.
const epc = value => clean(value) || 'Not recorded'

export const scheduleColumns = [
  { key: 'address', label: 'Address', width: 85 },
  { key: 'value', label: 'Latest valuation', width: 35, numeric: true },
  { key: 'debt', label: 'Mortgage balance', width: 35, numeric: true },
  { key: 'ltv', label: 'LTV', width: 24, numeric: true },
  { key: 'rentMonthly', label: 'Rent / month', width: 32, numeric: true },
  { key: 'lender', label: 'Lender', width: 43 },
  { key: 'epc', label: 'EPC', width: 15 },
]

export const scheduleEditableKeys = ['address', 'value', 'debt', 'rentMonthly', 'lender', 'epc']
const numericKeys = ['value', 'debt', 'rentMonthly']

// Report-only edits are keyed by property ID and never mutate account records.
// A blank numeric field means unknown, not zero. LTV is derived from the same
// displayed balances, never independently overridden.
export function validScheduleEdit(key, value) {
  if (!numericKeys.includes(key) || clean(value) === '') return true
  return /^\d+(?:\.\d{0,2})?$|^\.\d{1,2}$/.test(clean(value)) &&
    amount(value) != null && (key !== 'value' || Number(value) > 0)
}

export function buildPortfolioSchedule({ properties = [], loans = [], companies = [], companyId = null, reportingDate = new Date().toISOString().slice(0, 10), edits = new Map(), excludedIds = new Set() } = {}) {
  const company = companies.find(item => String(item.id) === String(companyId))
  // Inclusion toggles are scenario controls, not evidence a property was sold.
  const selected = companyId == null ? properties : properties.filter(property => String(property.companyId) === String(companyId))
  const included = selected.filter(property => !excludedIds.has(String(property.id)))
  const rows = included.map(property => {
    const linked = loans.filter(loan => loan.propertyId != null && String(loan.propertyId) === String(property.id))
    const debt = linked.reduce((sum, loan) => sum + effectiveLoanAmount(loan), 0)
    const value = valuation(property.latestValuation)
    const baseRent = amount(property.rent)
    const garageRent = amount(property.garageRent)
    const lenders = [...new Set(linked.map(loan => clean(loan.lender) || 'Not recorded'))]
    const row = {
      propertyId: String(property.id),
      address: formatPropertyAddress(property.flatNumber, property.address, property.postcode) || 'Not recorded',
      value, debt, ltv: value == null ? null : debt / value,
      rentMonthly: baseRent == null ? null : baseRent + (garageRent ?? 0),
      lender: lenders.join(' / ') || 'None recorded',
      epc: epc(property.epc),
    }
    const overrides = edits.get(row.propertyId) || {}
    for (const key of scheduleEditableKeys) {
      if (!Object.prototype.hasOwnProperty.call(overrides, key)) continue
      const input = overrides[key]
      row[key] = numericKeys.includes(key)
        ? (validScheduleEdit(key, input) ? (key === 'value' ? valuation(input) : amount(input)) : null)
        : clean(input) || 'Not recorded'
    }
    row.ltv = row.value > 0 && row.debt != null ? row.debt / row.value : null
    return row
  })
  const value = total(rows, 'value')
  const debt = total(rows, 'debt')
  return {
    reportingDate,
    scope: companyId == null ? (included.length < selected.length ? 'Selected properties' : 'All recorded properties') : (clean(company?.name) || 'Selected company') + (included.length < selected.length ? ' — Selected properties' : ''),
    rows,
    totals: { address: 'Total (' + rows.length + ')', value, debt, ltv: value > 0 && debt != null ? debt / value : null, rentMonthly: total(rows, 'rentMonthly'), lender: '', epc: '' },
  }
}

export const scheduleCells = row => scheduleColumns.map(({ key }) => {
  if (key === 'ltv') return percent(row[key])
  if (['value', 'debt', 'rentMonthly'].includes(key)) return money(row[key])
  return row[key]
})
