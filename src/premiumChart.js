// Display-only scale: never round or interpolate the underlying projection values.
export function projectionAxis(values) {
  const low = Math.min(0, ...values)
  const high = Math.max(0, ...values)
  const raw = (high - low || 100) / 4
  const power = 10 ** Math.floor(Math.log10(raw))
  const step = [1, 2, 2.5, 5, 10].map(n => n * power).find(n => n >= raw) || 10 * power
  const first = Math.floor(low / step)
  const last = Math.max(first + 1, Math.ceil(high / step))
  const ticks = Array.from({ length: last - first + 1 }, (_, i) => Number(((first + i) * step).toPrecision(12)))
  return { min: ticks[0], max: ticks.at(-1), ticks }
}

export function compactProjectionCurrency(value) {
  const absolute = Math.abs(value)
  const [unit, suffix] = absolute >= 1e9 ? [1e9, 'bn'] : absolute >= 1e6 ? [1e6, 'm'] : absolute >= 1e3 ? [1e3, 'k'] : [1, '']
  return (value < 0 ? '−' : '') + '£' + Number((absolute / unit).toPrecision(6)).toLocaleString('en-GB', { maximumFractionDigits: 6 }) + suffix
}

export function projectionIndexAt(clientX, left, width, count) {
  if (count <= 1 || width <= 0) return 0
  return Math.max(0, Math.min(count - 1, Math.round((clientX - left) / width * (count - 1))))
}

export function projectionElapsed(month) {
  if (!month) return 'Now'
  const years = Math.floor(month / 12)
  const months = month % 12
  return [years ? years + ' year' + (years === 1 ? '' : 's') : '', months ? months + ' month' + (months === 1 ? '' : 's') : ''].filter(Boolean).join(' ')
}

export function chartCoordinate(value, scale) {
  return 100 * (scale.max - value) / (scale.max - scale.min)
}
