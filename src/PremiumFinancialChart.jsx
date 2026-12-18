import React, { useEffect, useId, useRef, useState } from 'react'
import { currency } from './calculations.js'
import BrainDrainNumericInput from './BrainDrainNumericInput.jsx'
import { projectionAxis, projectionIndexAt, compactProjectionCurrency, chartCoordinate } from './premiumChart.js'
const month = point => point?.month === 0 ? 'Now' : point?.date?.toLocaleDateString('en-GB', { month:'short', year:'numeric' }) || 'Unknown month'

export function ComparisonChart({ baseline, candidate, scenario }) {
  const [selected, setSelected] = useState(null)
  useEffect(() => setSelected(null), [baseline.length, scenario])
  const a = baseline.map(p => p.scenarios[scenario].cashPot)
  const b = candidate.map(p => p.scenarios[scenario].cashPot)
  if (!a.length || a.length !== b.length || [...a,...b].some(v => !Number.isFinite(v))) return <p role="status">Cash balance chart unavailable.</p>
  const index = Math.min(selected ?? a.length-1, a.length-1)
  const scale = projectionAxis([...a,...b])
  const x = i => 1000 * i / Math.max(1,a.length-1)
  const y = v => 2 + 96 * chartCoordinate(v,scale)/100
  const line = values => values.map((v,i) => (i ? 'L' : 'M') + x(i) + ' ' + y(v)).join(' ')
  const inspect = event => {
    const bounds = event.currentTarget.getBoundingClientRect()
    if (bounds.width > 0) setSelected(projectionIndexAt(event.clientX,bounds.left,bounds.width,a.length))
  }
  const dates = [...new Set([0, Math.floor((a.length-1)/2), a.length-1])]
  const equal = a.every((value,i) => value === b[i])
  return <figure className="ux-compare-chart premium-chart">
    <figcaption>Projected cash balance</figcaption>
    <div className="premium-chart-readout">
      <div><small>{month(baseline[index])} · Preview</small><strong>{currency(b[index])}</strong></div>
      <div><small>Baseline</small><b>{currency(a[index])}</b></div>
      <div><small>Difference</small><b className={b[index] > a[index] ? 'positive' : b[index] < a[index] ? 'negative' : ''}>{currency(b[index]-a[index])}</b></div>
    </div>
    <div className="premium-chart-grid">
      <div className="premium-chart-axis" aria-hidden="true">{scale.ticks.map(tick => <span key={tick} style={{top:y(tick)+'%'}}>{compactProjectionCurrency(tick)}</span>)}</div>
      <svg viewBox="0 0 1000 100" preserveAspectRatio="none" role="img" aria-label={'Cash balance: baseline ends at '+currency(a.at(-1))+', preview ends at '+currency(b.at(-1))}
        onPointerDown={inspect} onPointerMove={event => {if(event.pointerType !== 'touch') inspect(event)}}>
        {scale.ticks.map(tick => <line key={tick} x1="0" x2="1000" y1={y(tick)} y2={y(tick)} className={tick === 0 ? 'premium-chart-zero' : 'premium-chart-gridline'} vectorEffect="non-scaling-stroke"/>)}
        <path d={line(a)} className="premium-chart-baseline" fill="none" vectorEffect="non-scaling-stroke"/>
        <path d={line(b)} className="premium-chart-preview" fill="none" vectorEffect="non-scaling-stroke"/>
        <line x1={x(index)} x2={x(index)} y1="2" y2="98" className="premium-chart-cursor" vectorEffect="non-scaling-stroke"/>
      </svg>
      <div className="premium-chart-dates" aria-hidden="true">{dates.map(i => <span key={i}>{month(baseline[i])}</span>)}</div>
    </div>
    <div className="ux-chart-legend premium-chart-legend"><span><i className="premium-legend-baseline"/>Baseline (dashed)</span><span><i className="premium-legend-preview"/>Preview (solid)</span>{equal && <span>Preview matches baseline</span>}</div>
    <label className="premium-chart-inspect"><span>Inspect month</span><BrainDrainNumericInput type="range" min={0} max={a.length-1} step={1} value={index} aria-label="Inspect projected month" aria-valuetext={month(baseline[index])+', baseline '+currency(a[index])+', preview '+currency(b[index])} onChange={e=>setSelected(Number(e.target.value))}/></label>
  </figure>
}

export function ScenarioConfirmation({ kind, name, onCancel, onConfirm }) {
  const dialog = useRef(null)
  const id = useId()
  useEffect(() => {
    const node = dialog.current
    const previous = document.activeElement
    if (!node.open) node.showModal()
    // Capture the opener before moving focus; React autoFocus can run before this effect.
    node.querySelector('button')?.focus({preventScroll:true})
    return () => { if(node.open) node.close(); previous?.focus?.({preventScroll:true}) }
  }, [])
  const remove = kind === 'remove'
  return <dialog className="premium-confirm-dialog" ref={dialog} aria-labelledby={id+'-title'} aria-describedby={id+'-description'} onCancel={event=>{event.preventDefault();onCancel()}}>
    <h2 id={id+'-title'}>{remove?'Remove saved scenario?':'Replace saved scenario?'}</h2>
    <p id={id+'-description'}>{remove?'Remove “'+name+'” from this device? Your live portfolio is unchanged.':'Replace the saved adjustments for “'+name+'”? Your live portfolio is unchanged.'}</p>
    <div className="premium-confirm-actions"><button type="button" className="secondary-button" onClick={onCancel}>Cancel</button><button type="button" className={remove?'danger-button':'primary-button'} onClick={onConfirm}>{remove?'Remove':'Replace'}</button></div>
  </dialog>
}
