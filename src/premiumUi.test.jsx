import React from 'react'
import { describe, it, expect } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { projectionAxis, chartCoordinate, projectionIndexAt } from './premiumChart.js'
import { ComparisonChart, ScenarioConfirmation } from './PremiumFinancialChart.jsx'
import app from './App.jsx?raw'
import { readFileSync } from 'node:fs'
const styles = readFileSync(new URL('./premiumUi.css', import.meta.url), 'utf8')

describe('premium presentation contracts', () => {
  it.each([[0,0],[-14000,-3000],[12000,19800],[-1200,1700],[.01,.02]])('keeps every value and zero in finite labelled bounds (%s, %s)', (...values) => {
    const scale = projectionAxis(values)
    expect(scale.min).toBeLessThanOrEqual(Math.min(0,...values))
    expect(scale.max).toBeGreaterThanOrEqual(Math.max(0,...values))
    expect(scale.max).toBeGreaterThan(scale.min)
    expect(scale.ticks).toContain(0)
    expect(scale.ticks.length).toBeLessThanOrEqual(7)
    for (const value of values) expect(chartCoordinate(value,scale)).toBeGreaterThanOrEqual(0)
    for (const value of values) expect(chartCoordinate(value,scale)).toBeLessThanOrEqual(100)
  })
  it('clamps pointer inspection to valid months', () => {
    expect([projectionIndexAt(-1,0,1,61),projectionIndexAt(.5,0,1,61),projectionIndexAt(1,0,1,61),projectionIndexAt(2,0,1,61),projectionIndexAt(.5,0,1,1)]).toEqual([0,30,60,60,0])
  })
  it('renders axes, real final values and accessible month control', () => {
    const series = values => values.map((cashPot,month)=>({month,date:new Date(2026,month,1),scenarios:[{cashPot}]}))
    const html = renderToStaticMarkup(<ComparisonChart baseline={series([1000,-2000])} candidate={series([1000,3000])} scenario={0}/>)
    expect(html).toContain('£3,000')
    expect(html).toContain('£2,000')
    expect(html).toContain('£5,000')
    expect(html).toContain('Inspect projected month')
    expect(html).toContain('Feb 2026')
    expect(html).toContain('premium-chart-zero')
    expect(renderToStaticMarkup(<ComparisonChart baseline={[]} candidate={[]} scenario={0}/>)).toContain('chart unavailable')
  })
  it('keeps confirmations scoped to local scenarios', () => {
    const html = renderToStaticMarkup(<ScenarioConfirmation kind="remove" name="Test scenario" onCancel={()=>{}} onConfirm={()=>{}}/>)
    expect(html).toContain('<dialog')
    expect(html).toContain('Test scenario')
    expect(html).toContain('Your live portfolio is unchanged')
    expect(html).toContain('Cancel')
  })
  it('keeps the visual opt-out, unsaved navigation guard and collapsed content inaccessible', () => {
    expect(app).toContain("get('polish') !== '0'")
    expect(app).toContain('if (!discardSingleChanges()) return')
    expect(app).toContain('inert={!expanded}')
    expect(app).toContain('!polished && isCompanyAccount')
    expect(app).toContain('polished ? <div className="ux-scope-bar premium-scope"')
    expect(app).toContain("!modelWorkspace ? ' (model only)' : ''")
    expect(styles).toContain('prefers-reduced-motion: reduce')
    expect(styles).toContain('--premium-motion-fast')
  })
})
