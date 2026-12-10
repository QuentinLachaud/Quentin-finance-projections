// Single-writer portfolio persistence. Never acknowledge a newer edit with an older write.
import { mergeRemotePortfolio, serverVersionIsNewer } from './portfolioSync.js'

const object = value => value !== null && typeof value === 'object' && !Array.isArray(value)
const keys = (...values) => [...new Set(values.flatMap(value => Object.keys(value || {})))]
export function sameValue(a, b) {
  if (Object.is(a, b)) return true
  if (Array.isArray(a) && Array.isArray(b)) return a.length === b.length && a.every((v, i) => sameValue(v, b[i]))
  if (!object(a) || !object(b)) return false
  return keys(a, b).every(key => sameValue(a[key], b[key]))
}
const sameIds = (...arrays) => arrays.every(a => Array.isArray(a) && a.length === arrays[0].length &&
  a.every((v, i) => object(v) && typeof v.id === 'string' && v.id && v.id === arrays[0][i]?.id)) &&
  new Set(arrays[0].map(v => v.id)).size === arrays[0].length

// Merge independent edits. Never silently decide which conflicting value wins.
// Reordering, insertion and deletion in the same collection are treated conservatively.
export function mergePortfolioEdits(base, local, remote, preference = null) {
  const conflicts = []
  function merge(b, l, r, path) {
    if (sameValue(l, b)) return r
    if (sameValue(r, b) || sameValue(l, r)) return l
    if (object(b) && object(l) && object(r)) {
      return Object.fromEntries(keys(b, l, r).map(key => [key, merge(b[key], l[key], r[key], [...path, key])]).filter(([, v]) => v !== undefined))
    }
    if (sameIds(b, l, r)) return l.map((v, i) => merge(b[i], v, r[i], [...path, v.id]))
    conflicts.push(path.join('.') || 'portfolio')
    return preference === 'server' ? r : l
  }
  return { portfolio: merge(base, local, remote, []), conflicts }
}

// Store only changed fields, in a per-account, per-tab session journal. No credentials,
// tenant records, document/expense contents or account identifiers are copied to storage.
// If any change is sensitive we decline the WHOLE journal, rather than recover a
// partial financial transaction (e.g. a loan edit without its matching history event).
const privateKey = key => /^(credentials|tenants|contractors|expenses|tenant.*|.*password.*|.*secret.*|.*token.*|.*credential.*|.*api.?key.*|.*account.?number.*|.*policy.?number.*|mortgageNumber|depositRegistrationNumber|email|phone|address|postcode|flatNumber|landlordRegistration|notes|description|document|storagePath)$/i.test(key)
const dangerousKey = key => ['__proto__', 'prototype', 'constructor'].includes(key)
const privateValue = value => Array.isArray(value) ? value.some(privateValue) : object(value) &&
  Object.entries(value).some(([key, v]) => dangerousKey(key) || (privateKey(key) && v !== '' && v != null) || privateValue(v))
const validSegment = segment => typeof segment === 'string' ? !dangerousKey(segment) :
  object(segment) && typeof segment.id === 'string' && segment.id.length > 0
const privatePath = path => path.some(segment => typeof segment === 'string' && privateKey(segment))
export function makeRecoveryDraft(base, local) {
  const patches = []
  function diff(b, l, path) {
    if (sameValue(b, l)) return
    if (object(b) && object(l)) {
      keys(b, l).forEach(key => diff(b[key], l[key], [...path, key]))
    } else if (sameIds(b, l)) {
      l.forEach((v, i) => diff(b[i], v, [...path, { id: v.id }]))
    } else {
      patches.push({ path, before: b, after: l })
    }
  }
  diff(base, local, [])
  if (!patches.length) return null
  if (patches.some(p => !p.path.length || p.path.some(s => !validSegment(s)) || privatePath(p.path) || privateValue(p.before) || privateValue(p.after))) return null
  return { schema: 1, patches }
}

function atPath(root, path, replacement, write = false) {
  const [segment, ...rest] = path
  if (!path.length) return write ? replacement : root
  if (!validSegment(segment)) throw new Error('Invalid draft path')
  if (typeof segment === 'string') {
    if (!object(root)) throw new Error('Draft parent no longer exists')
    const value = atPath(root[segment], rest, replacement, write)
    if (!write) return value
    const copy = { ...root }
    if (value === undefined) delete copy[segment]
    else copy[segment] = value
    return copy
  }
  if (!Array.isArray(root)) throw new Error('Draft collection no longer exists')
  const index = root.findIndex(value => value?.id === segment.id)
  if (index < 0) throw new Error('Draft record no longer exists')
  const value = atPath(root[index], rest, replacement, write)
  if (!write) return value
  return root.map((item, i) => i === index ? value : item)
}

export function restoreRecoveryDraft(server, draft) {
  if (draft?.schema !== 1 || !Array.isArray(draft.patches) || !draft.patches.length) throw new Error('Invalid portfolio draft')
  let base = server, local = server
  for (const p of draft.patches) {
    if (!Array.isArray(p.path) || !p.path.length || p.path.some(s => !validSegment(s)) || privatePath(p.path) || privateValue(p.before) || privateValue(p.after)) throw new Error('Invalid portfolio draft')
    const current = atPath(server, p.path)
    // A write may have succeeded even though the page closed before its response.
    if (sameValue(current, p.after)) continue
    base = atPath(base, p.path, p.before, true)
    local = atPath(local, p.path, p.after, true)
  }
  return { base, local }
}

export function createPortfolioSaveQueue({ read, write, onState, onStatus, journal }) {
  let base, latest, version = '', inFlight = null, active = true, ready = false
  let conflict = null, recoveryBlocked = false, failed = false, retrying = false
  const dirty = () => ready && (!sameValue(base, latest) || recoveryBlocked)
  const notify = status => { if (active) onStatus(status) }
  const publish = next => { latest = next; if (active) onState(next) }
  const clearJournal = () => { try { journal?.remove() } catch { /* Storage unavailable. */ } }
  const persist = () => {
    if (!active || recoveryBlocked) return
    try {
      const draft = makeRecoveryDraft(base, latest)
      if (draft) journal?.set(draft)
      else clearJournal()
    } catch { clearJournal() }
  }

  function adoptRemote(row, preference = null) {
    const remote = mergeRemotePortfolio(base, row.portfolio)
    const merged = mergePortfolioEdits(base, latest, remote, preference)
    if (merged.conflicts.length && !preference) {
      conflict = row
      notify('conflict')
      return false
    }
    base = remote
    version = row.version
    conflict = null
    publish(merged.portfolio)
    persist()
    return true
  }

  async function drain() {
    let rebases = 0
    while (active && dirty() && !conflict && !recoveryBlocked && !failed) {
      const snapshot = latest
      notify('saving')
      try {
        const result = await write(snapshot, version)
        if (!active) return
        if (result.conflict) {
          if (++rebases > 3) throw new Error('Too many concurrent saves')
          const row = await read()
          if (!active) return
          if (!row?.version) throw new Error('Could not read the latest portfolio')
          if (!adoptRemote(row)) return
          continue
        }
        if (!result.version) throw new Error('Save was not acknowledged')
        base = snapshot
        version = result.version
        persist()
      } catch {
        if (!active) return
        failed = true
        notify('error')
        return
      }
    }
    if (active && !dirty() && !conflict) {
      clearJournal()
      notify('saved')
    }
  }

  function flush() {
    if (!active || !ready || conflict || recoveryBlocked || failed) return Promise.resolve(false)
    if (!inFlight) {
      // Start on a microtask so inFlight is assigned before any synchronous callback.
      inFlight = Promise.resolve().then(drain).finally(() => { inFlight = null })
    }
    return inFlight.then(() => !dirty() && !conflict)
  }

  function hydrate(raw, normalized, revision) {
    ready = true
    base = raw || {}
    latest = normalized
    version = revision || ''
    let draft
    try { draft = journal?.get() } catch { /* Storage unavailable. */ }
    if (draft) {
      try {
        const recovered = restoreRecoveryDraft(normalized, draft)
        base = recovered.base
        latest = recovered.local
        const merged = mergePortfolioEdits(base, latest, normalized)
        if (merged.conflicts.length) {
          conflict = { portfolio: normalized, version }
          publish(latest)
          notify('conflict')
          return
        }
        base = normalized
        latest = merged.portfolio
      } catch {
        recoveryBlocked = true
        publish(normalized)
        notify('recovery')
        return
      }
    }
    publish(latest)
    persist()
    if (dirty()) { notify('saving'); void flush() }
    else notify('saved')
  }

  function edit(next) {
    if (!active || !ready || !next || sameValue(latest, next)) return
    latest = next
    // Preserve the original journal while a recovered conflict awaits a decision.
    if (!recoveryBlocked) persist()
    if (conflict) { notify('conflict'); return }
    if (recoveryBlocked) { notify('recovery'); return }
    if (failed) { notify('error'); return }
    notify('saving')
    void flush()
  }

  async function sync() {
    if (!active || !ready || dirty() || inFlight || retrying || conflict || failed) return
    try {
      const row = await read()
      // An edit or save may have started while the read was in progress.
      if (!active || dirty() || inFlight || retrying || conflict || failed) return
      acceptRemote(row)
    } catch { /* A failed read must not change the displayed portfolio. */ }
  }

  function acceptRemote(row) {
    if (!active || !ready || !row?.portfolio || !row.version || dirty() || inFlight || conflict || failed) return false
    if (!serverVersionIsNewer(row.version, version)) return false
    base = mergeRemotePortfolio(base, row.portfolio)
    version = row.version
    publish(base)
    notify('saved')
    return true
  }

  async function retry(preference = null) {
    if (!active || !ready || recoveryBlocked || inFlight || retrying) return false
    if (conflict && !preference) return false
    retrying = true
    notify('saving')
    try {
      const row = await read()
      if (!active) return false
      if (version && !row?.version) throw new Error('Latest portfolio unavailable')
      if (row?.version && (conflict || row.version !== version)) {
        // If the remote revision changed again, require a fresh conflict decision.
        const decision = conflict && row.version !== conflict.version ? null : preference
        if (!adoptRemote(row, decision)) return false
      }
      failed = false
      return await flush()
    } catch {
      failed = true
      notify(conflict ? 'conflict' : 'error')
      return false
    } finally { retrying = false }
  }

  function discardUnrecoverableDraft() {
    if (!recoveryBlocked) return
    recoveryBlocked = false
    clearJournal()
    persist()
    void flush()
  }

  return { hydrate, edit, flush, sync, acceptRemote, retry, discardUnrecoverableDraft,
    hasPending: () => dirty() || Boolean(inFlight) || Boolean(conflict) || retrying,
    clearJournal,
    dispose: () => { active = false },
  }
}
