// @vitest-environment jsdom
import React, { act } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, describe, expect, it } from 'vitest'
import ProjectionChart, { projectionAxis, compactProjectionCurrency, projectionIndexAt, projectionElapsed } from './ProjectionChart.jsx'

globalThis.IS_REACT_ACT_ENVIRONMENT = true

const scenarios = [
  { name: 'Conservative', colour: '#b35c54' },
  { name: 'No voids', colour: '#c78b3e' },
  { name: 'No repairs or voids', colour: '#27795c' },
]
const points = Array.from({ length: 61 }, (_, month) => ({
  month,
  date: new Date(2026, month, 6),
  scenarios: [
    { cashflow: month * -100, cashPot: 10000 + month * -100 },
    { cashflow: month * 200, cashPot: 10000 + month * 200 },
    { cashflow: month * 300, cashPot: 10000 + month * 300 },
  ],
}))

let root, host
function render(props = {}) {
  if (!host) {
    host = document.createElement('div')
    document.body.append(host)
    root = createRoot(host)
  }
  act(() => root.render(<ProjectionChart points={points} scenarios={scenarios} metric="cashflow" count={2} {...props} />))
  return host.querySelector('[role="slider"]')
}
const values = () => Array.from(host.querySelectorAll('.projection-readout-item strong'), node => node.textContent)
const key = (slider, value) => act(() => slider.dispatchEvent(new KeyboardEvent('keydown', { key: value, bubbles: true })))
afterEach(() => {
  if (root) act(() => root.unmount())
  host?.remove()
  root = host = null
})

describe('projection chart display and interaction', () => {
  it('rounds the domain to useful monetary ticks while enclosing the actual data', () => {
    expect(projectionAxis([0, 70754])).toEqual({ min: 0, max: 80000, ticks: [0, 20000, 40000, 60000, 80000] })
    expect(projectionAxis([-18000, 27000])).toEqual({ min: -20000, max: 40000, ticks: [-20000, 0, 20000, 40000] })
    expect(projectionAxis([-123, -2]).max).toBe(0)
    expect(projectionAxis([0, 0]).max).toBeGreaterThan(0)
    expect(compactProjectionCurrency(2500)).toBe('£2.5k')
    expect(compactProjectionCurrency(-50000)).toBe('−£50k')
    expect(compactProjectionCurrency(1250000)).toBe('£1.25m')
  })

  it('snaps to actual monthly points and clamps chart edges', () => {
    expect(projectionIndexAt(200, 100, 400, 61)).toBe(15)
    expect(projectionIndexAt(0, 100, 400, 61)).toBe(0)
    expect(projectionIndexAt(600, 100, 400, 61)).toBe(60)
    expect(projectionElapsed(15)).toBe('1 year 3 months')
  })

  it('shows all three exact horizon values, then scrubs to the selected month', () => {
    const slider = render()
    expect(values()).toEqual(['-£6,000', '£12,000', '£18,000'])
    expect(slider.getAttribute('aria-valuenow')).toBe('60')
    slider.getBoundingClientRect = () => ({ left: 100, width: 400 })
    act(() => slider.dispatchEvent(new MouseEvent('pointermove', { clientX: 200, bubbles: true })))
    expect(slider.getAttribute('aria-valuenow')).toBe('15')
    expect(values()).toEqual(['-£1,500', '£3,000', '£4,500'])
    expect(host.querySelector('.projection-crosshair')).not.toBeNull()
    expect(slider.getAttribute('aria-valuetext')).toContain('1 year 3 months')
    key(slider, 'ArrowRight')
    expect(slider.getAttribute('aria-valuenow')).toBe('16')
    key(slider, 'Home')
    expect(values()).toEqual(['£0', '£0', '£0'])
    key(slider, 'End')
    expect(values()).toEqual(['-£6,000', '£12,000', '£18,000'])
  })

  it('keeps per-flat values and mobile scenario selection correct, with tap interaction', () => {
    const slider = render({ perFlat: true, scenarioIndex: 1 })
    expect(values()).toEqual(['£6,000'])
    slider.getBoundingClientRect = () => ({ left: 0, width: 120 })
    act(() => slider.dispatchEvent(new MouseEvent('pointerdown', { clientX: 24, bubbles: true })))
    expect(values()).toEqual(['£1,200'])
    expect(slider.getAttribute('aria-valuenow')).toBe('12')
    render({ perFlat: true, scenarioIndex: 2 })
    expect(values()).toEqual(['£9,000'])
    render({ metric: 'cashPot', perFlat: true, scenarioIndex: 2 })
    expect(values()).toEqual(['£14,000'])
    render({ metric: 'cashPot', perFlat: true, scenarioIndex: 2, points: points.slice(0, 37) })
    expect(values()).toEqual(['£10,400'])
  })
})
