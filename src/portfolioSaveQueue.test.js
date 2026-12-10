import { describe, expect, it, vi } from 'vitest'
import { createPortfolioSaveQueue, makeRecoveryDraft, mergePortfolioEdits, restoreRecoveryDraft } from './portfolioSaveQueue.js'
import { serverVersionIsNewer } from './portfolioSync.js'

const version = n => '2026-12-09T16:00:00.' + String(n).padStart(6, '0') + 'Z'
const base = () => ({ settings: { bufferMonths: 6 }, properties: [{ id: 'a', rent: 1000, repairs: 65 }, { id: 'b', rent: 1500 }] })
function harness(initial = base()) {
  let row = { portfolio: initial, version: version(1) }, revision = 1, current = initial, status, stored = null
  const read = vi.fn(async () => row)
  const write = vi.fn(async (portfolio, expected) => {
    if (expected !== row.version) return { conflict: true }
    row = { portfolio, version: version(++revision) }
    return { version: row.version }
  })
  const journal = { get: () => stored, set: d => { stored = JSON.parse(JSON.stringify(d)) }, remove: () => { stored = null } }
  const queue = createPortfolioSaveQueue({ read, write, journal, onState: s => { current = s }, onStatus: s => { status = s } })
  queue.hydrate(initial, initial, row.version)
  return { queue, read, write, journal, current: () => current, status: () => status, row: () => row, remote: portfolio => { row = { portfolio, version: version(++revision) }; return row } }
}
const editRent = (state, rent) => ({ ...state, properties: state.properties.map(p => p.id === 'a' ? { ...p, rent } : p) })
const editBuffer = (state, bufferMonths) => ({ ...state, settings: { ...state.settings, bufferMonths } })
const deferred = () => { let resolve; const promise = new Promise(r => { resolve = r }); return { promise, resolve } }

describe('single-writer save queue', () => {
  it('persists immediately and serializes an edit arriving during the first write', async () => {
    const h = harness(), gate = deferred()
    h.write.mockImplementationOnce(async (snapshot, expected) => {
      await gate.promise
      expect(expected).toBe(version(1))
      const row = h.remote(snapshot)
      return { version: row.version }
    })
    h.queue.edit(editRent(base(), 1100))
    expect(h.queue.hasPending()).toBe(true)
    expect(h.journal.get()).not.toBeNull()
    await Promise.resolve()
    h.queue.edit(editRent(base(), 1200))
    expect(h.write).toHaveBeenCalledTimes(1)
    gate.resolve()
    expect(await h.queue.flush()).toBe(true)
    expect(h.write).toHaveBeenCalledTimes(2)
    expect(h.write.mock.calls[1][1]).toBe(version(2))
    expect(h.row().portfolio.properties[0].rent).toBe(1200)
    expect(h.status()).toBe('saved')
    expect(h.journal.get()).toBeNull()
  })
  it('automatically merges independent cross-device edits', async () => {
    const h = harness()
    h.remote(editBuffer(base(), 9))
    h.queue.edit(editRent(base(), 1100))
    expect(await h.queue.flush()).toBe(true)
    expect(h.row().portfolio.settings.bufferMonths).toBe(9)
    expect(h.row().portfolio.properties[0].rent).toBe(1100)
    expect(h.current()).toEqual(h.row().portfolio)
  })
  it('blocks overlapping edits until an explicit choice, keeping unrelated changes', async () => {
    const h = harness()
    h.remote(editBuffer(editRent(base(), 1300), 9))
    h.queue.edit(editRent(base(), 1100))
    expect(await h.queue.flush()).toBe(false)
    expect(h.status()).toBe('conflict')
    expect(h.queue.hasPending()).toBe(true)
    expect(h.row().portfolio.properties[0].rent).toBe(1300)
    expect(await h.queue.retry()).toBe(false)
    expect(await h.queue.retry('local')).toBe(true)
    expect(h.row().portfolio.properties[0].rent).toBe(1100)
    expect(h.row().portfolio.settings.bufferMonths).toBe(9)
  })
  it('supports keeping server conflicts without dropping unrelated local changes', async () => {
    const h = harness()
    h.remote(editRent(base(), 1300))
    h.queue.edit(editBuffer(editRent(base(), 1100), 8))
    await h.queue.flush()
    expect(await h.queue.retry('server')).toBe(true)
    expect(h.row().portfolio.properties[0].rent).toBe(1300)
    expect(h.row().portfolio.settings.bufferMonths).toBe(8)
  })
  it('does not let a stale conflict decision overwrite a newer remote revision', async () => {
    const h = harness()
    h.remote(editRent(base(), 1300))
    h.queue.edit(editRent(base(), 1100))
    await h.queue.flush()
    h.remote(editRent(base(), 1400))
    expect(await h.queue.retry('local')).toBe(false)
    expect(h.status()).toBe('conflict')
    expect(h.row().portfolio.properties[0].rent).toBe(1400)
  })
  it('preserves the latest edit after network failure and retries', async () => {
    const h = harness()
    h.write.mockRejectedValueOnce(new Error('offline'))
    h.queue.edit(editRent(base(), 1100))
    expect(await h.queue.flush()).toBe(false)
    expect(h.status()).toBe('error')
    h.queue.edit(editRent(base(), 1200))
    expect(h.journal.get()).not.toBeNull()
    expect(await h.queue.retry()).toBe(true)
    expect(h.row().portfolio.properties[0].rent).toBe(1200)
  })
  it('handles a committed write whose response was lost', async () => {
    const h = harness()
    h.write.mockImplementationOnce(async snapshot => { h.remote(snapshot); throw new Error('response lost') })
    h.queue.edit(editRent(base(), 1100))
    await h.queue.flush()
    expect(await h.queue.retry()).toBe(true)
    expect(h.write).toHaveBeenCalledTimes(1)
    expect(h.status()).toBe('saved')
  })
  it('does not apply a remote read or Luna result over a pending local edit', async () => {
    const h = harness(), gate = deferred(), save = deferred()
    h.read.mockImplementationOnce(() => gate.promise)
    const sync = h.queue.sync()
    h.write.mockImplementationOnce(async snapshot => { await save.promise; return { version: h.remote(snapshot).version } })
    h.queue.edit(editRent(base(), 1100))
    const remote = { portfolio: editRent(base(), 1400), version: version(2) }
    expect(h.queue.acceptRemote(remote)).toBe(false)
    gate.resolve(remote)
    await sync
    save.resolve()
    await h.queue.flush()
    expect(h.row().portfolio.properties[0].rent).toBe(1100)
  })
  it('recovers a session draft on reload and keeps independent server changes', async () => {
    const h = harness()
    const draft = makeRecoveryDraft(base(), editRent(base(), 1100))
    const remote = editBuffer(base(), 8)
    h.remote(remote)
    h.queue.dispose()
    h.journal.set(draft)
    const queue = createPortfolioSaveQueue({ read: h.read, write: h.write, journal: h.journal, onState: () => {}, onStatus: () => {} })
    queue.hydrate(remote, remote, h.row().version)
    expect(await queue.flush()).toBe(true)
    expect(h.row().portfolio.properties[0].rent).toBe(1100)
    expect(h.row().portfolio.settings.bufferMonths).toBe(8)
  })
  it('blocks a draft targeting a deleted record rather than recreating it', () => {
    const h = harness()
    const draft = makeRecoveryDraft(base(), editRent(base(), 1100))
    h.journal.set(draft)
    const remote = { ...base(), properties: [base().properties[1]] }
    let status
    const queue = createPortfolioSaveQueue({ read: h.read, write: h.write, journal: h.journal, onState: () => {}, onStatus: s => { status = s } })
    queue.hydrate(remote, remote, version(2))
    expect(status).toBe('recovery')
    expect(queue.hasPending()).toBe(true)
    expect(h.journal.get()).not.toBeNull()
    expect(h.write).not.toHaveBeenCalled()
  })
})

describe('merge and recovery primitives', () => {
  it('merges independent fields on the same property and protects structural changes', () => {
    const b = base(), local = editRent(b, 1100)
    const remote = { ...b, properties: [{ ...b.properties[0], repairs: 80 }, b.properties[1]] }
    expect(mergePortfolioEdits(b, local, remote).portfolio.properties[0]).toEqual({ id: 'a', rent: 1100, repairs: 80 })
    expect(mergePortfolioEdits(b, local, { ...b, properties: [b.properties[1]] }).conflicts).toEqual(['properties'])
  })
  it('never copies credentials or mixed sensitive edits into the recovery journal', () => {
    const b = { ...base(), credentials: [{ id: 'secret', value: 'private-value' }] }
    const draft = makeRecoveryDraft(b, editRent(b, 1100))
    expect(JSON.stringify(draft)).not.toContain('private-value')
    expect(makeRecoveryDraft(b, { ...editRent(b, 1100), credentials: [{ id: 'secret', value: 'new-secret' }] })).toBeNull()
    expect(makeRecoveryDraft(b, { ...b, properties: [{ ...b.properties[0], mortgageNumber: 'private-id' }, b.properties[1]] })).toBeNull()
  })
  it('does not recover part of an atomic sensitive edit', () => {
    const b = base()
    expect(makeRecoveryDraft(b, { ...editRent(b, 1100), tenants: [{ id: 't1', email: 'private@example.test' }] })).toBeNull()
  })
  it('recovers patches by stable record ID, even after server reordering', () => {
    const b = base(), draft = makeRecoveryDraft(b, editRent(b, 1100))
    const reordered = { ...b, properties: [...b.properties].reverse() }
    const recovered = restoreRecoveryDraft(reordered, JSON.parse(JSON.stringify(draft)))
    expect(recovered.local.properties.map(p => p.rent)).toEqual([1500, 1100])
  })
  it('compares database versions at microsecond resolution', () => {
    expect(serverVersionIsNewer(version(2), version(1))).toBe(true)
    expect(serverVersionIsNewer(version(1), version(2))).toBe(false)
  })
})
