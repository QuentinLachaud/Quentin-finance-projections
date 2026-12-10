import { describe, it, expect } from 'vitest'
import { createLunaUsage, formatLunaUsage } from './lunaUsage.js'
describe('Luna measured token usage', () => {
  it('reports deterministic zero separately from missing provider measurements', () => {
    const usage = createLunaUsage()
    expect(formatLunaUsage(usage.snapshot('complete'))).toBe('No model calls')
    usage.started()
    expect(formatLunaUsage(usage.snapshot('partial'))).toContain('token count unavailable')
    usage.started()
    usage.record({ input_tokens: 200, output_tokens: 20, input_tokens_details: { cached_tokens: 100 } })
    expect(usage.snapshot('complete')).toEqual({ modelCalls: 2, reportedCalls: 1, inputTokens: 200, outputTokens: 20, cachedInputTokens: 100, status: 'complete' })
    expect(formatLunaUsage(usage.snapshot('complete'))).toContain('partial usage')
  })
})
