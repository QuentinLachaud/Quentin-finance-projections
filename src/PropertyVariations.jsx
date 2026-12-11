import React, { useEffect, useRef, useState } from 'react'
import { Check, ChevronDown, ChevronRight, Copy, Pencil, Plus, Trash2, X } from 'lucide-react'
import BrainDrainNumericInput from './BrainDrainNumericInput.jsx'
import { LoanEditor } from './LoansWorkspace.jsx'
import { createBlankLoan, effectiveLoanAmount } from './loans.js'
import { currency } from './calculations.js'
import { VARIATION_FIELDS, variationsFor, newVariation, normalizeVariation } from './propertyVariations.js'
import './propertyVariations.css'

export function VariationMenu({ property, selected, onSelect, onAdd, onEdit, onRemove, onPromote }) {
  const [expanded, setExpanded] = useState(false)
  const variants = variationsFor(property)
  const current = variants.find(v => v.id === selected)
  return <div className="variation-menu">
    <button type="button" className="variation-trigger" onClick={() => setExpanded(v => !v)} aria-expanded={expanded} aria-label={property.name + ' variations'}>
      {expanded ? <ChevronDown size={12}/> : <ChevronRight size={12}/>}
      <span>{current?.name || 'Original'}{!current && variants.length > 0 ? ' · ' + variants.length : ''}</span>
      {current && <span className="variation-dot" title="Hypothetical variant selected"/>}
    </button>
    {expanded && <div className="variation-options">
      <button type="button" className={'variation-option ' + (!current ? 'chosen' : '')} onClick={() => onSelect('')} aria-pressed={!current}><span>Original</span>{!current && <Check size={14}/>}</button>
      {variants.map(v => <div className="variation-option-row" key={v.id}>
        <button type="button" className={'variation-option ' + (current?.id === v.id ? 'chosen' : '')} onClick={() => onSelect(v.id)} aria-pressed={current?.id === v.id}>
          <span><b>{v.name}</b><small>{currency(v.fields?.rent)} /mo · {currency((Array.isArray(v.loans) ? v.loans.filter(Boolean) : []).reduce((sum, l) => sum + effectiveLoanAmount(l), 0))} debt</small></span>{current?.id === v.id && <Check size={14}/>}
        </button>
        <button type="button" className="variation-icon" title="Edit variation" aria-label={'Edit ' + v.name} onClick={() => onEdit(v)}><Pencil size={13}/></button>
        <button type="button" className="variation-icon" title="Create independent property" aria-label={'Promote ' + v.name} onClick={() => onPromote(v)}><Copy size={13}/></button>
        <button type="button" className="variation-icon" title="Delete variation" aria-label={'Delete ' + v.name} onClick={() => onRemove(v)}><Trash2 size={13}/></button>
      </div>)}
      <button type="button" className="variation-add" onClick={onAdd}><Plus size={14}/> Add variation</button>
    </div>}
  </div>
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
  const [sourceId, setSourceId] = useState(property.id)
  const [error, setError] = useState('')
  useEffect(() => { const node = dialog.current; if (node?.showModal) node.showModal(); return () => { if (node?.open) node.close() } }, [])
  const close = () => { if (window.confirm('Discard unsaved variation changes?')) onClose() }
  const copySource = id => {
    const source = properties.find(p => p.id === id)
    if (!source) return
    try {
      const next = newVariation(property, source, loans, draft.name)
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
        {!initial && <label className="variation-field"><span>Start from</span><select value={sourceId} onChange={e => copySource(e.target.value)}>{properties.map(p => <option key={p.id} value={p.id}>{p.name}{p.id === property.id ? ' (original)' : ''}</option>)}</select><small>Copy another BTL's financial inputs to consolidate existing alternatives. The source is not modified or removed.</small></label>}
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
