import { describe, expect, it } from 'vitest'
import { calculatePortfolio, projectPortfolio } from './calculations.js'
import { acquisitionCosts, maxAffordablePurchasePrice } from './acquisitionEngine.js'
import { projectTimeToNextBtl } from './nextBtlProjection.js'
import { compareRemortgageScenarios, createRemortgageComparison, calculateRemortgageScenario, remortgageOperatingCashflow } from './remortgage.js'
import { withPropertyLoans } from './loans.js'
import { buildPerformanceModel } from './performance.js'
import { buildRealisticEquityReleaseSchedule, realisticEquityReleaseCandidatesAtMonth } from './realisticEquityRelease.js'

const now = new Date('2026-07-15T12:00:00')
const settings = { accountType:'company', cashHeld:0, appreciationRate:0, rentGrowthRate:0, rateShock:0, companyCosts:[], extractions:[], fullyManaged:false }
const property = {id:'p',name:'BTL1',active:true,latestValuation:200000,rent:0,loanAmount:2400,baseRate:0,mortgageInterestOnly:false,mortgageTermMonths:3,mortgageAdmin:0,voidsOverride:0}
const loan = {id:'l',propertyId:'p',principalAmount:2400,rate:0,termMonths:3,interestOnly:false}
const canonical = withPropertyLoans([property],[loan])[0]
const assumptions = {jurisdiction:'scotland',ltv:75,adsRate:0,legalFees:0,mortgageFee:0}
const points = (cash, monthly) => Array.from({length:13},(_,month)=>({month,scenarios:[0,1,2].map(()=>({cashPot:cash+month*monthly,cashflow:month*monthly}))}))

describe('planning arithmetic audit',()=>{
  it('funds a £4k reserve deficit before accumulating a £25k deposit',()=>{
    const result=projectTimeToNextBtl({settings:{...settings,cashHeld:2000},portfolio:{cashHeld:2000,fixedCosts:1000,variableCosts:0},projectionPoints:points(2000,5000),targetPriceToday:100000,annualAppreciationRate:0,acquisitionAssumptions:assumptions,maxMonths:12,now})
    expect(result.startingSurplus).toBe(0)
    expect(result.reserveCash).toBe(6000)
    expect(result.points[1].availableCash).toBe(1000)
    expect(result.points[5].availableCash).toBe(21000)
    expect(result.crossing.month).toBe(6)
    expect(result.points[6].availableCash).toBe(26000)
  })
  it('does not erase an overdraft when buffer protection is disabled',()=>{
    const result=projectTimeToNextBtl({settings:{...settings,cashHeld:-4000},portfolio:{cashHeld:-4000,fixedCosts:0,variableCosts:0},projectionPoints:points(-4000,5000),targetPriceToday:100000,annualAppreciationRate:0,acquisitionAssumptions:assumptions,preserveBuffer:false,maxMonths:12,now})
    expect(result.points[0].availableCash).toBe(0)
    expect(result.points[1].availableCash).toBe(1000)
    expect(result.crossing.month).toBe(6)
  })
  it('never releases equity from explicitly disabled properties',()=>{
    const result=projectTimeToNextBtl({properties:[{...property,active:false}],settings,targetPriceToday:100000,annualAppreciationRate:0,acquisitionAssumptions:assumptions,preserveBuffer:false,equityReleaseSelections:{p:{enabled:true,targetLtv:.7}},maxMonths:12,now})
    expect(result.equityReleaseNow).toBe(0)
    expect(result.status).toBe('not-reached')
  })
  it.each([property,canonical])('charges every scheduled principal repayment, including the last',p=>{
    const projection=projectPortfolio([p],settings,12,now)
    for (let m=1;m<=3;m++) {
      expect(projection[m].scenarios[0].cashPot).toBeCloseTo(-800*m,6)
      expect(projection[m].scenarios[0].totalGain).toBeCloseTo(0,6)
    }
    expect(projection[4].scenarios[0].cashPot).toBeCloseTo(-2400,6)
    expect(projection[12].scenarios[0].totalGain).toBeCloseTo(0,6)
  })
  it('charges new interest from the month after a release, even when release is today',()=>{
    const projection=projectPortfolio([canonical],settings,12,now,{loanEvents:[{id:'r',propertyId:'p',month:0,loanDelta:12000,rate:.06}]})
    expect(projection[1].scenarios[0].cashPot).toBeCloseTo(-860,6)
    expect(projection[3].scenarios[0].cashPot).toBeCloseTo(-2580,6)
    expect(projection[4].scenarios[0].cashPot).toBeCloseTo(-2640,6)
  })
  it('expires timed extraction cash payments at the documented boundary',()=>{
    const projection=projectPortfolio([],{...settings,extractions:[{amount:500,enabled:true,monthsRemaining:2}]},12,now)
    expect(projection[1].scenarios[0].cashPot).toBe(-500)
    expect(projection[2].scenarios[0].cashPot).toBe(-1000)
    expect(projection[3].scenarios[0].cashPot).toBe(-1000)
    expect(projection[3].scenarios[0].cashflow).toBe(0)
  })
  it('distinguishes revaluation, extra borrowing and actual net cash released',()=>{
    const left={propertyValue:200000,loanAmount:120000,rate:5}
    const right={propertyValue:240000,loanAmount:140000,rate:5,feeMode:'amount',feeValue:2000,addFeeToLoan:true}
    const financed=compareRemortgageScenarios(left,right)
    expect(financed.loanChange).toBe(22000)
    expect(financed.equityChange).toBe(18000)
    expect(financed.netCashReleased).toBe(20000)
    expect(financed.equityRelease).toBe(20000)
    expect(compareRemortgageScenarios(left,{...right,addFeeToLoan:false}).netCashReleased).toBe(18000)
    expect(compareRemortgageScenarios(left,{...left,propertyValue:240000}).netCashReleased).toBe(0)
  })
  it('uses the canonical stressed repayment payment rather than interest alone',()=>{
    const p=calculatePortfolio([withPropertyLoans([{...property,rent:1000}],[{...loan,rate:.04}])[0]],{...settings,rateShock:.02},now).selected[0]
    const result=calculateRemortgageScenario(createRemortgageComparison(p).left)
    expect(result.monthlyInterest).toBeCloseTo(12,6)
    expect(result.monthlyPayment).toBeCloseTo(808.0133,3)
    expect(result.monthlyPayment).toBeCloseTo(p.monthlyPayment,8)
  })
  it.each([100000,145000,180000,250000,325000,200000.01])('returns the exact affordable price at the cash threshold %s',price=>{
    const config={...assumptions,adsRate:8,legalFees:1500}
    const cash=acquisitionCosts({...config,purchasePrice:price}).cashRequired
    expect(maxAffordablePurchasePrice(cash,config)).toBeCloseTo(price,7)
    expect(acquisitionCosts({...config,purchasePrice:price+.01}).cashRequired).toBeGreaterThan(cash)
  })
})

describe('Performance planning reconciliation',()=>{
  it('does not invent wealth by omitting the last repayment',()=>{
    const p={...canonical,purchasePrice:200000,purchaseDate:'2025-01-01',operatingCashflow:-800,monthlyPayment:800}
    const model=buildPerformanceModel({properties:[p],settings,scope:'p',horizonYears:1,now})
    const initial=model.actualPoints.at(-1)
    const points=model.projectionPoints
    expect(points[0].debt).toBe(1600)
    expect(points[1].debt).toBe(800)
    expect(points[2].debt).toBe(0)
    expect(points[2].netCash-initial.netCash).toBeCloseTo(-2400,6)
    expect(points[3].netCash).toBeCloseTo(points[2].netCash,6)
    expect(points[2].wealth).toBeCloseTo(initial.wealth,6)
  })
  it('increases automatic void allowances with rent instead of treating all rent growth as profit',()=>{
    const p={...property,purchasePrice:200000,purchaseDate:'2025-01-01',loanAmount:0,rent:1200,voidsOverride:'',operatingCashflow:1100}
    const model=buildPerformanceModel({properties:[p],settings:{...settings,rentGrowthRate:.12},scope:'p',horizonYears:1,now})
    expect(model.projection.monthlyRent).toBeCloseTo(1344,6)
    expect(model.projection.annualNetCashflow).toBeCloseTo(1232*12,6)
  })
})

describe('realistic release and remortgage reconciliation',()=>{
  it('never reports readiness before a fixed-rate expiry later this month',()=>{
    const p={...property,latestRemortgage:'2025-07-31',fixedRateMonths:12}
    const schedule=buildRealisticEquityReleaseSchedule({properties:[p],selections:{p:{enabled:true,targetLtv:.7}},now})
    expect(schedule[0].eligibleFromMonth).toBe(1)
    expect(realisticEquityReleaseCandidatesAtMonth({properties:[p],schedule,month:0,now})).toEqual([])
    const [candidate]=realisticEquityReleaseCandidatesAtMonth({properties:[p],schedule,month:1,now})
    expect(candidate.executionDate.getTime()).toBeGreaterThanOrEqual(schedule[0].remortgageDate.getTime())
  })
  it('does not count management costs as available cash when comparing mortgages',()=>{
    const p={rent:1000,fixedCosts:500,monthlyPayment:400,variableCosts:100,operatingCashflow:280}
    expect(remortgageOperatingCashflow(p,{monthlyPayment:400})).toBe(280)
    expect(remortgageOperatingCashflow(p,{monthlyPayment:300})).toBe(380)
  })
})
