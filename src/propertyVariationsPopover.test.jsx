// @vitest-environment jsdom
import React, { act } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { VariationMenu } from './PropertyVariations.jsx'

describe('variation selector interactions', () => {
  let host, root
  beforeEach(() => {
    globalThis.IS_REACT_ACT_ENVIRONMENT = true
    host = document.createElement('div')
    document.body.appendChild(host)
    root = createRoot(host)
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue({x:150,y:100,left:150,right:180,top:100,bottom:132,width:30,height:32})
  })
  afterEach(() => {
    act(() => root.unmount())
    host.remove()
    vi.restoreAllMocks()
    delete globalThis.IS_REACT_ACT_ENVIRONMENT
  })
  const property = {id:'p1',name:'BTL1',modelVariations:[{id:'v1',name:'Higher rent',fields:{rent:1500},loans:[]}]}
  const setup = () => {
    const callbacks = {onSelect:vi.fn(),onAdd:vi.fn(),onEdit:vi.fn(),onRemove:vi.fn(),onPromote:vi.fn()}
    act(() => root.render(<VariationMenu property={property} selected="" {...callbacks}/>))
    return {trigger:host.querySelector('button'),callbacks}
  }
  const click = button => act(() => button.click())
  const popup = () => document.body.querySelector('.variation-popover')
  it('opens outside the scrollable sidebar and selects exactly one model', () => {
    const {trigger,callbacks} = setup()
    click(trigger)
    expect(popup()).not.toBeNull()
    expect(host.contains(popup())).toBe(false)
    expect(trigger.getAttribute('aria-expanded')).toBe('true')
    const variant = [...popup().querySelectorAll('.variation-option')].find(b=>b.textContent.includes('Higher rent'))
    click(variant)
    expect(callbacks.onSelect).toHaveBeenCalledTimes(1)
    expect(callbacks.onSelect).toHaveBeenCalledWith('v1')
    expect(popup()).toBeNull()
    expect(document.activeElement).toBe(trigger)
  })
  it('dismisses on Escape or outside pointerdown, without modifying records', () => {
    const {trigger,callbacks} = setup()
    click(trigger)
    act(() => document.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true,cancelable:true})))
    expect(popup()).toBeNull()
    expect(document.activeElement).toBe(trigger)
    click(trigger)
    act(() => document.body.dispatchEvent(new Event('pointerdown',{bubbles:true})))
    expect(popup()).toBeNull()
    expect(callbacks.onSelect).not.toHaveBeenCalled()
  })
  it('closes when adding or managing a variant and invokes only the requested action', () => {
    const {trigger,callbacks} = setup()
    click(trigger)
    click(popup().querySelector('.variation-add'))
    expect(callbacks.onAdd).toHaveBeenCalledTimes(1)
    expect(popup()).toBeNull()
    click(trigger)
    click(popup().querySelector('[aria-label="Promote Higher rent"]'))
    expect(callbacks.onPromote).toHaveBeenCalledWith(property.modelVariations[0])
    expect(popup()).toBeNull()
    expect(callbacks.onSelect).not.toHaveBeenCalled()
  })
})
