import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { VariationMenu, VariationEditor } from './PropertyVariations.jsx'
import app from './App.jsx?raw'

describe('Property variation UI', () => {
  const property = { id: 'p1', name:'BTL1', rent:1000, modelVariations:[{id:'v1',name:'Higher rent',fields:{rent:1500},loans:[]}] }
  it('shows selected variation in the left tray, with accessible expansion', () => {
    const html = renderToStaticMarkup(<VariationMenu property={property} selected="v1" />)
    expect(html).toContain('Higher rent')
    expect(html).toContain('BTL1 variations')
    expect(html).toContain('aria-expanded="false"')
  })
  it('provides a separate property-model editor and source choice', () => {
    const html = renderToStaticMarkup(<VariationEditor property={property} properties={[property,{id:'p2',name:'BTL2'}]} loans={[]} />)
    expect(html).toContain('Save &amp; select')
    expect(html).toContain('BTL2')
    expect(html).toContain('Original property, loans and records stay unchanged.')
  })
  it('isolates hypothetical values from actual loan, bank and lender report workspaces', () => {
    expect(app).toContain('portfolio={modelPortfolio}')
    expect(app).toContain('portfolio={modelFocusedPortfolio}')
    expect(app).toContain('<BankWorkspace user={user} properties={calculated}')
    expect(app).toContain('<LoansWorkspace loans={state.loans || []} properties={calculated}')
    expect(app).toContain('properties={focusedProperties} loans={state.loans || []} tenants={focusedTenants}')
    expect(app).toContain('modelVariations: previousProperty?.modelVariations || []')
  })
})
