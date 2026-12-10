// Only aggregate provider-reported counters; never retain prompts or tool results.
const count = (value) => Number.isSafeInteger(value) && value >= 0 ? value : null
export function createLunaUsage() {
  const totals = { modelCalls: 0, reportedCalls: 0, inputTokens: 0, outputTokens: 0, cachedInputTokens: 0 }
  return {
    started: () => { totals.modelCalls += 1 },
    record: (usage) => {
      const input = count(usage?.input_tokens), output = count(usage?.output_tokens)
      if (input === null || output === null) return
      totals.reportedCalls += 1
      totals.inputTokens += input
      totals.outputTokens += output
      totals.cachedInputTokens += Math.min(input, count(usage?.input_tokens_details?.cached_tokens) ?? 0)
    },
    snapshot: (status) => ({ ...totals, status }),
  }
}
export function formatLunaUsage(usage) {
  if (!usage || count(usage.modelCalls) === null || count(usage.reportedCalls) === null || usage.reportedCalls > usage.modelCalls) return ''
  if (usage.modelCalls === 0) return 'No model calls'
  const calls = usage.modelCalls + ' model call' + (usage.modelCalls === 1 ? '' : 's')
  if (!usage.reportedCalls) return calls + ' · token count unavailable'
  if ([usage.inputTokens, usage.outputTokens, usage.cachedInputTokens].some((value) => count(value) === null)) return calls
  const partial = usage.reportedCalls < usage.modelCalls ? ' · partial usage' : ''
  return calls + ' · ' + usage.inputTokens.toLocaleString('en-GB') + ' input / ' + usage.outputTokens.toLocaleString('en-GB') + ' output tokens'
    + (usage.cachedInputTokens ? ' · ' + usage.cachedInputTokens.toLocaleString('en-GB') + ' cached input' : '') + partial
}
