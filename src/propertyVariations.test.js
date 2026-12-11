import { describe, expect, it } from 'vitest'
import { createBlankProperty } from './data.js'
import { newVariation, saveVariation, removeVariation, promoteVariation, variationModelProperties, variationsFor, variationSourceKey, variationSourceGroups, cloneVariationSource } from './propertyVariations.js'
import { calculatePortfolio, projectPortfolio } from './calculations.js'
import { calculateMultiCompanyPortfolio, createPortfolioCompany } from './multiCompany.js'
import { applySimulatedVoids } from './voidSimulation.js'
import { withPropertyLoans } from './loans.js'

const fixture = () => ({
  properties: [
    { ...createBlankProperty('BTL1'), id: 'p1', companyId: 'c1', address: '1 Main St', rent: 1000, latestValuation: 200000, tenantId: 't1', tenantName: 'Private tenant', gasExpiry: '2027-01-01', mortgageNumber: 'SECRET', factorsAccountNumber: 'PRIVATE' },
    { ...createBlankProperty('BTL2'), id: 'p2', companyId: 'c2', rent: 1100, latestValuation: 160000 },
  ],
  loans: [
    { id: 'l1', propertyId: 'p1', lender: 'A', principalAmount: 100000, rate: .04, feeMode: 'amount', feeValue: 0, termMonths: 240, interestOnly: true, mortgageNumber: 'SECRET' },
    { id: 'l2', propertyId: 'p1', lender: 'B', principalAmount: 25000, currentBalance: 20000, rate: .06, termMonths: 180, interestOnly: false },
    { id: 'l3', propertyId: 'p2', lender: 'C', principalAmount: 80000, rate: .05, termMonths: 240, interestOnly: true },
  ],
  tenants: [{ id: 't1', propertyId: 'p1' }],
  expenses: [{ id: 'e1', property: 'BTL1', amount: -72 }],
  propertyTimelineEvents: [{ id: 'history1', propertyId: 'p1' }],
  performanceEvents: [{ id: 'perf1', propertyId: 'p1' }],
  companies: [createPortfolioCompany('c1','A'), createPortfolioCompany('c2','B')],
  remortgageComparisons: [],
  settings: { accountType: 'company', cashHeld: 10000, companyCosts: [], extractions: [], appreciationRate: .03, rentGrowthRate: .02, rateShock: 0, bufferMonths: 6 },
})
const add = state => {
  const draft = newVariation(state.properties[0], state.properties[0], state.loans, 'Higher rent')
  draft.fields.rent = 1500
  draft.loans[0].rate = .05
  return { draft, state: saveVariation(state,'p1',draft) }
}
const total = (state, props) => calculateMultiCompanyPortfolio(props,state.companies,state.settings)

describe('Property variations are isolated financial models', () => {
  it('starts from identical finances including separate amortising and interest-only loans', () => {
    const s = fixture()
    const draft = newVariation(s.properties[0], s.properties[0], s.loans)
    const saved = saveVariation(s, 'p1', draft)
    const base = total(s, withPropertyLoans(s.properties,s.loans))
    const model = total(saved, variationModelProperties(saved.properties,saved.loans,{p1:draft.id}))
    expect(model.totalLoans).toBe(base.totalLoans)
    expect(model.rent).toBe(base.rent)
    expect(model.scenarios.map(x=>x.cashflow)).toEqual(base.scenarios.map(x=>x.cashflow))
    expect(draft.loans).toHaveLength(2)
    expect(draft.loans[1].currentBalance).toBe(20000)
    expect(JSON.stringify(draft)).not.toContain('SECRET')
  })
  it('switches exactly one model per property without double counting or mutating records', () => {
    const s = fixture(), snapshot = structuredClone(s)
    const a = add(s)
    const second = newVariation(a.state.properties[0],s.properties[0],s.loans,'Cheaper')
    second.fields.rent = 800
    const saved = saveVariation(a.state,'p1',second)
    const selected = variationModelProperties(saved.properties,saved.loans,{p1:a.draft.id})
    expect(selected).toHaveLength(2)
    expect(total(saved,selected).rent).toBe(2600)
    expect(total(saved,selected).count).toBe(2)
    expect(total(saved,variationModelProperties(saved.properties,saved.loans,{p1:second.id})).rent).toBe(1900)
    expect(total(saved,variationModelProperties(saved.properties,saved.loans,{})).rent).toBe(2100)
    expect(saved.loans).toEqual(s.loans)
    expect(saved.tenants).toEqual(s.tenants)
    expect(saved.expenses).toEqual(s.expenses)
    expect(s).toEqual(snapshot)
  })
  it('respects voids and company/property inclusion, and produces canonical projections', () => {
    const { state:s,draft } = add(fixture())
    const props = variationModelProperties(s.properties,s.loans,{p1:draft.id})
    const voided = total(s,applySimulatedVoids(props,['p1']))
    expect(voided.rent).toBe(1100)
    expect(voided.totalLoans).toBe(200000)
    expect(total(s,props.map(p=>p.id==='p1'?{...p,active:false}:p)).rent).toBe(1100)
    expect(total({...s,companies:s.companies.map(c=>c.id==='c1'?{...c,enabled:false}:c)},props).rent).toBe(1100)
    const baseline = projectPortfolio(withPropertyLoans(s.properties,s.loans),s.settings,12)
    const variant = projectPortfolio(props,s.settings,12)
    expect(variant[12]).not.toEqual(baseline[12])
  })
  it('imports an existing duplicate as a snapshot without changing either source or legal owner', () => {
    const s = fixture()
    const draft = newVariation(s.properties[0],s.properties[1],s.loans,'Copy')
    const saved = saveVariation(s,'p1',draft)
    const [first,second] = variationModelProperties(saved.properties,saved.loans,{p1:draft.id})
    expect(first).toMatchObject({ id:'p1', companyId:'c1', rent:1100, tenantId:'t1', address:'1 Main St' })
    expect(first.financeLoans[0].propertyId).toBe('p1')
    expect(second).toMatchObject({id:'p2',companyId:'c2',rent:1100})
    expect(saved.properties[1]).toEqual(s.properties[1])
  })
  it('promotes an independent excluded property with fresh loan ids and no linked private records', () => {
    const { state:s,draft } = add(fixture())
    const promoted = promoteVariation(s,'p1',draft.id,'BTL4')
    const property = promoted.properties.find(p=>p.name==='BTL4')
    expect(property).toMatchObject({active:false,companyId:'c1',rent:1500,tenantName:'',gasExpiry:'',mortgageNumber:'',factorsAccountNumber:''})
    expect(property.id).not.toBe('p1')
    const loans = promoted.loans.filter(l=>l.propertyId===property.id)
    expect(loans).toHaveLength(2)
    expect(loans.every(l=>!s.loans.some(old=>old.id===l.id))).toBe(true)
    expect(promoted.tenants).toEqual(s.tenants)
    expect(promoted.expenses).toEqual(s.expenses)
    expect(promoted.propertyTimelineEvents).toEqual(s.propertyTimelineEvents)
    expect(variationsFor(promoted.properties[0])).toHaveLength(1)
    expect(total(promoted,withPropertyLoans(promoted.properties,promoted.loans)).count).toBe(2)
    expect(()=>promoteVariation(s,'p1',draft.id,'BTL2')).toThrow()
  })
  it('falls back to original when selection is missing or invalid and rejects invalid/duplicate edits', () => {
    const {state:s,draft} = add(fixture())
    expect(()=>saveVariation(s,'p1',{...draft,fields:{...draft.fields,rent:-1}})).toThrow()
    expect(()=>saveVariation(s,'p1',{...draft,id:'other'})).toThrow()
    const broken = s.properties.map(p=>p.id==='p1'?{...p,modelVariations:[{...draft,fields:{}}]}:p)
    expect(variationModelProperties(broken,s.loans,{p1:draft.id})[0]).toMatchObject({rent:1000,modelVariationError:true})
    const removed = removeVariation(s,'p1',draft.id)
    expect(variationModelProperties(removed.properties,removed.loans,{p1:draft.id})[0].rent).toBe(1000)
  })
})

describe('Clone sources for saved property variants', () => {
  it('lists every original and variant under its property without relying on names', () => {
    const {state:s,draft} = add(fixture())
    expect(variationSourceGroups(s.properties,'p2')).toEqual([
      { id:'p1', label:'BTL1', options:[{value:variationSourceKey('p1'),label:'Original'},{value:variationSourceKey('p1',draft.id),label:'Higher rent (variation)'}] },
      { id:'p2', label:'BTL2 (this BTL)', options:[{value:variationSourceKey('p2'),label:'Original'}] },
    ])
  })
  it.each(['p1','p2'])('clones the saved assumptions, not actual loans, to %s', targetId => {
    const {state:s,draft} = add(fixture())
    const snapshot = structuredClone(s)
    const base = s.properties.find(p=>p.id===targetId)
    const clone = cloneVariationSource(base,s.properties,s.loans,variationSourceKey('p1',draft.id),'Clone')
    expect(clone.id).not.toBe(draft.id)
    expect(clone.fields).toEqual(draft.fields)
    expect(clone.loans.map(({id,propertyId,...fields})=>fields)).toEqual(draft.loans.map(({id,propertyId,...fields})=>fields))
    expect(clone.loans.every(l=>l.propertyId===targetId && !draft.loans.some(old=>old.id===l.id) && !s.loans.some(old=>old.id===l.id))).toBe(true)
    clone.fields.rent = 900
    clone.loans[0].rate = .07
    expect(s).toEqual(snapshot)
  })
  it('copies originals and fails closed for missing or malformed variation sources', () => {
    const s = fixture(), base = s.properties[0]
    const copy = cloneVariationSource(base,s.properties,s.loans,variationSourceKey('p2'),'Copy')
    expect(copy.fields.rent).toBe(1100)
    expect(copy.loans[0].principalAmount).toBe(80000)
    for (const key of ['oops',variationSourceKey('missing'),variationSourceKey('p1','missing')]) {
      expect(()=>cloneVariationSource(base,s.properties,s.loans,key,'Copy')).toThrow()
    }
  })
})
