import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { isOverdueComplianceDate } from './complianceDateStatus.js'
import { supportedPropertyRows } from './propertyDisclosure.js'

const now = new Date('2026-12-09T17:00:00Z')
const keys = ['gasExpiry', 'eicrExpiry', 'patExpiry', 'epcExpiry', 'brokerDate']
const mortgage = { latestRemortgage: '2024-02-28', fixedRateMonths: 36 }

describe('overdue property compliance dates', () => {
  it.each(keys)('flags past %s and only past dates', (key) => {
    for (const [value, overdue] of [
      ['2026-12-08', true], ['2026-12-09', false], ['2026-12-10', false],
      ['', false], [null, false], ['invalid', false], ['2026-02-30', false],
    ]) {
      expect(isOverdueComplianceDate({ ...mortgage, [key]: value }, key, now)).toBe(overdue)
    }
  })

  it('does not mark unrelated historical dates or unsupported broker dates', () => {
    expect(isOverdueComplianceDate({ purchaseDate: '2020-01-01' }, 'purchaseDate', now)).toBe(false)
    expect(isOverdueComplianceDate({ brokerDate: '2026-12-01' }, 'brokerDate', now)).toBe(false)
  })

  it('handles calculated Date objects and the UK midnight boundary', () => {
    expect(isOverdueComplianceDate({ ...mortgage, brokerDate: new Date(2026, 11, 8, 12) }, 'brokerDate', now)).toBe(true)
    const property = { gasExpiry: '2026-07-01' }
    expect(isOverdueComplianceDate(property, 'gasExpiry', new Date('2026-07-01T22:59:59Z'))).toBe(false)
    expect(isOverdueComplianceDate(property, 'gasExpiry', new Date('2026-07-01T23:00:00Z'))).toBe(true)
  })

  it('clears the alert when an expiry is renewed', () => {
    const property = { gasExpiry: '2026-12-01' }
    expect(isOverdueComplianceDate(property, 'gasExpiry', now)).toBe(true)
    expect(isOverdueComplianceDate({ ...property, gasExpiry: '2027-12-01' }, 'gasExpiry', now)).toBe(false)
  })

  it('uses the same overdue renderer on desktop and mobile and retains edit actions', () => {
    const app = readFileSync(new URL('./App.jsx', import.meta.url), 'utf8')
    expect(app).toContain('<PropertyMetricDisplay property={property} getter={getter} supportKey={supportKey} />')
    expect(app).toContain('<PropertyMetricDisplay property={mobileProperty} getter={getter} supportKey={supportKey} />')
    expect(app).toContain('className="negative" title="Overdue')
    expect(app).toContain('<PropertyMetricEditButton property={mobileProperty}')
    expect(app).toContain('<PropertyMetricEditButton property={property}')
  })
})

describe('compliance dates remain visible in Essentials', () => {
  const app = readFileSync(new URL('./App.jsx', import.meta.url), 'utf8')
  const group = app.split("{ title: 'Compliance & timing'")[1]?.split(']},')[0] ?? ''
  // Read the actual row definitions, so an accidental advanced-only flag fails the test.
  const rows = Array.from(group.matchAll(/\['([^']+)', \(p\) => shortDate\(p\.(\w+)\), 'date', (true|false), (?:null|'\w+'), null, '(\w+)'\]/g),
    ([, label, key, advanced, supportKey]) => [label, (p) => p[key], 'date', advanced === 'true', null, null, supportKey])
  const expected = ['brokerDate', 'gasExpiry', 'eicrExpiry', 'patExpiry', 'epcExpiry']
  const property = { ...mortgage, ...Object.fromEntries(expected.map((key) => [key, '2026-12-08'])) }

  it.each([false, true])('keeps all recorded compliance dates visible (advanced=%s)', (advanced) => {
    expect(rows.map((row) => row[6])).toEqual(expected)
    expect(supportedPropertyRows(rows, advanced, [property]).map((row) => row[6])).toEqual(expected)
    expect(supportedPropertyRows(rows, advanced, [{}, property]).map((row) => row[6])).toEqual(expected)
  })

  it('preserves sparse-property disclosure without inventing expiry dates', () => {
    expect(supportedPropertyRows(rows, false, [{ gasExpiry: '2027-01-01' }]).map((row) => row[6])).toEqual(['gasExpiry'])
    expect(supportedPropertyRows(rows, false, [{}])).toEqual([])
  })
})
