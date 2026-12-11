import React, { useEffect, useId, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Check, RefreshCw, Copy, Pencil, Plus, Trash2, X } from 'lucide-react'
import BrainDrainNumericInput from './BrainDrainNumericInput.jsx'
import { LoanEditor } from './LoansWorkspace.jsx'
import { createBlankLoan, effectiveLoanAmount } from './loans.js'
import { currency } from './calculations.js'
import { VARIATION_FIELDS, variationsFor, newVariation, normalizeVariation, variationSourceKey, variationSourceGroups, cloneVariationSource } from './propertyVariations.js'
import './propertyVariations.css'

export function variationPopoverPosition(anchor, panel, viewport) {
  const gap = 8, edge = 8
  const right = anchor.right + gap
  const left = right + panel.width <= viewport.width - edge ? right : anchor.left - gap - panel.width >= edge ? anchor.left - gap - panel.width : Math.max(edge, Math.min(anchor.left, viewport.width - panel.width - edge))
  return { left, top: Math.max(edge, Math.min(anchor.top, viewport.height - panel.height - edge)) }
}

export function VariationMenu({ property, selected, onSelect, onAdd, onEdit, onRemove, onPromote }) {
  const [expanded, setExpanded] = useState(false)
  const [position, setPosition] = useState(null)
  const trigger = useRef(null)
  const panel = useRef(null)
  const id = useId()
  const variants = variationsFor(property)
  const current = variants.find(v => v.id === selected)
  const dismiss = (restoreFocus = false) => {
    setExpanded(false)
    setPosition(null)
    if (restoreFocus) trigger.current?.focus()
  }
  useLayoutEffect(() => {
    if (!expanded || !trigger.current || !panel.current) return
    const place = () => {
      const anchor = trigger.current?.getBoundingClientRect()
      const box = panel.current?.getBoundingClientRect()
      if (!anchor || !box) return
      const sidebar = trigger.current.closest('.sidebar-body')?.getBoundingClientRect()
      if (anchor.bottom <= 0 || anchor.top >= window.innerHeight || (sidebar && (anchor.bottom <= sidebar.top || anchor.top >= sidebar.bottom))) {
        setExpanded(false); setPosition(null); return
      }
      setPosition(variationPopoverPosition(anchor, box, {width: window.innerWidth, height: window.innerHeight}))
    }
    place()
    const outside = event => {
      if (!panel.current?.contains(event.target) && !trigger.current?.contains(event.target)) {
        setExpanded(false); setPosition(null)
      }
    }
    const escape = event => {
      if (event.key !== 'Escape') return
      event.preventDefault()
      event.stopPropagation()
      setExpanded(false); setPosition(null)
      trigger.current?.focus()
    }
    document.addEventListener('pointerdown', outside, true)
    document.addEventListener('focusin', outside, true)
    document.addEventListener('keydown', escape, true)
    window.addEventListener('resize', place)
    window.addEventListener('scroll', place, true)
    return () => {
      document.removeEventListener('pointerdown', outside, true)
      document.removeEventListener('focusin', outside, true)
      document.removeEventListener('keydown', escape, true)
      window.removeEventListener('resize', place)
      window.removeEventListener('scroll', place, true)
    }
  }, [expanded])
  const positioned = Boolean(position)
  useLayoutEffect(() => {
    if (expanded && positioned) panel.current?.querySelector('[aria-pressed="true"]')?.focus({preventScroll:true})
  }, [expanded, positioned])
  const select = value => { onSelect(value); dismiss(true) }
  const action = fn => { dismiss(true); fn() }
  return <>
    <button ref={trigger} type="button" className={'variation-trigger' + (current ? ' has-selection' : '')} onClick={() => expanded ? dismiss(true) : setExpanded(true)} aria-expanded={expanded} aria-haspopup="dialog" aria-controls={expanded ? id : undefined} aria-label={property.name + ' variations · ' + (current?.name || 'Original')} title={current ? 'Selected variation: ' + current.name : 'Switch or add variation'}>
      <RefreshCw size={16} strokeWidth={1.9} aria-hidden="true"/>
      {current && <span className="variation-dot" aria-hidden="true"/>}
    </button>
    {expanded && createPortal(<div ref={panel} id={id} role="dialog" aria-label={property.name + ' variation selector'} className="variation-popover" style={position ? {...position, visibility:'visible'} : {left:0,top:0,visibility:'hidden'}}>
      <header className="variation-popover-header"><div><strong>{property.name}</strong><small>Switch financial model</small></div><button type="button" className="variation-icon" onClick={() => dismiss(true)} aria-label="Close variation selector"><X size={16}/></button></header>
      <div className="variation-options">
        <button type="button" className={'variation-option ' + (!current ? 'chosen' : '')} onClick={() => select('')} aria-pressed={!current}><span><b>Original</b><small>Actual property</small></span>{!current && <Check size={16}/>}</button>
        {variants.map(v => <div className={'variation-option-row ' + (current?.id === v.id ? 'chosen' : '')} key={v.id}>
          <button type="button" className="variation-option" onClick={() => select(v.id)} aria-pressed={current?.id === v.id}>
            <span><b>{v.name}</b><small>{currency(v.fields?.rent)} /mo · {currency((Array.isArray(v.loans) ? v.loans.filter(Boolean) : []).reduce((sum, l) => sum + effectiveLoanAmount(l), 0))} debt</small></span>{current?.id === v.id && <Check size={16}/>}
          </button>
          <button type="button" className="variation-icon" title="Edit variation" aria-label={'Edit ' + v.name} onClick={() => action(() => onEdit(v))}><Pencil size={14}/></button>
          <button type="button" className="variation-icon" title="Create independent property" aria-label={'Promote ' + v.name} onClick={() => action(() => onPromote(v))}><Copy size={14}/></button>
          <button type="button" className="variation-icon" title="Delete variation" aria-label={'Delete ' + v.name} onClick={() => action(() => onRemove(v))}><Trash2 size={14}/></button>
        </div>)}
      </div>
      <button type="button" className="variation-add" onClick={() => action(onAdd)}><Plus size={16}/> Add variation</button>
    </div>, document.body)}
  </>
}

export function VariationEditor({ property, properties, loans, initial, onSave, onClose }) {
  const dialog = useRef(null)
  const [draft, setDraft] = useState(() => {
    if (initial) return initial
    const used = new Set(variationsFor(property).map(v => v.name.toLowerCase()))
    let index = 1
    while (used.has('variation ' + index)) index++
    return newVariation(property, property, loans, 'Variation ' + index)
  })
  const [sourceId, setSourceId] = useState(() => variationSourceKey(property.id))
  const sourceGroups = variationSourceGroups(properties, property.id)
  const [error, setError] = useState('')
  useEffect(() => { const node = dialog.current; if (node?.showModal) node.showModal(); return () => { if (node?.open) node.close() } }, [])
  const close = () => { if (window.confirm('Discard unsaved variation changes?')) onClose() }
  const copySource = id => {
    try {
      const next = cloneVariationSource(property, properties, loans, id, draft.name)
      setDraft({ ...next, id: draft.id })
      setSourceId(id)
      setError('')
    } catch (e) { setError(e.message) }
  }
  const updateLoan = (loan, previous) => {
    // A new principal or fee replaces the existing balance assumption.
    const next = { ...loan }
    if (['principalAmount','feeMode','feeValue','addFeeToLoan'].some(k => next[k] !== previous[k])) delete next.currentBalance
    setDraft(d => ({ ...d, loans: d.loans.map(l => l.id === next.id ? next : l) }))
  }
  const save = event => {
    event.preventDefault()
    try { onSave(normalizeVariation(property, draft)) } catch (e) { setError(e.message) }
  }
  return <dialog ref={dialog} className="variation-dialog" aria-label={'Variation for ' + property.name} onCancel={e => { e.preventDefault(); close() }}>
    <form onSubmit={save}>
      <header><div><small>WHAT-IF PROPERTY MODEL</small><h2>{initial ? 'Edit variation' : 'Add variation'} · {property.name}</h2><p>Financial assumptions only. Original property, loans and records stay unchanged.</p></div><button type="button" className="icon-button" aria-label="Close variation editor" onClick={close}><X size={20}/></button></header>
      <div className="variation-editor-body">
        <label className="variation-field"><span>Variation name</span><BrainDrainNumericInput value={draft.name} maxLength={80} required onChange={e => setDraft(d => ({ ...d, name: e.target.value }))}/></label>
        {!initial && <label className="variation-field"><span>Start from</span><select value={sourceId} onChange={e => copySource(e.target.value)}>{sourceGroups.map(group => <optgroup key={group.id} label={group.label}>{group.options.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}</optgroup>)}</select><small>Clone any original BTL or saved variation. Only financial assumptions are copied; the source stays unchanged.</small></label>}
        <h3>Property assumptions</h3>
        <div className="variation-fields">{VARIATION_FIELDS.map(([key, label, optional]) => <label key={key} className="variation-field"><span>{label}</span><BrainDrainNumericInput type="number" min="0" step="any" value={draft.fields[key] ?? ''} placeholder={optional ? 'Automatic' : '0'} onChange={e => setDraft(d => ({ ...d, fields: { ...d.fields, [key]: e.target.value === '' && optional ? '' : Number(e.target.value) } }))}/></label>)}</div>
        <h3>Mortgage assumptions</h3>
        {!draft.loans.length && <p>No mortgage. Add a loan below to model financing.</p>}
        {draft.loans.map((loan, i) => <details className="variation-loan" key={loan.id} open={draft.loans.length === 1 || undefined}>
          <summary>{loan.lender || 'Loan ' + (i + 1)} · {currency(effectiveLoanAmount(loan))} · {(Number(loan.rate) * 100).toFixed(2)}%</summary>
          <label className="variation-field"><span>Outstanding balance override (£)</span><BrainDrainNumericInput type="number" min="0" step="any" value={loan.currentBalance ?? ''} placeholder="Calculated from principal and fee" onChange={e => setDraft(d => ({ ...d, loans: d.loans.map(l => l.id === loan.id ? { ...l, currentBalance: e.target.value === '' ? '' : Number(e.target.value) } : l) }))}/><small>Editing principal or product fees clears this override.</small></label>
          <LoanEditor loan={loan} properties={[property]} allowAssociation={false} onSave={next => updateLoan(next, loan)} onDelete={() => setDraft(d => ({ ...d, loans: d.loans.filter(l => l.id !== loan.id) }))}/>
        </details>)}
        <button type="button" className="secondary-button" onClick={() => setDraft(d => ({ ...d, loans: [...d.loans, { ...createBlankLoan(), propertyId: property.id }] }))}><Plus size={16}/> Add model loan</button>
        {error && <p role="alert" className="variation-error">{error}</p>}
      </div>
      <footer><button type="button" className="secondary-button" onClick={close}>Cancel</button><button type="submit" className="primary-button">Save & select</button></footer>
    </form>
  </dialog>
}
