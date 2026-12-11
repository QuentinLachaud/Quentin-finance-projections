import React from 'react'
import { describe, expect, it } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { AttentionCentre, OperationalDiary, PropertyHub, ScenarioPreview } from './PortfolioExperience.jsx'
import { createPortfolioCompany } from './multiCompany.js'
const noop = () => {}
describe('consolidated workspace presentation', () => {
  it('renders an empty property hub without crashing', () => {
    expect(renderToStaticMarkup(<PropertyHub property={null} properties={[]} tenants={[]} loans={[]} expenses={[]} />)).toContain('No properties added yet')
  })
  it('shows genuine overdue dates even if financial inclusion is off', () => {
    const markup=renderToStaticMarkup(<OperationalDiary properties={[{id:'p',name:'BTL',active:false,gasExpiry:'2000-01-01'}]} onOpen={noop}/>)
    expect(markup).toContain('overdue')
    expect(markup).toContain('Gas certificate')
  })
  it('does not invent a vacancy or obligation for an empty account', () => {
    expect(renderToStaticMarkup(<AttentionCentre properties={[]} tenants={[]} portfolio={{count:0,extraCashNeeded:0}} onOpen={noop} onDiary={noop}/>)).toContain('No recorded items require attention')
  })
  it('renders a reversible scenario preview for an empty portfolio', () => {
    const markup=renderToStaticMarkup(<ScenarioPreview properties={[]} companies={[createPortfolioCompany('a')]} settings={{accountType:'company',bufferMonths:6}} currentVoids={[]} includedIds={[]} onClose={noop}/>)
    expect(markup).toContain('Nothing is saved')
    expect(markup).toContain('Reset preview')
  })
})
