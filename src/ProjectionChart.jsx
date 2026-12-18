import React, { useEffect, useRef, useState } from 'react'
import { currency, shortDate } from './calculations.js'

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

export default function ProjectionChart({ points, metric, perFlat, count, scenarios, scenarioIndex = null }) {
  const mobile = scenarioIndex !== null
  const [width, setWidth] = useState(mobile ? 320 : 900)
  const [selected, setSelected] = useState(null)
  const svgRef = useRef(null)
  useEffect(() => {
    const node = svgRef.current
    if (!node) return
    const measure = () => {
      const next = Math.round(node.getBoundingClientRect().width)
      if (next > 0) setWidth(next)
    }
    measure()
    if (typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(measure)
    observer.observe(node)
    return () => observer.disconnect()
  }, [])
  useEffect(() => setSelected(null), [metric, perFlat, points.length, scenarioIndex])

  if (!points.length) return null
  const divisor = perFlat ? Math.max(1, count) : 1
  const last = points.length - 1
  const activeIndex = Math.min(selected ?? last, last)
  const active = points[activeIndex]
  const visibleIndices = mobile ? [scenarioIndex] : scenarios.map((_, index) => index)
  const valueAt = (point, index) => point.scenarios[index][metric] / divisor
  // A shared scale keeps the scenarios comparable, including on mobile.
  const axis = projectionAxis(points.flatMap(point => point.scenarios.map(scenario => scenario[metric] / divisor)))
  const height = mobile ? 180 : 248
  const pad = { left: mobile ? 52 : 74, right: 16, top: 13, bottom: 30 }
  const plotWidth = Math.max(1, width - pad.left - pad.right)
  const plotHeight = height - pad.top - pad.bottom
  const x = index => pad.left + index / Math.max(1, last) * plotWidth
  const y = value => pad.top + (axis.max - value) / (axis.max - axis.min) * plotHeight
  const pathFor = scenario => points.map((point, index) => (index ? 'L' : 'M') + x(index).toFixed(1) + ',' + y(valueAt(point, scenario)).toFixed(1)).join(' ')
  const yearInterval = Math.max(1, Math.ceil(points.at(-1).month / 12 / Math.max(1, Math.floor(plotWidth / 65))))
  const xTicks = points.map((point, index) => ({ point, index })).filter(({ point, index }) => index === 0 || index === last || (point.month % (12 * yearInterval) === 0 && points.at(-1).month - point.month >= 12 * yearInterval / 2))
  const selectPointer = event => {
    const bounds = event.currentTarget.getBoundingClientRect()
    if (bounds.width > 0) setSelected(projectionIndexAt(event.clientX, bounds.left, bounds.width, points.length))
  }
  const selectKeyboard = event => {
    const next = { ArrowLeft: activeIndex - 1, ArrowDown: activeIndex - 1, ArrowRight: activeIndex + 1, ArrowUp: activeIndex + 1, Home: 0, End: last, PageUp: activeIndex + 12, PageDown: activeIndex - 12 }[event.key]
    if (next === undefined) return
    event.preventDefault()
    setSelected(Math.max(0, Math.min(last, next)))
  }
  const elapsed = projectionElapsed(active.month)
  const accessibleValues = visibleIndices.map(index => scenarios[index].name + ': ' + currency(valueAt(active, index))).join('; ')

  return <div className={'projection-interactive-chart' + (mobile ? ' compact' : '')}>
    <div className="projection-readout">
      <div className="projection-readout-time">
        <strong>{selected === null ? 'At horizon' : elapsed}</strong>
        <small>{selected === null ? elapsed + ' · ' : ''}{shortDate(active.date)}</small>
      </div>
      <div className="projection-readout-values">
        {visibleIndices.map(index => <div key={index} className="projection-readout-item">
          <span><i style={{ background: scenarios[index].colour }} />{scenarios[index].name}</span>
          <strong>{currency(valueAt(active, index))}</strong>
        </div>)}
      </div>
    </div>
    <svg ref={svgRef} className="projection-plot" viewBox={'0 0 ' + width + ' ' + height} role="group" aria-label="Cumulative projection chart">
      {axis.ticks.map(tick => <g key={tick}>
        <line x1={pad.left} x2={width - pad.right} y1={y(tick)} y2={y(tick)} className={tick === 0 ? 'projection-zero-line' : 'projection-grid-line'} />
        <text x={pad.left - 9} y={y(tick) + 4} textAnchor="end">{compactProjectionCurrency(tick)}</text>
      </g>)}
      {xTicks.map(({ point, index }) => <text key={point.month} x={x(index)} y={height - 8} textAnchor="middle">{point.month === 0 ? 'Now' : point.month % 12 === 0 ? point.month / 12 + 'y' : point.month + 'm'}</text>)}
      {visibleIndices.map(index => <path key={index} d={pathFor(index)} fill="none" stroke={scenarios[index].colour} strokeWidth={mobile ? 2.5 : 3} strokeLinecap="round" strokeLinejoin="round" />)}
      {selected !== null && <line x1={x(activeIndex)} x2={x(activeIndex)} y1={pad.top} y2={height - pad.bottom} className="projection-crosshair" />}
      {visibleIndices.map(index => <circle key={index} cx={x(activeIndex)} cy={y(valueAt(active, index))} r={4.5} fill={scenarios[index].colour} className="projection-active-dot" />)}
      <rect className="projection-hit-area" x={pad.left} y={pad.top} width={plotWidth} height={plotHeight} fill="transparent"
        tabIndex={0} role="slider" aria-label="Projection month" aria-valuemin={0} aria-valuemax={points.at(-1).month} aria-valuenow={active.month} aria-valuetext={elapsed + '; ' + accessibleValues}
        onPointerDown={selectPointer}
        onPointerMove={event => { if (event.pointerType !== 'touch' || event.buttons) selectPointer(event) }}
        onPointerLeave={event => { if (event.pointerType !== 'touch') setSelected(null) }}
        onPointerCancel={() => setSelected(null)}
        onKeyDown={selectKeyboard} onBlur={() => setSelected(null)} />
    </svg>
    <div className="projection-interaction-hint">{mobile ? 'Tap or drag to inspect a month' : 'Hover or use arrow keys to inspect a month'}</div>
  </div>
}
