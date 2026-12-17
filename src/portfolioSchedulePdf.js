import { scheduleCells, scheduleColumns, scheduleNote } from './portfolioSchedule.js'

// Use the same allowlisted table as the on-screen preview. Wrap cells,
// repeat headings and paginate; never truncate addresses or omit properties.
export async function buildPortfolioSchedulePdf(schedule) {
  const { jsPDF } = await import('jspdf')
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4', compress: false })
  const margin = 14, right = 283, bottom = 184
  let y = 0
  const drawHeader = () => {
    doc.setFont('helvetica', 'bold')
    doc.setTextColor(24, 49, 83)
    doc.setFontSize(20)
    doc.text('Portfolio Schedule', margin, 19)
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(9)
    doc.setTextColor(90, 98, 106)
    doc.text('Private & Confidential', right, 17, { align: 'right' })
    const scope = doc.splitTextToSize(schedule.scope + '  |  Reporting date: ' + schedule.reportingDate, right - margin)
    doc.text(scope, margin, 26)
    y = 31 + (scope.length - 1) * 4
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(8)
    let x = margin
    for (const column of scheduleColumns) {
      doc.text(column.label, column.numeric ? x + column.width - 2 : x + 1, y + 5, { align: column.numeric ? 'right' : 'left' })
      x += column.width
    }
    y += 8
    doc.setDrawColor(180, 190, 200)
    doc.line(margin, y, right, y)
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(9)
  }
  const nextPage = () => { doc.addPage(); drawHeader() }
  const drawRow = (row, bold = false) => {
    doc.setFont('helvetica', bold ? 'bold' : 'normal')
    doc.setFontSize(9)
    const lines = scheduleCells(row).map((value, index) => doc.splitTextToSize(String(value ?? ''), scheduleColumns[index].width - 3))
    const count = Math.max(1, ...lines.map(cell => cell.length))
    if (y + count * 4 + 5 > bottom && count * 4 + 5 < 130) nextPage()
    for (let offset = 0; offset < count;) {
      if (y + 9 > bottom) nextPage()
      const take = Math.min(count - offset, Math.floor((bottom - y - 5) / 4))
      doc.setFont('helvetica', bold ? 'bold' : 'normal')
      doc.setFontSize(9)
      doc.setTextColor(38, 42, 48)
      let x = margin
      scheduleColumns.forEach((column, index) => {
        const part = lines[index].slice(offset, offset + take)
        part.forEach((line, i) => doc.text(line, column.numeric ? x + column.width - 2 : x + 1, y + 5 + i * 4, { align: column.numeric ? 'right' : 'left' }))
        x += column.width
      })
      y += take * 4 + 5
      doc.setDrawColor(222, 226, 230)
      doc.line(margin, y, right, y)
      offset += take
    }
  }
  drawHeader()
  for (const row of schedule.rows) drawRow(row)
  if (schedule.rows.length) drawRow(schedule.totals, true)
  else { doc.text('No properties to report.', margin, y + 8); y += 12 }
  doc.setFont('helvetica', 'normal')
  doc.setFontSize(8)
  const pages = doc.getNumberOfPages()
  for (let page = 1; page <= pages; page++) {
    doc.setPage(page)
    doc.setTextColor(90, 98, 106)
    doc.text(doc.splitTextToSize(scheduleNote, right - margin - 25), margin, 193)
    doc.text('Page ' + page + ' of ' + pages, right, 193, { align: 'right' })
  }
  return doc
}

export async function exportPortfolioSchedulePdf(schedule) {
  const doc = await buildPortfolioSchedulePdf(schedule)
  doc.save('portfolio-schedule-' + schedule.reportingDate + '.pdf')
}
