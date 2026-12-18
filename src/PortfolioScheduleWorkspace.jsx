import React, { useState } from 'react'
import { Download, Pencil, Check, RotateCcw, Trash2 } from 'lucide-react'
import { buildPortfolioSchedule, scheduleCells, scheduleColumns, scheduleEditableKeys, validScheduleEdit } from './portfolioSchedule.js'
import { exportPortfolioSchedulePdf } from './portfolioSchedulePdf.js'
import BrainDrainNumericInput from './BrainDrainNumericInput.jsx'
import './portfolioSchedule.css'

export default function PortfolioScheduleWorkspace({ properties, loans, companies = [] }) {
  const [scope, setScope] = useState('')
  const [editing, setEditing] = useState(false)
  const [edits, setEdits] = useState(() => new Map())
  const [excludedIds, setExcludedIds] = useState(() => new Set())
  const [exporting, setExporting] = useState(false)
  const [error, setError] = useState('')
  const companyId = companies.some(company => String(company.id) === scope) ? scope : null
  const original = buildPortfolioSchedule({ properties, loans, companies, companyId, excludedIds })
  const schedule = buildPortfolioSchedule({ properties, loans, companies, companyId, edits, excludedIds })
  const removeRow = id => setExcludedIds(previous => new Set([...previous, id]))
  const invalid = schedule.rows.some(row => Object.entries(edits.get(row.propertyId) || {}).some(([key, value]) => !validScheduleEdit(key, value)))
  const update = (id, key, value) => setEdits(previous => {
    const next = new Map(previous)
    next.set(id, { ...next.get(id), [key]: value })
    return next
  })
  const exportPdf = async () => {
    if (invalid || exporting || !schedule.rows.length) return
    setExporting(true)
    setError('')
    try { await exportPortfolioSchedulePdf(schedule) }
    catch { setError('Could not export the PDF. Please try again.') }
    finally { setExporting(false) }
  }
  const cells = (row, index = null) => scheduleCells(row).map((value, columnIndex) => {
    const column = scheduleColumns[columnIndex]
    const key = column.key
    const editable = editing && index != null && scheduleEditableKeys.includes(key)
    const raw = edits.get(row.propertyId)?.[key] ?? original.rows[index]?.[key] ?? ''
    const valid = validScheduleEdit(key, raw)
    return <td key={key} className={column.numeric ? 'schedule-number' : ''}>{editable
      ? <BrainDrainNumericInput type="text" className={'schedule-edit-input' + (column.numeric ? ' schedule-edit-number' : '')}
          inputMode={column.numeric ? 'decimal' : undefined}
          aria-label={column.label + ' for property ' + (index + 1)}
          aria-invalid={!valid}
          title={valid ? undefined : 'Enter a non-negative amount with up to two decimal places; valuation must be positive.'}
          value={raw} onChange={event => update(row.propertyId, key, event.target.value)} disabled={exporting} />
      : value}</td>
  })
  return <div className="portfolio-schedule-workspace">
    <div className="company-summary-toolbar">
      {companies.length > 0 && <label>Portfolio scope<select value={companyId ?? ''} onChange={event => setScope(event.target.value)} disabled={exporting}><option value="">Enabled properties</option>{companies.map(company => <option key={company.id} value={String(company.id)}>{company.name}</option>)}</select></label>}
      <button type="button" className="secondary-button" disabled={exporting || (!editing && !schedule.rows.length) || (editing && invalid)} aria-pressed={editing} onClick={() => setEditing(value => !value)}>{editing ? <Check size={16} /> : <Pencil size={16} />}{editing ? 'Done editing' : 'Edit report'}</button>
      {excludedIds.size > 0 && <button type="button" className="secondary-button" disabled={exporting} onClick={() => setExcludedIds(new Set())}>Restore removed rows ({excludedIds.size})</button>}
      {(edits.size > 0 || excludedIds.size > 0) && <button type="button" className="secondary-button" disabled={exporting} onClick={() => { setEdits(new Map()); setExcludedIds(new Set()) }}><RotateCcw size={16} />Reset edits</button>}
      <button type="button" className="primary-button" disabled={exporting || !schedule.rows.length || invalid} onClick={exportPdf}><Download size={16} />{exporting ? 'Exporting…' : 'Export PDF'}</button>
    </div>
    {editing && <p className="schedule-edit-hint">Report-only edits. Use accurate figures; LTV and totals update automatically. Saved property records are unchanged.</p>}
    {invalid && <p role="alert" className="schedule-edit-error">Correct the highlighted amounts before exporting.</p>}
    {error && <p role="alert">{error}</p>}
    <article className="portfolio-schedule-paper" aria-label="Portfolio Schedule preview">
      <header><div><h2>Portfolio Schedule</h2><p>{schedule.scope} · Reporting date {schedule.reportingDate}</p></div><span>Private &amp; Confidential</span></header>
      <div className="portfolio-schedule-table-scroll" role="region" aria-label="Property schedule table" tabIndex={0}>
        <table className={editing ? 'schedule-editing' : undefined}><thead><tr>{scheduleColumns.map(column => <th scope="col" key={column.key} className={column.numeric ? 'schedule-number' : ''}>{column.label}</th>)}{editing && <th scope="col" className="schedule-row-action"><span className="schedule-sr-only">Remove row</span></th>}</tr></thead>
        <tbody>{schedule.rows.map((row, index) => <tr key={row.propertyId}>{cells(row, index)}{editing && <td className="schedule-row-action"><button type="button" className="schedule-remove-row" aria-label={'Remove row ' + (index + 1) + ' from report'} title="Remove from report only" onClick={() => removeRow(row.propertyId)} disabled={exporting}><Trash2 size={17} /></button></td>}</tr>)}{!schedule.rows.length && <tr><td colSpan={scheduleColumns.length + (editing ? 1 : 0)}>No properties to report.</td></tr>}</tbody>
        {!!schedule.rows.length && <tfoot><tr>{cells(schedule.totals)}{editing && <td className="schedule-row-action" />}</tr></tfoot>}</table>
      </div>
    </article>
  </div>
}
