// @vitest-environment jsdom
import React, { act, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import ContractorsWorkspace from './ContractorsWorkspace.jsx'
import { contractorStatus, createBlankContractor, groupContractors, normalizeContractor, toggleContractorStatus } from './contractors.js'
import { executePortfolioAction } from './lunaCapabilities.js'

const properties = [{ id: 'p1', name: 'BTL1' }, { id: 'p2', name: 'BTL2' }]
const make = (name, overrides = {}) => normalizeContractor({
  id: name, name, phone: '07000000000', trade: 'Plumber', propertyIds: ['p1'],
  tagIds: ['repair'], lastJobMonth: 6, lastJobYear: 2026, notes: 'Keep notes', ...overrides,
}, properties)

describe('contractor status domain', () => {
  it('defaults legacy and invalid records safely and round-trips a single status', () => {
    expect(contractorStatus({})).toBe('standard')
    expect(createBlankContractor().status).toBe('standard')
    expect(normalizeContractor({ status: 'invalid' }).status).toBe('standard')
    for (const status of ['standard', 'starred', 'blacklisted']) {
      expect(normalizeContractor(JSON.parse(JSON.stringify(make('Sam', { status }))), properties).status).toBe(status)
    }
  })
  it('requires reversing a status before selecting its mutually exclusive alternative', () => {
    expect(toggleContractorStatus({}, 'starred')).toBe('starred')
    expect(toggleContractorStatus({}, 'blacklisted')).toBe('blacklisted')
    expect(toggleContractorStatus({ status: 'starred' }, 'blacklisted')).toBe('starred')
    expect(toggleContractorStatus({ status: 'blacklisted' }, 'starred')).toBe('blacklisted')
    expect(toggleContractorStatus({ status: 'starred' }, 'starred')).toBe('standard')
    expect(toggleContractorStatus({ status: 'blacklisted' }, 'blacklisted')).toBe('standard')
  })
  it('pins favourites while retaining the selected sort and applies filters to the blacklist', () => {
    const group = groupContractors([
      make('Zulu'), make('Alpha', { status: 'starred' }), make('Beta', { status: 'starred' }),
      make('Gamma', { status: 'blacklisted' }), make('Delta', { status: 'blacklisted', propertyIds: ['p2'] }),
    ], { propertyId: 'p1', trade: 'Plumber', sort: 'name-asc' })
    expect(group.active.map(item => item.name)).toEqual(['Alpha', 'Beta', 'Zulu'])
    expect(group.blacklisted.map(item => item.name)).toEqual(['Gamma'])
  })
  it('supports persisted status via Luna contractor updates without changing existing notes or links', () => {
    const state = { properties, contractors: [make('Sam')], contractorTags: [], settings: {} }
    const updated = executePortfolioAction(state, { operation: 'contractor.update', target: 'Sam', data: { status: 'blacklisted' } })
    expect(updated.state.contractors[0]).toMatchObject({ status: 'blacklisted', notes: 'Keep notes', propertyIds: ['p1'] })
    const restored = executePortfolioAction(updated.state, { operation: 'contractor.update', target: 'Sam', data: { status: 'standard' } })
    expect(restored.state.contractors[0].status).toBe('standard')
  })
})

describe('contractor status UI', () => {
  let host, root, saved, previousActEnvironment
  beforeEach(() => {
    previousActEnvironment = globalThis.IS_REACT_ACT_ENVIRONMENT
    globalThis.IS_REACT_ACT_ENVIRONMENT = true
    host = document.createElement('div')
    document.body.appendChild(host)
    root = createRoot(host)
    saved = []
  })
  afterEach(() => {
    act(() => root.unmount())
    host.remove()
    globalThis.IS_REACT_ACT_ENVIRONMENT = previousActEnvironment
  })
  const mount = initial => {
    function Harness() {
      const [contractors, setContractors] = useState(initial)
      return <ContractorsWorkspace contractors={contractors} properties={properties} onSave={item => {
        saved.push(item)
        setContractors(current => current.some(c => c.id === item.id) ? current.map(c => c.id === item.id ? item : c) : [...current, item])
      }} onDelete={() => {}} onTagsChange={() => {}} />
    }
    act(() => root.render(<Harness />))
  }
  const button = (label, within = host) => within.querySelector('button[aria-label="' + label + '"]')
  const click = element => {
    expect(element).not.toBeNull()
    act(() => element.click())
  }

  it('stars, unstars, blacklists and restores cards using the same save flow', () => {
    mount([make('Sam'), make('Alex')])
    click(button('Star Sam'))
    expect(saved.at(-1).status).toBe('starred')
    expect(button('Blacklist Sam')).toBeNull()
    expect(host.querySelector('.contractor-card-identity strong').textContent).toBe('Sam')
    click(button('Unstar Sam'))
    click(button('Blacklist Sam'))
    const blacklist = host.querySelector('details.contractor-blacklist')
    expect(blacklist.open).toBe(false)
    expect(blacklist.querySelector('.contractor-card.is-blacklisted')).not.toBeNull()
    expect(button('Star Sam', blacklist).disabled).toBe(true)
    expect(saved.at(-1)).toMatchObject({ status: 'blacklisted', notes: 'Keep notes', propertyIds: ['p1'] })
    act(() => { blacklist.open = true })
    click(button('Restore Sam from blacklist', blacklist))
    expect(saved.at(-1).status).toBe('standard')
    expect(host.querySelector('.contractor-blacklist')).toBeNull()
    expect(button('Star Sam').disabled).toBe(false)
  })

  it('allows status changes in creation and edit drafts without saving until confirmed', () => {
    mount([make('Sam')])
    click([...host.querySelectorAll('button')].find(b => b.textContent.includes('Add contractor')))
    let editor = host.querySelector('.contractor-editor')
    click(button('Blacklist Unnamed contractor', editor))
    expect(button('Star Unnamed contractor', editor).disabled).toBe(true)
    expect(saved).toHaveLength(0)
    click([...editor.querySelectorAll('button')].find(b => b.textContent === 'Cancel'))
    click(button('Edit Sam'))
    editor = host.querySelector('.contractor-editor')
    click(button('Star Sam', editor))
    expect(button('Blacklist Sam', editor)).toBeNull()
    expect(saved).toHaveLength(0)
    click([...editor.querySelectorAll('button')].find(b => b.textContent === 'Save contractor'))
    expect(saved.at(-1)).toMatchObject({ id: 'Sam', status: 'starred', notes: 'Keep notes' })
  })

  it('keeps every summary and expanded details in the same card layout', () => {
    mount([make('Sam', { email: 'sam@example.com' }), make('Alex', { phone: '', notes: '', tagIds: [] })])
    expect(host.querySelectorAll('.contractor-card-summary')).toHaveLength(2)
    expect(host.querySelectorAll('.contractor-card-contact')).toHaveLength(2)
    expect(host.textContent).toContain('No phone')
    expect(host.textContent).toContain('No email')
    click(host.querySelector('.contractor-card-expand'))
    expect(host.querySelectorAll('.contractor-card')).toHaveLength(2)
    expect(host.querySelector('.contractor-card-details')).not.toBeNull()
  })
})
