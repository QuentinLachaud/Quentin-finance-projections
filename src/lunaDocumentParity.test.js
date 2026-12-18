import { describe, expect, it } from 'vitest'
import { executePortfolioAction } from './lunaCapabilities.js'
const state = () => ({ settings: { accountType: 'company', companyName: 'Example SPV' }, properties: [{ id: 'p1', name: 'BTL1' }],
  contractors: [{ id: 'c1', name: 'Plumber' }], expenses: [{ id: 'e1', description: 'Gas invoice', property: 'All', amount: -120,
    document: { title: 'Gas invoice', fileName: 'gas.pdf', storagePath: 'user/e1/gas.pdf', mimeType: 'application/pdf', size: 123, type: 'Receipt / invoice', association: { kind: 'unassigned', id: '', label: '' } } }] })
const run = (source, operation, target, data = {}, options = {}) => executePortfolioAction(source, { operation, target, data }, options)
describe('Luna document metadata parity', () => {
  it('finds and edits existing metadata without exposing or modifying storage identity or financial amount', () => {
    const source = state()
    const listed = run(source, 'document.list', null, { query: 'gas' }).result
    expect(listed.total).toBe(1)
    expect(listed.items[0]).not.toHaveProperty('storagePath')
    const updated = run(source, 'document.update', 'gas.pdf', { title: 'Gas safety 2026', fileName: 'Gas safety 2026', type: 'Compliance certificate', contractor: 'Plumber', association: { kind: 'property', property: 'BTL1' } })
    expect(updated.state.expenses[0]).toMatchObject({ property: 'BTL1', amount: -120, document: { fileName: 'Gas safety 2026.pdf', storagePath: 'user/e1/gas.pdf', contractorId: 'c1', type: 'Compliance certificate', association: { kind: 'property', id: 'p1', label: 'BTL1' } } })
    expect(updated.result.entity).not.toHaveProperty('storagePath')
    expect(run(updated.state, 'document.list', 'BTL1').result.total).toBe(1)
    expect(source.expenses[0].document.fileName).toBe('gas.pdf')
  })
  it('rejects invented storage paths, bad associations and binary deletion through the expense API', () => {
    const source = state()
    expect(() => run(source, 'document.update', 'e1', { storagePath: 'fake' })).toThrow(/Unsupported/)
    expect(() => run(source, 'expense.update', 'e1', { document: { storagePath: 'fake' } })).toThrow(/Unsupported/)
    expect(() => run(source, 'expense.create', null, { description: 'fake', document: { storagePath: 'fake' } })).toThrow(/Unsupported/)
    expect(() => run(source, 'expense.delete', 'e1', {}, { confirmed: true })).toThrow(/stored file/)
    expect(() => run(source, 'document.update', 'e1', { association: { kind: 'property', property: 'missing' } })).toThrow(/not found/)
  })
})
