import { accentOptions } from './preferences.js'

const isRecord = (value) => Boolean(value) && typeof value === 'object' && !Array.isArray(value)

const exactKeys = (value, allowed) => Object.keys(value).every((key) => allowed.includes(key))

export const LUNA_WORKSPACES = Object.freeze({
  overview: 'Overview',
  properties: 'Properties',
  performance: 'Performance',
  loans: 'Loans',
  tenants: 'Tenants',
  contractors: 'Contractors',
  costs: 'Costs & Cash Flows',
  expenses: 'Documents & Expenses',
  banking: 'Banking',
  projections: 'Projections',
  acquisition: 'Acquisition Simulator',
  remortgage: 'Remortgage Simulator',
  compliance: 'Compliance',
  companies: 'Companies',
  company_summary: 'Company Financial Summary',
  companies_house: 'Companies House',
  credentials: 'IDs & Credentials',
  plan: 'Plan & billing',
  settings: null,
})

export const LUNA_WORKSPACE_IDS = Object.freeze(Object.keys(LUNA_WORKSPACES))

export const LUNA_PROPERTY_WORKSPACES = Object.freeze([
  'properties',
  'performance',
  'loans',
  'tenants',
  'contractors',
  'expenses',
  'remortgage',
  'compliance',
])

const companyOnlyWorkspaces = new Set(['companies', 'company_summary', 'companies_house'])
const propertyWorkspaces = new Set(LUNA_PROPERTY_WORKSPACES)

export const ACQUISITION_SIMULATOR_FIELDS = Object.freeze([
  'purchasePrice',
  'appreciationPercent',
  'scenarioIndex',
  'preserveBuffer',
  'includeExtraction',
  'includeRentGrowth',
  'jurisdiction',
  'ltv',
  'adsRate',
  'legalFees',
  'mortgageFee',
  'mortgageFeeAddedToLoan',
])

const finiteInRange = (value, minimum, maximum) => typeof value === 'number'
  && Number.isFinite(value)
  && value >= minimum
  && value <= maximum

export function validateAcquisitionSimulatorFields(rawFields) {
  if (!isRecord(rawFields) || !Object.keys(rawFields).length) {
    throw new Error('Acquisition simulator fields must be a non-empty object.')
  }
  if (!exactKeys(rawFields, ACQUISITION_SIMULATOR_FIELDS)) {
    throw new Error('Unsupported acquisition simulator field.')
  }

  const fields = { ...rawFields }
  for (const key of ['purchasePrice', 'legalFees', 'mortgageFee']) {
    if (key in fields && !finiteInRange(fields[key], key === 'purchasePrice' ? 1 : 0, 100000000)) {
      throw new Error(`Invalid acquisition simulator field: ${key}`)
    }
  }
  for (const key of ['ltv', 'adsRate']) {
    if (key in fields && !finiteInRange(fields[key], 0, 100)) throw new Error(`Invalid acquisition simulator field: ${key}`)
  }
  if ('appreciationPercent' in fields) {
    if (!finiteInRange(fields.appreciationPercent, -20, 30)) throw new Error('Invalid acquisition simulator field: appreciationPercent')
  }
  if ('scenarioIndex' in fields) {
    const scenario = fields.scenarioIndex
    if (!Number.isInteger(scenario) || scenario < 0 || scenario > 2) throw new Error('Invalid acquisition simulator field: scenarioIndex')
    fields.scenarioIndex = scenario
  }
  for (const key of ['preserveBuffer', 'includeExtraction', 'includeRentGrowth', 'mortgageFeeAddedToLoan']) {
    if (key in fields && typeof fields[key] !== 'boolean') throw new Error(`Invalid acquisition simulator field: ${key}`)
  }
  if ('jurisdiction' in fields && !['scotland', 'england-ni', 'wales'].includes(fields.jurisdiction)) {
    throw new Error('Invalid acquisition simulator field: jurisdiction')
  }
  return fields
}

const VIEW_KEYS = ['theme', 'accent', 'advancedPropertyView', 'propertySearch', 'notificationsOpen', 'propertyWorkspaceView', 'scenarioPreviewOpen']
export function validateLunaViewFields(fields) {
  if (!isRecord(fields) || !Object.keys(fields).length || !exactKeys(fields, VIEW_KEYS)) throw new Error('Unsupported Luna view preferences.')
  for (const [key, value] of Object.entries(fields)) {
    if (key === 'theme' && !['dark', 'light'].includes(value)) throw new Error('Invalid theme.')
    if (key === 'accent' && !accentOptions.some((option) => option.id === value)) throw new Error('Invalid accent.')
    if (['advancedPropertyView', 'notificationsOpen'].includes(key) && typeof value !== 'boolean') throw new Error('Invalid view flag: ' + key)
    if (key === 'propertyWorkspaceView' && !['compare', 'single', 'timeline', 'hub'].includes(value)) throw new Error('Invalid property workspace view.')
    if (key === 'scenarioPreviewOpen' && typeof value !== 'boolean') throw new Error('Invalid scenario preview flag.')
    if (key === 'propertySearch' && (typeof value !== 'string' || value.length > 200)) throw new Error('Invalid property search.')
  }
  return { ...fields }
}

// Only actual presentation state, never the user's portfolio, credentials or
// arbitrary text fields from the application. IDs must exist in the live state.
export function sanitizeLunaUiContext(raw, properties = null) {
  if (!isRecord(raw)) return null
  const result = {}
  if (Array.isArray(raw.voidPropertyIds)) {
    const ids = new Set(Array.isArray(properties) ? properties.map((item) => String(item.id)) : [])
    result.voidPropertyIds = [...new Set(raw.voidPropertyIds.filter((id) => typeof id === 'string' && id.length <= 200 && (!Array.isArray(properties) || ids.has(id))))].slice(0, 100)
  }
  for (const key of VIEW_KEYS) {
    if (!Object.hasOwn(raw, key)) continue
    try { Object.assign(result, validateLunaViewFields({ [key]: raw[key] })) } catch { /* ignore malformed client preference */ }
  }
  if (LUNA_WORKSPACE_IDS.includes(raw.currentWorkspace)) result.currentWorkspace = raw.currentWorkspace
  if (typeof raw.selectedPropertyId === 'string' && raw.selectedPropertyId.length <= 200 && (!Array.isArray(properties) || properties.some(p => String(p.id) === raw.selectedPropertyId))) result.selectedPropertyId = raw.selectedPropertyId
  return Object.keys(result).length ? result : null
}
export function applyLunaUiContextActions(context, actions) {
  const next = { ...(context || {}) }
  for (const action of actions) {
    if (action.type === 'set_simulated_void') {
      if (!Array.isArray(next.voidPropertyIds)) continue // cannot infer unrelated toggles
      const ids = new Set(next.voidPropertyIds)
      for (const id of action.propertyIds) action.enabled ? ids.add(id) : ids.delete(id)
      next.voidPropertyIds = [...ids]
    }
    if (action.type === 'clear_simulated_voids') next.voidPropertyIds = []
    if (action.type === 'set_view_preferences') Object.assign(next, action.fields)
    if (action.type === 'navigate') { next.currentWorkspace = action.workspace; delete next.selectedPropertyId }
    if (action.type === 'open_entity') { next.currentWorkspace = action.workspace; next.selectedPropertyId = action.entityId }
  }
  return Object.keys(next).length ? next : null
}

export function validateClientUiAction(rawAction, context = {}) {
  if (!isRecord(rawAction) || typeof rawAction.type !== 'string') throw new Error('Invalid Luna UI action.')

  if (rawAction.type === 'set_simulated_void') {
    if (!exactKeys(rawAction, ['type', 'propertyIds', 'enabled']) || typeof rawAction.enabled !== 'boolean'
      || !Array.isArray(rawAction.propertyIds) || !rawAction.propertyIds.length || rawAction.propertyIds.length > 100
      || rawAction.propertyIds.some((id) => typeof id !== 'string' || !id.trim() || id.length > 200
        || (Array.isArray(context.properties) && !context.properties.some((item) => String(item.id) === id)))) {
      throw new Error('Invalid simulated void selection.')
    }
    return { type: 'set_simulated_void', propertyIds: [...new Set(rawAction.propertyIds)], enabled: rawAction.enabled }
  }
  if (rawAction.type === 'clear_simulated_voids') {
    if (!exactKeys(rawAction, ['type'])) throw new Error('Invalid clear void action.')
    return { type: 'clear_simulated_voids' }
  }
  if (rawAction.type === 'set_view_preferences') {
    if (!exactKeys(rawAction, ['type', 'fields'])) throw new Error('Invalid view preference action.')
    return { type: 'set_view_preferences', fields: validateLunaViewFields(rawAction.fields) }
  }
  if (rawAction.type === 'navigate') {
    if (!exactKeys(rawAction, ['type', 'workspace']) || !LUNA_WORKSPACE_IDS.includes(rawAction.workspace)) {
      throw new Error('Unsupported Luna workspace.')
    }
    if (context.accountType === 'private' && companyOnlyWorkspaces.has(rawAction.workspace)) {
      throw new Error('This workspace is unavailable for private-landlord accounts.')
    }
    return { type: 'navigate', workspace: rawAction.workspace }
  }

  if (rawAction.type === 'open_entity') {
    if (!exactKeys(rawAction, ['type', 'workspace', 'entityType', 'entityId'])
      || rawAction.entityType !== 'property'
      || !propertyWorkspaces.has(rawAction.workspace)
      || typeof rawAction.entityId !== 'string'
      || !rawAction.entityId.trim()) {
      throw new Error('Unsupported Luna entity action.')
    }
    if (Array.isArray(context.properties)
      && !context.properties.some((property) => String(property?.id) === rawAction.entityId)) {
      throw new Error('The Luna entity no longer exists.')
    }
    return { type: 'open_entity', workspace: rawAction.workspace, entityType: 'property', entityId: rawAction.entityId }
  }

  if (rawAction.type === 'set_form_fields') {
    if (!exactKeys(rawAction, ['type', 'form', 'fields']) || rawAction.form !== 'acquisition_simulator') {
      throw new Error('Unsupported Luna form action.')
    }
    return { type: 'set_form_fields', form: 'acquisition_simulator', fields: validateAcquisitionSimulatorFields(rawAction.fields) }
  }

  if (rawAction.type === 'run_existing_simulation') {
    if (!exactKeys(rawAction, ['type', 'simulator']) || rawAction.simulator !== 'acquisition') {
      throw new Error('Unsupported Luna simulation action.')
    }
    return { type: 'run_existing_simulation', simulator: 'acquisition' }
  }

  throw new Error(`Unsupported Luna UI action: ${rawAction.type}`)
}

export const validateClientUiActions = (actions, context = {}) => {
  if (!Array.isArray(actions)) throw new Error('Luna UI actions must be an array.')
  return actions.map((action) => validateClientUiAction(action, context))
}

export function dispatchClientUiActions(rawActions, context = {}, handlers = {}) {
  const accepted = []
  const rejected = []
  const pendingForms = new Map()

  for (const rawAction of Array.isArray(rawActions) ? rawActions : []) {
    let action
    try {
      action = validateClientUiAction(rawAction, context)
    } catch (error) {
      rejected.push({ action: rawAction, error: error.message })
      continue
    }

    accepted.push(action)
    if (action.type === 'set_simulated_void') handlers.setSimulatedVoid?.(action.propertyIds, action.enabled)
    if (action.type === 'clear_simulated_voids') handlers.clearSimulatedVoids?.()
    if (action.type === 'set_view_preferences') handlers.setViewPreferences?.(action.fields)
    if (action.type === 'navigate') handlers.navigateWorkspace?.(action.workspace)
    if (action.type === 'open_entity') handlers.openEntity?.(action)
    if (action.type === 'set_form_fields') {
      pendingForms.set(action.form, action.fields)
      handlers.setFormFields?.(action.form, action.fields)
    }
    if (action.type === 'run_existing_simulation') {
      handlers.runSimulation?.(action.simulator, pendingForms.get('acquisition_simulator') || null)
    }
  }

  return { accepted, rejected }
}
