import { BANK_CATEGORIES, normalizeBankCategory, reviewPatchFromDraft } from '../../src/banking.js'
import { resolveLunaProperty } from '../../src/lunaCapabilities.js'

const TREATMENTS = new Set(['auto', 'operating', 'company', 'investor', 'extraction', 'capital', 'liability', 'exclude'])
const FIELDS = new Set(['category', 'property', 'performanceTreatment', 'excludeFromPerformance', 'isTransfer'])
const SELECT = 'id,booked_at,amount,currency,description,counterparty,status,category,is_transfer,category_overridden,property_id,performance_treatment,exclude_from_performance,updated_at'
const record = (value) => value && typeof value === 'object' && !Array.isArray(value)
const has = (value, key) => Object.hasOwn(value, key)
const invalid = (message, status = 400) => Object.assign(new Error(message), { status })
const transactionId = (target) => {
  if (typeof target !== 'string' || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(target)) throw invalid('Select the exact bank transaction ID from bank.transactions or bank.review.')
  return target
}
const categoryId = (value) => {
  if (typeof value !== 'string' || !value.trim()) throw invalid('Specify a supported bank category.')
  const key = value.trim().toLowerCase()
  const category = BANK_CATEGORIES.find(([id, label]) => id === normalizeBankCategory(key) || label.toLowerCase() === key)
  if (!category) throw invalid('Unsupported bank category.')
  return category[0]
}
export function bankReviewPatch(row, raw, portfolio) {
  if (!record(raw) || !Object.keys(raw).length || Object.keys(raw).some((key) => !FIELDS.has(key))) throw invalid('Specify supported bank review fields only.')
  let category = normalizeBankCategory(row.category)
  if (has(raw, 'category')) category = categoryId(raw.category)
  if (has(raw, 'isTransfer')) {
    if (typeof raw.isTransfer !== 'boolean') throw invalid('isTransfer must be true or false.')
    if (raw.isTransfer) {
      if (has(raw, 'category') && category !== 'transfer') throw invalid('Transfer conflicts with requested category.')
      category = 'transfer'
    } else if (category === 'transfer') throw invalid('Choose the replacement category when removing an internal transfer.')
  }
  let propertyId = row.property_id || ''
  if (has(raw, 'property')) {
    if (raw.property === null || raw.property === '') propertyId = ''
    else if (typeof raw.property === 'string') propertyId = String(resolveLunaProperty(portfolio, raw.property).id)
    else throw invalid('Specify a BTL name or null to unlink.')
  }
  let performanceTreatment = row.performance_treatment || 'auto'
  if (has(raw, 'performanceTreatment')) {
    if (!TREATMENTS.has(raw.performanceTreatment)) throw invalid('Unsupported performance treatment.')
    performanceTreatment = raw.performanceTreatment
  }
  let excludeFromPerformance = row.exclude_from_performance === true
  if (has(raw, 'excludeFromPerformance')) {
    if (typeof raw.excludeFromPerformance !== 'boolean') throw invalid('excludeFromPerformance must be true or false.')
    excludeFromPerformance = raw.excludeFromPerformance
  }
  if (category === 'transfer') {
    if (has(raw, 'property') && propertyId) throw invalid('Internal transfers cannot be assigned to a property.')
    if (has(raw, 'performanceTreatment') && performanceTreatment !== 'auto') throw invalid('Internal transfers use automatic cash-flow treatment.')
    if (has(raw, 'category') || has(raw, 'isTransfer')) {
      propertyId = ''
      performanceTreatment = 'auto'
    }
  }
  const canonical = reviewPatchFromDraft({ category, propertyId, performanceTreatment, excludeFromPerformance })
  const patch = {}
  if (has(raw, 'category') || has(raw, 'isTransfer')) Object.assign(patch, { category: canonical.category, category_overridden: canonical.category_overridden, is_transfer: canonical.is_transfer })
  if (has(raw, 'property') || (category === 'transfer' && (has(raw, 'category') || has(raw, 'isTransfer')))) patch.property_id = canonical.property_id
  if (has(raw, 'performanceTreatment') || (category === 'transfer' && (has(raw, 'category') || has(raw, 'isTransfer')))) patch.performance_treatment = canonical.performance_treatment
  if (has(raw, 'excludeFromPerformance')) patch.exclude_from_performance = canonical.exclude_from_performance
  return patch
}
const query = (userId, id) => 'bank_transactions?user_id=eq.' + encodeURIComponent(userId) + '&id=eq.' + encodeURIComponent(id)
const read = async (request, userId, id) => {
  const rows = await request(query(userId, id) + '&select=' + SELECT)
  if (rows?.length !== 1 || !rows[0].updated_at) throw invalid('Bank transaction not found or no longer available.', 409)
  return rows[0]
}
export async function proposeBankReview({ request, userId, portfolio, revision, args }) {
  const id = transactionId(args.target)
  const row = await read(request, userId, id)
  const patch = bankReviewPatch(row, args.data, portfolio)
  if (Object.entries(patch).every(([key, value]) => row[key] === value)) return { unchanged: true, message: 'The bank transaction already has the requested review settings.' }
  const propertyLabel = (id) => portfolio.properties?.find((item) => String(item.id) === id)?.name || id || 'unassigned'
  const label = (key, value) => key === 'property_id' ? propertyLabel(value) : String(value ?? 'none')
  const changes = Object.entries(patch).filter(([key, value]) => row[key] !== value).map(([key, value]) => key + ': ' + label(key, row[key]) + ' → ' + label(key, value))
  return {
    message: 'Confirm bank review for ' + row.description + ' (' + (row.booked_at || 'undated') + ', ' + row.currency + ' ' + row.amount + '):\n' + changes.map((item) => '- ' + item).join('\n') + '\nThis changes reporting metadata only, not the bank amount or transaction.',
    confirmation: { name: 'bank_transaction_review', arguments: { operation: 'bank.transaction.update', target: id, data: args.data }, expectedUpdatedAt: row.updated_at, expectedPortfolioRevision: revision },
  }
}
export async function applyConfirmedBankReview({ request, userId, portfolio, revision, confirmation }) {
  if (confirmation?.arguments?.operation !== 'bank.transaction.update' || confirmation.expectedPortfolioRevision !== revision) throw invalid('The bank review confirmation has expired. Request a new review.', 409)
  const id = transactionId(confirmation.arguments.target)
  const row = await read(request, userId, id)
  if (row.updated_at !== confirmation.expectedUpdatedAt) throw invalid('The bank transaction changed after review. Request a new confirmation.', 409)
  const patch = bankReviewPatch(row, confirmation.arguments.data, portfolio)
  const rows = await request(query(userId, id) + '&updated_at=eq.' + encodeURIComponent(row.updated_at) + '&select=' + SELECT, {
    method: 'PATCH', headers: { prefer: 'return=representation' }, body: JSON.stringify(patch),
  })
  if (rows?.length !== 1 || Object.entries(patch).some(([key, value]) => rows[0][key] !== value)) throw invalid('Bank review could not be verified; refresh before requesting another change.', 409)
  return { message: 'Saved bank review for ' + row.description + ' (' + (row.booked_at || 'undated') + ').', changed: false, bankChanged: true }
}
