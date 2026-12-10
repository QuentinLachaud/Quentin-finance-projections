import { resolveLunaProperty } from './lunaCapabilities.js'
import {
  LUNA_PROPERTY_WORKSPACES,
  LUNA_WORKSPACE_IDS,
  LUNA_WORKSPACES,
  validateAcquisitionSimulatorFields,
  validateClientUiActions,
  sanitizeLunaUiContext,
} from './lunaUiActions.js'

export const LUNA_UI_OPERATIONS = Object.freeze([
  'workspace.open',
  'property.open',
  'acquisition.simulate',
  'void.set',
  'void.clear',
  'view.get',
  'view.set',
])

const clean = (value) => String(value ?? '').trim()
const isRecord = (value) => Boolean(value) && typeof value === 'object' && !Array.isArray(value)

const workspaceLabel = (workspace) => LUNA_WORKSPACES[workspace] || 'Settings'

export function executeLunaUiOperation(portfolio = {}, rawArgs = {}, uiContext = null) {
  if (!isRecord(rawArgs)
    || Object.keys(rawArgs).some((key) => !['operation', 'workspace', 'target', 'data'].includes(key))
    || typeof rawArgs.operation !== 'string'
    || typeof rawArgs.workspace !== 'string'
    || (rawArgs.target != null && typeof rawArgs.target !== 'string')
    || (rawArgs.data != null && !isRecord(rawArgs.data))) {
    throw new Error('Invalid Luna UI operation payload.')
  }
  const operation = clean(rawArgs.operation)
  const workspace = clean(rawArgs.workspace)
  const target = rawArgs.target == null ? '' : clean(rawArgs.target)
  const data = rawArgs.data && typeof rawArgs.data === 'object' && !Array.isArray(rawArgs.data) ? rawArgs.data : {}
  const accountType = portfolio?.settings?.accountType || 'company'

  if (!LUNA_UI_OPERATIONS.includes(operation)) throw new Error(`Unsupported Luna UI operation: ${operation}`)

  if (operation === 'view.get') {
    if (target || Object.keys(data).length) throw new Error('View context takes no target or fields.')
    const current = sanitizeLunaUiContext(uiContext, portfolio.properties || [])
    return { ok: true, message: current ? 'Read the current local view and any queued changes.' : 'Current local view unavailable.', context: current, actions: [] }
  }

  if (operation === 'void.set') {
    if (Object.keys(data).some((key) => !['enabled', 'properties'].includes(key)) || typeof data.enabled !== 'boolean') throw new Error('Specify enabled true or false for simulated voids.')
    if (target && data.properties) throw new Error('Use a single target or a properties list, not both.')
    const references = data.properties ?? (target ? [target] : [])
    if (!Array.isArray(references) || !references.length || references.length > 100 || references.some((ref) => typeof ref !== 'string' || !ref.trim())) throw new Error('Specify one or more exact BTL references.')
    const properties = [...new Map(references.map((ref) => { const property = resolveLunaProperty(portfolio, ref); return [property.id, property] })).values()]
    const actions = validateClientUiActions([{ type: 'set_simulated_void', propertyIds: properties.map((item) => String(item.id)), enabled: data.enabled }], { properties: portfolio.properties || [] })
    return { ok: true, message: 'Queued temporary void ' + (data.enabled ? 'on' : 'off') + ' for ' + properties.map((item) => item.name).join(', ') + '. Stored rent and tenant records unchanged.', actions }
  }

  if (operation === 'void.clear') {
    if (target || Object.keys(data).length) throw new Error('Clear all simulated voids takes no target or fields.')
    return { ok: true, message: 'Queued clearing of all temporary voids. Stored rent unchanged.', actions: [{ type: 'clear_simulated_voids' }] }
  }

  if (operation === 'view.set') {
    if (target) throw new Error('View preferences do not accept an entity target.')
    const actions = validateClientUiActions([{ type: 'set_view_preferences', fields: data }], { accountType })
    return { ok: true, message: 'Queued view preferences: ' + Object.keys(data).join(', ') + '.', actions }
  }

  if (operation === 'workspace.open') {
    if (target || Object.keys(data).length) throw new Error('Workspace navigation does not accept a target or data.')
    const actions = validateClientUiActions([{ type: 'navigate', workspace }], { accountType })
    return { ok: true, message: `Opened ${workspaceLabel(workspace)}.`, actions }
  }

  if (operation === 'property.open') {
    if (!LUNA_PROPERTY_WORKSPACES.includes(workspace)) throw new Error('That workspace does not support property selection.')
    if (Object.keys(data).length) throw new Error('Property navigation does not accept form data.')
    const property = resolveLunaProperty(portfolio, target)
    if (property.id == null || !clean(property.id)) throw new Error('The resolved property has no stable identifier.')
    const actions = validateClientUiActions([
      { type: 'navigate', workspace },
      { type: 'open_entity', workspace, entityType: 'property', entityId: String(property.id) },
    ], { accountType, properties: portfolio.properties || [] })
    return {
      ok: true,
      message: `Opened ${workspaceLabel(workspace)} for ${property.name || property.address || property.id}.`,
      property: { id: property.id, name: property.name || '' },
      actions,
    }
  }

  if (workspace !== 'acquisition' || target) throw new Error('Acquisition simulation must target the Acquisition Simulator.')
  const fields = validateAcquisitionSimulatorFields(data)
  const actions = validateClientUiActions([
    { type: 'navigate', workspace: 'acquisition' },
    { type: 'set_form_fields', form: 'acquisition_simulator', fields },
    { type: 'run_existing_simulation', simulator: 'acquisition' },
  ], { accountType })
  return {
    ok: true,
    message: `Opened Acquisition Simulator${fields.purchasePrice ? ` with a £${fields.purchasePrice.toLocaleString('en-GB')} purchase price` : ''} and recalculated the scenario.`,
    actions,
  }
}

export { LUNA_WORKSPACE_IDS }
