import { afterEach, describe, expect, it, vi } from 'vitest'
import { onRequestPost } from './luna.js'

const call = (operation, target, data) => ({
  output: [{ type: 'function_call', name: 'portfolio_action', call_id: 'call-1', arguments: JSON.stringify({ operation, target, data }) }],
})
const answer = (value) => ({ output: [{ type: 'message', content: [{ type: 'output_text', text: value }] }] })
const property = {
  id: 'p1', name: 'BTL1', address: '130 Kelvinhaugh Street', active: true,
  rent: 1500, factorsAccountNumber: '', depositScheme: 'SafeDeposits Scotland', depositRegistrationNumber: '',
}
const base = () => ({
  properties: [structuredClone(property)],
  loans: [], tenants: [], propertyTimelineEvents: [], settings: {},
})
const run = async (fetchImpl, message = 'Update BTL1') => {
  vi.stubGlobal('fetch', fetchImpl)
  const response = await onRequestPost({
    request: new Request('https://portfolio.test/api/luna', {
      method: 'POST',
      headers: { authorization: 'Bearer signed-in-user', 'content-type': 'application/json' },
      body: JSON.stringify(typeof message === 'string' ? { message } : message),
    }),
    env: { SUPABASE_URL: 'https://supabase.test', SUPABASE_PUBLISHABLE_KEY: 'public', OPENAI_API_KEY: 'server-only' },
  })
  return { status: response.status, body: await response.json() }
}

afterEach(() => vi.unstubAllGlobals())

describe('Luna authenticated writes and concurrent state', () => {
  it('uses a version-checked update, returns saved values and stops duplicate client saves', async () => {
    const calls = []
    let modelCall = 0
    const fetchMock = vi.fn(async (url, options = {}) => {
      const href = String(url)
      calls.push([href, options])
      if (href.endsWith('/auth/v1/user')) return Response.json({ id: 'user-1' })
      if (href.includes('/rest/v1/portfolio_states?') && !options.method)
        return Response.json([{ portfolio: base(), updated_at: '2026-10-10T10:00:00.000Z' }])
      if (href.includes('/rest/v1/portfolio_states?') && options.method === 'PATCH') {
        const sent = JSON.parse(options.body)
        return Response.json([{ portfolio: sent.portfolio, updated_at: '2026-10-10T10:01:00.000Z' }])
      }
      if (href.endsWith('/responses')) return Response.json(modelCall++ === 0
        ? call('property.update', 'BTL1', { factorsAccountNumber: '99530067' })
        : answer('Updated factors account 99530067.'))
      throw new Error('Unexpected upstream request: ' + href)
    })
    const { status, body } = await run(fetchMock)
    expect(status).toBe(200)
    expect(body.changed).toBe(true)
    expect(body.updatedAt).toBe('2026-10-10T10:01:00.000Z')
    expect(body.portfolio.properties[0].factorsAccountNumber).toBe('99530067')
    const patch = calls.find(([, options]) => options.method === 'PATCH')
    expect(patch[0]).toContain('updated_at=eq.')
    expect(patch[1].headers.prefer).toBe('return=representation')
    expect(JSON.parse(patch[1].body).portfolio.properties[0].rent).toBe(1500)
  })

  it('fails safely if the portfolio changed since Luna read it', async () => {
    let modelCall = 0
    const fetchMock = vi.fn(async (url, options = {}) => {
      const href = String(url)
      if (href.endsWith('/auth/v1/user')) return Response.json({ id: 'user-1' })
      if (href.includes('/rest/v1/portfolio_states?') && !options.method)
        return Response.json([{ portfolio: base(), updated_at: '2026-10-10T10:00:00.000Z' }])
      if (href.includes('/rest/v1/portfolio_states?') && options.method === 'PATCH') return Response.json([])
      if (href.endsWith('/responses')) {
        modelCall++
        return Response.json(call('property.update', 'BTL1', { factorsAccountNumber: '99530067' }))
      }
      throw new Error('Unexpected request')
    })
    const { status, body } = await run(fetchMock)
    expect(status).toBe(409)
    expect(body.error).toMatch(/another tab or device/)
    expect(modelCall).toBe(1)
  })

  it('saves a multi-property batch only once and does not save if a nested step is invalid', async () => {
    const operations = [
      { operation: 'property.update', target: 'BTL1', data: { factorsAccountNumber: '99530067' } },
      { operation: 'property.update', target: 'MISSING', data: { depositRegistrationNumber: 'DPC421785' } },
    ]
    let writes = 0
    const fetchMock = vi.fn(async (url, options = {}) => {
      const href = String(url)
      if (href.endsWith('/auth/v1/user')) return Response.json({ id: 'user-1' })
      if (href.includes('/rest/v1/portfolio_states?') && !options.method)
        return Response.json([{ portfolio: base(), updated_at: '2026-10-10T10:00:00.000Z' }])
      if (href.includes('/rest/v1/portfolio_states?') && options.method) { writes++; return Response.json([]) }
      if (href.endsWith('/responses')) return Response.json(call('portfolio.batch', null, { actions: operations }))
      throw new Error('Unexpected request')
    })
    const { status, body } = await run(fetchMock)
    expect(status).toBe(500)
    expect(body.error).toMatch(/not found or ambiguous/)
    expect(writes).toBe(0)
  })
})

describe('Luna recoverable tool failures', () => {
  it('returns actionable validation feedback to the model and retries without saving rejected changes', async () => {
    let modelCall = 0
    let writes = 0
    const fetchMock = vi.fn(async (url, options = {}) => {
      const href = String(url)
      if (href.endsWith('/auth/v1/user')) return Response.json({ id: 'user-1' })
      if (href.includes('/rest/v1/portfolio_states?') && !options.method)
        return Response.json([{ portfolio: base(), updated_at: '2026-10-10T10:00:00.000Z' }])
      if (href.includes('/rest/v1/portfolio_states?') && options.method === 'PATCH') {
        writes++
        return Response.json([{ portfolio: JSON.parse(options.body).portfolio, updated_at: '2026-10-10T10:01:00.000Z' }])
      }
      if (href.endsWith('/responses')) {
        const step = modelCall++
        if (step === 0) return Response.json(call('property.update', 'BTL1', { nonexistentField: 1000 }))
        if (step === 1) {
          const feedback = JSON.parse(JSON.parse(options.body).input.at(-1).output)
          expect(feedback).toMatchObject({ ok: false, code: 'invalid_action', retryable: true })
          expect(feedback.error).toMatch(/Unsupported property field/)
          return Response.json(call('property.update', 'BTL1', { rent: 1100 }))
        }
        return Response.json(answer('Rent updated.'))
      }
      throw new Error('Unexpected request')
    })
    const { status, body } = await run(fetchMock, 'Lower BTL1 rent to 1100')
    expect(status).toBe(200)
    expect(writes).toBe(1)
    expect(body.portfolio.properties[0].rent).toBe(1100)
  })

  it('returns persisted changes if a later tool repeatedly fails', async () => {
    let modelCall = 0
    let writes = 0
    const fetchMock = vi.fn(async (url, options = {}) => {
      const href = String(url)
      if (href.endsWith('/auth/v1/user')) return Response.json({ id: 'user-1' })
      if (href.includes('/rest/v1/portfolio_states?') && !options.method)
        return Response.json([{ portfolio: base(), updated_at: '2026-10-10T10:00:00.000Z' }])
      if (href.includes('/rest/v1/portfolio_states?') && options.method === 'PATCH') {
        writes++
        return Response.json([{ portfolio: JSON.parse(options.body).portfolio, updated_at: '2026-10-10T10:01:00.000Z' }])
      }
      if (href.endsWith('/responses')) return Response.json(modelCall++ === 0
        ? call('property.update', 'BTL1', { rent: 1100 })
        : call('property.update', 'MISSING', { rent: 1200 }))
      throw new Error('Unexpected request')
    })
    const { status, body } = await run(fetchMock, 'Update several properties')
    expect(status).toBe(200)
    expect(writes).toBe(1)
    expect(body.changed).toBe(true)
    expect(body.portfolio.properties[0].rent).toBe(1100)
    expect(body.message).toContain('Remaining request not completed')
  })
})


describe('Luna approved continuation checkpoints', () => {
  const checkpoint = (summary, steps, status = 'continue') => answer(JSON.stringify({ status, summary, steps }))
  const version = '2026-10-10T10:00:00.000Z'
  const nextVersion = '2026-10-10T10:01:00.000Z'

  it('pauses after eight action rounds, keeps persisted changes and produces a tool-disabled remaining plan', async () => {
    let modelCalls = 0
    let writes = 0
    let current = base()
    const fetchMock = vi.fn(async (url, options = {}) => {
      const href = String(url)
      if (href.endsWith('/auth/v1/user')) return Response.json({ id: 'user-1' })
      if (href.includes('/rest/v1/portfolio_states?') && !options.method)
        return Response.json([{ portfolio: current, updated_at: writes ? nextVersion : version }])
      if (href.includes('/rest/v1/portfolio_states?') && options.method === 'PATCH') {
        writes++
        current = JSON.parse(options.body).portfolio
        return Response.json([{ portfolio: current, updated_at: nextVersion }])
      }
      if (href.endsWith('/responses')) {
        const request = JSON.parse(options.body)
        const round = modelCalls++
        if (round === 0) return Response.json(call('property.update', 'BTL1', { rent: 1100 }))
        if (round < 8) return Response.json(call('property.get', 'BTL1', null))
        expect(request.tool_choice).toBe('none')
        expect(request.instructions).toContain('Never include previously successful writes as steps')
        expect(request.input.some((entry) => entry.type === 'function_call_output' && entry.output.includes('Updated BTL1'))).toBe(true)
        return Response.json(checkpoint('The rent update is complete; factor fees remain.', ['Set BTL1 factors fees to £105 per month.', 'Verify the updated monthly cash flow.']))
      }
      throw new Error('Unexpected request')
    })
    const { status, body } = await run(fetchMock, 'Set BTL1 rent to 1100 and factors fees to 105, then verify cash flow.')
    expect(status).toBe(200)
    expect(modelCalls).toBe(9)
    expect(writes).toBe(1)
    expect(body.changed).toBe(true)
    expect(body.portfolio.properties[0].rent).toBe(1100)
    expect(body.updatedAt).toBe(nextVersion)
    expect(body.message).toContain('Updated BTL1: rent.')
    expect(body.message).toContain('Proposed remaining steps')
    expect(body.continuation.steps).toEqual(['Set BTL1 factors fees to £105 per month.', 'Verify the updated monthly cash flow.'])
    expect(body.continuation.context).toContain('Updated BTL1: rent.')
    expect(body.confirmation).toBeUndefined()
  })

  it.each([
    ['finished', checkpoint('The current rent is £1,500.', [], 'complete'), 'The current rent is £1,500.'],
    ['clarification', checkpoint('Which mortgage should I compare?', [], 'clarify'), 'Which mortgage should I compare?'],
    ['malformed', answer('Not a valid plan'), 'could not generate a reliable remaining plan'],
    ['unexpected tool call', call('property.update', 'BTL1', { rent: 100 }), 'could not generate a reliable remaining plan'],
  ])('handles a %s checkpoint without executing anything further', async (_label, finalResponse, expected) => {
    let modelCalls = 0
    const fetchMock = vi.fn(async (url, options = {}) => {
      const href = String(url)
      if (href.endsWith('/auth/v1/user')) return Response.json({ id: 'user-1' })
      if (href.includes('/rest/v1/portfolio_states?') && !options.method)
        return Response.json([{ portfolio: base(), updated_at: version }])
      if (href.endsWith('/responses')) {
        const round = modelCalls++
        if (round < 8) return Response.json(call('property.get', 'BTL1', null))
        expect(JSON.parse(options.body).tool_choice).toBe('none')
        return Response.json(finalResponse)
      }
      throw new Error('Unexpected request: ' + href)
    })
    const { status, body } = await run(fetchMock, 'Review the property and my portfolio in detail.')
    expect(status).toBe(200)
    expect(modelCalls).toBe(9)
    expect(body.changed).toBe(false)
    expect(body.portfolio).toBeNull()
    expect(body.message).toContain(expected)
    expect(body.continuation).toBeUndefined()
    expect(body.confirmation).toBeUndefined()
    expect(fetchMock.mock.calls.some(([, options]) => ['POST', 'PATCH'].includes(options?.method) && options?.body?.includes('"portfolio":'))).toBe(false)
  })

  it('still requires separate destructive confirmation on an approved continuation request', async () => {
    let modelCalls = 0
    const fetchMock = vi.fn(async (url, options = {}) => {
      const href = String(url)
      if (href.endsWith('/auth/v1/user')) return Response.json({ id: 'user-1' })
      if (href.includes('/rest/v1/portfolio_states?') && !options.method)
        return Response.json([{ portfolio: base(), updated_at: version }])
      if (href.endsWith('/responses')) {
        modelCalls++
        return Response.json(call('property.delete', 'BTL1', null))
      }
      throw new Error('Unexpected write: ' + href)
    })
    const { status, body } = await run(fetchMock, 'I approve only the remaining steps below. Delete BTL1.')
    expect(status).toBe(200)
    expect(modelCalls).toBe(1)
    expect(body.changed).toBe(false)
    expect(body.confirmation.arguments.operation).toBe('property.delete')
  })
})


describe('Luna actual provider usage', () => {
  it('reports zero model calls for a deterministic read and aggregates measured model tokens for a multi-round request', async () => {
    let round = 0
    const fetchMock = vi.fn(async (url) => {
      const href = String(url)
      if (href.endsWith('/auth/v1/user')) return Response.json({ id: 'user-1' })
      if (href.includes('/rest/v1/portfolio_states?')) return Response.json([{ portfolio: base(), updated_at: '2026-10-10T10:00:00Z' }])
      if (href.endsWith('/responses')) {
        const response = round++ === 0 ? call('property.get', 'BTL1', null) : answer('Here is the portfolio context.')
        return Response.json({ ...response, usage: { input_tokens: 100, output_tokens: 20, input_tokens_details: { cached_tokens: 50 } } })
      }
      throw new Error('Unexpected request')
    })
    const deterministic = await run(fetchMock, 'What is BTL1 rent?')
    expect(deterministic.body.usage).toMatchObject({ modelCalls: 0, inputTokens: 0, outputTokens: 0, status: 'complete' })
    const model = await run(fetchMock, 'Review all relevant portfolio context')
    expect(model.body.usage).toEqual({ modelCalls: 2, reportedCalls: 2, inputTokens: 200, outputTokens: 40, cachedInputTokens: 100, status: 'complete' })
  })
})

describe('Luna revision-bound confirmations', () => {
  it('rejects stale, missing-revision and replayed confirmations before writing', async () => {
    let current = base()
    let revision = '2026-10-10T10:00:00.000Z'
    let writes = 0
    const fetchMock = vi.fn(async (url, options = {}) => {
      const href = String(url)
      if (href.endsWith('/auth/v1/user')) return Response.json({ id: 'user-1' })
      if (href.includes('/rest/v1/portfolio_states?') && !options.method)
        return Response.json([{ portfolio: current, updated_at: revision }])
      if (href.includes('/rest/v1/portfolio_states?') && options.method === 'PATCH') {
        writes++
        current = JSON.parse(options.body).portfolio
        revision = '2026-10-10T10:02:00.000Z'
        return Response.json([{ portfolio: current, updated_at: revision }])
      }
      if (href.endsWith('/responses')) return Response.json(call('property.delete', 'BTL1', null))
      throw new Error('Unexpected request')
    })
    const proposed = await run(fetchMock, 'Delete BTL1')
    expect(proposed.body.confirmation.expectedUpdatedAt).toBe(revision)
    const stale = proposed.body.confirmation
    revision = '2026-10-10T10:01:00.000Z'
    expect((await run(fetchMock, { confirmation: stale })).status).toBe(409)
    expect((await run(fetchMock, { confirmation: { name: stale.name, arguments: stale.arguments } })).status).toBe(409)
    expect(writes).toBe(0)
    const fresh = (await run(fetchMock, 'Delete BTL1')).body.confirmation
    const saved = await run(fetchMock, { confirmation: fresh })
    expect(saved.status).toBe(200)
    expect(saved.body.portfolio.properties).toEqual([])
    expect(writes).toBe(1)
    expect((await run(fetchMock, { confirmation: fresh })).status).toBe(409)
    expect(writes).toBe(1)
  })
})


describe('Luna continuation revision safety', () => {
  it('rejects a stale approved stage before spending model tokens or writing', async () => {
    const fetchMock = vi.fn(async (url, options = {}) => {
      const href = String(url)
      if (href.endsWith('/auth/v1/user')) return Response.json({ id: 'user-1' })
      if (href.includes('/rest/v1/portfolio_states?') && !options.method)
        return Response.json([{ portfolio: base(), updated_at: '2026-10-10T10:01:00Z' }])
      throw new Error('Unexpected model or write: ' + href)
    })
    const result = await run(fetchMock, { message: 'Continue with the approved update.', continuationRevision: '2026-10-10T10:00:00Z' })
    expect(result.status).toBe(409)
    expect(result.body.error).toContain('portfolio changed')
    expect(fetchMock).toHaveBeenCalledTimes(2)
  })
})
