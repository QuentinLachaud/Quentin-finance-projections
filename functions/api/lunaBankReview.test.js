import { describe, expect, it, vi } from 'vitest'
import { bankReviewPatch, proposeBankReview, applyConfirmedBankReview } from './_lunaBankReview.js'
const id = '12345678-1234-1234-1234-123456789abc'
const revision = '2026-12-10T10:00:00Z'
const portfolio = { properties: [{ id: 'p1', name: 'BTL1' }] }
const row = () => ({ id, description: 'Plumber', booked_at: '2026-12-01', currency: 'GBP', amount: -100, category: 'other', is_transfer: false, category_overridden: false, property_id: null, performance_treatment: 'auto', exclude_from_performance: false, updated_at: revision })
describe('Luna bank review', () => {
  it('uses canonical review semantics and only changes requested metadata', () => {
    expect(bankReviewPatch(row(), { category: 'Repairs & maintenance', property: 'BTL1' }, portfolio)).toEqual({ category: 'repairs', category_overridden: true, is_transfer: false, property_id: 'p1' })
    expect(bankReviewPatch(row(), { excludeFromPerformance: true }, portfolio)).toEqual({ exclude_from_performance: true })
    expect(() => bankReviewPatch(row(), { amount: -5 }, portfolio)).toThrow(/supported/)
    expect(() => bankReviewPatch(row(), { property: 'missing' }, portfolio)).toThrow(/not found/)
    expect(() => bankReviewPatch(row(), { isTransfer: true, property: 'BTL1' }, portfolio)).toThrow(/Internal transfers/)
    expect(() => bankReviewPatch({ ...row(), category: 'transfer' }, { property: 'BTL1' }, portfolio)).toThrow(/Internal transfers/)
    expect(() => bankReviewPatch(row(), { category: ' ' }, portfolio)).toThrow(/category/)
    expect(() => bankReviewPatch(row(), { performanceTreatment: 'financing' }, portfolio)).toThrow(/Unsupported performance treatment/)
    expect(bankReviewPatch(row(), { category: 'mortgage', performanceTreatment: 'auto' }, portfolio)).toMatchObject({ category: 'mortgage', performance_treatment: 'auto' })
  })
  it('proposes a review without writing and updates only the exact same-user revision upon confirmation', async () => {
    let current = row()
    const request = vi.fn(async (path, options) => {
      expect(path).toContain('user_id=eq.user-1')
      expect(path).toContain('id=eq.' + id)
      if (!options) return [current]
      expect(path).toContain('updated_at=eq.')
      expect(options.method).toBe('PATCH')
      current = { ...current, ...JSON.parse(options.body), updated_at: '2026-12-10T10:01:00Z' }
      return [current]
    })
    const proposal = await proposeBankReview({ request, userId: 'user-1', portfolio, revision, args: { target: id, data: { category: 'repairs', property: 'BTL1' } } })
    expect(request).toHaveBeenCalledOnce()
    expect(proposal.message).toContain('Plumber')
    const result = await applyConfirmedBankReview({ request, userId: 'user-1', portfolio, revision, confirmation: proposal.confirmation })
    expect(result.bankChanged).toBe(true)
    expect(current.amount).toBe(-100)
    expect(current.property_id).toBe('p1')
    expect(current.category).toBe('repairs')
    await expect(applyConfirmedBankReview({ request, userId: 'user-1', portfolio, revision, confirmation: proposal.confirmation })).rejects.toThrow(/changed after review/)
    expect(request.mock.calls.filter(([, options]) => options?.method === 'PATCH')).toHaveLength(1)
  })
  it('rejects a changed portfolio or non-UUID transaction before issuing an update', async () => {
    const request = vi.fn(async () => [row()])
    await expect(proposeBankReview({ request, userId: 'user-1', portfolio, revision, args: { target: 'Plumber', data: { category: 'repairs' } } })).rejects.toThrow(/exact bank transaction ID/)
    expect(request).not.toHaveBeenCalled()
    const proposal = await proposeBankReview({ request, userId: 'user-1', portfolio, revision, args: { target: id, data: { category: 'repairs' } } })
    await expect(applyConfirmedBankReview({ request, userId: 'user-1', portfolio, revision: 'different', confirmation: proposal.confirmation })).rejects.toThrow(/expired/)
    expect(request).toHaveBeenCalledOnce()
  })
})
