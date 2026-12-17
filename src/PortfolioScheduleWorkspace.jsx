import React, { useState } from 'react'
import { Download } from 'lucide-react'
import { buildPortfolioSchedule, scheduleCells, scheduleColumns, scheduleNote } from './portfolioSchedule.js'
import { exportPortfolioSchedulePdf } from './portfolioSchedulePdf.js'
import './portfolioSchedule.css'

export default function PortfolioScheduleWorkspace({ properties, loans, companies = [] }) {
  const [scope, setScope] = useState('')
  const [exporting, setExporting] = useState(false)
  const [error, setError] = useState('')
  const companyId = companies.some(company => String(company.id) === scope) ? scope : null
  const schedule = buildPortfolioSchedule({ properties, loans, companies, companyId })
  const exportPdf = async () => {
    setExporting(true)
    setError('')
    try { await exportPortfolioSchedulePdf(schedule) }
    catch { setError('Could not export the PDF. Please try again.') }
    finally { setExporting(false) }
  }
  const cells = row => scheduleCells(row).map((value, index) => <td key={scheduleColumns[index].key} className={scheduleColumns[index].numeric ? 'schedule-number' : ''}>{value}</td>)
  return <div className="portfolio-schedule-workspace">
    <div className="company-summary-toolbar">
      {companies.length > 0 && <label>Portfolio scope<select value={companyId ?? ''} onChange={event => setScope(event.target.value)}><option value="">All properties</option>{companies.map(company => <option key={company.id} value={String(company.id)}>{company.name}</option>)}</select></label>}
      <button type="button" className="primary-button" disabled={exporting || !schedule.rows.length} onClick={exportPdf}><Download size={16} />{exporting ? 'Exporting…' : 'Export PDF'}</button>
    </div>
    {error && <p role="alert">{error}</p>}
    <p className="schedule-help">Broker-facing schedule using original records, independent of scenario and inclusion toggles. Review before sharing.</p>
    <article className="portfolio-schedule-paper" aria-label="Portfolio Schedule preview">
      <header><div><h2>Portfolio Schedule</h2><p>{schedule.scope} · Reporting date {schedule.reportingDate}</p></div><span>Private &amp; Confidential</span></header>
      <div className="portfolio-schedule-table-scroll" role="region" aria-label="Property schedule table" tabIndex={0}>
        <table><thead><tr>{scheduleColumns.map(column => <th scope="col" key={column.key} className={column.numeric ? 'schedule-number' : ''}>{column.label}</th>)}</tr></thead>
        <tbody>{schedule.rows.map((row, index) => <tr key={index}>{cells(row)}</tr>)}{!schedule.rows.length && <tr><td colSpan={scheduleColumns.length}>No properties to report.</td></tr>}</tbody>
        {!!schedule.rows.length && <tfoot><tr>{cells(schedule.totals)}</tr></tfoot>}</table>
      </div>
      <footer>{scheduleNote}</footer>
    </article>
  </div>
}
