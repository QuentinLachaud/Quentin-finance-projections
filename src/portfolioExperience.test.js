import { describe, expect, it } from 'vitest'
import { attentionItems, operationalDiary, previewPortfolio, uxGroups, lastCompleteComparison, mobileWorkspace, scenarioOffsets, scenarioInputs } from './portfolioExperience.js'
import { calculatePortfolio, projectPortfolio } from './calculations.js'
import { calculateMultiCompanyPortfolio, createPortfolioCompany } from './multiCompany.js'
import { applySimulatedVoids } from './voidSimulation.js'
const now = new Date('2026-12-11T12:00:00Z')
const property = (id, companyId, rent=1000, active=true) => ({
  id, companyId, name:id, active, rent, latestValuation:150000, homeReportPurchase:150000,
  loanAmount:100000, baseRate:.05, mortgageInterestOnly:true, factorsFees:100,
  repairs:50, applianceReserve:10, legionella:0, gasCertificate:0, eicr:0, mortgageAdmin:0,
  voidsOverride:0,
})
const settings = {accountType:'company',taxJurisdiction:'scotland',bufferMonths:6,appreciationRate:0,managementRate:0}
const companies = [createPortfolioCompany('a'),createPortfolioCompany('b')]
const props = [property('one','a'),property('two','b',1100)]
describe('consolidated experience invariants', () => {
  it('preserves every eligible destination exactly once and hides unavailable company workspaces', () => {
    const nav = [['Overview'],['Properties'],['Tenants'],['Banking'],['Performance'],['Compliance'],['Plan & billing']]
    expect(uxGroups(nav).flatMap(g=>g.items.map(i=>i[0])).sort()).toEqual(nav.map(i=>i[0]).sort())
    expect(uxGroups(nav).flatMap(g=>g.items.map(i=>i[0]))).not.toContain('Companies')
  })
  it('orders expiry dates and includes financially excluded properties without changing them', () => {
    const records = [{...property('one','a',1000,false),gasExpiry:'2026-12-01',eicrExpiry:'2027-06-01'}, {...property('two','b'),patExpiry:'2026-12-20'}]
    const copy = structuredClone(records)
    const diary = operationalDiary(records, now)
    expect(diary.filter(i=>i.type!=='remortgage').map(i=>[i.propertyId,i.urgency])).toEqual([['one','overdue'],['two','due'],['one','future']])
    expect(records).toEqual(copy)
  })
  it('does not infer vacancy from missing tenancy data or a modelling flag', () => {
    const portfolio = {count:2,extraCashNeeded:0}
    expect(attentionItems([{...props[0],simulatedVoid:true}],[],portfolio,now).some(i=>i.type==='tenancy')).toBe(false)
    const tenants = [{id:'t1',propertyId:'one',moveIn:'2025-01-01',moveOut:'2026-12-01'}, {id:'t2',propertyId:'two',moveIn:'2025-01-01',moveOut:'2026-12-20'}]
    expect(attentionItems(props,tenants,portfolio,now).filter(i=>i.type==='tenancy').map(i=>i.key).sort()).toEqual(['moveout:t2','vacancy:one'])
  })
  it('preserves baseline results across separate companies, exclusions and existing simulated voids', () => {
    const input = {properties:props,companies:[companies[0],{...companies[1],enabled:false}],settings,voidIds:['one'],now}
    const original = structuredClone(input)
    const baseline = calculateMultiCompanyPortfolio(applySimulatedVoids(input.properties,input.voidIds),input.companies,input.settings,now)
    const preview = previewPortfolio(input)
    expect(preview.scenarios).toEqual(baseline.scenarios)
    expect(preview.count).toBe(1)
    expect(input).toEqual(original)
  })
  it('applies rent and interest overlays only to cloned inputs and keeps void fixed costs', () => {
    const input = {properties:props,companies,settings,now}
    const original = structuredClone(input)
    const base = previewPortfolio(input)
    const preview = previewPortfolio({...input,voidIds:['one'],rentPercent:10,ratePoints:1})
    expect(preview.rent).toBeCloseTo(1210)
    expect(preview.totalLoans).toEqual(base.totalLoans)
    expect(preview.propertyFixedCosts).toBeGreaterThan(base.propertyFixedCosts)
    expect(preview.scenarios[0].tax).toBeGreaterThanOrEqual(0)
    expect(input).toEqual(original)
    expect(previewPortfolio(input)).toEqual(base)
  })
  it('uses the private-landlord calculation rather than company tax', () => {
    const privateSettings = {...settings,accountType:'private',grossAnnualIncome:40000}
    expect(previewPortfolio({properties:props,companies,settings:privateSettings,now}).scenarios)
      .toEqual(calculatePortfolio(applySimulatedVoids(props,[]),privateSettings,now).scenarios)
  })
  it('does not treat missing bank values or the current incomplete month as comparable', () => {
    const points = [{date:'2026-09',monthlyCashflow:50,actualBankCashflow:0},{date:'2026-10',monthlyCashflow:100,actualBankCashflow:null},{date:'2026-11',monthlyCashflow:100,actualBankCashflow:-10},{date:'2026-12',monthlyCashflow:150,actualBankCashflow:500}]
    expect(lastCompleteComparison(points,'2026-12')).toEqual({date:'2026-11',expected:100,actual:-10,variance:-110})
    expect(lastCompleteComparison([points[0]],'2026-12').actual).toBe(0)
    expect(lastCompleteComparison([points[1]],'2026-12')).toBeNull()
  })
})

describe('planning and navigation expansion', () => {
  it('preserves the schedule and future destinations exactly once', () => {
    const nav = [['Overview'],['Portfolio Schedule'],['Projections'],['Future workspace']]
    expect(uxGroups(nav).flatMap(g=>g.items).map(i=>i[0]).sort()).toEqual(nav.map(i=>i[0]).sort())
    expect(mobileWorkspace('Portfolio Schedule')).toBe('Properties')
    expect(mobileWorkspace('Remortgage Simulator')).toBe('Projections')
    expect(mobileWorkspace('Loans')).toBe('Banking')
    expect(mobileWorkspace('Future workspace')).toBe('More')
  })
  it('keeps baseline exact for zero offsets and does not mutate source records', () => {
    const original = structuredClone({properties:props,settings})
    const input = scenarioInputs(props,settings,{})
    expect(projectPortfolio(input.properties,input.settings,12,now)).toEqual(projectPortfolio(props,settings,12,now))
    expect({properties:props,settings}).toEqual(original)
  })
  it('validates persisted offsets and applies percentage points without changing actual inputs', () => {
    expect(scenarioOffsets({rate:99,rent:-90,growth:Infinity,appreciation:'2'})).toEqual({rate:3,rent:-20,growth:0,appreciation:0})
    const input = scenarioInputs(props,{...settings,rateShock:.01,rentGrowthRate:.015},{rate:-.5,rent:10,growth:1})
    expect(input.properties[0].rent).toBeCloseTo(1100)
    expect(input.settings.rateShock).toBeCloseTo(.005)
    expect(input.settings.rentGrowthRate).toBeCloseTo(.025)
    expect(props[0].rent).toBe(1000)
  })
})
