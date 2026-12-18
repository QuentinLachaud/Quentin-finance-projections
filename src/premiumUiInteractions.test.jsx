// @vitest-environment jsdom
import React, { act, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { ComparisonChart, ScenarioConfirmation } from './PremiumFinancialChart.jsx'

globalThis.IS_REACT_ACT_ENVIRONMENT = true
let root, host
const render = component => {
  if (!host) { host = document.createElement('div'); document.body.append(host); root = createRoot(host) }
  act(() => root.render(component))
}
const click = button => act(() => button.click())
const button = label => [...host.querySelectorAll('button')].find(node=>node.textContent === label)
const series = values => values.map((cashPot,month)=>({month,date:new Date(2026,month,1),scenarios:[{cashPot}]}))
afterEach(() => {
  if (root) act(() => root.unmount())
  host?.remove(); host=root=null
  window.localStorage.clear()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe('premium chart and confirmation interactions', () => {
  it('inspects the exact monthly cash values and resets on horizon changes', () => {
    render(<ComparisonChart baseline={series([1000,2000,3000])} candidate={series([1000,2200,3800])} scenario={0}/>)
    const svg = host.querySelector('svg')
    svg.getBoundingClientRect = () => ({left:100,width:400})
    const range = host.querySelector('input[type=range]')
    expect(range.value).toBe('2')
    act(()=>svg.dispatchEvent(new MouseEvent('pointerdown',{clientX:300,bubbles:true})))
    expect(range.value).toBe('1')
    expect(range.getAttribute('aria-valuetext')).toContain('baseline £2,000, preview £2,200')
    expect(host.querySelector('.premium-chart-readout').textContent).toContain('£200')
    render(<ComparisonChart baseline={series([1000,2000,3000,4000])} candidate={series([1000,2200,3800,5000])} scenario={0}/>)
    expect(host.querySelector('input[type=range]').value).toBe('3')
  })
  it('does not act on a cancelled confirmation and returns focus to the opener', () => {
    const originalShow = Object.getOwnPropertyDescriptor(HTMLDialogElement.prototype,'showModal')
    const originalClose = Object.getOwnPropertyDescriptor(HTMLDialogElement.prototype,'close')
    Object.defineProperty(HTMLDialogElement.prototype,'showModal',{configurable:true,value:function(){this.setAttribute('open','');this.querySelector('button').focus()}})
    Object.defineProperty(HTMLDialogElement.prototype,'close',{configurable:true,value:function(){this.removeAttribute('open')}})
    try {
      const confirm = vi.fn()
      const Harness = () => {
        const [open,setOpen]=useState(false)
        return <><button onClick={()=>setOpen(true)}>Open</button>{open && <ScenarioConfirmation kind="remove" name="Scenario A" onCancel={()=>setOpen(false)} onConfirm={()=>{confirm();setOpen(false)}}/>}</>
      }
      render(<Harness/>)
      button('Open').focus()
      click(button('Open'))
      expect(host.querySelector('dialog').open).toBe(true)
      expect(document.activeElement.textContent).toBe('Cancel')
      act(()=>host.querySelector('dialog').dispatchEvent(new Event('cancel',{cancelable:true})))
      expect(confirm).not.toHaveBeenCalled()
      expect(host.querySelector('dialog')).toBeNull()
      expect(document.activeElement).toBe(button('Open'))
      click(button('Open'))
      click(button('Remove'))
      expect(confirm).toHaveBeenCalledTimes(1)
      expect(host.querySelector('dialog')).toBeNull()
    } finally {
      // Restore the JSDOM-only native dialog shim after unmounting.
      if (root) { act(()=>root.unmount()); root=null }
      if (originalShow) Object.defineProperty(HTMLDialogElement.prototype,'showModal',originalShow); else delete HTMLDialogElement.prototype.showModal
      if (originalClose) Object.defineProperty(HTMLDialogElement.prototype,'close',originalClose); else delete HTMLDialogElement.prototype.close
    }
  })
})
