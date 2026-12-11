import { createBlankProperty } from './data.js'
import { normalizeLoan, loansForProperty, withPropertyLoans, savePropertyLoans } from './loans.js'

// Variants are financial snapshots, never real properties or real loan records.
export const VARIATION_FIELDS = Object.freeze([
  ['rent', 'Rent / month (£)'], ['latestValuation', 'Valuation (£)'],
  ['purchasePrice', 'Purchase price (£)'], ['homeReportPurchase', 'Home report value (£)'],
  ['factorsFees', 'Factors / month (£)'], ['repairs', 'Repairs / month (£)'],
  ['applianceReserve', 'Appliance reserve / month (£)'], ['legionella', 'Legionella / month (£)'],
  ['gasCertificate', 'Gas certificate / month (£)'], ['eicr', 'EICR / month (£)'],
  ['mortgageAdmin', 'Mortgage administration / month (£)', true], ['voidsOverride', 'Void reserve / month (£)', true],
])
const list = value => Array.isArray(value) ? value : []
const number = value => {
  if (typeof value !== 'number' && typeof value !== 'string') throw new Error('Invalid numeric variation field.')
  const n = Number(value)
  if (!Number.isFinite(n) || n < 0 || n > 1e12) throw new Error('Variation amounts must be finite, non-negative numbers.')
  return n
}
const financeFields = source => Object.fromEntries(VARIATION_FIELDS.map(([key, , optional]) => [
  key, optional && (source[key] == null || source[key] === '') ? (key === 'mortgageAdmin' ? null : '') : number(source[key] ?? 0),
]))
const loanFields = (loan, property, id = loan.id) => {
  const result = {
    id, propertyId: property.id, lender: String(loan.lender || '').slice(0, 120),
    principalAmount: number(loan.principalAmount ?? loan.loanAmount ?? 0), rate: number(loan.rate ?? 0),
    fixedRateMonths: number(loan.fixedRateMonths ?? 0), fixedStartDate: String(loan.fixedStartDate || ''),
    feeMode: loan.feeMode === 'amount' ? 'amount' : 'percent', feeValue: number(loan.feeValue ?? 0),
    addFeeToLoan: loan.addFeeToLoan === true, interestOnly: loan.interestOnly !== false,
    termMonths: number(loan.termMonths ?? 300), ltvBand: number(loan.ltvBand ?? 0),
    qualifyingFinanceBalance: loan.qualifyingFinanceBalance == null || loan.qualifyingFinanceBalance === '' ? '' : number(loan.qualifyingFinanceBalance),
  }
  if (loan.currentBalance != null && loan.currentBalance !== '') result.currentBalance = number(loan.currentBalance)
  if (result.rate > 1 || result.termMonths < 1 || result.fixedRateMonths > 1200 || result.termMonths > 1200) throw new Error('Invalid loan rate or term.')
  return normalizeLoan(result, [property])
}
export const variationsFor = property => list(property?.modelVariations).filter(v => v && typeof v.id === 'string' && v.id && typeof v.name === 'string')

export function newVariation(base, source, loans, name = 'Variation') {
  return {
    id: crypto.randomUUID(), name, fields: financeFields(source),
    loans: loansForProperty(loans, source.id).map(loan => loanFields(loan, base, crypto.randomUUID())),
  }
}
export function normalizeVariation(base, draft) {
  const name = String(draft.name || '').trim()
  if (!name || name.length > 80) throw new Error('Enter a variation name (1–80 characters).')
  if (typeof draft.id !== 'string' || !draft.id) throw new Error('Missing variation identity.')
  if (!Array.isArray(draft.loans) || draft.loans.some(loan => !loan || typeof loan.id !== 'string' || !loan.id)) throw new Error('Invalid variation loan identities.')
  if (!draft.fields || VARIATION_FIELDS.some(([key]) => !Object.hasOwn(draft.fields, key))) throw new Error('Incomplete variation snapshot.')
  const loans = draft.loans.map(loan => loanFields(loan, base))
  if (new Set(loans.map(l => l.id)).size !== loans.length || loans.some(l => !l.id)) throw new Error('Duplicate loan identities.')
  return { id: draft.id, name, fields: financeFields(draft.fields || {}), loans }
}
export function saveVariation(state, propertyId, draft) {
  const base = state.properties.find(p => p.id === propertyId)
  if (!base) throw new Error('Property no longer exists.')
  const variant = normalizeVariation(base, draft)
  const existing = variationsFor(base)
  if (existing.some(v => v.id !== variant.id && v.name.toLowerCase() === variant.name.toLowerCase())) throw new Error('Choose a unique variation name.')
  const modelVariations = existing.some(v => v.id === variant.id) ? existing.map(v => v.id === variant.id ? variant : v) : [...existing, variant]
  return { ...state, properties: state.properties.map(p => p.id === base.id ? { ...p, modelVariations } : p) }
}
export function removeVariation(state, propertyId, variantId) {
  return { ...state, properties: state.properties.map(p => p.id === propertyId ? { ...p, modelVariations: variationsFor(p).filter(v => v.id !== variantId) } : p) }
}
export function selectedVariation(property, selections = {}) {
  return variationsFor(property).find(v => v.id === selections[property.id]) || null
}
export function variationModelProperties(properties, loans, selections = {}) {
  return withPropertyLoans(properties, loans).map(base => {
    const selected = selectedVariation(base, selections)
    if (!selected) return base
    // Malformed stored data must not crash the portfolio or silently alter assumptions.
    try {
      const variant = normalizeVariation(base, selected)
      const model = { ...base, ...variant.fields, modelVariationName: variant.name }
      return withPropertyLoans([model], variant.loans)[0]
    } catch { return { ...base, modelVariationError: true } }
  })
}
export function promoteVariation(state, propertyId, variantId, name) {
  const base = state.properties.find(p => p.id === propertyId)
  const raw = variationsFor(base).find(v => v.id === variantId)
  if (!base || !raw) throw new Error('Variation no longer exists.')
  const label = String(name || '').trim()
  if (!label || label.length > 80 || state.properties.some(p => String(p.name).toLowerCase() === label.toLowerCase())) throw new Error('Enter a unique property name.')
  const variant = normalizeVariation(base, raw)
  // Only physical attributes and model assumptions are copied; no tenancy,
  // account identifiers, compliance evidence, actual expense or timeline links.
  const property = {
    ...createBlankProperty(label), companyId: base.companyId,
    address: base.address || '', postcode: base.postcode || '', flatNumber: base.flatNumber || '',
    areaSqm: base.areaSqm || 0, bedrooms: base.bedrooms || 0, epc: base.epc || '', councilTaxBand: base.councilTaxBand || '',
    ...variant.fields, active: false,
  }
  const loans = variant.loans.map(loan => loanFields(loan, property, crypto.randomUUID()))
  return savePropertyLoans(state, property, loans)
}
