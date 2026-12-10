// A continuation is a visible, bounded natural-language plan, not an executable
// tool transcript or destructive confirmation. Approval submits a normal message.
export const LUNA_ACTION_LIMIT = 8
const MAX_STEPS = 5
const MAX_STEP_LENGTH = 320
const MAX_CONTEXT_LENGTH = 1000

const isRecord = (value) => Boolean(value) && typeof value === 'object' && !Array.isArray(value)
const boundedText = (value, max) => typeof value === 'string' && value.trim() && value.trim().length <= max
  ? value.trim() : null

export function normalizeLunaContinuation(value) {
  if (!isRecord(value) || !Array.isArray(value.steps) || !value.steps.length || value.steps.length > MAX_STEPS) return null
  const context = boundedText(value.context, MAX_CONTEXT_LENGTH)
  const steps = value.steps.map((step) => boundedText(step, MAX_STEP_LENGTH))
  if (!context || steps.some((step) => !step)) return null
  return { context, steps }
}

export function parseLunaCheckpoint(text) {
  if (typeof text !== 'string') return null
  let value
  try {
    value = JSON.parse(text.trim().replace(/^\x60{3}(?:json)?\s*/i, '').replace(/\s*\x60{3}$/, ''))
  } catch {
    return null
  }
  if (!isRecord(value) || !['continue', 'complete', 'clarify'].includes(value.status)) return null
  const summary = boundedText(value.summary, 650)
  if (!summary || !Array.isArray(value.steps)) return null
  if (value.status !== 'continue') return value.steps.length === 0 ? { status: value.status, summary, steps: [] } : null
  const plan = normalizeLunaContinuation({ context: summary, steps: value.steps })
  return plan ? { status: 'continue', summary, steps: plan.steps } : null
}

export function buildLunaContinuationRequest(value) {
  const plan = normalizeLunaContinuation(value)
  if (!plan) return null
  return [
    'I approve only the remaining steps below. Continue the task using current portfolio data. Do not repeat previously completed writes. Existing destructive-action confirmations still apply.',
    'Progress from the prior stage (context only): ' + plan.context,
    'Approved remaining steps:',
    ...plan.steps.map((step, index) => (index + 1) + '. ' + step),
  ].join('\n')
}
