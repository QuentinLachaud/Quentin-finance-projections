// Presentation-only geometry. Values remain canonical projection outputs.
export function cashChartScale(values) {
  const valid = values.filter(Number.isFinite)
  const min = Math.min(0, ...valid)
  const max = Math.max(0, ...valid)
  if (min === max) return { min: 0, max: 1, ticks: [0, .25, .5, .75, 1] }
  const raw = (max - min) / 4
  const power = 10 ** Math.floor(Math.log10(raw))
  const step = ([1, 2, 2.5, 5, 10].find(n => n * power >= raw) || 10) * power
  const lo = Math.floor(min / step), hi = Math.ceil(max / step)
  return { min: lo * step, max: hi * step, ticks: Array.from({ length: hi-lo+1 }, (_, i) => (lo+i)*step) }
}
export function chartIndex(fraction, length) {
  return Math.min(Math.max(0, length-1), Math.max(0, Math.round((Number.isFinite(fraction) ? fraction : 0) * Math.max(0,length-1))))
}
export function chartCoordinate(value, scale) {
  return 100 * (scale.max - value) / (scale.max - scale.min)
}
