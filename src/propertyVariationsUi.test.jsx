import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { VariationMenu, VariationEditor, variationPopoverPosition } from './PropertyVariations.jsx'
import app from './App.jsx?raw'

describe('Property variation UI', () => {
  const property = { id: 'p1', name:'BTL1', rent:1000, modelVariations:[{id:'v1',name:'Higher rent',fields:{rent:1500},loans:[]}] }
  it('shows selected variation in the left tray, with accessible expansion', () => {
    const html = renderToStaticMarkup(<VariationMenu property={property} selected="v1" />)
    expect(html).toContain('Higher rent')
    expect(html).toContain('BTL1 variations')
    expect(html).toContain('aria-expanded="false"')
    expect(html).toContain('aria-haspopup="dialog"')
    expect(html).toContain('lucide-refresh-cw')
    expect(html).not.toContain('variation-options')
  })
  it('provides a separate property-model editor and source choice', () => {
    const html = renderToStaticMarkup(<VariationEditor property={property} properties={[property,{id:'p2',name:'BTL2'}]} loans={[]} />)
    expect(html).toContain('Save &amp; select')
    expect(html).toContain('BTL2')
    expect(html).toContain('Higher rent (variation)')
    expect(html).toContain('optgroup')
    expect(html).toContain('Original property, loans and records stay unchanged.')
  })
  it('positions the panel to the right of the switch, with left and viewport fallbacks', () => {
    const panel = {width:320,height:300}
    expect(variationPopoverPosition({left:150,right:180,top:100},panel,{width:1200,height:800})).toEqual({left:188,top:100})
    expect(variationPopoverPosition({left:800,right:830,top:700},panel,{width:900,height:800})).toEqual({left:472,top:492})
    expect(variationPopoverPosition({left:150,right:180,top:700},panel,{width:360,height:740})).toEqual({left:32,top:432})
  })
  it('places the switch in the same row as the existing void and inclusion buttons', () => {
    const row = app.slice(app.indexOf('{calculated.map((p) => <React.Fragment'),app.indexOf('</React.Fragment>)}',app.indexOf('{calculated.map((p) => <React.Fragment')))
    expect(row.indexOf('<VariationMenu')).toBeGreaterThan(row.indexOf('className="property-nav"'))
    expect(row.indexOf('<VariationMenu')).toBeLessThan(row.indexOf('className={`property-nav-void'))
  })
  it('isolates hypothetical values from actual loan, bank and lender report workspaces', () => {
    expect(app).toContain('portfolio={modelPortfolio}')
    expect(app).toContain('portfolio={modelFocusedPortfolio}')
    expect(app).toContain('<BankWorkspace user={user} properties={calculated}')
    expect(app).toContain('<LoansWorkspace loans={state.loans || []} properties={calculated}')
    expect(app).toContain('const summaryScope = reportPropertyScope(state.properties,')
    expect(app).toContain('properties={summaryScope.properties} loans={state.loans || []} tenants={summaryTenants}')
    expect(app).toContain('modelVariations: previousProperty?.modelVariations || []')
  })
})
