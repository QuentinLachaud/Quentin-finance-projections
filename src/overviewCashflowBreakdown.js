// Display-only attribution of the already calculated conservative scenario.
// Company tax and overhead are legal-entity totals, not independent property charges.
const n = (value) => Number.isFinite(Number(value)) ? Number(value) : 0
const fields = ['rent', 'voidLoss', 'fixedCosts', 'management', 'problemBudget', 'companyCosts', 'tax', 'cashflow', 'bankCashflow', 'extractions']

function allocate(total, rows, weight, field) {
  if (!rows.length) return
  const weights = rows.map(weight)
  const sum = weights.reduce((a, b) => a + b, 0)
  let remaining = n(total)
  rows.forEach((row, index) => {
    const share = index === rows.length - 1 ? remaining : n(total) * (sum > 0 ? weights[index] / sum : 1 / rows.length)
    row[field] = share
    remaining -= share
  })
}

function entityRows(portfolio, company, prefix) {
  const s = portfolio.scenarios?.[0] || {}
  const rows = (portfolio.selected || []).map((p, index) => ({
    id: prefix + ':' + (p.id ?? index),
    name: p.name || 'Property',
    void: Boolean(p.simulatedVoid),
    rent: n(p.rent),
    voidLoss: n(p.voids),
    fixedCosts: n(p.fixedCosts),
    problemBudget: n(p.problemBudget),
  }))
  const shared = () => ({
    id: prefix + ':shared', name: company ? (company.name || 'Company') + ' (shared)' : 'Portfolio (shared)',
    shared: true, rent: 0, voidLoss: 0, fixedCosts: 0, problemBudget: 0,
  })
  // A company with no selected properties may still incur overhead or extractions.
  if (!rows.length && [portfolio.companyCosts, portfolio.extractionTotal, s.tax, s.cashflow].some(v => n(v) !== 0)) rows.push(shared())
  allocate(s.management, rows, r => Math.max(0, r.rent - r.voidLoss), 'management')
  allocate(portfolio.companyCosts, rows, () => 1, 'companyCosts')
  allocate(portfolio.extractionTotal, rows, () => 1, 'extractions')
  const preTax = r => r.rent - r.voidLoss - r.fixedCosts - n(r.management) - r.problemBudget - n(r.companyCosts)
  allocate(s.tax, rows, r => Math.max(0, preTax(r)), 'tax')
  rows.forEach(r => {
    r.cashflow = preTax(r) - n(r.tax)
    r.bankCashflow = r.cashflow - n(r.extractions)
  })
  // The model clamps aggregate collected rent at zero. Reconcile exceptional
  // allowance overrides (and legacy incomplete data) without inventing a BTL.
  const totals = { rent: portfolio.rent, voidLoss: s.voidLoss, fixedCosts: portfolio.propertyFixedCosts, management: s.management,
    problemBudget: s.problemBudget, companyCosts: portfolio.companyCosts, tax: s.tax, cashflow: s.cashflow,
    bankCashflow: s.bankCashflow, extractions: portfolio.extractionTotal }
  const remainder = Object.fromEntries(fields.map(k => [k, n(totals[k]) - rows.reduce((sum, r) => sum + n(r[k]), 0)]))
  if (fields.some(k => Math.abs(remainder[k]) > 1e-7)) rows.push({ ...shared(), id: prefix + ':reconciliation', name: 'Portfolio adjustment', ...remainder })
  return rows
}

export function cashflowBreakdown(portfolio) {
  if (Array.isArray(portfolio.byCompany)) {
    return portfolio.byCompany.flatMap(({ company, portfolio: entity }, index) => entityRows(entity, company, 'company:' + (company?.id ?? index)))
  }
  return entityRows(portfolio, null, 'portfolio')
}

export function cashflowBreakdownFor(rows, field) {
  return rows.map(row => ({ ...row, value: n(row[field]) }))
    // Costs are positive magnitudes here; signed net cash flow sorts highest first.
    .sort((a, b) => b.value - a.value || a.name.localeCompare(b.name) || a.id.localeCompare(b.id))
}
