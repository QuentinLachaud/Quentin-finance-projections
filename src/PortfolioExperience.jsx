import BrainDrainNumericInput from './BrainDrainNumericInput.jsx'
import React, { useState } from 'react'
import { ChevronDown, ChevronRight, ArrowUpRight, CalendarClock, ShieldCheck, SlidersHorizontal } from 'lucide-react'
import { currency, percent, shortDate } from './calculations.js'
import { operationalDiary, attentionItems, previewPortfolio, uxGroups, propertyHubExpenses } from './portfolioExperience.js'
import { tenantTenure } from './tenants.js'
import { buildPropertyTimeline } from './propertyTimeline.js'
import './portfolioExperience.css'

export function GroupedNavigation({ navigation, section, onNavigate, labelFor }) {
  const [opened, setOpened] = useState({})
  return <div className="ux-navigation">{uxGroups(navigation).map(group => {
    const current = group.items.some(([name]) => name === section)
    const expanded = opened[group.label] ?? current
    if (group.items.length === 1) {
      const [name, , Icon] = group.items[0]
      return <button key={group.label} type="button" className={current ? 'active' : ''} aria-current={current ? 'page' : undefined} onClick={() => onNavigate(name)}><Icon size={18}/>{labelFor(name)}</button>
    }
    return <div className="ux-nav-group" key={group.label}>
      <button type="button" className={current ? 'ux-nav-group-current' : ''} aria-expanded={expanded} onClick={() => setOpened(previous => ({ ...previous, [group.label]: !expanded }))}>{group.label}{expanded ? <ChevronDown size={15}/> : <ChevronRight size={15}/>}</button>
      {expanded && <div className="ux-nav-children">{group.items.map(([name, , Icon]) => <button type="button" key={name} className={section === name ? 'active' : ''} aria-current={section === name ? 'page' : undefined} onClick={() => onNavigate(name)}><Icon size={16}/>{labelFor(name)}</button>)}</div>}
    </div>
  })}</div>
}

const dueText = item => item.daysUntil < 0 ? Math.abs(item.daysUntil) + ' days overdue' : item.daysUntil === 0 ? 'Today' : 'In ' + item.daysUntil + ' days'
export function AttentionCentre({ properties, tenants, portfolio, onOpen, onDiary }) {
  const items = attentionItems(properties, tenants, portfolio)
  const [expanded, setExpanded] = useState(false)
  return <section className="panel ux-attention" aria-label="Requires attention">
    <header><div><h2>Requires attention <span className="ux-count">{items.length}</span></h2><p>Tracked properties, independent of financial exclusions.</p></div><button className="text-button" type="button" onClick={onDiary}>Full diary <ArrowUpRight size={15}/></button></header>
    {items.length === 0 ? <div className="ux-empty"><ShieldCheck size={19}/> No recorded items require attention.</div> : <div className="ux-rows">{(expanded ? items : items.slice(0, 4)).map(item => <button type="button" key={item.key} className="ux-row" onClick={() => onOpen(item)}><CalendarClock size={18} className={item.urgency === 'overdue' ? 'ux-overdue' : ''}/><span><b>{item.label}</b><small>{item.propertyName}</small></span><strong className={item.urgency === 'overdue' ? 'ux-overdue' : ''}>{['tenancy','buffer'].includes(item.type) && item.daysUntil === 0 ? 'Review' : dueText(item)}</strong><ChevronRight size={16}/></button>)}</div>}
    {items.length > 4 && <button className="text-button" type="button" onClick={() => setExpanded(v => !v)}>{expanded ? 'Show fewer' : 'Show all ' + items.length}</button>}
  </section>
}

export function OperationalDiary({ properties, onOpen }) {
  const items = operationalDiary(properties)
  const [filter, setFilter] = useState('all')
  const displayed = items.filter(item => filter === 'all' || (filter === 'attention' ? item.urgency !== 'future' : item.urgency === filter))
  return <section className="panel ux-attention">
    <header><div><h2>Compliance & remortgage diary</h2><p>Sorted by actual expiry; financially excluded properties remain visible.</p></div><label>Show<select value={filter} onChange={e => setFilter(e.target.value)}><option value="all">All dates</option><option value="attention">Requires attention</option><option value="overdue">Overdue</option><option value="future">Future</option></select></label></header>
    <div className="ux-rows">{displayed.map(item => <button type="button" className="ux-row" key={item.key} onClick={() => onOpen(item)}><CalendarClock size={18} className={item.urgency === 'overdue' ? 'ux-overdue' : ''}/><span><b>{item.label}</b><small>{item.propertyName} · {dueText(item)}</small></span><strong className={item.urgency === 'overdue' ? 'ux-overdue' : ''}>{shortDate(item.dueDate)}</strong><ChevronRight size={16}/></button>)}</div>
    {!displayed.length && <p>No recorded dates match this filter.</p>}
  </section>
}

function Facts({ rows }) {
  return <dl className="ux-facts">{rows.map(([label,value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
}
export function PropertyHub({ property, properties, companyName, tenants, loans, expenses, timelineEvents = [], onSelect, onEdit, onNavigate }) {
  const [tab, setTab] = useState('Summary')
  const linkedTenants = tenants.filter(t => String(t.propertyId) === String(property?.id))
  const linkedLoans = loans.filter(l => String(l.propertyId) === String(property?.id))
  const linkedDocs = propertyHubExpenses(expenses, property, properties)
  if (!property) return <section className="panel"><p>No properties added yet.</p></section>
  const current = linkedTenants.filter(t => tenantTenure(t).live)
  const timeline = tab === 'Activity' ? buildPropertyTimeline({property, loans, tenants, expenses:linkedDocs, timelineEvents}) : null
  const go = (workspace) => onNavigate(workspace, property.id)
  return <section className="panel ux-hub">
    <header><div><label className="ux-property-picker">Property<select value={property.id} onChange={e => onSelect(e.target.value)}>{properties.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}</select></label><p>{companyName || 'Private landlord'} · {property.postcode || 'Address not set'}{property.active === false ? ' · Excluded from calculations' : ''}</p></div><button className="secondary-button" type="button" onClick={() => onEdit(property.id)}>Edit property</button></header>
    <div className="ux-metrics"><Facts rows={[['Value',currency(property.latestValuation)],['Equity',currency(property.equity)],['LTV',percent(property.currentLtv,1)],[property.simulatedVoid ? 'Simulated cash flow / mo' : 'Operating cash flow / mo',currency(property.operatingCashflow)]]}/></div>
    <div className="ux-tabs" role="group" aria-label="Property sections">{['Summary','Tenancy','Finance','Documents','Compliance','Activity'].map(name => <button type="button" key={name} className={tab === name ? 'active' : ''} aria-pressed={tab === name} onClick={() => setTab(name)}>{name}</button>)}</div>
    {tab === 'Summary' && <><div className="ux-hub-actions"><button type="button" className="secondary-button" onClick={() => go('Tenants')}>Tenancy records</button><button type="button" className="secondary-button" onClick={() => go('Documents & Expenses')}>Documents & expenses</button><button type="button" className="secondary-button" onClick={() => onEdit(property.id, 'gasExpiry')}>Compliance details</button></div><Facts rows={[['Contracted rent / mo',currency(property.contractualRent ?? property.rent)],['Tenancy',current.length ? 'Current tenancy recorded' : linkedTenants.length ? 'No current tenancy recorded' : 'No tenancy records'],['Mortgage balance',currency(property.loanAmount)],['Next fix expires',property.nextRemortgage ? shortDate(property.nextRemortgage) : 'Not recorded'],['Council tax',property.councilTaxBand || 'Not recorded'],['EPC',property.epc || 'Not recorded']]}/><div className="ux-hub-actions"><button type="button" className="secondary-button" onClick={() => go('Performance')}>Performance <ArrowUpRight size={14}/></button><button type="button" className="secondary-button" onClick={() => go('Contractors')}>Contractors <ArrowUpRight size={14}/></button></div></>}
    {tab === 'Tenancy' && <><Facts rows={[['Current tenants',String(current.length)],['Tenancy records',String(linkedTenants.length)],['Voids since ownership',property.ownedDays ? property.voidDays + ' / ' + property.ownedDays + ' days' : 'Not available']]}/>{linkedTenants.map(t => <div className="ux-record" key={t.id}><b>{t.name || 'Unnamed tenant'}</b><small>{tenantTenure(t).label}</small></div>)}<button type="button" className="secondary-button" onClick={() => go('Tenants')}>Manage tenancies <ArrowUpRight size={14}/></button></>}
    {tab === 'Finance' && <><Facts rows={[['Mortgage payment / mo',currency(property.monthlyPayment)],['Rate',percent(property.currentRate,2)],['Lender',property.lender || 'Not recorded'],['Linked loans',String(linkedLoans.length)]]}/><div className="ux-hub-actions"><button type="button" className="secondary-button" onClick={() => go('Loans')}>Loans</button><button type="button" className="secondary-button" onClick={() => go('Remortgage Simulator')}>Compare remortgages</button><button type="button" className="secondary-button" onClick={() => go('Costs & Cash Flows')}>Company costs</button></div></>}
    {tab === 'Documents' && <><p>{linkedDocs.length} linked document or expense records.</p>{linkedDocs.slice(0, 8).map((record, index) => <div className="ux-record" key={record.id ?? index}><b>{record.document?.title || record.document?.fileName || record.description || record.name || 'Expense or document'}</b><small>{record.date || record.document?.date || 'Date not recorded'}</small></div>)}{linkedDocs.length > 8 && <p>Showing 8 records. Open the full workspace for the complete list.</p>}<button type="button" className="secondary-button" onClick={() => go('Documents & Expenses')}>Open property documents & expenses <ArrowUpRight size={14}/></button></>}
    {tab === 'Compliance' && <div className="ux-rows">{operationalDiary([property]).map(item => <button key={item.key} type="button" className="ux-row" onClick={() => onEdit(property.id, {gas:'gasExpiry', eicr:'eicrExpiry', pat:'patExpiry', epc:'epcExpiry', remortgage:'latestRemortgage'}[item.type])}><CalendarClock size={16}/><span><b>{item.label}</b><small>{dueText(item)}</small></span><strong className={item.urgency === 'overdue' ? 'ux-overdue' : ''}>{shortDate(item.dueDate)}</strong><ChevronRight size={14}/></button>)}{!operationalDiary([property]).length && <p>No dates recorded.</p>}<button type="button" className="secondary-button" onClick={() => onEdit(property.id,'gasExpiry')}>Update compliance dates</button></div>}
    {tab === 'Activity' && <><h3>Upcoming</h3>{timeline.upcoming.length ? timeline.upcoming.slice(0,5).map(event => <div className="ux-record" key={event.id}><b>{event.title}</b><small>{event.date}</small></div>) : <p>No upcoming dates recorded.</p>}<h3>Recent activity</h3>{timeline.history.length ? timeline.history.slice(0,8).map(event => <div className="ux-record" key={event.id}><b>{event.title}</b><small>{event.occurredAt} · {event.category}</small></div>) : <p>No recorded activity.</p>}<button type="button" className="secondary-button" onClick={() => go('Timeline')}>Open property timeline <ArrowUpRight size={14}/></button></>}
  </section>
}

export function ScenarioPreview({ properties, companies, settings, currentVoids, includedIds, onClose }) {
  const [rentPercent, setRentPercent] = useState(0)
  const [ratePoints, setRatePoints] = useState(0)
  const [voidIds,setVoidIds] = useState(() => [...currentVoids])
  const [scenario,setScenario] = useState(0)
  const params = { properties, companies, settings }
  const baseline = previewPortfolio({ ...params, voidIds: currentVoids })
  const simulated = previewPortfolio({ ...params, voidIds, rentPercent, ratePoints })
  const before = baseline.scenarios[scenario].cashflow
  const after = simulated.scenarios[scenario].cashflow
  return <section className="panel ux-scenario" aria-label="What if simulation">
    <header><div><h2>What if? <SlidersHorizontal size={17}/></h2><p>Temporary preview only. Nothing is saved or changed in the real portfolio.</p></div><button type="button" className="text-button" onClick={onClose}>Close</button></header>
    <label>Cash flow scenario<select value={scenario} onChange={e => setScenario(Number(e.target.value))}><option value={0}>Conservative</option><option value={1}>Full occupancy</option><option value={2}>Maximal cash</option></select></label>
    <Facts rows={[['Current model / mo',currency(before)],['Simulated / mo',currency(after)],['Difference / mo',currency(after-before)],['Simulated cash buffer',simulated.bufferMonths.toFixed(1) + ' months']]}/>
    <label>Mortgage rate change: {ratePoints > 0 ? '+' : ''}{ratePoints.toFixed(2)} pp<BrainDrainNumericInput type="range" min="-2" max="3" step=".25" value={ratePoints} onChange={e => setRatePoints(Number(e.target.value))}/></label>
    <label>Contracted rent change: {rentPercent > 0 ? '+' : ''}{rentPercent}%<BrainDrainNumericInput type="range" min="-20" max="20" step="1" value={rentPercent} onChange={e => setRentPercent(Number(e.target.value))}/></label>
    <fieldset><legend>Simulate vacant properties</legend>{properties.filter(p => includedIds.includes(p.id)).map(p => <label className="ux-void-checkbox" key={p.id}><BrainDrainNumericInput type="checkbox" checked={voidIds.includes(String(p.id))} onChange={e => setVoidIds(v => e.target.checked ? [...v,String(p.id)] : v.filter(id => id !== String(p.id)))}/>{p.name}</label>)}</fieldset>
    <button type="button" className="secondary-button" onClick={() => {setRentPercent(0);setRatePoints(0);setVoidIds([...currentVoids]);setScenario(0)}}>Reset preview</button>
  </section>
}
