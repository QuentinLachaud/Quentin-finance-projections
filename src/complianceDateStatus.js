import { dateInputValue } from './dateUtils.js'
import { dateOnly } from './notifications.js'
import { propertyMetricSupported } from './propertyDisclosure.js'

const deadlineKeys = new Set(['brokerDate', 'gasExpiry', 'eicrExpiry', 'patExpiry', 'epcExpiry'])

// Compare calendar days, not elapsed hours. The recorded expiry remains valid
// throughout that day; use UK local time for the overdue boundary.
export const isOverdueComplianceDate = (property, key, now = new Date()) => {
  if (!deadlineKeys.has(key) || !propertyMetricSupported(property, key)) return false
  const value = dateInputValue(property?.[key])
  const today = dateOnly(now)
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || !today) return false
  const parsed = new Date(`${value}T00:00:00Z`)
  if (!Number.isFinite(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== value) return false
  return value < today
}
