import React, { useMemo, useState } from 'react'
import { projectPortfolio, currency } from './calculations.js'
import { scenarioInputs, scenarioOffsets, projectionBreakdown } from './portfolioExperience.js'
import BrainDrainNumericInput from './BrainDrainNumericInput.jsx'

const controls = [
  ['rate', 'Mortgage rate shock', -2, 3, .25, 'pp'],
  ['rent', 'Current rent adjustment', -20, 20, 1, '%'],
  ['growth', 'Annual rent growth adjustment', -3, 5, .25, 'pp'],
  ['appreciation', 'Annual appreciation adjustment', -5, 5, .25, 'pp'],
]
const metricsFor = isCompany => [
  ['cashPot','Closing cash balance'], ['retainedCash','Cumulative retained cash'],
  ...(isCompany ? [['extractedCash','Cumulative extracted cash (before personal tax)']] : []),
  ['appreciation','Cumulative appreciation'], ['principal','Cumulative principal repaid'], ['totalGain','Total economic gain'],
]
function ComparisonChart({ baseline, candidate, scenario }) {
  const a = baseline.map(p => p.scenarios[scenario].cashPot)
  const b = candidate.map(p => p.scenarios[scenario].cashPot)
  const lo = Math.min(0, ...a, ...b), hi = Math.max(0, ...a, ...b)
  const span = hi - lo || 1
  const y = n => 12 + 108 * (hi - n) / span
  const line = data => data.map((n,i) => (i ? 'L' : 'M') + (8 + 304 * i / Math.max(1,data.length-1)) + ' ' + y(n)).join(' ')
  return <figure className="ux-compare-chart"><figcaption>Projected cash balance over time</figcaption><svg viewBox="0 0 320 132" role="img" aria-label={'Cash balance: baseline ends at ' + currency(a.at(-1)) + ', preview ends at ' + currency(b.at(-1))}><line x1="8" x2="312" y1={y(0)} y2={y(0)} stroke="currentColor" opacity=".2"/><path d={line(a)} fill="none" stroke="currentColor" opacity=".65" strokeDasharray="5 4" strokeWidth="2"/><path d={line(b)} fill="none" stroke="var(--green)" strokeWidth="2.5"/></svg><div className="ux-chart-legend"><span>Baseline (dashed)</span><span>Preview (solid)</span></div></figure>
}
function readSaved(key) {
  try {
    const items = JSON.parse(window.localStorage.getItem(key) || '[]')
    return Array.isArray(items) ? items.filter(item => typeof item?.name === 'string' && item.name.trim()).slice(0, 20).map(item => ({ name: item.name.slice(0, 60), offsets: scenarioOffsets(item.offsets) })) : []
  } catch { return [] }
}
export default function PlanningComparison({ properties, settings, storageKey, onNavigate }) {
  const [offsets, setOffsets] = useState(() => scenarioOffsets())
  const [horizon, setHorizon] = useState(60)
  const [scenario, setScenario] = useState(0)
  const [name, setName] = useState('')
  const [saved, setSaved] = useState(() => readSaved(storageKey))
  const [status, setStatus] = useState('')
  const [monthly, setMonthly] = useState(false)
  const now = useMemo(() => new Date(), [])
  const baseline = useMemo(() => projectPortfolio(properties, settings, horizon, now), [properties, settings, horizon, now])
  const candidate = useMemo(() => {
    const inputs = scenarioInputs(properties, settings, offsets)
    return projectPortfolio(inputs.properties, inputs.settings, horizon, now)
  }, [properties, settings, offsets, horizon, now])
  const before = projectionBreakdown(baseline.at(-1).scenarios[scenario], baseline[0].scenarios[scenario].cashPot)
  const after = projectionBreakdown(candidate.at(-1).scenarios[scenario], candidate[0].scenarios[scenario].cashPot)
  const metrics = metricsFor(settings.accountType !== 'private')
  function persist(next) {
    try { window.localStorage.setItem(storageKey, JSON.stringify(next)); setSaved(next); setStatus('Saved on this device.') }
    catch { setStatus('Could not save on this device. Your preview is still available.') }
  }
  function save() {
    const label = name.trim().slice(0, 60)
    if (!label) return
    const exists = saved.some(item => item.name === label)
    if (exists && !window.confirm('Replace the saved scenario "' + label + '"?')) return
    if (!exists && saved.length >= 20) { setStatus('Maximum 20 saved scenarios. Remove one first.'); return }
    persist([...saved.filter(item => item.name !== label), { name: label, offsets: scenarioOffsets(offsets) }])
  }
  return <section className="panel ux-planning" aria-label="Planning comparison">
    <header><div><h2>Compare a financial decision</h2><p>Compare with the current selected model and company. Preview only; saved records are unchanged.</p></div><button type="button" className="secondary-button" onClick={() => {setOffsets(scenarioOffsets()); setName(''); setStatus('Preview reset.')}}>Reset preview</button></header>
    <div className="ux-plan-actions"><label>Horizon <select value={horizon} onChange={e => setHorizon(Number(e.target.value))}>{[12,36,60,120].map(m => <option key={m} value={m}>{m/12} {m===12?'year':'years'}</option>)}</select></label><label>Operating case <select value={scenario} onChange={e => setScenario(Number(e.target.value))}><option value={0}>Conservative</option><option value={1}>Full occupancy</option><option value={2}>Maximum cash</option></select></label></div>
    <div className="ux-plan-controls">{controls.map(([key,label,min,max,step,unit]) => <label key={key}><span>{label}: <b>{offsets[key] > 0 ? '+' : ''}{offsets[key]} {unit}</b></span><BrainDrainNumericInput type="range" min={min} max={max} step={step} value={offsets[key]} onChange={e => setOffsets(previous => scenarioOffsets({...previous,[key]:Number(e.target.value)}))}/></label>)}</div>
    <ComparisonChart baseline={baseline} candidate={candidate} scenario={scenario}/>
    <div className="ux-plan-table" role="region" aria-label="Horizon comparison" tabIndex={0}><table><thead><tr><th scope="col">At horizon</th><th scope="col">Baseline</th><th scope="col">Preview</th><th scope="col">Difference</th></tr></thead><tbody>{metrics.map(([key,label]) => <tr key={key}><th scope="row">{label}</th><td>{currency(before[key])}</td><td>{currency(after[key])}</td><td>{currency(after[key]-before[key])}</td></tr>)}</tbody></table></div>
    <p><small>Uses the existing projection engine. Includes currently selected variations and void assumptions; does not introduce new future loan events or capex. Company extractions are before personal tax. Principal and extraction totals are reconciled from existing engine outputs. Saved scenarios store adjustments only and are recalculated against the current model.</small></p>
    <div className="ux-plan-actions"><BrainDrainNumericInput aria-label="Scenario name" value={name} maxLength={60} placeholder="Name this scenario" onChange={e => setName(e.target.value)}/><button type="button" className="primary-button" disabled={!name.trim()} onClick={save}>Save scenario</button><label>Saved on this device <select value="" onChange={e => {const item=saved.find(s=>s.name===e.target.value); if(item){setOffsets(item.offsets);setName(item.name);setStatus('Scenario loaded.')}}}><option value="">Load scenario</option>{saved.map(item => <option key={item.name} value={item.name}>{item.name}</option>)}</select></label><button type="button" className="secondary-button" disabled={!saved.some(item=>item.name===name.trim())} onClick={() => { if(window.confirm('Remove this saved scenario?')) persist(saved.filter(item=>item.name!==name.trim())) }}>Remove saved scenario</button></div>
    {status && <p role="status">{status}</p>}
    <button type="button" className="secondary-button" aria-expanded={monthly} onClick={() => setMonthly(v=>!v)}>{monthly?'Hide':'Show'} monthly comparison</button>
    {monthly && <div className="ux-plan-table" role="region" aria-label="Monthly comparison" tabIndex={0}><table><thead><tr><th scope="col">Month</th><th scope="col">Baseline cash</th><th scope="col">Preview cash</th><th scope="col">Difference</th></tr></thead><tbody>{baseline.map((point,i)=>{const b=point.scenarios[scenario].cashPot;const a=candidate[i].scenarios[scenario].cashPot;return <tr key={point.month}><th scope="row">{point.month === 0 ? 'Now' : point.date.toLocaleDateString('en-GB',{month:'short',year:'numeric'})}</th><td>{currency(b)}</td><td>{currency(a)}</td><td>{currency(a-b)}</td></tr>})}</tbody></table></div>}
    <div className="ux-hub-actions"><button type="button" className="secondary-button" onClick={() => onNavigate('Acquisition Simulator')}>Acquisition simulator</button><button type="button" className="secondary-button" onClick={() => onNavigate('Remortgage Simulator')}>Remortgage simulator</button><button type="button" className="secondary-button" onClick={() => onNavigate('Performance')}>Actual performance</button></div>
  </section>
}
