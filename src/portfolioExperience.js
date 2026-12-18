import { calculatePortfolio } from './calculations.js'
import { calculateMultiCompanyPortfolio } from './multiCompany.js'
import { applySimulatedVoids } from './voidSimulation.js'
import { complianceDiaryItems, dateOnly, daysBetweenDateOnly } from './notifications.js'

export const UX_GROUPS = [
  ['Overview', ['Overview']],
  ['Portfolio', ['Properties', 'Companies', 'Tenants', 'Contractors', 'Compliance', 'Documents & Expenses', 'Portfolio Schedule']],
  ['Finances', ['Banking', 'Loans', 'Costs & Cash Flows', 'Company Financial Summary']],
  ['Planning', ['Performance', 'Projections', 'Acquisition Simulator', 'Remortgage Simulator']],
  ['Account', ['Companies House', 'IDs & Credentials', 'Plan & billing']],
]

export function uxGroups(navigation) {
  const groups = UX_GROUPS.map(([label, names]) => ({
    label, items: names.flatMap(name => navigation.filter(item => item[0] === name)),
  })).filter(group => group.items.length)
  // New destinations must never disappear from the consolidated navigation.
  const assigned = new Set(groups.flatMap(group => group.items.map(item => item[0])))
  const remaining = navigation.filter(item => !assigned.has(item[0]))
  return remaining.length ? [...groups, { label: 'More', items: remaining }] : groups
}

export function operationalDiary(properties, now = new Date()) {
  const today = dateOnly(now)
  // Financial inclusion is not a legal-compliance setting.
  return complianceDiaryItems(properties.map(p => ({ ...p, active: true })))
    .map(item => ({ ...item, daysUntil: daysBetweenDateOnly(today, item.dueDate),
      urgency: item.dueDate < today ? 'overdue' : item.notifyFrom <= today ? 'due' : 'future' }))
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate) || a.propertyName.localeCompare(b.propertyName))
}

export function attentionItems(properties, tenants, portfolio, now = new Date()) {
  const today = dateOnly(now)
  const items = operationalDiary(properties, now).filter(item => item.urgency !== 'future')
  for (const property of properties) {
    const records = tenants.filter(t => String(t.propertyId) === String(property.id))
    const live = records.filter(t => (!dateOnly(t.moveIn) || dateOnly(t.moveIn) <= today) && (!dateOnly(t.moveOut) || dateOnly(t.moveOut) > today))
    // Without a recorded tenancy we cannot infer a vacancy.
    if (records.length && !live.length && records.some(t => dateOnly(t.moveOut) && dateOnly(t.moveOut) <= today)) {
      items.push({ key: 'vacancy:' + property.id, type: 'tenancy', propertyId: property.id, propertyName: property.name,
        label: 'No current tenancy recorded', urgency: 'due', dueDate: today, daysUntil: 0 })
    }
    for (const tenant of live) {
      const dueDate = dateOnly(tenant.moveOut)
      const daysUntil = daysBetweenDateOnly(today, dueDate)
      if (daysUntil !== null && daysUntil >= 0 && daysUntil <= 30) items.push({
        key: 'moveout:' + tenant.id, type: 'tenancy', propertyId: property.id, propertyName: property.name,
        label: 'Tenancy ending', urgency: 'due', dueDate, daysUntil })
    }
  }
  if (portfolio.count > 0 && portfolio.extraCashNeeded > 0) items.push({
    key: 'buffer', type: 'buffer', label: 'Cash buffer below target', propertyName: 'Included portfolio',
    urgency: 'due', dueDate: today, daysUntil: 0 })
  return items.sort((a,b) => (a.urgency === 'overdue' ? 0 : 1) - (b.urgency === 'overdue' ? 0 : 1)
    || a.dueDate.localeCompare(b.dueDate) || a.key.localeCompare(b.key))
}

export function previewPortfolio({ properties, companies, settings, voidIds = [], rentPercent = 0, ratePoints = 0, now = new Date() }) {
  const rentMultiplier = 1 + Math.max(-20, Math.min(20, Number(rentPercent) || 0)) / 100
  const rateShock = Math.max(-2, Math.min(3, Number(ratePoints) || 0)) / 100
  const modelSettings = { ...settings, rateShock: (Number(settings.rateShock) || 0) + rateShock }
  const adjusted = applySimulatedVoids(properties.map(property => ({
    ...property, rent: Math.max(0, (Number(property.rent) || 0) * rentMultiplier),
  })), voidIds)
  const adjustedCompanies = companies.map(company => ({
    ...company, settings: { ...company.settings,
      ...(Object.hasOwn(company.settings || {}, 'rateShock') ? { rateShock: (Number(company.settings.rateShock) || 0) + rateShock } : {}) },
  }))
  return settings.accountType === 'private'
    ? calculatePortfolio(adjusted, modelSettings, now)
    : calculateMultiCompanyPortfolio(adjusted, adjustedCompanies, modelSettings, now)
}

export function lastCompleteComparison(points, todayMonth) {
  const known = value => typeof value === 'number' && Number.isFinite(value)
  const point = [...points].filter(p => p.date < todayMonth && known(p.actualBankCashflow) && known(p.monthlyCashflow))
    .sort((a,b) => b.date.localeCompare(a.date))[0]
  return point ? { date: point.date, expected: point.monthlyCashflow, actual: point.actualBankCashflow,
    variance: point.actualBankCashflow - point.monthlyCashflow } : null
}

export function mobileWorkspace(section) {
  const label = UX_GROUPS.find(([, names]) => names.includes(section))?.[0]
  return ({ Overview: 'Overview', Portfolio: 'Properties', Finances: 'Banking', Planning: 'Projections' })[label] || 'More'
}

// Offsets are percentages / percentage points; never modify saved settings.
export function scenarioOffsets(value = {}) {
  const bounded = (input, min, max) => typeof input === 'number' && Number.isFinite(input) ? Math.min(max, Math.max(min, input)) : 0
  return { rate: bounded(value?.rate, -2, 3), rent: bounded(value?.rent, -20, 20), growth: bounded(value?.growth, -3, 5), appreciation: bounded(value?.appreciation, -5, 5) }
}

export function scenarioInputs(properties, settings, offsets) {
  const d = scenarioOffsets(offsets)
  return {
    properties: properties.map(p => ({ ...p, rent: (Number(p.rent) || 0) * (1 + d.rent / 100) })),
    settings: { ...settings, rateShock: (Number(settings.rateShock) || 0) + d.rate / 100,
      rentGrowthRate: Math.max(-.99, (Number(settings.rentGrowthRate) || 0) + d.growth / 100),
      appreciationRate: Math.max(-.99, (Number(settings.appreciationRate) || 0) + d.appreciation / 100) },
  }
}

// Reconcile the existing engine outputs without changing projection maths.
export function projectionBreakdown(point, openingCash) {
  const retainedCash = point.cashPot - openingCash
  return { ...point, retainedCash, extractedCash: point.cashflow - retainedCash,
    principal: point.totalGain - point.cashflow - point.appreciation }
}

// An explicit document association always wins over older name-based metadata.
// Name fallback is available only for legacy entries with a unique property name.
export function propertyHubExpenses(expenses, property, properties) {
  if (!property) return []
  return expenses.filter(entry => {
    const association = entry.document?.association
    if (association && typeof association === 'object') {
      return association.kind === 'property' && String(association.id ?? '') === String(property.id)
    }
    const id = entry.document?.propertyId ?? entry.propertyId
    if (id != null && id !== '') return String(id) === String(property.id)
    const name = String(property.name ?? '').trim().toLowerCase()
    return Boolean(name) && String(entry.property ?? '').trim().toLowerCase() === name
      && properties.filter(p => String(p.name ?? '').trim().toLowerCase() === name).length === 1
  })
}
