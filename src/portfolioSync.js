export const serverVersionIsNewer = (remoteUpdatedAt, localUpdatedAt) => {
  const remote = Date.parse(remoteUpdatedAt || '')
  const local = Date.parse(localUpdatedAt || '')
  if (!Number.isFinite(remote)) return false
  if (!Number.isFinite(local)) return true
  if (remote !== local) return remote > local
  // PostgreSQL timestamps retain microseconds; Date.parse truncates to milliseconds.
  const fraction = value => (String(value).match(/\\.(\\d+)(?:Z|[+-]\\d{2}(?::?\\d{2})?)$/i)?.[1] || '').padEnd(9, '0').slice(0, 9)
  return fraction(remoteUpdatedAt) > fraction(localUpdatedAt)
}

export const mergeRemotePortfolio = (current, remote) => {
  if (!remote || typeof remote !== 'object') return current
  if (!current || typeof current !== 'object') return remote
  return {
    ...current,
    ...remote,
    settings: { ...(current.settings || {}), ...(remote.settings || {}) },
  }
}
