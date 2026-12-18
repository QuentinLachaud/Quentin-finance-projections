import BrainDrainNumericInput from './BrainDrainNumericInput.jsx'
import React, { useEffect, useMemo, useRef, useState } from 'react'
import {
  ArrowDownRight, ArrowUpRight, Building2, CalendarClock, Check, ChevronDown, CircleHelp,
  ChevronUp, PoundSterling, Copy, ExternalLink, Gauge, Home, Landmark, MapPin, Menu,
  Pencil, Plus, RotateCcw, Search, ShieldCheck, Sparkles, Trash2, TrendingUp, Moon, Sun,
  WalletCards, X, LogOut, Settings, Cloud, CloudOff, ReceiptText, FileText, Users, UserRound, RefreshCw, AlertTriangle, Coffee, KeyRound, Wrench,
} from 'lucide-react'
import { assumptions, createBlankProperty, COUNCIL_TAX_BANDS, DEFAULT_DEPOSIT_SCHEME, editableSections, newAccountDefaults, normalizePropertyRecord } from './data.js'
import { calculatePortfolio, calculateProperty, currency, percent, projectPortfolio, shortDate } from './calculations.js'
import { applySimulatedVoids } from './voidSimulation.js'
import './voidSimulation.css'
import { VariationMenu, VariationEditor } from './PropertyVariations.jsx'
import { variationModelProperties, variationsFor, saveVariation, removeVariation, promoteVariation } from './propertyVariations.js'
import { calendarDate, dateInputValue } from './dateUtils.js'
import { isOverdueComplianceDate } from './complianceDateStatus.js'
import {
  activeOfficers, activePsc, companyDeadlines, formatCompanyAddress,
  identityVerificationSummary, officialCompanyUrl, outstandingCharges,
} from './companiesHouse.js'
import AuthScreen from './AuthScreen.jsx'
import BrandLogo from './BrandLogo.jsx'
import BrandLoadingScreen from './BrandLoadingScreen.jsx'
import PortfolioCrashBoundary from './PortfolioCrashBoundary.jsx'
import BankWorkspace from './BankWorkspace.jsx'
import CompanyFinancialSummaryWorkspace from './CompanyFinancialSummaryWorkspace.jsx'
import PortfolioScheduleWorkspace from './PortfolioScheduleWorkspace.jsx'
import './companyFinancialSummary.css'
import BillingWorkspace, { billingRequest } from './BillingWorkspace.jsx'
import ExpensesWorkspace from './ExpensesWorkspace.jsx'
import CredentialsWorkspace from './CredentialsWorkspace.jsx'
import LoansWorkspace from './LoansWorkspace.jsx'
import PropertyLoansEditor from './PropertyLoansEditor.jsx'
import ContractorsWorkspace from './ContractorsWorkspace.jsx'
import PropertyTimeline from './PropertyTimeline.jsx'
import PerformanceWorkspace from './PerformanceWorkspace.jsx'
import RentMonthDial from './RentMonthDial.jsx'
import { formatOrdinalDay } from './rentSchedule.js'
import RemortgageSimulator from './RemortgageSimulator.jsx'
import AcquisitionSimulator from './AcquisitionSimulator.jsx'
import OverviewPortfolioDashboard from './OverviewPortfolioDashboard.jsx'
import { GroupedNavigation, AttentionCentre, OperationalDiary, PropertyHub, ScenarioPreview } from './PortfolioExperience.jsx'
import { mobileWorkspace } from './portfolioExperience.js'
import PlanningComparison from './PlanningComparison.jsx'
import { canAddProperty, normalizeEntitlement, showFreeSupport } from './billing.js'
import { isSupabaseConfigured, supabase } from './supabase.js'
import { formatPropertyAddress, formatRateComposition, includedPortfolioProperties, reportPropertyScope, propertyOperatingCashflow, shouldSelectZeroInput, tenantDirectoryScope, tenantsForIncludedProperties, visiblePropertyRows } from './portfolioFields.js'
import { PROPERTY_EDITOR_CORE_KEYS, PROPERTY_EDITOR_OPTIONAL_SECTIONS, propertyFieldHasValue, propertyMetricSupported, propertySectionCompletion, supportedPropertyRows } from './propertyDisclosure.js'
import { applyTenantToProperty, createTenant, importPropertyTenants, propertyVoidHistory, removeTenantsForProperty, stripPropertyDepositFields, syncPropertyTenant, tenantBelongsToProperty, tenantDepositDetails, tenantTenure } from './tenants.js'
import { accentOptions, accentStorageKey, initialAccent, initialTheme, userAvatarUrl } from './preferences.js'
import { normalizeNextBtlPreferences } from './nextBtlPreferences.js'
import { applyLoanToPortfolio, applyLoansToProperty, loansForProperty, normalizeLoans, reconcileLoanPortfolio, removeLoanFromPortfolio, removePropertyFromLoanPortfolio, savePropertyLoans, updatePropertyMortgageInput, withPropertyLoans } from './loans.js'
import { normalizeContractor, normalizeContractors, normalizeContractorTags } from './contractors.js'
import { normalizePropertyTimelineEvents, normalizeTimelineEvent, portfolioLoanChangeEvents, propertyChangeEvents } from './propertyTimeline.js'
import { normalizePerformanceEvents } from './performance.js'
import MoneyPeriodInput from './MoneyPeriodInput.jsx'
import ProjectionChart from './ProjectionChart.jsx'
import './projectionChart.css'
import { moneyEntryPeriodFor, normalizeMoneyEntryPreferences, setMoneyEntryPeriod } from './moneyPeriods.js'
import { confirmPrivateIncome, privateIncomeIsKnown } from './accountMode.js'
import { supportConfig } from './support.js'
import { exportTabularReport } from './reportExports.js'
import { bufferStrokeOffset, bufferVisualTarget, interpolateBufferVisual } from './bufferAnimation.js'
import NotificationCenter, { NotificationBell } from './NotificationCenter.jsx'
import LunaAssistant from './LunaAssistant.jsx'
import { dispatchClientUiActions, LUNA_WORKSPACES } from './lunaUiActions.js'
import { actionableNotifications, complianceDiaryItems, dismissNotification, normalizeNotificationPreferences, snoozeNotification } from './notifications.js'
import { disablePushNotifications, enablePushNotifications, syncPushNotifications } from './notificationPush.js'
import { createPortfolioSaveQueue } from './portfolioSaveQueue.js'
import './multiCompany.css'
import {
  COMPANY_FINANCIAL_KEYS, LEGACY_COMPANY_ID, calculateMultiCompanyPortfolio, companySettings,
  createPortfolioCompany, includedCompanyProperties, normalizeCompanyPortfolio,
  removeEmptyCompany,
} from './multiCompany.js'

const SUPPORT = supportConfig({ enabled: import.meta.env.VITE_SUPPORT_ENABLED, url: import.meta.env.VITE_BUY_ME_A_COFFEE_URL || 'https://buymeacoffee.com/btlportfolio.co.uk' })

const defaultSettings = { ...assumptions, ...newAccountDefaults, fullyManaged: false, companyCosts: [], extractions: [], accountType: 'company', companyName: '', onboardingComplete: false, grossAnnualIncome: 0, privateIncomeConfirmed: false, taxJurisdiction: 'england', notificationsEnabled: true, pushNotificationsEnabled: false }
const percentInputValue = (value) => Number((Number(value || 0) * 100).toFixed(4))
const moneyInputValue = (value) => Number(Number(value || 0).toFixed(2))
const editableFieldIndex = new Map(editableSections.flatMap((section) => section.fields.map((field) => [field[0], field])))
const editableFieldsFor = (keys) => keys.map((key) => editableFieldIndex.get(key)).filter(Boolean)

const propertyGroups = [
  { title: 'Finance & performance', description: 'Value, leverage, income and return metrics', tone: 'green', emptyLabel: 'No finance or performance details have been added yet.', emptyEditField: 'latestValuation', rows: [
    ['Current value', (p) => currency(p.latestValuation), 'money', false, 'latestValuation', null, 'currentValue'],
    ['Loan balance', (p) => currency(p.loanAmount), 'money-negative', false, 'loanAmount', null, 'loanBalance'],
    ['Equity', (p) => currency(p.equity), 'money-positive', false, null, null, 'equity'],
    ['Current LTV', (p) => percent(p.currentLtv), 'percent', false, null, null, 'ltv'],
    ['Monthly rent', (p) => currency(p.rent), 'money-positive', false, 'rent', null, 'rent'],
    ['Mortgage payment / month', (p) => currency(p.monthlyPayment), 'money-negative', false, 'baseRate', 'Calculated from the effective loan balance and current rate. Interest-only loans show interest; repayment loans include scheduled principal over the remaining mortgage term.', 'mortgagePayment'],
    ['Operating cash flow / month', (p) => currency(p.operatingCashflow), 'money', false, null, null, 'operatingCashflow'],
    ['Net yield', (p) => percent(p.netYield, 2), 'percent', false, null, null, 'netYield'],
    ['Actual interest rate', (p) => formatRateComposition(p.baseRate, p.currentRate), 'percent', false, 'baseRate', null, 'interestRate'],
    ['Current lender', (p) => p.lender, 'text', false, 'lender', null, 'lender'],
    ['Next remortgage', (p) => shortDate(p.nextRemortgage), 'date', false, 'latestRemortgage', null, 'nextRemortgage'],
    ['Purchase price', (p) => currency(p.purchasePrice), 'money', true, 'purchasePrice', null, 'purchasePrice'],
    ['Home report at purchase', (p) => currency(p.homeReportPurchase), 'money', true, 'homeReportPurchase', null, 'homeReportPurchase'],
    ['Expected value at remortgage', (p) => currency(p.expectedRemortgageValue), 'money', true, null, null, 'expectedRemortgageValue'],
    ['Expected LTV at remortgage', (p) => percent(p.expectedRemortgageLtv), 'percent', true, null, null, 'expectedRemortgageLtv'],
    ['Releasable equity at 75% LTV', (p) => currency(p.releasableEquity), 'money-positive', true, null, null, 'releasableEquity'],
    ['Gross yield', (p) => percent(p.grossYield, 2), 'percent', true, null, null, 'grossYield'],
    ['Interest coverage ratio', (p) => percent(p.icr, 0), 'percent', true, null, null, 'interestCoverage'],
    ['Annual appreciation', (p) => currency(p.appreciationAnnual), 'money-positive', true, null, null, 'annualAppreciation'],
    ['Voids since ownership', (p) => `${p.voidDays} / ${p.ownedDays} days (${percent(p.voidRate, 1)})`, 'text', true, null, null, 'voidHistory'],
  ]},
  { title: 'Property details', description: 'Location, specification and purchase context', tone: 'blue', emptyLabel: 'No additional property details have been added yet.', emptyEditField: 'address', rows: [
    ['Address', (p) => formatPropertyAddress(p.flatNumber, p.address), 'text', false, 'address', null, 'address'],
    ['Postcode', (p) => p.postcode, 'text', false, 'postcode', null, 'postcode'],
    ['Bedrooms', (p) => p.bedrooms, 'integer', false, 'bedrooms', null, 'bedrooms'],
    ['EPC rating', (p) => p.epc, 'text', false, 'epc', null, 'epc'],
    ['Council tax band', (p) => p.councilTaxBand, 'text', false, 'councilTaxBand', null, 'councilTaxBand'],
    ['Area', (p) => `${p.areaSqm} m²`, 'integer', true, 'areaSqm', null, 'area'],
    ['First purchased', (p) => shortDate(p.purchaseDate), 'date', true, 'purchaseDate', null, 'purchaseDate'],
  ]},
  { title: 'Property administration', description: 'Factors, mortgage account, insurance and deposit registration', tone: 'blue', emptyLabel: 'No property administration details have been added yet.', emptyEditField: 'factorsProvider', rows: [
    ['Building Factors provider', (p) => p.factorsProvider, 'text', true, 'factorsProvider', null, 'factorsProvider'],
    ['Factors account number', (p) => p.factorsAccountNumber, 'text', true, 'factorsAccountNumber', null, 'factorsAccountNumber'],
    ['Mortgage provider account number', (p) => p.mortgageNumber, 'text', true, 'mortgageNumber', null, 'mortgageNumber'],
    ['Buildings insurance provider', (p) => p.buildingsInsuranceProvider, 'text', true, 'buildingsInsuranceProvider', null, 'buildingsInsuranceProvider'],
    ['Buildings insurance policy number', (p) => p.buildingsInsurancePolicyNumber, 'text', true, 'buildingsInsurancePolicyNumber', null, 'buildingsInsurancePolicyNumber'],
    ['Buildings insurance insured value', (p) => currency(p.buildingsInsuranceInsuredValue), 'money', true, 'buildingsInsuranceInsuredValue', null, 'buildingsInsuranceInsuredValue'],
    ['Deposit scheme', (p) => p.depositScheme, 'text', true, 'depositScheme', null, 'depositScheme'],
    ['Deposit registration number', (p) => p.depositRegistrationNumber, 'text', true, 'depositRegistrationNumber', null, 'depositRegistrationNumber'],
  ]},
  { title: 'Compliance & timing', description: 'Remortgage and statutory safety dates', tone: 'amber', emptyLabel: 'No compliance dates have been added yet.', emptyEditField: 'gasExpiry', rows: [
    ['Call broker', (p) => shortDate(p.brokerDate), 'date', false, null, null, 'brokerDate'],
    ['Gas certificate expiry', (p) => shortDate(p.gasExpiry), 'date', false, 'gasExpiry', null, 'gasExpiry'],
    ['EICR expiry', (p) => shortDate(p.eicrExpiry), 'date', false, 'eicrExpiry', null, 'eicrExpiry'],
    ['PAT testing expiry', (p) => shortDate(p.patExpiry), 'date', false, 'patExpiry', null, 'patExpiry'],
    ['EPC expiry', (p) => shortDate(p.epcExpiry), 'date', false, 'epcExpiry', null, 'epcExpiry'],
  ]},
]

const scenarioMeta = [
  { name: 'Conservative', note: 'Expected cash flow', colour: '#b35c54' },
  { name: 'No voids', note: 'Assumes full occupancy', colour: '#c78b3e' },
  { name: 'No repairs or voids', note: 'Best-case operating ceiling', colour: '#27795c' },
]

const overviewScenarioMeta = [
  {
    title: 'Conservative',
    selector: 'Conservative',
    note: 'Voids + repair reserve included',
  },
  {
    title: 'Full occupancy',
    selector: 'Full occupancy',
    note: 'No void allowance · repair reserve included',
  },
  {
    title: 'Maximum cash',
    selector: 'Maximum',
    note: 'No voids · no repair reserve',
  },
]

const modelInputFields = [
  ['appreciationRate', 'Annual appreciation', '%', 'percent'],
  ['rentGrowthRate', 'Annual rent growth', '%', 'percent', null, 'Compounds each property’s current monthly rent through forward projections. Current rent and current cash flow are unchanged.'],
  ['rateShock', 'Interest rate shock', '%', 'percent', null, 'Adds this many percentage points to every BTL mortgage rate throughout the model.'],
  ['associatedCompanies', 'Associated companies', 'companies', 'number', 'company', 'Other companies associated for Corporation Tax threshold purposes. Enter the number of other associated companies.'],
  ['accountingPeriodMonths', 'CT accounting period', 'months', 'number', 'company', 'Corporation Tax thresholds are reduced for accounting periods shorter than 12 months.'],
  ['augmentedProfitDistributions', 'Qualifying distributions', '£ / period', 'number', 'company', 'Qualifying distributions included in augmented profits for Corporation Tax marginal-relief thresholds. Usually zero for a property SPV.'],
  ['managementRate', 'Management fee', '%', 'percent', null, 'Applied to monthly rent only when the Fully managed option is enabled.'],
  ['cashHeld', 'Cash held', '£', 'number'],
  ['bufferMonths', 'Target buffer', 'months', 'number', null, 'The target cash reserve expressed as months of fixed and variable property costs.'],
]

const workspaceNavigation = [
  ['Overview', 'Overview', Gauge, 'PORTFOLIO'],
  ['Properties', 'Properties', Home, 'PORTFOLIO'],
  ['Companies', 'Companies', Building2, 'PORTFOLIO'],
  ['Performance', 'Performance', TrendingUp, 'PORTFOLIO'],
  ['Loans', 'Loans', PoundSterling, 'PORTFOLIO'],
  ['Tenants', 'Tenants', Users, 'PORTFOLIO'],
  ['Contractors', 'Contractors', Wrench, 'PORTFOLIO'],
  ['Costs & Cash Flows', 'Costs', ReceiptText, 'PORTFOLIO'],
  ['Documents & Expenses', 'Documents', FileText, 'PORTFOLIO'],
  ['Banking', 'Banking', WalletCards, 'PORTFOLIO'],
  ['Projections', 'Projections', TrendingUp, 'PLANNING'],
  ['Acquisition Simulator', 'Acquisition', MapPin, 'PLANNING'],
  ['Remortgage Simulator', 'Remortgage', RefreshCw, 'PLANNING'],
  ['Compliance', 'Compliance', ShieldCheck, 'PLANNING'],
  ['Portfolio Schedule', 'Schedule', FileText, 'PORTFOLIO'],
  ['Company Financial Summary', 'Summary', FileText, 'COMPANY'],
  ['Companies House', 'Companies', Landmark, 'COMPANY'],
  ['IDs & Credentials', 'Credentials', KeyRound, 'COMPANY'],
  ['Plan & billing', 'Plan', Sparkles, 'ACCOUNT'],
]

const navigationGroups = ['PORTFOLIO', 'PLANNING', 'COMPANY', 'ACCOUNT']

// Account-specific review prank. Change only this constant when moving the feature to its final target.
const PRANK_TARGET_EMAIL = null
const PRANK_COMPANY_NAME = 'Asshole Ltd'
const normalizedEmail = (value) => String(value || '').trim().toLowerCase()
const prankWorkspaceLabel = (label, enabled) => enabled ? `Asshole ${label}` : label

const sectionMeta = {
  Overview: {
    eyebrow: 'PORTFOLIO',
    title: 'Portfolio overview',
    description: '',
  },
  Properties: {
    eyebrow: 'PROPERTY DETAILS',
    title: 'Properties',
    description: '',
  },
  Companies: {
    eyebrow: 'LEGAL ENTITIES',
    title: 'Companies',
    description: 'Manage legal ownership, financial settings and portfolio inclusion.',
  },
  Performance: {
    eyebrow: 'INVESTMENT RETURN',
    title: 'Performance',
    description: '',
  },
  Loans: {
    eyebrow: 'PORTFOLIO FINANCE',
    title: 'Loans',
    description: '',
  },
  Tenants: {
    eyebrow: 'TENANCIES',
    title: 'Tenants',
    description: '',
  },
  Contractors: {
    eyebrow: 'PROPERTY CONTACTS',
    title: 'Contractors',
    description: '',
  },
  'Costs & Cash Flows': {
    eyebrow: 'MONTHLY MODEL',
    title: 'Costs & Cash Flows',
    description: '',
  },
  'Documents & Expenses': {
    eyebrow: 'DOCUMENTS & LEDGER',
    title: 'Documents & Expenses',
    description: '',
  },
  Banking: {
    eyebrow: 'CONNECTED ACCOUNTS',
    title: 'Banking',
    description: 'Review connected balances, transactions and actual cash-flow history.',
  },
  Projections: {
    eyebrow: 'FORWARD VIEW',
    title: 'Projections',
    description: '',
  },
  'Acquisition Simulator': {
    eyebrow: 'PURCHASE PLANNING',
    title: 'Acquisition Simulator',
    description: 'Import or enter a potential BTL and calculate the cash required to complete the purchase.',
  },
  'Remortgage Simulator': {
    eyebrow: 'FINANCE DECISIONS',
    title: 'Remortgage Simulator',
    description: 'Compare mortgage options side by side and see the monthly cash-flow effect.',
  },
  Compliance: {
    eyebrow: 'KEY DATES',
    title: 'Compliance',
    description: '',
  },
  'Portfolio Schedule': {
    eyebrow: 'PORTFOLIO REPORTING',
    title: 'Portfolio Schedule',
    description: '',
  },
  'Company Financial Summary': {
    eyebrow: 'COMPANY REPORTING',
    title: 'Company Financial Summary',
    description: '',
  },
  'Companies House': {
    eyebrow: 'COMPANY RECORD',
    title: 'Companies House',
    description: 'Check your company against the official public register and upcoming filing dates.',
  },
  'IDs & Credentials': {
    eyebrow: 'PRIVATE RECORDS',
    title: 'IDs & Credentials',
    description: '',
  },
  'Plan & billing': {
    eyebrow: 'ACCOUNT',
    title: 'Plan & billing',
    description: '',
  },
}



function PropertyMetricHelp({ label, help }) {
  if (!help) return null
  return <button type="button" className="property-metric-help" aria-label={`${label}: ${help}`} data-tooltip={help}><CircleHelp size={13} /></button>
}

function PropertyMetricEditButton({ property, label, editField, onEdit }) {
  if (!editField) return null
  const actionLabel = label === 'Mortgage payment / month' ? 'Edit mortgage inputs' : `Edit ${label}`
  return <button type="button" className="property-metric-edit" aria-label={`${actionLabel} for ${property.name}`} onClick={() => onEdit(property.id, editField)}><Pencil size={13} /></button>
}

function PropertyMetricDisplay({ property, getter, supportKey }) {
  const value = getter(property)
  if (!isOverdueComplianceDate(property, supportKey)) return value
  return <span className="negative" title="Overdue — review the recorded date" aria-label={`${value} — overdue`} style={{ fontWeight: 650 }}>{value}</span>
}

function PropertyMetricValue({ property, label, getter, kind, editField, supportKey, onEdit }) {
  const supported = propertyMetricSupported(property, supportKey)
  return <span className={`property-metric-value ${supported ? '' : 'missing'}`}>
    {supported ? <PropertyMetricDisplay property={property} getter={getter} supportKey={supportKey} /> : <span className="property-metric-missing">Not added</span>}
    <PropertyMetricEditButton property={property} label={label} editField={editField} onEdit={onEdit} />
  </span>
}

function AnimatedNumber({ value, duration = 1000, decimals = 1 }) {
  const numericValue = Number(value || 0)
  const [displayValue, setDisplayValue] = useState(numericValue)
  const previousValue = useRef(numericValue)

  useEffect(() => {
    const from = previousValue.current
    const to = numericValue
    previousValue.current = to

    if (from === to || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
      setDisplayValue(to)
      return undefined
    }

    let frame = 0
    const startedAt = performance.now()
    const ease = (progress) => 1 - Math.pow(1 - progress, 3)

    const animate = (now) => {
      const progress = Math.min(1, (now - startedAt) / duration)
      setDisplayValue(from + (to - from) * ease(progress))
      if (progress < 1) frame = requestAnimationFrame(animate)
    }

    frame = requestAnimationFrame(animate)
    return () => cancelAnimationFrame(frame)
  }, [numericValue, duration])

  return displayValue.toFixed(decimals)
}


function AnimatedBufferRing({
  cashHeld,
  safeCashNeeded,
  bufferMonths,
  expanded,
  onToggle,
  duration = 1000,
}) {
  const target = useMemo(
    () => bufferVisualTarget(cashHeld, safeCashNeeded),
    [cashHeld, safeCashNeeded],
  )
  const [visual, setVisual] = useState(target)
  const currentVisual = useRef(target)

  useEffect(() => {
    const reducedMotion = typeof window !== 'undefined'
      && typeof window.matchMedia === 'function'
      && window.matchMedia('(prefers-reduced-motion: reduce)').matches

    if (reducedMotion || typeof requestAnimationFrame !== 'function') {
      currentVisual.current = target
      setVisual(target)
      return undefined
    }

    const from = currentVisual.current
    if (
      Math.abs(from.progress - target.progress) < 0.001
      && from.colour.toLowerCase() === target.colour.toLowerCase()
    ) {
      currentVisual.current = target
      setVisual(target)
      return undefined
    }

    let frame = 0
    const startedAt = performance.now()

    const tick = (now) => {
      const progress = Math.min(1, (now - startedAt) / duration)
      const next = interpolateBufferVisual(from, target, progress)
      currentVisual.current = next
      setVisual(next)

      if (progress < 1) {
        frame = requestAnimationFrame(tick)
      } else {
        currentVisual.current = target
        setVisual(target)
      }
    }

    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [target, duration])

  return <button
    type="button"
    className="buffer-ring mobile-buffer-toggle"
    aria-expanded={expanded}
    aria-label={`${expanded ? 'Hide' : 'Show'} safety cash buffer details`}
    onClick={onToggle}
    style={{
      '--value': `${visual.progress}%`,
      '--buffer-colour': visual.colour,
    }}
  >
    <svg
      className="buffer-ring-desktop-visual"
      viewBox="0 0 100 100"
      aria-hidden="true"
      focusable="false"
    >
      <circle className="buffer-ring-desktop-track" cx="50" cy="50" r="45" pathLength="100" />
      <circle
        className="buffer-ring-desktop-progress"
        cx="50"
        cy="50"
        r="45"
        pathLength="100"
        strokeDasharray="100"
        strokeDashoffset={bufferStrokeOffset(visual.progress)}
        stroke={visual.colour}
      />
    </svg>
    <div>
      <strong><AnimatedNumber value={bufferMonths} duration={duration} decimals={1} /></strong>
      <span>months</span>
    </div>
  </button>
}

function MetricCard({ eyebrow, value, delta, icon: Icon, tone = 'neutral', disabled = false, className = '', children = null }) {
  return (
    <article className={`metric-card ${tone} ${className} ${disabled ? 'not-applicable' : ''}`} title={disabled ? 'Not used for private landlords.' : undefined}>
      <div className="metric-top"><span>{eyebrow}</span><Icon size={18} strokeWidth={1.8} /></div>
      <strong>{value}</strong>
      {delta && <small>{delta}</small>}
      {children}
    </article>
  )
}

const propertyHasMortgageForOverview = (property) => propertyMetricSupported(property, 'loanBalance') || propertyMetricSupported(property, 'interestRate') || propertyMetricSupported(property, 'lender') || propertyMetricSupported(property, 'nextRemortgage')

function overviewPropertySubtitle(property) {
  const address = formatPropertyAddress(property.flatNumber, property.address) || 'Address not set'
  return property.postcode ? `${address} · ${property.postcode}` : address
}

function OverviewPropertyMetric({ label, value, emphasis = false, supported = true }) {
  if (!supported) return null
  return <span className={`overview-property-metric ${emphasis ? 'emphasis' : ''}`}>
    <small>{label}</small>
    <b>{value}</b>
  </span>
}

function OverviewLtvBar({ property, compact = false }) {
  const ltv = Math.min(1, Math.max(0, Number(property.currentLtv) || 0))
  return <span
    className={`overview-property-ltv-bar ${compact ? 'compact' : ''}`}
    role="img"
    aria-label={`Current LTV ${percent(ltv, 1)}`}
  >
    <span style={{ width: `${ltv * 100}%` }} />
  </span>
}

function OverviewPropertyActionMenu({ property, onEdit, onClone, onToggle }) {
  const [open, setOpen] = useState(false)
  const rootRef = useRef(null)
  const triggerRef = useRef(null)

  useEffect(() => {
    if (!open) return undefined

    const handlePointerDown = (event) => {
      if (!rootRef.current?.contains(event.target)) setOpen(false)
    }
    const handleKeyDown = (event) => {
      if (event.key !== 'Escape') return
      setOpen(false)
      requestAnimationFrame(() => triggerRef.current?.focus?.({ preventScroll: true }))
    }

    document.addEventListener('pointerdown', handlePointerDown)
    document.addEventListener('keydown', handleKeyDown)
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown)
      document.removeEventListener('keydown', handleKeyDown)
    }
  }, [open])

  const runAction = (event, action) => {
    event.stopPropagation()
    setOpen(false)
    action()
  }

  return <span className="overview-property-action-menu" ref={rootRef} onPointerDown={(event) => event.stopPropagation()}>
    <button
      ref={triggerRef}
      type="button"
      className="overview-property-menu-trigger"
      aria-label={`More actions for ${property.name}`}
      aria-haspopup="menu"
      aria-expanded={open}
      onClick={(event) => {
        event.stopPropagation()
        setOpen((current) => !current)
      }}
    >
      <span aria-hidden="true">•••</span>
    </button>
    {open && <span className="overview-property-menu-popover" role="menu" aria-label={`${property.name} actions`}>
      <button type="button" role="menuitem" onClick={(event) => runAction(event, () => onEdit(property.id))}>
        <Pencil size={15} /><span>Edit</span>
      </button>
      <button type="button" role="menuitem" onClick={(event) => runAction(event, () => onClone(property.id))}>
        <Copy size={15} /><span>Duplicate</span>
      </button>
      <button type="button" role="menuitem" onClick={(event) => runAction(event, () => onToggle(property.id))}>
        <Check size={15} /><span>{property.active ? 'Exclude from totals' : 'Include in totals'}</span>
      </button>
    </span>}
  </span>
}

function OverviewPropertyRow({ property, onEdit, onClone, onToggle, onOpen = onEdit }) {
  const [expanded, setExpanded] = useState(false)
  const subtitle = overviewPropertySubtitle(property)

  return <article className={`overview-property-row ${expanded ? 'expanded' : ''} ${property.active ? '' : 'muted'}`}>
    <span className="overview-property-row-top">
      <button
        type="button"
        className="overview-property-row-toggle"
        aria-expanded={expanded}
        aria-label={`${expanded ? 'Collapse' : 'Expand'} ${property.name} property overview`}
        onClick={() => setExpanded((current) => !current)}
      >
        <span className="overview-property-row-identity">
          <b>{property.name}</b>
          <small>{subtitle}</small>
        </span>
        <span className="overview-property-row-key">
          <OverviewPropertyMetric label="Value" value={currency(property.latestValuation)} emphasis />
          <OverviewPropertyMetric label="LTV" value={percent(property.currentLtv, 1)} supported={propertyMetricSupported(property, 'ltv')} />
        </span>
        <span className="overview-property-row-quick">
          <OverviewPropertyMetric label="Equity" value={currency(property.equity)} emphasis supported={propertyMetricSupported(property, 'equity')} />
          <OverviewPropertyMetric label="Cash flow / mo" value={currency(property.operatingCashflow)} emphasis supported={propertyMetricSupported(property, 'operatingCashflow')} />
          <OverviewPropertyMetric label="Next fix" value={shortDate(property.nextRemortgage)} supported={propertyMetricSupported(property, 'nextRemortgage')} />
        </span>
        <span className="overview-property-row-chevron" aria-hidden="true">
          {expanded ? <ChevronUp size={18} /> : <ChevronDown size={18} />}
        </span>
      </button>
      <OverviewPropertyActionMenu property={property} onEdit={onEdit} onClone={onClone} onToggle={onToggle} />
    </span>

    <div className="overview-property-row-shell" aria-hidden={!expanded} inert={!expanded}>
      <div className="overview-property-row-inner">
        {(propertyMetricSupported(property, 'currentValue') || propertyHasMortgageForOverview(property)) && <PropertyFinancingSummary property={property} variant="row" />}
        <div className="overview-property-row-finance-facts">
          {propertyMetricSupported(property, 'rent') && <div><span>Rent / mo</span><b>{currency(property.rent)}</b></div>}
          {propertyMetricSupported(property, 'netYield') && <div><span>Net yield</span><b>{percent(property.netYield, 1)}</b></div>}
          {propertyMetricSupported(property, 'mortgagePayment') && <div><span>Mortgage / mo</span><b>{currency(property.monthlyPayment, 0)}</b></div>}
          {propertyMetricSupported(property, 'interestRate') && <div><span>Current rate</span><b>{percent(property.currentRate, 2)}</b></div>}
          {propertyMetricSupported(property, 'lender') && <div><span>Lender</span><b>{property.lender}</b></div>}
          
        </div>
        <div className="overview-property-row-open-action">
          <button type="button" onClick={() => onOpen(property.id)}>Open property <ArrowUpRight size={15} /></button>
        </div>
      </div>
    </div>
  </article>
}

function ModelInputFields({ settings, onSettingChange, onPercentChange, compact = false }) {
  const isPrivate = settings.accountType === 'private'
  return <div className={compact ? 'sidebar-input-list' : 'assumptions-grid'}>{modelInputFields.map(([key, label, suffix, type, scope, help]) => {
    const disabled = scope === 'company' && isPrivate
    return <label key={key} className={disabled ? 'not-applicable' : ''} title={disabled ? 'Not used for private landlords.' : undefined}><span>{label}{help && <button type="button" className="model-help" aria-label={`${label}: ${help}`} data-tooltip={help}><CircleHelp size={13} /></button>}</span><div><BrainDrainNumericInput aria-label={label} disabled={disabled} type="number" step={type === 'percent' ? '0.1' : 'any'} value={type === 'percent' ? percentInputValue(settings[key]) : settings[key]} onChange={(event) => type === 'percent' ? onPercentChange(key, event.target.value) : onSettingChange(key, Number(event.target.value))} /><b>{suffix}</b></div></label>
  })}</div>
}

function PrivateLandlordInputs({ settings, onSettingChange, compact = false }) {
  if (settings.accountType !== 'private') return null
  const moneyField = (key, label, note) => <label><span>{label}</span><div className="private-income-field"><b>£</b><BrainDrainNumericInput aria-label={label} type="number" min="0" step="100" value={Number(settings[key] || 0)} onChange={(event) => onSettingChange(key, Number(event.target.value))} /></div>{note && <small>{note}</small>}</label>
  return <section className={`private-tax-inputs ${compact ? 'compact' : ''}`}><header><PoundSterling size={15} /><div><b>Private landlord tax</b><small>Tax-year-aware planning assumptions</small></div></header>{moneyField('grossAnnualIncome', 'Other gross annual income', 'Before property income; excludes savings and dividends.')}{!Number(settings.grossAnnualIncome) && <small className="tax-input-warning">Currently assumes you have no other taxable income.</small>}{moneyField('propertyLossBroughtForward', 'Property loss brought forward', 'Unused loss from the same property business.')}{moneyField('financeCostsBroughtForward', 'Finance costs brought forward', 'Unused restricted residential finance costs from earlier tax years.')}<div className="tax-jurisdiction"><span>Tax jurisdiction</span><div><button className={settings.taxJurisdiction !== 'scotland' ? 'active' : ''} onClick={() => onSettingChange('taxJurisdiction', 'england')}>England / Wales / NI</button><button className={settings.taxJurisdiction === 'scotland' ? 'active' : ''} onClick={() => onSettingChange('taxJurisdiction', 'scotland')}>Scotland</button></div></div></section>
}

const companiesHouseRequest = async (params) => {
  const { data } = await supabase.auth.getSession()
  const response = await fetch(`/api/companies-house?${new URLSearchParams(params)}`, {
    headers: { authorization: `Bearer ${data.session?.access_token || ''}` },
  })
  const payload = await response.json().catch(() => ({}))
  if (!response.ok) {
    const error = new Error(payload.error || 'Companies House is temporarily unavailable.')
    error.code = payload.code
    throw error
  }
  return payload
}

function CompaniesHouseWorkspace({ settings, onSettingChange }) {
  const [query, setQuery] = useState(settings.companyName || '')
  const [results, setResults] = useState([])
  const [details, setDetails] = useState(null)
  const [status, setStatus] = useState('idle')
  const [error, setError] = useState('')

  const loadCompany = async (companyNumber) => {
    setStatus('loading')
    setError('')
    try {
      const company = await companiesHouseRequest({ mode: 'company', number: companyNumber })
      setDetails(company)
      setStatus('ready')
    } catch (requestError) {
      setError(requestError.message)
      setStatus(requestError.code === 'not_configured' ? 'not-configured' : 'error')
    }
  }

  useEffect(() => {
    if (settings.companyNumber) loadCompany(settings.companyNumber)
    else setDetails(null)
  }, [settings.companyNumber])

  const searchCompanies = async (event) => {
    event.preventDefault()
    setStatus('searching')
    setError('')
    try {
      const response = await companiesHouseRequest({ mode: 'search', q: query })
      setResults(response.items)
      setStatus('results')
    } catch (requestError) {
      setError(requestError.message)
      setStatus(requestError.code === 'not_configured' ? 'not-configured' : 'error')
    }
  }

  const selectCompany = (company) => {
    onSettingChange('companyNumber', company.company_number)
    onSettingChange('companyMatchedName', company.title)
    onSettingChange('companyName', settings.companyName || company.title)
    setResults([])
  }

  if (status === 'not-configured') return <section className="panel ch-setup-needed"><AlertTriangle /><div><span className="kicker">ONE-TIME CONNECTION</span><h2>Companies House needs an API key</h2><p>The workspace is ready, but the free server-side Companies House credential has not been added to Cloudflare yet.</p></div></section>

  if (settings.companyNumber && status === 'loading' && !details) return <div className="app-inline-loading"><RefreshCw /><b>Checking Companies House…</b></div>

  if (!settings.companyNumber || !details) return <div className="companies-house-workspace"><section className="panel ch-search-panel"><span className="ch-mark"><Landmark /></span><span className="kicker">OFFICIAL PUBLIC REGISTER</span><h2>Connect your company</h2><p>Search by company name, then confirm the exact legal entity. The app saves its unique company number, not an ambiguous name.</p><form onSubmit={searchCompanies}><label><Search /><BrainDrainNumericInput aria-label="Companies House company name" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Company name" /></label><button className="primary-button" disabled={status === 'searching' || query.trim().length < 2}>{status === 'searching' ? 'Searching…' : 'Search Companies House'}</button></form>{error && <p className="ch-error">{error}</p>}{results.length > 0 && <div className="ch-search-results">{results.map((company) => <button key={company.company_number} onClick={() => selectCompany(company)}><span><b>{company.title}</b><small>{company.company_number} · {company.company_status || 'Status unavailable'}</small><small>{formatCompanyAddress(company.address)}</small></span><ArrowUpRight /></button>)}</div>}</section></div>

  const { profile, filings, officers, psc, charges, fetchedAt } = details
  const deadlines = companyDeadlines(profile)
  const directors = activeOfficers(officers)
  const controllers = activePsc(psc)
  const openCharges = outstandingCharges(charges)
  const verification = identityVerificationSummary(officers, psc)
  const officialUrl = officialCompanyUrl(profile.company_number)
  return <div className="companies-house-workspace"><section className="panel ch-company-hero"><header><div><h2>{profile.company_name}</h2><p>{profile.company_number} · Incorporated {shortDate(profile.date_of_creation)}</p></div><div className="ch-hero-actions"><span className={`ch-status ${profile.company_status === 'active' ? 'active' : 'warning'}`}>{profile.company_status}</span><button className="secondary-button small" onClick={() => loadCompany(profile.company_number)}><RefreshCw size={15} /> Refresh</button><a className="secondary-button small" href={officialUrl} target="_blank" rel="noreferrer">Official record <ExternalLink size={14} /></a></div></header><div className="ch-profile-grid"><div><span>Registered office</span><b>{formatCompanyAddress(profile.registered_office_address) || 'Not published'}</b></div><div><span>Company type</span><b>{(profile.type || 'Not published').replaceAll('-', ' ')}</b></div><div><span>SIC codes</span><b>{profile.sic_codes?.join(', ') || 'Not published'}</b></div><div><span>Last checked</span><b>{fetchedAt ? new Date(fetchedAt).toLocaleString('en-GB') : 'Just now'}</b></div></div></section>

  <section className="ch-metrics-grid">{deadlines.map((deadline) => <article className={`panel ch-deadline ${deadline.status}`} key={deadline.id}><CalendarClock /><span>{deadline.label}</span><strong>{shortDate(deadline.date)}</strong><small>{deadline.status === 'overdue' ? `${Math.abs(deadline.days)} days overdue` : deadline.days === 0 ? 'Due today' : `${deadline.days} days remaining`}</small></article>)}<article className="panel ch-register-metric"><Users /><span>Active appointments</span><strong>{directors.length} <small>officers</small> · {controllers.length} <small>PSCs</small></strong><small>{verification.published ? `${verification.verified} verified · ${verification.due} due` : 'Verification detail not published'}</small></article><article className="panel ch-register-metric"><Landmark /><span>Outstanding charges</span><strong>{openCharges.length}</strong><small>{openCharges.length ? 'Review lender security below' : 'None shown on the register'}</small></article></section>

  <div className="ch-detail-grid"><section className="panel ch-list-panel"><header><div><span className="kicker">RECENT FILINGS</span><h2>Filing history</h2></div><a href={`${officialUrl}/filing-history`} target="_blank" rel="noreferrer">View all <ExternalLink size={13} /></a></header><div>{(filings?.items || []).slice(0, 8).map((filing) => <article key={filing.transaction_id}><FileText /><span><b>{(filing.description || filing.category || 'Filing').replaceAll('-', ' ')}</b><small>{shortDate(filing.date)} · {filing.category}</small></span></article>)}{!filings?.items?.length && <p className="ch-empty">No filing history returned.</p>}</div></section>
  <section className="panel ch-list-panel"><header><div><span className="kicker">PEOPLE & CONTROL</span><h2>Officers and PSCs</h2></div><a href={`${officialUrl}/officers`} target="_blank" rel="noreferrer">Official list <ExternalLink size={13} /></a></header><div>{directors.slice(0, 6).map((person) => <article key={`officer-${person.links?.officer?.appointments || person.name}`}><Users /><span><b>{person.name}</b><small>{person.officer_role?.replaceAll('-', ' ')} · appointed {shortDate(person.appointed_on)}</small></span></article>)}{controllers.slice(0, 6).map((person) => <article key={`psc-${person.links?.self || person.name}`}><ShieldCheck /><span><b>{person.name}</b><small>Person with significant control</small></span></article>)}{!directors.length && !controllers.length && <p className="ch-empty">No active people returned.</p>}</div></section></div>

  <section className="panel ch-list-panel ch-charges"><header><div><span className="kicker">REGISTERED SECURITY</span><h2>Outstanding charges</h2></div><a href={`${officialUrl}/charges`} target="_blank" rel="noreferrer">Official register <ExternalLink size={13} /></a></header><div>{openCharges.map((charge) => <article key={charge.links?.self || charge.charge_number}><Landmark /><span><b>{charge.persons_entitled?.map((person) => person.name).join(', ') || 'Charge holder not published'}</b><small>{charge.classification?.description || 'Registered charge'} · delivered {shortDate(charge.delivered_on)}</small></span><em>{charge.status || 'outstanding'}</em></article>)}{!openCharges.length && <p className="ch-empty">No outstanding charges returned.</p>}</div></section>
  <button className="text-button ch-unlink" onClick={() => { onSettingChange('companyNumber', ''); onSettingChange('companyMatchedName', '') }}>Choose a different company</button></div>
}

function AccountModeSwitch({ accountType, onChange }) {
  const isPrivate = accountType === 'private'
  return <div className="account-mode-switch" role="group" aria-label="Portfolio ownership mode">
    <button type="button" className={isPrivate ? 'active' : ''} aria-pressed={isPrivate} onClick={() => onChange('private')} title="Model as a private landlord"><UserRound size={15} /><span>Private</span></button>
    <button type="button" className={!isPrivate ? 'active' : ''} aria-pressed={!isPrivate} onClick={() => onChange('company')} title="Model as a limited company"><Building2 size={15} /><span>Ltd</span></button>
  </div>
}

function PrivateIncomePrompt({ currentIncome = 0, onConfirm, onCancel }) {
  const [income, setIncome] = useState(() => Number(currentIncome) > 0 ? String(Number(currentIncome)) : '')

  useEffect(() => {
    const onKeyDown = (event) => {
      if (event.key === 'Escape') onCancel()
    }
    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
  }, [onCancel])

  const parsedIncome = Number(income)
  const valid = income !== '' && Number.isFinite(parsedIncome) && parsedIncome >= 0

  return <div className="account-income-layer" onMouseDown={onCancel}>
    <section className="account-income-modal" role="dialog" aria-modal="true" aria-labelledby="account-income-title" onMouseDown={(event) => event.stopPropagation()}>
      <span className="account-income-icon"><UserRound size={22} /></span>
      <span className="kicker">PRIVATE LANDLORD</span>
      <h2 id="account-income-title">Private landlord income</h2>
      <p>One tax input is needed before the app can model the private-landlord view reliably.</p>
      <label className="account-income-field">
        <span>Annual gross income</span>
        <div className="account-income-money"><b>£</b><BrainDrainNumericInput autoFocus aria-label="Annual gross income" type="number" min="0" step="100" inputMode="decimal" value={income} onChange={(event) => setIncome(event.target.value)} /></div>
        <small>Salary and other taxable non-property income before property rent. Savings and dividends are not represented by this input.</small>
      </label>
      <button type="button" className="account-income-zero" onClick={() => onConfirm(0)}>I have £0 other income</button>
      <div className="account-income-actions">
        <button type="button" className="secondary-button" onClick={onCancel}>Cancel</button>
        <button type="button" className="primary-button" disabled={!valid} onClick={() => onConfirm(parsedIncome)}>Switch to Private</button>
      </div>
    </section>
  </div>
}

function AccountProfileEditor({ settings, onChange }) {
  const isPrivate = settings.accountType === 'private'
  return <details className="sidebar-profile-editor sidebar-disclosure">
    <summary>
      {isPrivate ? <UserRound size={15} /> : <Building2 size={15} />}
      <div><b>Portfolio profile</b><small>{isPrivate ? 'Private landlord' : settings.companyName || 'Limited company'}</small></div>
      <ChevronDown className="sidebar-disclosure-chevron" size={16} />
    </summary>
    <div className="sidebar-disclosure-body">
      {isPrivate
        ? <p className="sidebar-profile-mode-note">Ownership mode is controlled from the top bar so you can compare Private and Ltd views quickly.</p>
        : <label><span>Company name <small>optional</small></span><BrainDrainNumericInput value={settings.companyName || ''} onChange={(event) => onChange('companyName', event.target.value)} placeholder="Property company" /></label>}
    </div>
  </details>
}

function AccountSetupModal({ onComplete }) {
  const [accountType, setAccountType] = useState('company')
  const [companyName, setCompanyName] = useState('')
  const isPrivate = accountType === 'private'
  return <div className="setup-layer"><section className="setup-modal" role="dialog" aria-modal="true" aria-labelledby="setup-title"><span className="setup-icon">{isPrivate ? <Home /> : <Building2 />}</span><span className="kicker">ONE QUICK DETAIL</span><h2 id="setup-title">How do you hold your properties?</h2><p>This keeps company-only fields out of the way when they do not apply.</p><div className="setup-account-types"><button className={!isPrivate ? 'active' : ''} onClick={() => setAccountType('company')}><Building2 /><span><b>Limited company</b><small>Company costs and corporation tax</small></span><Check /></button><button className={isPrivate ? 'active' : ''} onClick={() => setAccountType('private')}><Home /><span><b>Private landlord</b><small>Personal property portfolio</small></span><Check /></button></div>{!isPrivate && <label className="setup-company-name"><span>Company name <small>optional</small></span><BrainDrainNumericInput autoFocus value={companyName} onChange={(event) => setCompanyName(event.target.value)} placeholder="e.g. Quark Holdings" /></label>}<button className="primary-button setup-continue" onClick={() => onComplete({ accountType, companyName: isPrivate ? '' : companyName.trim(), onboardingComplete: true })}>Continue to portfolio <ArrowUpRight size={17} /></button></section></div>
}

function PropertyFinancingSummary({ property, variant = 'card' }) {
  const ltv = Math.max(0, Math.min(1, Number(property.currentLtv || 0)))
  const value = Math.max(0, Number(property.latestValuation || 0))
  const loan = Math.max(0, Number(property.loanAmount || 0))
  const equity = Number(property.equity || 0)
  const referenceLtv = 0.75
  const referenceBands = [0.6, 0.7, 0.75]
  const hasValue = value > 0
  const referenceGap = hasValue ? (value * referenceLtv) - loan : 0
  const referenceDistance = Math.abs((referenceLtv - ltv) * 100)
  const referenceContext = !hasValue
    ? 'Add a current value to compare LTV bands'
    : referenceDistance < 0.05
      ? 'At the 75% reference'
      : `${referenceDistance.toFixed(1)} pp ${ltv < referenceLtv ? 'below' : 'above'} 75% reference`

  return <section className={`property-financing property-financing-${variant}`} aria-label={`${property.name} asset financing`}>
    <div className="property-financing-heading">
      <span>Loan to value<small>{referenceContext}</small></span>
      <b>{percent(ltv, 1)} LTV</b>
    </div>

    {hasValue && <div
      className="property-financing-gauge"
      role="img"
      aria-label={`Current loan to value ${percent(ltv, 1)}. Reference bands at 60, 70 and 75 percent.`}
    >
      <div className="property-financing-track-wrap">
        <div className="asset-track property-financing-track">
          <span className="asset-value-bar" />
          <span className="asset-loan-bar" style={{ width: `${ltv * 100}%` }} />
          {referenceBands.map((band) => <i
            aria-hidden="true"
            className={`property-financing-threshold ${band === referenceLtv ? 'reference' : ''}`}
            key={band}
            style={{ left: `${band * 100}%` }}
          />)}
          <i
            aria-hidden="true"
            className="property-financing-current-marker"
            style={{ left: `${ltv * 100}%` }}
          />
        </div>
      </div>
      <div className="property-financing-scale" aria-hidden="true">
        {referenceBands.map((band) => <span
          className={band === referenceLtv ? 'reference' : ''}
          data-band={Math.round(band * 100)}
          key={band}
          style={{ left: `${band * 100}%` }}
        >{Math.round(band * 100)}%</span>)}
      </div>
    </div>}

    <div className="property-financing-numbers">
      <span><small>Loan</small><b>{currency(loan)}</b></span>
      <span><small>Equity</small><b>{currency(equity)}</b></span>
      {hasValue && <span className={`property-financing-reference ${referenceGap < 0 ? 'attention' : ''}`}>
        <small>{referenceGap >= 0 ? '75% headroom' : 'Repay to 75%'}</small>
        <b>{currency(Math.abs(referenceGap))}</b>
      </span>}
    </div>
  </section>
}

function ModelControls({ settings, onChange, compact = false }) {
  const controls = [
    ['fullyManaged', 'Fully managed', false, 'Applies the management fee to rent actually collected in each scenario.'],
  ]
  return (
    <div className={`model-controls ${compact ? 'compact' : ''}`}>
      {controls.map(([key, label, disabled, help]) => <label key={key} className={`${settings[key] ? 'selected' : ''} ${disabled ? 'not-applicable' : ''}`} title={help}><BrainDrainNumericInput disabled={disabled} type="checkbox" checked={Boolean(settings[key])} onChange={(event) => onChange(key, event.target.checked)} /><i><Check size={12} /></i><span>{label}</span><span className="model-help" data-tooltip={help} aria-hidden="true"><CircleHelp size={13} /></span></label>)}
    </div>
  )
}

function OverviewScenarioStrip({ scenarios, count, accountType, allVoid = false, onOpenProjections }) {
  const isPrivate = accountType === 'private'
  return <section className="panel overview-scenario-strip" aria-label="Cash flow scenarios">
    <header className="overview-scenario-heading">
      <div>
        <span className="kicker">OPERATING ASSUMPTIONS</span>
        <h2>Cash flow scenarios</h2>
        <p>{allVoid ? 'All included BTLs are simulated as void. No further estimated void loss is deducted.' : 'Compare monthly cash available under different operating assumptions.'}</p>
      </div>
      <button type="button" className="text-button" onClick={onOpenProjections}>Open projections <ArrowUpRight size={15} /></button>
    </header>
    <div className="overview-scenario-kpis">
      {scenarios.map((scenario, index) => <div key={scenario.id} className={index === 0 ? 'overview-scenario-kpi primary' : 'overview-scenario-kpi'}>
        <span>{overviewScenarioMeta[index]?.selector || 'Scenario'}</span>
        {allVoid && <small className="overview-all-void-note">All BTLs void</small>}
        <strong>{currency(scenario.cashflow)}<small>/month</small></strong>
        {index === 0 && <small>{isPrivate ? 'After estimated property income tax' : 'Before personal tax on extraction'}</small>}
      </div>)}
    </div>
    <details className="overview-scenario-details" id="overview-scenario-details" open>
      <summary>Detailed scenarios <ChevronDown size={16} aria-hidden="true" /></summary>
      <ScenarioTable scenarios={scenarios} count={count} accountType={accountType} variant="overview" allVoid={allVoid} />
    </details>
  </section>
}

function ScenarioTable({ scenarios, count, accountType = 'company', variant = 'default', allVoid = false }) {
  const isPrivate = accountType === 'private'
  const [mobileScenario, setMobileScenario] = useState(0)
  const [desktopScenarios, setDesktopScenarios] = useState(() => new Set([0, 1, 2]))

  const selectScenario = (index) => {
    if (window.matchMedia?.('(max-width: 760px)').matches) {
      setMobileScenario(index)
      return
    }

    setDesktopScenarios((current) => {
      const next = new Set(current)
      if (next.has(index)) {
        if (next.size === 1) return current
        next.delete(index)
      } else {
        next.add(index)
      }
      return next
    })
  }

if (variant === 'overview') {
    return <div
      className="overview-cashflow-scenarios"
      data-mobile-scenario={mobileScenario}
    >
      <div className="overview-cashflow-selector" role="group" aria-label="Cash flow scenarios">
        {overviewScenarioMeta.map((copy, index) => {
          const desktopSelected = desktopScenarios.has(index)
          return <button
            type="button"
            key={copy.title}
            className={`${mobileScenario === index ? 'mobile-active' : ''} ${desktopSelected ? 'desktop-active' : ''}`}
            aria-pressed={desktopSelected}
            style={{ '--scenario': scenarioMeta[index].colour }}
            onClick={() => selectScenario(index)}
          >
            <span>{copy.selector}</span>
          </button>
        })}
      </div>

      <div className="overview-cashflow-card-grid">
        {scenarios.map((scenario, index) => {
          const copy = overviewScenarioMeta[index]
          const positive = Number(scenario.cashflow || 0) >= 0
          const monthlyLabel = isPrivate ? 'Net cash flow' : 'Company + extraction cash'
          const monthlyNote = isPrivate
            ? 'After estimated income tax'
            : 'Before personal tax on extraction'

          return <article
            className={`overview-cashflow-card overview-cashflow-card-${index} ${desktopScenarios.has(index) ? 'desktop-selected' : 'desktop-hidden'} ${positive ? 'positive-flow' : 'negative-flow'}`}
            key={scenario.id}
            style={{ '--scenario': scenarioMeta[index].colour }}
          >
            <header className="overview-cashflow-card-head">
              <span className="overview-cashflow-scenario-dot" aria-hidden="true" />
              <span className="overview-cashflow-scenario-copy">
                <b>{copy.title}</b>
                <small>{allVoid ? 'All included BTLs are void · no rental income' : copy.note}</small>
              </span>
              <span className="overview-cashflow-scenario-index">Scenario {scenario.id}</span>
            </header>

            <div className="overview-cashflow-hero">
              <span className="overview-cashflow-label">{monthlyLabel}</span>
              <div className="overview-cashflow-hero-number">
                <strong>{currency(scenario.cashflow)}</strong>
                <small>/ month</small>
              </div>
              <p>{monthlyNote}</p>
              <div className="overview-cashflow-annual">
                <span>Annual cash flow</span>
                <b>{currency(scenario.cashflow * 12)}</b>
              </div>
            </div>

            <dl className="overview-cashflow-secondary">
              <div>
                <dt>Tax</dt>
                <dd>{currency(scenario.tax)}<small>/ month</small></dd>
              </div>
              <div>
                <dt>Per property</dt>
                <dd>{currency(count ? scenario.cashflow / count : 0)}<small>/ month</small></dd>
              </div>
              <div className="overview-cashflow-total-gain">
                <dt>
                  <span>Total gain</span>
                  <small>Cash flow + appreciation</small>
                </dt>
                <dd>{currency(scenario.totalGain * 12)}<small>/ year</small></dd>
              </div>
            </dl>
          </article>
        })}
      </div>
    </div>
  }

  return <div className="scenario-table scenario-selector-enabled" data-mobile-scenario={mobileScenario}>
    <div className="overview-scenario-toggle scenario-selector" role="group" aria-label="Cashflow scenarios">
      {scenarioMeta.map((scenario, index) => {
        const desktopSelected = desktopScenarios.has(index)
        return <button
          type="button"
          key={scenario.name}
          className={`${mobileScenario === index ? 'mobile-active' : ''} ${desktopSelected ? 'desktop-active' : ''}`}
          aria-pressed={desktopSelected}
          style={{ '--scenario': scenario.colour }}
          onClick={() => selectScenario(index)}
        >{scenario.name}</button>
      })}
    </div>
    <div className="scenario-list">{scenarios.map((scenario, index) => <div className={`scenario scenario-${index} ${desktopScenarios.has(index) ? 'desktop-selected' : 'desktop-hidden'}`} key={scenario.id} style={{ '--scenario': scenarioMeta[index].colour }}><div><i>{scenario.id}</i><span><b>{scenarioMeta[index].name}</b><small>{scenarioMeta[index].note}</small></span></div><div><span>Tax / mo</span><b className="negative">{currency(scenario.tax)}</b></div><div><span>{isPrivate ? 'Cashflow / mo' : 'Company + extraction / mo'}</span><b className={scenario.cashflow >= 0 ? 'positive' : 'negative'}>{currency(scenario.cashflow)}</b></div><div><span>{isPrivate ? 'Total gain / yr' : 'Total gain / yr (pre-personal-tax)'}</span><b>{currency(scenario.totalGain * 12)}</b></div><div><span>Per flat / mo</span><b>{currency(count ? scenario.cashflow / count : 0)}</b></div></div>)}</div>
  </div>
}

function MobileProjectionChart(props) {
  return <ProjectionChart {...props} scenarios={scenarioMeta} />
}

function MobileProjectionSnapshots({ points, metric, perFlat, count, scenarioIndex }) {
  const divisor = perFlat ? Math.max(1, count) : 1
  const rows = points.filter((point) => point.month > 0 && point.month % 12 === 0)

  return <div className="projection-mobile-snapshots">
    {rows.map((point) => {
      const value = point.scenarios[scenarioIndex][metric] / divisor
      return <article key={point.month}>
        <div>
          <span>{point.month / 12} year{point.month === 12 ? '' : 's'}</span>
          <small>{shortDate(point.date)}</small>
        </div>
        <strong className={value >= 0 ? 'positive' : 'negative'}>{currency(value)}</strong>
      </article>
    })}
  </div>
}


function ProjectionExplorer({ properties, settings, portfolio, onSettingChange }) {
  const [metric, setMetric] = useState('cashPot')
  const [perFlat, setPerFlat] = useState(false)
  const [tableOpen, setTableOpen] = useState(false)
  const [mobileScenario, setMobileScenario] = useState(0)
  const [mobileSnapshotsOpen, setMobileSnapshotsOpen] = useState(false)
  const [includeRentGrowth, setIncludeRentGrowth] = useState(true)
  const projectionSettings = useMemo(() => ({
    ...settings,
    rentGrowthRate: includeRentGrowth ? Number(settings.rentGrowthRate || 0) : 0,
  }), [settings, includeRentGrowth])
  const points = useMemo(
    () => projectPortfolio(properties, projectionSettings, settings.projectionMonths),
    [properties, projectionSettings, settings.projectionMonths],
  )
  const tablePoints = points.filter((point) => point.month > 0 && point.month % 12 === 0)
  const isCompany = settings.accountType !== 'private'
  const metricLabels = {
    cashPot: isCompany ? 'Company cash pot' : 'Cash pot',
    totalGain: isCompany ? 'Total gain (pre-personal-tax)' : 'Total gain',
    cashflow: isCompany ? 'Company + extraction cash' : 'Cash flow',
    appreciation: 'Appreciation',
  }
  const divisor = perFlat ? Math.max(1, portfolio.count) : 1

  return <section className="panel projection-explorer">
    <header>
      <div>
        <h2>Scenario projections</h2>
        <p>Compare cumulative cash and value over time.</p>
      </div>
      <div className="projection-header-controls">
      <div className="projection-duration projection-rent-growth-toggle">
        <span>Rent growth</span>
        <button
          type="button"
          aria-pressed={includeRentGrowth}
          title="Compare forward projections with or without annual rent growth"
          onClick={() => setIncludeRentGrowth((enabled) => !enabled)}
        >
          {includeRentGrowth ? `${percent(settings.rentGrowthRate, 1)} p.a.` : 'Off'}
        </button>
      </div>
      <div className="projection-duration">
        <span>Horizon</span>
        <select aria-label="Projection horizon" value={settings.projectionMonths} onChange={(event) => onSettingChange('projectionMonths', Number(event.target.value))}>
          <option value={36}>3 years</option>
          <option value={60}>5 years</option>
          <option value={120}>10 years</option>
        </select>
      </div>
      </div>
    </header>

    <div className="projection-toolbar">
      <div className="segmented projection-metric-selector" role="group" aria-label="Projection metric">
        {Object.entries(metricLabels).map(([key, label]) => <button
          type="button"
          className={metric === key ? 'active' : ''}
          aria-pressed={metric === key}
          key={key}
          onClick={() => setMetric(key)}
        >{label}</button>)}
      </div>
      <label className="per-flat-toggle">
        <BrainDrainNumericInput type="checkbox" checked={perFlat} onChange={(event) => setPerFlat(event.target.checked)} />
        <i />
        <span>Per flat</span>
      </label>
    </div>

    <div className="projection-desktop-view">
      <ProjectionChart points={points} metric={metric} perFlat={perFlat} count={portfolio.count} scenarios={scenarioMeta} />
      <button type="button" className="projection-table-toggle" aria-expanded={tableOpen} onClick={() => setTableOpen((open) => !open)}>
        {tableOpen ? <ChevronUp size={17} /> : <ChevronDown size={17} />}
        <span>
          <b>{tableOpen ? 'Hide annual breakdown' : 'Annual breakdown'}</b>
        </span>
      </button>
      {tableOpen && <div className="projection-table-wrap">
        <table className="projection-table">
          <thead>
            <tr>
              <th>Point in time</th>
              {scenarioMeta.map((scenario) => <th key={scenario.name} style={{ '--scenario': scenario.colour }}>
                {scenario.name}<small>{scenario.note}</small>
              </th>)}
            </tr>
          </thead>
          <tbody>
            {tablePoints.map((point) => <tr key={point.month}>
              <th>{point.month / 12} year{point.month === 12 ? '' : 's'}<small>{shortDate(point.date)}</small></th>
              {point.scenarios.map((scenario, index) => <td key={index} style={{ '--scenario': scenarioMeta[index].colour }}>
                <b>{currency(scenario[metric] / divisor)}</b>
                
              </td>)}
            </tr>)}
          </tbody>
        </table>
      </div>}
    </div>

    <div className="projection-mobile-view">
      <div className="projection-mobile-scenario-selector" aria-label="Projection scenario">
        {scenarioMeta.map((scenario, index) => <button
          type="button"
          key={scenario.name}
          className={mobileScenario === index ? 'active' : ''}
          aria-pressed={mobileScenario === index}
          style={{ '--scenario': scenario.colour }}
          onClick={() => setMobileScenario(index)}
        >
          <span>{scenario.name}</span>
          <small>{scenario.note}</small>
        </button>)}
      </div>

      <MobileProjectionChart
        points={points}
        metric={metric}
        perFlat={perFlat}
        count={portfolio.count}
        scenarioIndex={mobileScenario}
      />

      <button
        type="button"
        className="projection-mobile-snapshot-toggle"
        aria-expanded={mobileSnapshotsOpen}
        onClick={() => setMobileSnapshotsOpen((open) => !open)}
      >
        <span>
          <b>Annual snapshots</b>
          <small>{metricLabels[metric]}{perFlat ? ' per flat' : ''}</small>
        </span>
        {mobileSnapshotsOpen ? <ChevronUp size={17} /> : <ChevronDown size={17} />}
      </button>

      {mobileSnapshotsOpen && <MobileProjectionSnapshots
        points={points}
        metric={metric}
        perFlat={perFlat}
        count={portfolio.count}
        scenarioIndex={mobileScenario}
      />}
    </div>
  </section>
}

const propertyCostFields = [
  ['factorsFees', 'Factors / service charge', 'fixed'],
  ['legionella', 'Legionella budget', 'fixed'],
  ['gasCertificate', 'Gas certificate budget', 'fixed'],
  ['eicr', 'EICR budget', 'fixed'],
  ['mortgageAdmin', 'Mortgage filing budget', 'fixed'],
  ['repairs', 'Repairs budget', 'variable'],
  ['applianceReserve', 'Appliance budget', 'variable'],
]

function LineItemsEditor({
  title,
  description,
  items,
  onChange,
  onAdd,
  onRemove,
  timed = false,
  tone,
  disabled = false,
  collectionKey,
  entryPeriodPreferences,
  onEntryPeriodChange,
}) {
  const total = items.filter((item) => item.enabled !== false).reduce((sum, item) => sum + Number(item.amount || 0), 0)
  return <section className={`panel cashflow-editor ${tone} ${disabled ? 'not-applicable' : ''}`} title={disabled ? 'Not used for private landlords.' : undefined}>
    <header>
      <div><span className="kicker">{title}</span><h2>{currency(disabled ? 0 : total)} <small>/ month</small></h2><p>{disabled ? 'Not used for private landlords.' : description}</p></div>
      <button disabled={disabled} className="secondary-button small" onClick={onAdd}><Plus size={15} /> Add line</button>
    </header>
    <div className="cashflow-lines">
      {items.length === 0 && <div className="empty-cashflow"><ReceiptText size={22} /><b>No line items yet</b><span>Add one when this account has a recurring cash flow.</span></div>}
      {items.map((item) => {
        const preferenceKey = `line:${collectionKey}:${item.id}:amount`
        return <details className={`cashflow-line mobile-line-details ${item.enabled === false ? 'disabled' : ''}`} key={item.id}>
          <summary className="mobile-line-summary">
            <span><b>{item.name || 'Untitled line'}</b><small>{item.enabled === false ? 'Paused' : 'Active'}</small></span>
            <strong>{currency(item.amount || 0)}</strong>
            <ChevronDown className="mobile-detail-chevron" size={18} />
          </summary>
          <div className="cashflow-line-fields">
            <label className="cashflow-enabled"><BrainDrainNumericInput disabled={disabled} type="checkbox" checked={item.enabled !== false} onChange={(event) => onChange(item.id, 'enabled', event.target.checked)} /><i><Check size={12} /></i></label>
            <label className="cashflow-name"><span>Description</span><BrainDrainNumericInput disabled={disabled} value={item.name} onChange={(event) => onChange(item.id, 'name', event.target.value)} placeholder="New recurring item" /></label>
            <label>
              <span>Amount</span>
              <MoneyPeriodInput
                ariaLabel={`${item.name || title} amount`}
                disabled={disabled}
                monthlyValue={item.amount}
                period={moneyEntryPeriodFor(entryPeriodPreferences, preferenceKey)}
                onMonthlyChange={(value) => onChange(item.id, 'amount', value)}
                onPeriodChange={(period) => onEntryPeriodChange(preferenceKey, period)}
              />
            </label>
            <label className="cashflow-tax"><span>Tax treatment</span><select disabled={disabled} value={item.taxDeductible === true ? 'deductible' : 'non-deductible'} onChange={(event) => onChange(item.id, 'taxDeductible', event.target.value === 'deductible')}><option value="non-deductible">Non-deductible</option><option value="deductible">Deductible</option></select></label>
            {timed && <label><span>Months remaining</span><BrainDrainNumericInput disabled={disabled} type="number" min="0" step="1" value={item.monthsRemaining || ''} onChange={(event) => onChange(item.id, 'monthsRemaining', Number(event.target.value))} placeholder="Ongoing" /></label>}
            <button disabled={disabled} className="icon-button cashflow-delete" onClick={() => onRemove(item.id)} aria-label={`Remove ${item.name || 'line item'}`}><Trash2 size={16} /></button>
          </div>
        </details>
      })}
    </div>
  </section>
}

function CostsWorkspace({
  properties,
  calculated,
  settings,
  portfolio,
  onPropertyChange,
  onPropertyCommit,
  onLineItemChange,
  onLineItemAdd,
  onLineItemRemove,
  entryPeriodPreferences = {},
  onEntryPeriodPreferencesChange,
}) {
  const isPrivate = settings.accountType === 'private'
  const [reconciliationScenario, setReconciliationScenario] = useState(0)
  const normalizedEntryPeriods = useMemo(() => normalizeMoneyEntryPreferences(entryPeriodPreferences), [entryPeriodPreferences])
  const onEntryPeriodChange = (preferenceKey, period) =>
    onEntryPeriodPreferencesChange?.(setMoneyEntryPeriod(normalizedEntryPeriods, preferenceKey, period))

  const propertyMoneyInput = ({ property, fieldKey, monthlyValue, onMonthlyChange, onCommit, step = '0.01' }) => {
    const preferenceKey = `property:${property.id}:${fieldKey}`
    return <MoneyPeriodInput
      ariaLabel={`${property.name || 'BTL'} ${fieldKey}`}
      disabled={Boolean(property.modelVariationName)}
      monthlyValue={monthlyValue}
      period={moneyEntryPeriodFor(normalizedEntryPeriods, preferenceKey)}
      onMonthlyChange={onMonthlyChange}
      onCommit={onCommit}
      onPeriodChange={(period) => onEntryPeriodChange(preferenceKey, period)}
      step={step}
    />
  }

  return <div className="costs-workspace">
    <section className="metrics-grid">
      <MetricCard eyebrow="PROPERTY FIXED COSTS" value={currency(portfolio.propertyFixedCosts)} delta="Mortgages, factors & compliance" icon={Home} tone="dark" />
      <MetricCard eyebrow="PROPERTY VARIABLE COSTS" value={currency(portfolio.variableCosts)} delta="Voids, repairs & appliances" icon={Gauge} />
      <MetricCard eyebrow="COMPANY COSTS" value={currency(portfolio.companyCosts)} delta={isPrivate ? 'Not used for private landlords' : 'Editable recurring overheads'} icon={Landmark} disabled={isPrivate} />
      <MetricCard eyebrow="OWNER / EMPLOYEE CASH" value={currency(portfolio.extractionTotal)} delta={isPrivate ? 'Not used for private landlords' : 'Cash paid out; tax treatment set per line'} icon={WalletCards} tone="green" disabled={isPrivate} />
    </section>

    <section className="panel property-cost-panel">
      <header><div><span className="kicker">PROPERTY CASH FLOWS</span><h2>Every property, line by line</h2><p>Income and monthly cost assumptions feed directly into all scenarios and projections. {calculated.some(p => p.modelVariationName) && 'Selected variation inputs are read-only here; edit them in the sidebar. Other property inputs and company costs remain editable original records.'}</p></div></header>
      <div className="property-cost-grid">{calculated.map((property) => {
        const source = properties.find((item) => item.id === property.id)
        const voidsAutomatic = source.voidsOverride === '' || source.voidsOverride == null
        return <details className="property-cost-card mobile-cost-details" key={property.id}>
          <summary className="property-cost-summary">
            <div><span>{property.name}</span><h3>{formatPropertyAddress(property.flatNumber, property.address) || 'Address not set'}</h3></div>
            <b>{currency(property.rent - property.fixedCosts - property.variableCosts)}<small> before company costs</small></b>
            <ChevronDown className="mobile-detail-chevron" size={19} />
          </summary>
          <div className="property-cost-body">
            <div className="cost-category income">
              <span>Monthly income</span>
              <label>
                <b>Rent</b>
                {propertyMoneyInput({
                  property,
                  fieldKey: "rent",
                  monthlyValue: source.rent,
                  onMonthlyChange: (value) => onPropertyChange(property.id, 'rent', value),
                  onCommit: (before, after) => onPropertyCommit?.(property.id, 'rent', before, after),
                  step: '1',
                })}
              </label>
            </div>
            <div className="cost-category">
              <span>Fixed property costs</span>
              <label><b>Mortgage payment <small>calculated</small></b><div className="money-input"><i>£</i><BrainDrainNumericInput type="number" min="0" step="0.01" value={moneyInputValue(property.monthlyPayment)} readOnly /></div></label>
              {propertyCostFields.filter(([, , group]) => group === 'fixed').map(([key, label]) => <label key={key}>
                <b>{label}</b>
                {propertyMoneyInput({
                  property,
                  fieldKey: key,
                  monthlyValue: source[key] ?? property[key],
                  onMonthlyChange: (value) => onPropertyChange(property.id, key, value),
                })}
              </label>)}
            </div>
            <div className="cost-category variable">
              <span>Variable property costs</span>
              <label>
                <b>Void allowance {voidsAutomatic && <small>1/12 rent</small>}</b>
                {propertyMoneyInput({
                  property,
                  fieldKey: "voidsOverride",
                  monthlyValue: property.voids,
                  onMonthlyChange: (value) => onPropertyChange(property.id, 'voidsOverride', value),
                })}
              </label>
              {propertyCostFields.filter(([, , group]) => group === 'variable').map(([key, label]) => <label key={key}>
                <b>{label}</b>
                {propertyMoneyInput({
                  property,
                  fieldKey: key,
                  monthlyValue: source[key],
                  onMonthlyChange: (value) => onPropertyChange(property.id, key, value),
                })}
              </label>)}
            </div>
          </div>
        </details>
      })}{calculated.length === 0 && <div className="empty-cashflow"><Home size={24} /><b>No properties yet</b><span>Add a BTL to start entering its income and costs.</span></div>}</div>
    </section>

    <div className="cashflow-editor-grid">
      <LineItemsEditor
        title="COMPANY COSTS"
        description="Account-level cash costs. Mark a line deductible only when it genuinely qualifies for Corporation Tax."
        items={settings.companyCosts}
        timed
        tone="company"
        disabled={isPrivate}
        collectionKey="companyCosts"
        entryPeriodPreferences={normalizedEntryPeriods}
        onEntryPeriodChange={onEntryPeriodChange}
        onChange={(id, key, value) => onLineItemChange('companyCosts', id, key, value)}
        onAdd={() => onLineItemAdd('companyCosts', 'New company cost')}
        onRemove={(id) => onLineItemRemove('companyCosts', id)}
      />
      <LineItemsEditor
        title="EXTRACTIONS"
        description="Cash paid to an owner or employee. Dividends, DLA repayments and loan principal are normally non-deductible; set each line explicitly. Personal tax/NIC on the recipient is not modelled."
        items={settings.extractions}
        tone="extraction"
        disabled={isPrivate}
        collectionKey="extractions"
        entryPeriodPreferences={normalizedEntryPeriods}
        onEntryPeriodChange={onEntryPeriodChange}
        onChange={(id, key, value) => onLineItemChange('extractions', id, key, value)}
        onAdd={() => onLineItemAdd('extractions', 'New extraction')}
        onRemove={(id) => onLineItemRemove('extractions', id)}
      />
    </div>

    <section className="panel cashflow-reconciliation" data-mobile-scenario={reconciliationScenario}>
      <header><div><span className="kicker">CASH-FLOW RECONCILIATION</span><h2>Where every pound goes</h2><p>Management is calculated from the model toggle and rate. {isPrivate ? 'Estimated income tax' : 'Corporation tax'} changes with each scenario.</p></div></header>
      <div className="reconciliation-scenario-toggle" role="group" aria-label="Reconciliation scenario">
        {scenarioMeta.map((scenario, index) => <button type="button" key={scenario.name} className={reconciliationScenario === index ? 'active' : ''} aria-pressed={reconciliationScenario === index} style={{ '--scenario': scenario.colour }} onClick={() => setReconciliationScenario(index)}>{scenario.name}</button>)}
      </div>
      <div className="reconciliation-wrap"><table><thead><tr><th>Monthly line</th>{scenarioMeta.map((scenario, index) => <th className={`scenario-column scenario-${index}`} key={scenario.name} style={{ '--scenario': scenario.colour }}>{scenario.name}<small>{scenario.note}</small></th>)}</tr></thead><tbody>{[
        ['Rent received', (scenario) => scenario.collectedRent, 'income'],
        ['Property fixed cash costs', () => -portfolio.propertyFixedCosts, 'cost'],
        ['Company costs', () => -portfolio.companyCosts, 'cost', true],
        ['Management fee', (scenario) => -scenario.management, 'cost'],
        ['Repairs & appliance budget', (scenario) => -scenario.problemBudget, 'cost'],
        ['Owner / employee cash paid', () => -portfolio.extractionTotal, 'cost', true],
        ['Taxable profit', (scenario) => scenario.taxable, 'subtotal'],
        [isPrivate ? 'Estimated income tax' : 'Corporation tax', (scenario) => -scenario.tax, 'cost', false],
        ['Company bank cashflow', (scenario) => scenario.bankCashflow, 'subtotal', true],
        [isPrivate ? 'Net monthly cashflow' : 'Company + extraction cash (pre-personal-tax)', (scenario) => scenario.cashflow, 'total'],
      ].map(([label, getter, kind, companyOnly]) => <tr className={`${kind} ${companyOnly && isPrivate ? 'not-applicable-row' : ''}`} title={companyOnly && isPrivate ? 'Not used for private landlords.' : undefined} key={label}><th>{label}</th>{portfolio.scenarios.map((scenario, index) => <td className={`scenario-column scenario-${index}`} key={scenario.id}>{currency(getter(scenario, index))}</td>)}</tr>)}</tbody></table></div>
    </section>
  </div>
}

const tenantRentPaymentDays = Array.from({ length: 31 }, (_, index) => index + 1)
const tenantFields = [
  ['name', 'Name', 'text'], ['email', 'Email', 'email'], ['phone', 'Phone', 'tel'],
  ['occupation', 'Occupation', 'text'], ['rentPaymentDay', 'Rent payment day', 'rent-day'], ['moveIn', 'Move-in date', 'date'], ['moveOut', 'Move-out date (optional)', 'date'], ['depositHeld', 'Deposit held', 'text'],
]

function TenantsWorkspace({ tenants, properties, onSave, onRemove }) {
  const [draft, setDraft] = useState(null)
  const startNew = () => setDraft(createTenant(properties[0]?.id || ''))
  const edit = (tenant) => setDraft({ ...tenant })
  const visibleTenants = tenants
  const currentTenants = visibleTenants.filter((tenant) => !tenantTenure(tenant).archived)
  const archivedTenants = visibleTenants.filter((tenant) => tenantTenure(tenant).archived)
  const exportTenantReport = (format) => {
    const columns = [
      { key: 'status', label: 'Status' },
      { key: 'name', label: 'Name' },
      { key: 'property', label: 'Linked property' },
      { key: 'address', label: 'Property address' },
      { key: 'email', label: 'Email' },
      { key: 'phone', label: 'Phone' },
      { key: 'occupation', label: 'Occupation' },
      { key: 'rentPaymentDay', label: 'Rent payment day' },
      { key: 'moveIn', label: 'Move-in date' },
      { key: 'moveOut', label: 'Move-out date' },
      { key: 'depositHeld', label: 'Deposit held' },
      { key: 'depositScheme', label: 'Deposit scheme' },
      { key: 'depositRegistrationNumber', label: 'Deposit registration number' },
      { key: 'tenure', label: 'Tenure' },
    ]
    const rows = tenants.map((tenant) => {
      const property = properties.find((candidate) => candidate.id === tenant.propertyId)
      const depositDetails = tenantDepositDetails(tenant, properties)
      const tenure = tenantTenure(tenant)
      return {
        status: tenure.archived ? 'Archived' : tenure.live ? 'Live tenant' : 'Upcoming',
        name: tenant.name || '',
        property: depositDetails.propertyName,
        address: property ? formatPropertyAddress(property.flatNumber, property.address) || property.postcode || '' : '',
        email: tenant.email || '',
        phone: tenant.phone || '',
        occupation: tenant.occupation || '',
        rentPaymentDay: tenant.rentPaymentDay ? `${tenant.rentPaymentDay}` : '',
        moveIn: tenant.moveIn || '',
        moveOut: tenant.moveOut || '',
        depositHeld: tenant.depositHeld || '',
        depositScheme: depositDetails.scheme,
        depositRegistrationNumber: depositDetails.registrationNumber,
        tenure: tenure.label,
      }
    })
    const liveCount = tenants.filter((tenant) => tenantTenure(tenant).live).length
    const archivedCount = tenants.filter((tenant) => tenantTenure(tenant).archived).length
    const upcomingCount = Math.max(0, tenants.length - liveCount - archivedCount)
    return exportTabularReport(format, {
      fileBase: 'btl-portfolio-tenants',
      title: 'Tenant report',
      subtitle: 'Current and historic tenant directory',
      summary: [
        ['Tenants', String(tenants.length)],
        ['Live', String(liveCount)],
        ['Upcoming', String(upcomingCount)],
        ['Archived', String(archivedCount)],
      ],
      columns,
      rows,
      recordTitle: (row) => `${row.name || 'Unnamed tenant'} · ${row.property} · ${row.status}`,
    })
  }
  const tenantCard = (tenant) => {
    const tenure = tenantTenure(tenant)
    const depositDetails = tenantDepositDetails(tenant, properties)
    return <article className={`panel tenant-card ${tenure.live ? 'live' : ''}`} key={tenant.id}><header><div><span className={`tenant-status ${tenure.live ? 'live' : tenure.archived ? 'archived' : 'future'}`}>{tenure.live ? 'Live tenant' : tenure.archived ? 'Archived' : 'Upcoming'}</span><h2>{tenant.name || 'Unnamed tenant'}</h2><p>{depositDetails.propertyName} · {tenure.label}</p></div><Users size={20} /></header><dl><div><dt>BTL / property</dt><dd>{depositDetails.propertyName}</dd></div><div><dt>Email</dt><dd>{tenant.email || '—'}</dd></div><div><dt>Phone</dt><dd>{tenant.phone || '—'}</dd></div><div><dt>Occupation</dt><dd>{tenant.occupation || '—'}</dd></div><div><dt>Rent payment date</dt><dd>{formatOrdinalDay(tenant.rentPaymentDay)} monthly</dd></div><div><dt>Deposit held</dt><dd>{tenant.depositHeld || '—'}</dd></div><div><dt>Deposit scheme</dt><dd>{depositDetails.scheme || '—'}</dd></div><div><dt>Deposit registration number</dt><dd>{depositDetails.registrationNumber || '—'}</dd></div></dl><footer><button className="text-button" onClick={() => edit(tenant)}><Pencil size={15} /> Edit</button><button className="text-button tenant-delete" onClick={() => onRemove(tenant.id)}><Trash2 size={15} /> Remove</button></footer></article>
  }
  const submit = (event) => {
    event.preventDefault()
    const rentPaymentDay = Number(draft.rentPaymentDay)
    if (!draft.propertyId || !Number.isInteger(rentPaymentDay) || rentPaymentDay < 1 || rentPaymentDay > 31) return
    onSave({ ...draft, rentPaymentDay })
    setDraft(null)
  }

  return <div className="tenants-workspace">
    <section className="panel tenants-toolbar"><div><span className="kicker">TENANCY DIRECTORY</span><h2>Tenants linked to your BTLs</h2><p>Tenant records are private to your account. Tenure updates automatically from the move-in date.</p></div><div className="tenants-toolbar-actions"><div className={`report-export-control ${tenants.length ? '' : 'disabled'}`} aria-label="Export tenant report"><span><FileText size={14} /> Export</span><button type="button" disabled={!tenants.length} onClick={() => exportTenantReport('csv')}>CSV</button><button type="button" disabled={!tenants.length} onClick={() => exportTenantReport('xlsx')}>XLSX</button><button type="button" disabled={!tenants.length} onClick={() => exportTenantReport('pdf')}>PDF</button></div><button className="primary-button" onClick={startNew} disabled={!properties.length}><Plus size={16} /> Add tenant</button></div></section>
    {!properties.length && <section className="panel tenants-empty"><Users /><h2>Add a property first</h2><p>Every tenant must be linked to a BTL, so orphaned tenant records cannot be created.</p></section>}
    {properties.length > 0 && visibleTenants.length === 0 && <section className="panel tenants-empty"><Users /><h2>No tenants yet</h2><p>Add a tenant here, or enter tenant details while creating or editing a BTL.</p><button className="secondary-button" onClick={startNew}><Plus size={16} /> Add your first tenant</button></section>}
    <section className="tenant-grid">{currentTenants.map(tenantCard)}</section>
    {archivedTenants.length > 0 && <details className="panel archived-tenants"><summary><span><b>Archived tenants</b><small>{archivedTenants.length} historical {archivedTenants.length === 1 ? 'record' : 'records'}</small></span><ChevronDown size={18} /></summary><section className="tenant-grid">{archivedTenants.map(tenantCard)}</section></details>}
    {draft && <div className="tenant-editor-layer" role="presentation" onMouseDown={(event) => event.target === event.currentTarget && setDraft(null)}><form className="panel tenant-editor" onSubmit={submit}><header><div><span className="kicker">TENANT RECORD</span><h2>{tenants.some((tenant) => tenant.id === draft.id) ? 'Edit tenant' : 'Add tenant'}</h2></div><button type="button" className="icon-button" onClick={() => setDraft(null)} aria-label="Close tenant editor"><X /></button></header><label className="tenant-property-field"><span>Linked BTL <b>Required</b></span><select required value={draft.propertyId} onChange={(event) => setDraft((current) => ({ ...current, propertyId: event.target.value }))}><option value="" disabled>Select a property</option>{properties.map((property) => <option value={property.id} key={property.id}>{property.name} — {formatPropertyAddress(property.flatNumber, property.address) || property.postcode || 'Address not set'}</option>)}</select></label><div className="tenant-form-grid">{tenantFields.map(([key, label, type]) => <label key={key}><span>{label}{type === 'rent-day' && <b>Required</b>}</span>{type === 'rent-day' ? <select required value={draft[key] ?? ''} onChange={(event) => setDraft((current) => ({ ...current, [key]: Number(event.target.value) }))}><option value="" disabled>Select day</option>{tenantRentPaymentDays.map((day) => <option key={day} value={day}>{day}</option>)}</select> : <BrainDrainNumericInput type={type} value={draft[key] || ''} onChange={(event) => setDraft((current) => ({ ...current, [key]: event.target.value }))} />}</label>)}</div><footer><button type="button" className="secondary-button" onClick={() => setDraft(null)}>Cancel</button><button className="primary-button"><Check size={16} /> Save tenant</button></footer></form></div>}
  </div>
}

function EditDrawer({ property, loans = [], availableLoans = [], companies = [], onSave, onClose, onDelete, isNew, focusField = '', inline = false, onDirtyChange }) {
  const [draft, setDraft] = useState(property)
  const [stagedLoans, setStagedLoans] = useState(() => loans.map((loan) => ({ ...loan })))
  const [removedLoanIds, setRemovedLoanIds] = useState([])
  const [dirty, setDirty] = useState(false)
  useEffect(() => { onDirtyChange?.(dirty) }, [dirty, onDirtyChange])
  const changeStagedLoans = (next) => { setDirty(true); setStagedLoans(next) }
  const removeStagedLoan = (id) => {
    setDirty(true)
    const original = loans.find((loan) => loan.id === id && loan.propertyId === property.id)
    if (original) setRemovedLoanIds((current) => [...new Set([...current, id])])
    setStagedLoans((current) => current.filter((loan) => loan.id !== id))
  }
  const drawerRef = useRef(null)
  useEffect(() => {
    if (inline) return undefined
    const onKeyDown = (event) => event.key === 'Escape' && onClose()
    const previousOverflow = document.body.style.overflow
    document.addEventListener('keydown', onKeyDown)
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', onKeyDown)
      document.body.style.overflow = previousOverflow
    }
  }, [onClose, inline])
  useEffect(() => { setDraft(property); setStagedLoans(loans.map((loan) => ({ ...loan }))); setRemovedLoanIds([]); setDirty(false) }, [property?.id])
  useEffect(() => {
    if (!focusField || !drawerRef.current) return undefined
    const focusTarget = () => {
      const financingFields = new Set(['loanAmount', 'baseRate', 'lender', 'fixedRateMonths', 'latestRemortgage', 'qualifyingFinanceBalance'])
      const targetField = financingFields.has(focusField) ? 'financing' : focusField
      const input = drawerRef.current?.querySelector(`[data-property-field="${focusField}"]`)
        || drawerRef.current?.querySelector(`[data-property-field="${targetField}"]`)
      if (!input) return
      const disclosure = input.closest('details')
      if (disclosure) disclosure.open = true
      input.scrollIntoView({ block: 'center', behavior: 'smooth' })
      input.focus({ preventScroll: true })
    }
    if (typeof requestAnimationFrame !== 'function') { focusTarget(); return undefined }
    const frame = requestAnimationFrame(focusTarget)
    return () => cancelAnimationFrame(frame)
  }, [focusField, property?.id])
  const update = (key, value, type) => {
    setDirty(true)
    setDraft((current) => {
    const parsed = type === 'percent' ? Number(value) / 100 : type === 'number' ? Number(value) : type === 'optional-number' ? (value === '' ? '' : Number(value)) : value
    if (key === 'loanAmount') return updatePropertyMortgageInput(current, parsed)
    return { ...current, [key]: parsed }
    })
  }
  const renderField = ([key, label, type, optional = false, placeholder = '']) => <label key={key} className={type === 'text' && ['address', 'depositHeld', 'tenantOccupation'].includes(key) ? 'wide' : ''}>
    <span>{label}{optional && <small>Optional</small>}</span>
    <div className={type === 'percent' ? 'input-suffix' : ''}>
      {key === 'councilTaxBand' ? <select data-property-field={key} value={draft[key] ?? ''} onChange={(event) => update(key, event.target.value, type)}>
        <option value="">Not added</option>
        {COUNCIL_TAX_BANDS.map((band) => <option key={band} value={band}>{band}</option>)}
      </select> : <BrainDrainNumericInput
        data-property-field={key}
        type={type === 'percent' || type === 'optional-number' ? 'number' : type}
        step={type === 'percent' ? '0.1' : ['number', 'optional-number'].includes(type) ? 'any' : undefined}
        value={key === 'loanAmount' ? (draft.mortgagePrincipalAmount ?? draft.loanAmount ?? '') : type === 'percent' ? percentInputValue(draft[key]) : type === 'date' ? dateInputValue(draft[key]) : draft[key] ?? ''}
        onChange={(event) => update(key, event.target.value, type)}
        placeholder={placeholder || undefined}
      />}
      {type === 'percent' && <small>%</small>}
      {type === 'date' && optional && dateInputValue(draft[key]) && <button type="button" className="text-button" aria-label={`Clear ${label}`} onClick={(event) => { event.preventDefault(); update(key, '', type) }}>Clear</button>}
    </div>
  </label>
  const coreFields = editableFieldsFor(PROPERTY_EDITOR_CORE_KEYS)
  const optionalSections = PROPERTY_EDITOR_OPTIONAL_SECTIONS.map((section) => ({
    ...section,
    fields: editableFieldsFor(section.keys),
    count: propertySectionCompletion(draft, section.keys),
  }))

  const content = (
    <>
        <header><div><span className="kicker">Portfolio property</span><h2 id="property-editor-title">{isNew ? 'Add a BTL' : `Edit ${draft.name}`}</h2></div>{inline ? <span className="property-single-save-hint">{dirty ? 'Unsaved changes' : 'Edit fields, then save'}</span> : <button className="icon-button" onClick={onClose} aria-label="Close"><X /></button>}</header>
        <div className="drawer-body property-editor-progressive">
          {companies.length > 0 && <section className="form-section property-editor-ownership">
            <label><span>Legal owner · company</span>
              <select aria-label="Property owning company" value={draft.companyId || companies[0].id} onChange={(event) => update('companyId', event.target.value, 'text')}>
                {companies.map((company) => <option key={company.id} value={company.id}>{company.name}</option>)}
              </select>
            </label>
            <small>Ownership and portfolio visibility are independent. Transferring a BTL retains its linked records.</small>
          </section>}
          <section className="form-section property-editor-essentials">
            <div className="property-editor-section-heading"><div><span className="kicker">START HERE</span><h3>Essentials</h3></div><p>These are enough to start. Add other details when they are useful to you.</p></div>
            <div className="form-grid">{coreFields.map(renderField)}</div>
          </section>
          <section className="property-editor-more" aria-label="Optional property details">
            <div className="property-editor-more-heading"><div><span className="kicker">OPTIONAL</span><h3>Add more details</h3></div><small>Financing, tenancy, costs and compliance stay available without blocking setup.</small></div>
            {optionalSections.map((section) => <details className="property-editor-disclosure" key={section.id} open={inline || undefined}>
              <summary data-property-field={section.id === 'financing' ? 'financing' : undefined}><span><b>{section.title}</b><small>{section.id === 'financing' ? `${stagedLoans.length} loan${stagedLoans.length === 1 ? '' : 's'} associated` : section.count ? `${section.count} detail${section.count === 1 ? '' : 's'} added` : section.description}</small></span><ChevronDown size={18} /></summary>
              {section.id === 'financing'
                ? <div className="property-editor-financing-body"><PropertyLoansEditor property={draft} loans={stagedLoans} availableLoans={availableLoans} onChange={changeStagedLoans} onRemove={removeStagedLoan} expandAll={inline} /></div>
                : <div className="form-grid">{section.fields.map(renderField)}</div>}
            </details>)}
          </section>
        </div>
        <footer>
          {!inline && !isNew && <button className="danger-button" onClick={() => onDelete(draft.id)}><Trash2 size={16} /> Delete</button>}
          <span />
          <button className="secondary-button" onClick={onClose}>Cancel</button>
          <button className="primary-button" disabled={inline && !dirty} onClick={() => { if (!isNew && property.companyId !== draft.companyId && !window.confirm('Change the legal owner of this BTL? Entity-level financial reports will change.')) return; onSave(draft, stagedLoans, removedLoanIds); setDirty(false) }}><Check size={17} /> Save BTL</button>
        </footer>
    </>
  )
  return inline ? (
    <section ref={drawerRef} className="panel property-single-editor" aria-labelledby="property-editor-title">{content}</section>
  ) : (
    <div className="drawer-layer" role="presentation" onMouseDown={(event) => event.target === event.currentTarget && onClose()}>
      <aside ref={drawerRef} className="drawer" role="dialog" aria-modal="true" aria-labelledby="property-editor-title">{content}</aside>
    </div>
  )
}

function ModelInputsPopup({ settings, onSettingChange, onPercentChange, onClose }) {
  useEffect(() => {
    const onKeyDown = (event) => event.key === 'Escape' && onClose()
    const previousOverflow = document.body.style.overflow
    document.addEventListener('keydown', onKeyDown)
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', onKeyDown)
      document.body.style.overflow = previousOverflow
    }
  }, [onClose])

  return <div className="model-inputs-popup-layer" onMouseDown={(event) => event.target === event.currentTarget && onClose()}>
    <section className="model-inputs-popup" role="dialog" aria-modal="true" aria-labelledby="model-inputs-popup-title">
      <div className="model-inputs-popup-grabber" aria-hidden="true" />
      <header>
        <button type="button" onClick={onClose}>Close</button>
        <div><small>PORTFOLIO ASSUMPTIONS</small><h2 id="model-inputs-popup-title">Model inputs</h2><span>Changes save automatically.</span></div>
        <button type="button" className="done" onClick={onClose}>Done</button>
      </header>
      <div className="model-inputs-popup-body">
        <section className="model-inputs-popup-group">
          <h3>Portfolio model</h3>
          <ModelInputFields settings={settings} onSettingChange={onSettingChange} onPercentChange={onPercentChange} />
        </section>
        <section className="model-inputs-popup-group">
          <h3>Management</h3>
          <ModelControls settings={settings} onChange={onSettingChange} />
        </section>
        <PrivateLandlordInputs settings={settings} onSettingChange={onSettingChange} />
      </div>
    </section>
  </div>
}

function SettingsSwitch({ checked, disabled = false, label, onChange }) {
  return <button
    type="button"
    role="switch"
    aria-checked={Boolean(checked)}
    aria-label={label}
    disabled={disabled}
    className={`settings-switch ${checked ? 'on' : ''}`}
    onClick={() => onChange(!checked)}
  ><span aria-hidden="true" /></button>
}

function PortfolioApp({ user, accessToken, onReady }) {
  const [state, setRenderedState] = useState(null)
  const stateRef = useRef(null)
  const saveQueue = useRef(null)
  // Register edits synchronously, before a remote result or page navigation can race them.
  const setState = (update) => {
    const next = typeof update === 'function' ? update(stateRef.current) : update
    if (next === stateRef.current) return
    stateRef.current = next
    saveQueue.current?.edit(next)
    setRenderedState(next)
  }
  const [entitlement, setEntitlement] = useState(null)
  const [billingError, setBillingError] = useState('')
  const [upgradeOpen, setUpgradeOpen] = useState(false)
  const [loadError, setLoadError] = useState('')
  const [saveStatus, setSaveStatus] = useState('saved')
  const recoveryKey = `btl-pending-portfolio-v1:${user.id}`
  const [editingId, setEditingId] = useState(null)
  const [pendingProperty, setPendingProperty] = useState(null)
  const sectionStorageKey = `btl-active-section:${user.id}`
  const [documentCaptureRequest, setDocumentCaptureRequest] = useState(null)
  const [section, setSection] = useState(() => {
    const params = new URLSearchParams(window.location.search)
    if (params.get('bank_callback') === '1') return 'Banking'

    const savedSection = window.localStorage.getItem(sectionStorageKey)
    return workspaceNavigation.some(([label]) => label === savedSection) ? savedSection : 'Overview'
  })
  const [experienceEnabled, setExperienceEnabled] = useState(() => new URLSearchParams(window.location.search).get('classic') !== '1' && window.localStorage.getItem('btl-consolidated-ui:' + user.id) !== 'off')
  const polished = new URLSearchParams(window.location.search).get('polish') !== '0'
  const [scenarioPreviewOpen, setScenarioPreviewOpen] = useState(false)
  const [search, setSearch] = useState('')
  const [advancedPropertyView, setAdvancedPropertyView] = useState(false)
  const [propertyWorkspaceView, setPropertyWorkspaceView] = useState('compare')
  const [singlePropertyDirty, setSinglePropertyDirty] = useState(false)
  const [mobilePropertyId, setMobilePropertyId] = useState('')
  const [editingField, setEditingField] = useState('')
  const [collapsedPropertyGroups, setCollapsedPropertyGroups] = useState(
    () => new Set(propertyGroups.map(({ title }) => title)),
  )
  const [mobileNavOpen, setMobileNavOpen] = useState(false)
  // Session-only toggle: never replace contractual rents or persist a void scenario.
  const [simulatedVoidPropertyIds, setSimulatedVoidPropertyIds] = useState(() => new Set())
  const [variationSelections, setVariationSelections] = useState({})
  const [variationEditor, setVariationEditor] = useState(null)
  const [modelInputsPopupOpen, setModelInputsPopupOpen] = useState(false)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [notificationsOpen, setNotificationsOpen] = useState(() => new URLSearchParams(window.location.search).get('notifications') === '1')
  const [lunaPropertySelection, setLunaPropertySelection] = useState(null)
  const [bankRefreshKey, setBankRefreshKey] = useState(0)
  const [lunaAcquisitionRequest, setLunaAcquisitionRequest] = useState(null)
  const [pushStatus, setPushStatus] = useState('idle')
  const [privateIncomePromptOpen, setPrivateIncomePromptOpen] = useState(false)
  const prankEligible = Boolean(PRANK_TARGET_EMAIL) && normalizedEmail(user.email) === PRANK_TARGET_EMAIL
  const [prankMode, setPrankMode] = useState(false)
  const [prankDialog, setPrankDialog] = useState(() => prankEligible ? 'choice' : null)
  const accentKey = accentStorageKey(user.id)
  const [accentHue, setAccentHue] = useState(() => initialAccent(window.localStorage.getItem(accentKey)))

  const togglePropertyGroup = (title) => {
    setCollapsedPropertyGroups((current) => {
      const next = new Set(current)
      if (next.has(title)) next.delete(title)
      else next.add(title)
      return next
    })
  }
  const [theme, setTheme] = useState(() => initialTheme(window.localStorage.getItem('btl-theme'), window.matchMedia?.('(prefers-color-scheme: dark)').matches))

  useEffect(() => {
    document.documentElement.dataset.theme = theme
    window.localStorage.setItem('btl-theme', theme)
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', theme === 'dark' ? '#091A1E' : '#f5f7f4')
    return () => { delete document.documentElement.dataset.theme }
  }, [theme])

  useEffect(() => {
    document.documentElement.dataset.accent = accentHue
    window.localStorage.setItem(accentKey, accentHue)
    return () => { delete document.documentElement.dataset.accent }
  }, [accentHue, accentKey])

  useEffect(() => {
    if (!settingsOpen) return undefined
    const closeOnEscape = (event) => event.key === 'Escape' && setSettingsOpen(false)
    document.addEventListener('keydown', closeOnEscape)
    return () => document.removeEventListener('keydown', closeOnEscape)
  }, [settingsOpen])

  useEffect(() => {
    window.localStorage.setItem(sectionStorageKey, section)
  }, [section, sectionStorageKey])

  useEffect(() => {
    if (section !== 'Acquisition Simulator') setLunaAcquisitionRequest(null)
  }, [section])

  useEffect(() => {
    if (lunaPropertySelection && LUNA_WORKSPACES[lunaPropertySelection.workspace] !== section) {
      setLunaPropertySelection(null)
    }
  }, [section, lunaPropertySelection])

  useEffect(() => {
    if (state?.settings.accountType === 'private' && ['Companies', 'Companies House', 'Company Financial Summary'].includes(section)) setSection('Overview')
  }, [state?.settings.accountType, section])

  useEffect(() => {
    if (!mobileNavOpen) return undefined
    const closeOnEscape = (event) => event.key === 'Escape' && setMobileNavOpen(false)
    document.addEventListener('keydown', closeOnEscape)
    document.body.classList.add('mobile-nav-locked')
    return () => {
      document.removeEventListener('keydown', closeOnEscape)
      document.body.classList.remove('mobile-nav-locked')
    }
  }, [mobileNavOpen])

  useEffect(() => {
    let active = true
    stateRef.current = null
    setRenderedState(null)
    setLoadError('')
    const read = async () => {
      const { data, error } = await supabase.from('portfolio_states').select('portfolio, updated_at').eq('user_id', user.id).maybeSingle()
      if (error) throw error
      return data ? { portfolio: data.portfolio, version: data.updated_at } : null
    }
    const queue = createPortfolioSaveQueue({
      read,
      write: async (snapshot, expectedVersion) => {
        const { data, error } = expectedVersion
          ? await supabase.from('portfolio_states')
            .update({ portfolio: snapshot })
            .eq('user_id', user.id)
            .eq('updated_at', expectedVersion)
            .select('updated_at').maybeSingle()
          : await supabase.from('portfolio_states')
            .insert({ user_id: user.id, portfolio: snapshot })
            .select('updated_at').single()
        if (error?.code === '23505' && !expectedVersion) return { conflict: true }
        if (error) throw error
        if (expectedVersion && !data) return { conflict: true }
        return { version: data?.updated_at }
      },
      onState: (next) => { stateRef.current = next; setRenderedState(next) },
      onStatus: setSaveStatus,
      journal: {
        get: () => JSON.parse(window.sessionStorage.getItem(recoveryKey) || 'null'),
        set: (draft) => window.sessionStorage.setItem(recoveryKey, JSON.stringify(draft)),
        remove: () => window.sessionStorage.removeItem(recoveryKey),
      },
    })
    saveQueue.current = queue
    const loadPortfolio = async () => {
      try {
      const { data, error } = await supabase.from('portfolio_states').select('portfolio, updated_at').eq('user_id', user.id).maybeSingle()
      if (!active) return
      if (error) {
        setLoadError(error.message)
        return
      }
      const portfolioState = data?.portfolio || { properties: [], settings: {} }
      const storedProperties = Array.isArray(portfolioState.properties) ? portfolioState.properties : []
      const isEstablishedPortfolio = storedProperties.length > 0
      const existingAccountDefaults = isEstablishedPortfolio ? { companyName: 'Quark Holdings', onboardingComplete: true, taxJurisdiction: 'scotland' } : {}
      const migratedProperties = storedProperties
        .map((property) => ({
          ...normalizePropertyRecord(property),
          mortgageOverride: '',
          mortgageOverrideRate: null,
          mortgageOverrideLoanAmount: null,
        }))
      let companyState
      try {
        companyState = normalizeCompanyPortfolio({
          ...portfolioState,
          settings: { ...existingAccountDefaults, ...(portfolioState.settings || {}) },
          properties: migratedProperties,
        })
      } catch (migrationError) {
        setLoadError(migrationError.message || 'Company ownership could not be verified.')
        return
      }
      const companyProperties = companyState.properties
      const migratedTenants = importPropertyTenants(companyProperties, portfolioState.tenants)
      const migratedLoans = normalizeLoans(portfolioState.loans, companyProperties)
      const migratedContractorTags = normalizeContractorTags(portfolioState.contractorTags)
      const migratedContractors = normalizeContractors(portfolioState.contractors, companyProperties, migratedContractorTags)
      const migratedRemortgageComparisons = Array.isArray(portfolioState.remortgageComparisons) ? portfolioState.remortgageComparisons : []
      const mortgageMigration = reconcileLoanPortfolio({
        properties: companyProperties,
        loans: migratedLoans,
        comparisons: migratedRemortgageComparisons,
      })
      queue.hydrate(portfolioState, {
        properties: mortgageMigration.properties,
        companies: companyState.companies,
        loans: mortgageMigration.loans,
        tenants: migratedTenants,
        contractors: migratedContractors,
        contractorTags: migratedContractorTags,
        propertyTimelineEvents: normalizePropertyTimelineEvents(portfolioState.propertyTimelineEvents, companyProperties),
        performanceEvents: normalizePerformanceEvents(portfolioState.performanceEvents, companyProperties),
        expenses: Array.isArray(portfolioState.expenses) ? portfolioState.expenses : [],
        credentials: Array.isArray(portfolioState.credentials) ? portfolioState.credentials : [],
        acquisitionScenarios: Array.isArray(portfolioState.acquisitionScenarios) ? portfolioState.acquisitionScenarios : [],
        nextBtlPreferences: normalizeNextBtlPreferences(portfolioState.nextBtlPreferences),
        costsCashflowPreferences: normalizeMoneyEntryPreferences(portfolioState.costsCashflowPreferences),
        remortgageComparisons: mortgageMigration.comparisons,
        notificationPreferences: normalizeNotificationPreferences(portfolioState.notificationPreferences),
        settings: {
          ...defaultSettings,
          ...existingAccountDefaults,
          ...(portfolioState.settings || {}),
          companyName: portfolioState.settings?.companyName || (isEstablishedPortfolio ? 'Quark Holdings' : ''),
          onboardingComplete: isEstablishedPortfolio || Boolean(portfolioState.settings?.onboardingComplete),
          privateIncomeConfirmed: portfolioState.settings?.privateIncomeConfirmed === true || Number(portfolioState.settings?.grossAnnualIncome || 0) > 0,
          companyCosts: Array.isArray(portfolioState.settings?.companyCosts) ? portfolioState.settings.companyCosts.map((item) => ({ ...item, taxDeductible: item.taxDeductible === true })) : [],
          extractions: Array.isArray(portfolioState.settings?.extractions) ? portfolioState.settings.extractions.map((item) => ({ ...item, taxDeductible: item.taxDeductible === true })) : [],
        },
      }, data?.updated_at)
      } catch (loadFailure) {
        if (active) {
          console.error('Portfolio hydration failed', loadFailure)
          setLoadError(loadFailure?.message || 'An unexpected error prevented your portfolio from opening.')
        }
      }
    }
    loadPortfolio()
    return () => { active = false; queue.dispose(); if (saveQueue.current === queue) saveQueue.current = null }
  }, [user.id])

  const refreshEntitlement = async () => {
    try {
      const value = normalizeEntitlement(await billingRequest())
      setEntitlement(value)
      setBillingError('')
      return value
    } catch (error) {
      setBillingError(error.message)
      setEntitlement(normalizeEntitlement())
      return null
    }
  }

  useEffect(() => { refreshEntitlement() }, [user.id])

  useEffect(() => {
    const billingResult = new URLSearchParams(window.location.search).get('billing')
    if (billingResult === 'success') {
      setSection('Plan & billing')
      const timer = window.setTimeout(refreshEntitlement, 1200)
      return () => window.clearTimeout(timer)
    }
    return undefined
  }, [])

  useEffect(() => {
    const onFocus = () => { void saveQueue.current?.sync() }
    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible') onFocus()
    }
    const onOnline = () => {
      if (saveQueue.current?.hasPending()) void saveQueue.current.retry()
      else onFocus()
    }
    const onBeforeUnload = (event) => {
      if (!saveQueue.current?.hasPending()) return
      event.preventDefault()
      event.returnValue = ''
    }
    window.addEventListener('focus', onFocus)
    document.addEventListener('visibilitychange', onVisibilityChange)
    window.addEventListener('online', onOnline)
    window.addEventListener('beforeunload', onBeforeUnload)
    const interval = window.setInterval(() => {
      if (document.visibilityState === 'visible') onFocus()
    }, 15000)
    return () => {
      window.removeEventListener('focus', onFocus)
      document.removeEventListener('visibilitychange', onVisibilityChange)
      window.removeEventListener('online', onOnline)
      window.removeEventListener('beforeunload', onBeforeUnload)
      window.clearInterval(interval)
    }
  }, [user.id])

  const signOutSafely = async () => {
    const queue = saveQueue.current
    if (queue?.hasPending()) {
      const saved = await queue.flush()
      if (!saved && !window.confirm('There are unsaved portfolio changes. Sign out and discard them anyway?')) return
    }
    const { error } = await supabase.auth.signOut()
    if (!error) queue?.clearJournal()
  }

  useEffect(() => {
    if (!state?.settings.pushNotificationsEnabled || state.settings.notificationsEnabled === false) return undefined
    let active = true
    syncPushNotifications()
      .then((result) => { if (active) setPushStatus(result.status) })
      .catch(() => { if (active) setPushStatus('error') })
    return () => { active = false }
  }, [state?.settings.pushNotificationsEnabled, state?.settings.notificationsEnabled, user.id])

  // Only the parent owns the startup loader, including session verification and data hydration.
  // Let the parent uncover an error screen as well, rather than leaving the loader stuck.
  const isPortfolioReady = Boolean(state || loadError)
  useEffect(() => {
    if (isPortfolioReady) onReady(user.id)
  }, [isPortfolioReady, onReady, user.id])

  if (loadError) return <div className="app-status-screen"><CloudOff size={32} /><h1>We couldn’t load your portfolio</h1><p>{loadError}</p><button className="primary-button" onClick={() => window.location.reload()}>Try again</button></div>
  if (!state) return null

  const isCompanyAccount = state.settings.accountType !== 'private'
  const activeCompany = (state.companies || []).find((company) => company.id === state.settings.activeCompanyId) || (state.companies || [])[0] || createPortfolioCompany(LEGACY_COMPANY_ID, state.settings.companyName || 'Company 1')
  const effectiveSettings = isCompanyAccount ? companySettings(activeCompany, state.settings) : state.settings
  const propertiesWithLoans = applySimulatedVoids(withPropertyLoans(state.properties, state.loans || []), simulatedVoidPropertyIds)
  const portfolio = isCompanyAccount
    ? calculateMultiCompanyPortfolio(propertiesWithLoans, state.companies, state.settings)
    : calculatePortfolio(propertiesWithLoans, state.settings)
  const calculated = propertiesWithLoans.map((property) => {
    const owner = state.companies.find((company) => company.id === property.companyId)
    const propertySettings = isCompanyAccount ? companySettings(owner, state.settings) : state.settings
    const calculatedProperty = calculateProperty(property, propertySettings)
    return {
      ...calculatedProperty,
      operatingCashflow: propertyOperatingCashflow(calculatedProperty, propertySettings),
      ...propertyVoidHistory(property, state.tenants),
    }
  })
  const includedProperties = isCompanyAccount
    ? includedCompanyProperties(propertiesWithLoans, state.companies)
    : includedPortfolioProperties(propertiesWithLoans)
  const includedCalculated = isCompanyAccount
    ? includedCompanyProperties(calculated, state.companies)
    : includedPortfolioProperties(calculated)
  // A company disabled in the combined portfolio still has its own standalone books.
  // Its individual active BTLs remain visible in company-specific workspaces.
  const focusedProperties = isCompanyAccount
    ? propertiesWithLoans.filter((property) => property.companyId === activeCompany.id && property.active === true)
    : includedProperties
  const focusedCalculated = isCompanyAccount
    ? calculated.filter((property) => property.companyId === activeCompany.id && property.active === true)
    : includedCalculated
  const focusedPortfolio = isCompanyAccount
    ? calculatePortfolio(focusedProperties, effectiveSettings)
    : portfolio
  const focusedTenants = tenantsForIncludedProperties(state.tenants, focusedProperties)
  const summaryScope = reportPropertyScope(state.properties, isCompanyAccount ? state.companies : [], isCompanyAccount ? activeCompany.id : null)
  const summaryTenants = tenantsForIncludedProperties(state.tenants, summaryScope.properties)
  // Variations are isolated from legal and historical workspaces. One overlay per BTL.
  const modelProperties = variationModelProperties(state.properties, state.loans || [], variationSelections)
  const modelPropertiesWithLoans = applySimulatedVoids(modelProperties, simulatedVoidPropertyIds)
  const selectedModels = modelProperties.filter(p => p.modelVariationName)
  const invalidModels = modelProperties.filter(p => p.modelVariationError)
  const modelPortfolio = selectedModels.length ? (isCompanyAccount ? calculateMultiCompanyPortfolio(modelPropertiesWithLoans, state.companies, state.settings) : calculatePortfolio(modelPropertiesWithLoans, state.settings)) : portfolio
  const modelFocusedProperties = selectedModels.length ? (isCompanyAccount ? modelPropertiesWithLoans.filter(p => p.companyId === activeCompany.id && p.active === true) : includedPortfolioProperties(modelPropertiesWithLoans)) : focusedProperties
  const modelFocusedPortfolio = selectedModels.length ? calculatePortfolio(modelFocusedProperties, effectiveSettings) : focusedPortfolio
  const modelCalculated = selectedModels.length ? modelPropertiesWithLoans.map(property => {
    const settings = isCompanyAccount ? companySettings(state.companies.find(c => c.id === property.companyId), state.settings) : state.settings
    const result = calculateProperty(property, settings)
    return { ...result, operatingCashflow: propertyOperatingCashflow(result, settings), ...propertyVoidHistory(property, state.tenants) }
  }) : calculated
  const modelFocusedCalculated = modelCalculated.filter(p => modelFocusedProperties.some(source => source.id === p.id))
  const modelWorkspace = ['Overview', 'Costs & Cash Flows', 'Projections', 'Acquisition Simulator'].includes(section)
  const variationProperty = variationEditor && state.properties.find(p => p.id === variationEditor.propertyId)

  const upcomingNotifications = actionableNotifications({
    properties: includedCalculated,
    preferences: state.notificationPreferences,
    enabled: state.settings.notificationsEnabled !== false,
  })

  const editing = pendingProperty || state.properties.find((p) => p.id === editingId)
  const effectiveEntitlement = normalizeEntitlement(entitlement)
  const requestPropertySlot = () => {
    if (canAddProperty(effectiveEntitlement, state.properties.length)) return true
    setUpgradeOpen(true)
    return false
  }
  const openPropertyEditor = (id, field = '') => { setEditingField(field); setEditingId(id); setPendingProperty(null) }
  const closeEditor = () => { setEditingField(''); setEditingId(null); setPendingProperty(null) }
  const saveProperty = (draft, stagedLoans = null, removedLoanIds = []) => {
    if (!state.properties.some((property) => property.id === draft.id) && !requestPropertySlot()) return
    setState((current) => {
      const previousProperty = current.properties.find((property) => property.id === draft.id) || null
      if (!current.companies.some((company) => company.id === draft.companyId)) return current
      // A property drawer may have been opened before a variation was saved.
      // Preserve the latest separately managed nested variants rather than its stale snapshot.
      const synced = syncPropertyTenant(normalizePropertyRecord({ ...draft, modelVariations: previousProperty?.modelVariations || [] }), current.tenants)
      const intendedLoans = stagedLoans ?? loansForProperty(current.loans || [], draft.id)
      const next = savePropertyLoans(current, synced.property, intendedLoans, removedLoanIds)
      const effectiveProperty = next.properties.find((property) => property.id === draft.id) || synced.property
      const changedIds = new Set([...intendedLoans.map((loan) => loan.id), ...removedLoanIds])
      const timelineChanges = previousProperty
        ? [
          ...propertyChangeEvents(previousProperty, effectiveProperty),
          ...[...changedIds].flatMap((id) => portfolioLoanChangeEvents(
            (current.loans || []).find((loan) => loan.id === id) || null,
            (next.loans || []).find((loan) => loan.id === id) || null,
            current, next,
          )),
        ] : []
      return {
        ...next,
        tenants: synced.tenants,
        propertyTimelineEvents: [...(current.propertyTimelineEvents || []), ...timelineChanges],
      }
    })
    closeEditor()
  }

  const selectVariation = (id, variantId) => setVariationSelections(current => {
    const next = { ...current }; if (variantId) next[id] = variantId; else delete next[id]; return next
  })
  const openVariation = (id, variant = null) => setVariationEditor({ propertyId: id, variant })
  const editModelProperty = id => {
    const actual = state.properties.find(item => item.id === id)
    const variant = variationsFor(actual).find(v => v.id === variationSelections[id])
    if (variant) openVariation(id, variant)
    else openPropertyEditor(id)
  }
  const saveVariationDraft = (id, draft) => {
    setState(current => saveVariation(current, id, draft))
    selectVariation(id, draft.id)
    setVariationEditor(null)
  }
  const deleteVariation = (id, variant) => {
    if (!window.confirm('Delete variation ' + variant.name + '? The original property is unchanged.')) return
    setState(current => removeVariation(current, id, variant.id))
    if (variationSelections[id] === variant.id) selectVariation(id, '')
  }
  const createPropertyFromVariation = (id, variant) => {
    if (!requestPropertySlot()) return
    const name = window.prompt('Create a separate BTL from this variation? It will start excluded from calculations and have new loan records. Original and variation are retained. Enter a unique BTL name:', variant.name)
    if (name === null) return
    try { setState(current => promoteVariation(current, id, variant.id, name)) } catch (error) { window.alert(error.message) }
  }
  const cloneProperty = (id) => {
    if (!requestPropertySlot()) return
    const source = state.properties.find((p) => p.id === id)
    const clone = applyLoansToProperty({ ...source, modelVariations: [], id: crypto.randomUUID(), name: `BTL${state.properties.length + 1}`, address: `${source.address} (copy)`, active: true, tenantId: '', tenantName: '', tenantEmail: '', tenantPhone: '', tenantOccupation: '', tenantMoveIn: '', tenantMoveOut: '', depositHeld: '', mortgageNumber: '', factorsProvider: '', factorsAccountNumber: '', buildingsInsuranceProvider: '', buildingsInsurancePolicyNumber: '', buildingsInsuranceInsuredValue: '', depositScheme: DEFAULT_DEPOSIT_SCHEME, depositRegistrationNumber: '' }, [])
    setEditingField('')
    setPendingProperty(clone)
    setEditingId(null)
  }
  const addProperty = (companyId = activeCompany.id) => {
    if (!requestPropertySlot()) return
    const next = { ...createBlankProperty(`BTL${state.properties.length + 1}`), companyId }
    setEditingField('')
    setPendingProperty(next)
    setEditingId(null)
  }
  const removeProperty = (id) => {
    setState((current) => {
      const next = removePropertyFromLoanPortfolio(current, id)
      return { ...next, tenants: removeTenantsForProperty(current.tenants, id), propertyTimelineEvents: (current.propertyTimelineEvents || []).filter((event) => event.propertyId !== id), performanceEvents: (current.performanceEvents || []).filter((event) => event.propertyId !== id) }
    })
    closeEditor()
  }
  const toggleProperty = (id) => setState((current) => ({ ...current, properties: current.properties.map((p) => p.id === id ? { ...p, active: !p.active } : p) }))
  const toggleSimulatedVoid = (id) => setSimulatedVoidPropertyIds((current) => {
    const next = new Set(current)
    const key = String(id)
    if (next.has(key)) next.delete(key)
    else next.add(key)
    return next
  })
  const selectCompany = (id) => setState((current) => current.companies.some((company) => company.id === id)
    ? { ...current, settings: { ...current.settings, activeCompanyId: id } } : current)
  const addCompany = () => {
    const id = crypto.randomUUID()
    setState((current) => ({
      ...current,
      companies: [...current.companies, createPortfolioCompany(id, `Company ${current.companies.length + 1}`)],
      settings: { ...current.settings, activeCompanyId: id },
    }))
  }
  const updateCompany = (id, key, value) => setState((current) => ({
    ...current,
    companies: current.companies.map((company) => company.id === id
      ? { ...company, [key === 'companyName' ? 'name' : key]: value }
      : company),
  }))
  const updateCompanyFinancial = (id, key, value) => setState((current) => ({
    ...current,
    companies: current.companies.map((company) => company.id === id
      ? { ...company, settings: { ...company.settings, [key]: value } }
      : company),
  }))
  const removeCompany = (id) => {
    if (!window.confirm('Remove this empty company from your account?')) return
    setState((current) => {
      try {
        const next = removeEmptyCompany(current, id)
        return { ...next, settings: {
          ...next.settings,
          activeCompanyId: next.settings.activeCompanyId === id ? next.companies[0].id : next.settings.activeCompanyId,
        } }
      } catch (error) {
        window.alert(error.message)
        return current
      }
    })
  }
  const toggleCompany = (id) => setState((current) => ({
    ...current,
    companies: current.companies.map((company) => company.id === id ? { ...company, enabled: !company.enabled } : company),
  }))
  const updatePropertyField = (id, key, value) => setState((current) => ({
    ...current,
    properties: current.properties.map((property) => {
      if (property.id !== id) return property
      return { ...property, [key]: value }
    }),
  }))
  const commitPropertyTimelineField = (id, key, beforeValue, afterValue) => setState((current) => {
    const property = current.properties.find((candidate) => candidate.id === id)
    if (!property) return current
    const timelineChanges = propertyChangeEvents({ ...property, [key]: beforeValue }, { ...property, [key]: afterValue })
    return timelineChanges.length ? { ...current, propertyTimelineEvents: [...(current.propertyTimelineEvents || []), ...timelineChanges] } : current
  })
  const updateSetting = (key, value) => {
    if (state.settings.accountType !== 'private' && COMPANY_FINANCIAL_KEYS.includes(key)) {
      updateCompanyFinancial(activeCompany.id, key, value)
      return
    }
    setState((current) => ({
      ...current,
      settings: {
        ...current.settings,
        [key]: value,
        ...(key === 'grossAnnualIncome' ? { privateIncomeConfirmed: true } : {}),
      },
    }))
  }
  const requestAccountType = (nextAccountType) => {
    if (nextAccountType === state.settings.accountType) return
    if (nextAccountType === 'private' && !privateIncomeIsKnown(state.settings)) {
      setPrivateIncomePromptOpen(true)
      return
    }
    setState((current) => ({
      ...current,
      settings: {
        ...current.settings,
        accountType: nextAccountType,
        ...(nextAccountType === 'private' && Number(current.settings.grossAnnualIncome || 0) > 0 ? { privateIncomeConfirmed: true } : {}),
      },
    }))
  }
  const confirmPrivateAccountMode = (grossAnnualIncome) => {
    setState((current) => ({ ...current, settings: confirmPrivateIncome(current.settings, grossAnnualIncome) }))
    setPrivateIncomePromptOpen(false)
  }
  const updateConnectedCashHeld = (value) => {
    // Bank balances do not carry a legal-entity key yet; never overwrite
    // one company’s cash from a pooled multi-company bank balance.
    if (isCompanyAccount && state.companies.length > 1) return
    updateSetting('cashHeld', value)
  }
  const completeAccountSetup = (profile) => setState((current) => ({
    ...current,
    settings: { ...current.settings, ...profile },
    companies: current.companies.map((company, index) => index === 0 && profile.accountType === 'company'
      ? { ...company, name: profile.companyName?.trim() || company.name } : company),
  }))
  const updatePercentSetting = (key, value) => updateSetting(key, Number(value) / 100)
  const updateLineItem = (collection, id, key, value) => {
    const items = effectiveSettings[collection] || []
    updateSetting(collection, items.map((item) => item.id === id ? { ...item, [key]: value } : item))
  }
  const addLineItem = (collection, name) => updateSetting(collection, [
    ...(effectiveSettings[collection] || []),
    { id: crypto.randomUUID(), name, amount: 0, enabled: true, taxDeductible: false, ...(collection === 'companyCosts' ? { monthsRemaining: 0 } : {}) },
  ])
  const removeLineItem = (collection, id) => updateSetting(collection, (effectiveSettings[collection] || []).filter((item) => item.id !== id))
  const updateExpenses = (expenses) => setState((current) => ({ ...current, expenses }))
  const updateCredentials = (credentials) => setState((current) => ({ ...current, credentials }))
  const saveContractor = (contractor) => setState((current) => {
    const normalized = normalizeContractor(contractor, current.properties || [], current.contractorTags || [])
    const contractors = Array.isArray(current.contractors) ? current.contractors : []
    return {
      ...current,
      contractors: contractors.some((candidate) => candidate.id === normalized.id)
        ? contractors.map((candidate) => candidate.id === normalized.id ? normalized : candidate)
        : [...contractors, normalized],
    }
  })
  const removeContractor = (id) => setState((current) => ({
    ...current,
    contractors: (current.contractors || []).filter((contractor) => contractor.id !== id),
    expenses: (current.expenses || []).map((item) => item.document?.contractorId === id
      ? { ...item, document: { ...item.document, contractorId: '' } }
      : item),
  }))
  const updateContractorTags = (contractorTags) => setState((current) => ({ ...current, contractorTags: normalizeContractorTags(contractorTags) }))
  const updateAcquisitionScenarios = (acquisitionScenarios) => setState((current) => ({ ...current, acquisitionScenarios }))
  const updateNextBtlPreferences = (nextBtlPreferences) => setState((current) => ({ ...current, nextBtlPreferences: normalizeNextBtlPreferences(nextBtlPreferences) }))
  const updateCostsCashflowPreferences = (costsCashflowPreferences) => setState((current) => ({ ...current, costsCashflowPreferences: normalizeMoneyEntryPreferences(costsCashflowPreferences) }))
  const updatePerformanceEvents = (performanceEvents) => setState((current) => ({ ...current, performanceEvents: normalizePerformanceEvents(performanceEvents, current.properties || []) }))
  const savePropertyTimelineEvent = (event) => setState((current) => {
    const normalized = normalizeTimelineEvent(event)
    if (!normalized || !current.properties.some((property) => property.id === normalized.propertyId)) return current
    const existing = current.propertyTimelineEvents || []
    const propertyTimelineEvents = existing.some((candidate) => candidate.id === normalized.id)
      ? existing.map((candidate) => candidate.id === normalized.id ? normalized : candidate)
      : [...existing, normalized]
    const contractors = normalized.contractorId ? (current.contractors || []).map((contractor) => contractor.id === normalized.contractorId
      ? normalizeContractor({ ...contractor, propertyIds: [...new Set([...(contractor.propertyIds || []), normalized.propertyId])] }, current.properties || [], current.contractorTags || [])
      : contractor) : current.contractors
    return { ...current, propertyTimelineEvents, contractors }
  })
  const removePropertyTimelineEvent = (id) => setState((current) => ({ ...current, propertyTimelineEvents: (current.propertyTimelineEvents || []).filter((event) => event.id !== id) }))
  const updateRemortgageComparisons = (remortgageComparisons) => setState((current) => ({ ...current, remortgageComparisons }))
  const dismissReminder = (event) => setState((current) => ({ ...current, notificationPreferences: dismissNotification(current.notificationPreferences, event) }))
  const snoozeReminder = (event) => setState((current) => ({ ...current, notificationPreferences: snoozeNotification(current.notificationPreferences, event) }))
  const changePushNotifications = async (enabled) => {
    setPushStatus('working')
    try {
      const result = enabled ? await enablePushNotifications() : await disablePushNotifications()
      setPushStatus(result.status)
      if (enabled && result.status !== 'subscribed') return
      updateSetting('pushNotificationsEnabled', enabled)
    } catch {
      setPushStatus('error')
    }
  }
  const saveLoan = (loan) => setState((current) => {
    const previousLoan = (current.loans || []).find((candidate) => candidate.id === loan.id) || null
    const next = applyLoanToPortfolio(current, loan)
    const nextLoan = (next.loans || []).find((candidate) => candidate.id === loan.id) || null
    const timelineChanges = portfolioLoanChangeEvents(previousLoan, nextLoan, current, next)
    return { ...next, propertyTimelineEvents: [...(current.propertyTimelineEvents || []), ...timelineChanges] }
  })
  const removeLoan = (id) => setState((current) => {
    const previousLoan = (current.loans || []).find((loan) => loan.id === id)
    if (!previousLoan) return current
    const next = removeLoanFromPortfolio(current, id)
    const timelineChanges = portfolioLoanChangeEvents(previousLoan, null, current, next)
    return { ...next, propertyTimelineEvents: [...(current.propertyTimelineEvents || []), ...timelineChanges] }
  })
  const reorderLoansForDisplay = (orderedLoans) => setState((current) => {
    const currentLoans = current.loans || []
    if (!Array.isArray(orderedLoans) || orderedLoans.length !== currentLoans.length) return current
    const currentIds = new Set(currentLoans.map((loan) => String(loan.id)))
    const nextIds = orderedLoans.map((loan) => String(loan.id))
    if (new Set(nextIds).size !== currentIds.size || nextIds.some((id) => !currentIds.has(id))) return current
    return { ...current, loans: orderedLoans }
  })

  const saveTenant = (submittedTenant) => {
    const tenant = stripPropertyDepositFields(submittedTenant)
    setState((current) => tenantBelongsToProperty(tenant, current.properties) ? ({
      ...current,
      tenants: current.tenants.some((item) => item.id === tenant.id) ? current.tenants.map((item) => item.id === tenant.id ? tenant : item) : [...current.tenants, tenant],
      properties: current.properties.map((property) => applyTenantToProperty(tenant, property)),
    }) : current)
  }
  const removeTenant = (id) => setState((current) => {
    const tenant = current.tenants.find((item) => item.id === id)
    return {
      ...current,
      tenants: current.tenants.filter((item) => item.id !== id),
      properties: current.properties.map((property) => tenant?.importedFromProperty && property.id === tenant.propertyId ? { ...property, tenantId: '', tenantName: '', tenantEmail: '', tenantPhone: '', tenantOccupation: '', tenantMoveIn: '', tenantMoveOut: '', depositHeld: '' } : property),
    }
  })
  const reset = () => { if (window.confirm('Reset the model inputs to their defaults? Your properties and cash-flow lines will be kept.')) setState((current) => ({ ...current, settings: { ...current.settings, ...assumptions, fullyManaged: false } })) }

  const choosePrankNice = () => setPrankDialog('nice')
  const choosePrankAsshole = () => {
    setPrankMode(true)
    setSection('Overview')
    setSearch('')
    setMobileNavOpen(false)
    window.scrollTo({ top: 0, behavior: window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })
    setPrankDialog('self-aware')
  }
  const dismissPrankDialog = () => setPrankDialog(null)

  const displayName = user.user_metadata?.full_name || user.user_metadata?.name || user.email?.split('@')[0] || 'Portfolio owner'
  const initials = displayName.split(/\s+/).map((part) => part[0]).join('').slice(0, 2).toUpperCase()
  const avatarUrl = userAvatarUrl(user)
  const visibleCompanyName = prankMode ? PRANK_COMPANY_NAME : (isCompanyAccount ? activeCompany.name : state.settings.companyName)
  const visibleAccountName = prankMode ? PRANK_COMPANY_NAME : displayName
  const portfolioName = prankMode
    ? PRANK_COMPANY_NAME
    : state.settings.accountType === 'private' ? `${displayName}'s portfolio` : activeCompany.name || 'Property portfolio'

  const filtered = calculated.filter((p) => `${p.name} ${p.address} ${p.postcode}`.toLowerCase().includes(search.toLowerCase()))
  const mobileProperty = calculated.find((property) => property.id === mobilePropertyId) || filtered[0] || calculated[0] || null
  const singleProperty = state.properties.find((property) => property.id === mobileProperty?.id) || null
  const discardSingleChanges = () => propertyWorkspaceView !== 'single' || !singlePropertyDirty || window.confirm('Discard unsaved property changes?')
  const changePropertyWorkspaceView = (nextView) => {
    if (!discardSingleChanges()) return
    setSinglePropertyDirty(false)
    setPropertyWorkspaceView(nextView)
    if (nextView === 'timeline') setSearch('')
  }
  const selectSingleProperty = (id) => {
    if (id === mobileProperty?.id || !discardSingleChanges()) return
    setSinglePropertyDirty(false)
    setMobilePropertyId(id)
    setSearch('')
  }
  const navigateExperience = (nextSection) => {
    if (!discardSingleChanges()) return
    setSinglePropertyDirty(false)
    setLunaPropertySelection(null)
    setSection(nextSection)
    setMobileNavOpen(false)
    window.scrollTo?.({ top: 0, behavior: 'auto' })
  }
  const openPropertyHub = (id) => {
    if (!discardSingleChanges()) return
    setSinglePropertyDirty(false)
    setLunaPropertySelection(null)
    setMobilePropertyId(id)
    setSearch('')
    setPropertyWorkspaceView('hub')
    setSection('Properties')
    setMobileNavOpen(false)
    window.scrollTo?.({ top: 0, behavior: 'auto' })
  }
  const openPropertyDestination = (destination, id) => {
    if (!discardSingleChanges()) return
    const property = calculated.find(p => p.id === id)
    if (!property) return
    if (destination === 'Timeline') {
      setMobilePropertyId(id)
      setPropertyWorkspaceView('timeline')
      setSearch('')
      setSection('Properties')
      return
    }
    if (isCompanyAccount && ['Performance', 'Costs & Cash Flows'].includes(destination)) selectCompany(property.companyId)
    const workspace = Object.keys(LUNA_WORKSPACES).find(key => LUNA_WORKSPACES[key] === destination)
    setLunaPropertySelection(workspace ? { workspace, propertyId: String(id), id: crypto.randomUUID() } : null)
    setSection(destination)
    window.scrollTo?.({top: 0, behavior: 'auto'})
  }
  const openAttentionItem = (item) => {
    if (item.type === 'buffer') { setSection('Overview'); setScenarioPreviewOpen(true); return }
    if (item.type === 'tenancy') { openPropertyDestination('Tenants', item.propertyId); return }
    if (item.type === 'remortgage') { openPropertyDestination('Remortgage Simulator', item.propertyId); return }
    openPropertyEditor(item.propertyId, { gas:'gasExpiry', eicr:'eicrExpiry', pat:'patExpiry', epc:'epcExpiry' }[item.type] || '')
  }
  const toggleExperience = () => {
    if (!discardSingleChanges()) return
    const next = !experienceEnabled
    window.localStorage.setItem('btl-consolidated-ui:' + user.id, next ? 'on' : 'off')
    setExperienceEnabled(next)
    setScenarioPreviewOpen(false)
    setLunaPropertySelection(null)
    setSinglePropertyDirty(false)
    if (!next && propertyWorkspaceView === 'hub') setPropertyWorkspaceView('compare')
  }
  const visibleWorkspaceNavigation = workspaceNavigation.filter(([label]) => {
    if (state.settings.accountType === 'private' && ['Companies', 'Companies House', 'Company Financial Summary'].includes(label)) return false
    return true
  })
  const basePageMeta = sectionMeta[section] || {
    eyebrow: 'PORTFOLIO',
    title: section,
    description: 'Review and manage your portfolio.',
  }
  const pageMeta = prankMode
    ? { ...basePageMeta, title: prankWorkspaceLabel(section, true) }
    : basePageMeta
  const openTimelineSource = (event) => {
    if (['document', 'expense'].includes(event.sourceType)) setSection('Documents & Expenses')
    else if (['loan', 'loan-change'].includes(event.sourceType)) setSection('Loans')
    else if (event.sourceType === 'tenant') setSection('Tenants')
    else if (['property', 'property-change'].includes(event.sourceType)) openPropertyEditor(event.propertyId, event.sourceField || '')
  }
  const navigateMobile = (nextSection) => {
    setSection(nextSection)
    setMobileNavOpen(false)
    window.scrollTo({ top: 0, behavior: window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })
  }
  const handleLunaUiActions = (actions) => {
    // Reject the entire navigation batch before it can discard an unsaved edit.
    const changesView = actions.some(action => ['navigate', 'open_entity'].includes(action.type) || (action.type === 'set_view_preferences' && Object.hasOwn(action.fields || {}, 'propertyWorkspaceView')))
    if (changesView && !discardSingleChanges()) return { accepted: [], rejected: [{ error: 'Navigation cancelled: unsaved property changes retained.' }] }
    if (changesView) setSinglePropertyDirty(false)
    if (!experienceEnabled && actions.some(action => action.type === 'set_view_preferences' && (action.fields?.propertyWorkspaceView === 'hub' || action.fields?.scenarioPreviewOpen === true))) return { accepted: [], rejected: [{ error: 'Switch to the new layout to use the property hub or scenario preview.' }] }
    return dispatchClientUiActions(actions, {
    properties: state.properties,
    accountType: state.settings.accountType,
  }, {
    setSimulatedVoid: (propertyIds, enabled) => setSimulatedVoidPropertyIds((current) => {
      const next = new Set(current)
      for (const id of propertyIds) enabled ? next.add(id) : next.delete(id)
      return next
    }),
    clearSimulatedVoids: () => setSimulatedVoidPropertyIds(new Set()),
    setViewPreferences: (fields) => {
      if (Object.hasOwn(fields, 'theme')) setTheme(fields.theme)
      if (Object.hasOwn(fields, 'accent')) setAccentHue(fields.accent)
      if (Object.hasOwn(fields, 'advancedPropertyView')) setAdvancedPropertyView(fields.advancedPropertyView)
      if (Object.hasOwn(fields, 'propertySearch')) setSearch(fields.propertySearch)
      if (Object.hasOwn(fields, 'notificationsOpen')) setNotificationsOpen(fields.notificationsOpen)
      if (Object.hasOwn(fields, 'propertyWorkspaceView')) {
        setSection('Properties')
        setPropertyWorkspaceView(fields.propertyWorkspaceView)
        if (fields.propertyWorkspaceView === 'timeline') setSearch('')
      }
      if (Object.hasOwn(fields, 'scenarioPreviewOpen')) {
        setScenarioPreviewOpen(fields.scenarioPreviewOpen)
        if (fields.scenarioPreviewOpen) setSection('Overview')
      }
    },
    navigateWorkspace: (workspace) => {
      setLunaPropertySelection(null)
      setLunaAcquisitionRequest(null)
      if (workspace === 'settings') setSettingsOpen(true)
      else {
        setSettingsOpen(false)
        setSection(LUNA_WORKSPACES[workspace])
      }
      setMobileNavOpen(false)
      window.scrollTo?.({ top: 0, behavior: 'smooth' })
    },
    openEntity: ({ workspace, entityId }) => {
      const property = state.properties.find((candidate) => String(candidate.id) === entityId)
      if (!property) return
      const request = { workspace, propertyId: entityId, id: crypto.randomUUID() }
      setLunaPropertySelection(request)
      if (workspace === 'properties') {
        setSearch(property.name || property.address || property.postcode || '')
        setMobilePropertyId(property.id)
        setPropertyWorkspaceView(experienceEnabled ? 'hub' : 'compare')
      }
      if (workspace === 'performance' && isCompanyAccount) selectCompany(property.companyId)
    },
    runSimulation: (simulator, fields) => {
      if (simulator !== 'acquisition' || !fields) return
      setLunaAcquisitionRequest({ id: crypto.randomUUID(), fields })
    },
  })
  }

  const lunaSelectionFor = (workspace) => lunaPropertySelection?.workspace === workspace
    ? lunaPropertySelection
    : null
  const tenantDirectory = tenantDirectoryScope(state.properties, state.tenants, lunaSelectionFor('tenants')?.propertyId)
  const complianceProperties = lunaSelectionFor('compliance')
    ? includedCalculated.filter((property) => String(property.id) === lunaPropertySelection.propertyId)
    : includedCalculated

  return (
    <div className="app-shell" data-polish={polished ? 'on' : undefined} onFocusCapture={(event) => { if (shouldSelectZeroInput(event.target)) event.target.select() }}>
      <button className={`mobile-nav-backdrop ${mobileNavOpen ? 'open' : ''}`} onClick={() => setMobileNavOpen(false)} aria-label="Close navigation" tabIndex={mobileNavOpen ? 0 : -1} />
      <aside className={`sidebar ${mobileNavOpen ? 'mobile-open' : ''}`} aria-label="Portfolio navigation">
        <div className="brand">
          <div className="brand-identity">
            <BrandLogo surface="dark" className="sidebar-brand-wordmark" />
            {visibleCompanyName && <small className="brand-company-name">{visibleCompanyName}</small>}
          </div>
          <button className="mobile-nav-close" onClick={() => setMobileNavOpen(false)} aria-label="Close navigation"><X size={20} /></button>
        </div>
        <div className="sidebar-body">
          <nav>
            {experienceEnabled ? <GroupedNavigation navigation={visibleWorkspaceNavigation} section={section} onNavigate={navigateExperience} labelFor={label => prankWorkspaceLabel(label, prankMode)} /> : navigationGroups.map((group) => {
              const items = visibleWorkspaceNavigation.filter(([, , , itemGroup]) => itemGroup === group)
              if (!items.length) return null
              return <React.Fragment key={group}>
                <small>{group}</small>
                {items.map(([label, , Icon]) => <button
                  key={label}
                  className={section === label ? 'active' : ''}
                  aria-current={section === label ? 'page' : undefined}
                  onClick={() => { if (label === 'Tenants') setLunaPropertySelection(null); setSection(label); setMobileNavOpen(false) }}
                ><Icon size={18} />{prankWorkspaceLabel(label, prankMode)}</button>)}
              </React.Fragment>
            })}
            {isCompanyAccount && <>
              <small>YOUR COMPANIES</small>
              {state.companies.map((company) => <div key={company.id} className={`property-nav-row ${company.enabled ? 'included' : 'excluded'}`}>
                <button className="property-nav" onClick={() => { selectCompany(company.id); setSection('Companies'); setMobileNavOpen(false) }}><Building2 size={15} /><span>{company.name}<small>{company.companyNumber || 'Not linked'}</small></span></button>
                <label className="property-nav-visibility" title={company.enabled ? `Exclude ${company.name} from combined calculations` : `Include ${company.name} in combined calculations`}>
                  <BrainDrainNumericInput type="checkbox" aria-label={company.enabled ? `Exclude company ${company.name}` : `Include company ${company.name}`} checked={company.enabled} onChange={() => toggleCompany(company.id)} />
                  <i />
                </label>
              </div>)}
            </>}
            <small>YOUR BTLS</small>
            {calculated.map((p) => <React.Fragment key={p.id}><div className={`property-nav-row ${p.active ? 'included' : 'excluded'}`}>
              <button className="property-nav" onClick={() => { if (experienceEnabled) { openPropertyHub(p.id); return } setSection('Properties'); setSearch(p.name); setMobilePropertyId(p.id); setMobileNavOpen(false) }}><span>{p.name}<small>{p.postcode}</small></span></button>
              <VariationMenu property={p} selected={variationSelections[p.id]} onSelect={variantId => selectVariation(p.id, variantId)} onAdd={() => openVariation(p.id)} onEdit={v => openVariation(p.id, v)} onRemove={v => deleteVariation(p.id, v)} onPromote={v => createPropertyFromVariation(p.id, v)} />
              <button
                type="button"
                className={`property-nav-void ${p.simulatedVoid ? 'is-void' : 'is-rented'}`}
                aria-label={`${p.simulatedVoid ? 'Restore rental income for' : 'Simulate void for'} ${p.name}`}
                aria-pressed={Boolean(p.simulatedVoid)}
                title={p.simulatedVoid ? `Restore ${p.name} rental income and repair reserves` : `Simulate ${p.name} as void: suspend rent and repair reserves, retain fixed costs`}
                disabled={!p.active}
                onClick={() => toggleSimulatedVoid(p.id)}
              ><PoundSterling size={18} strokeWidth={2.2} aria-hidden="true" /></button>
              <label
                className="property-nav-visibility"
                title={p.active ? `Exclude ${p.name} from portfolio calculations and other workspaces` : `Include ${p.name} in portfolio calculations and other workspaces`}
              >
                <BrainDrainNumericInput
                  aria-label={p.active ? `Exclude ${p.name}` : `Include ${p.name}`}
                  type="checkbox"
                  checked={Boolean(p.active)}
                  onChange={() => toggleProperty(p.id)}
                />
                <i />
              </label>
            </div></React.Fragment>)}
          </nav>
          <details className="sidebar-model-inputs sidebar-disclosure sidebar-model-inputs-desktop">
            <summary>
              <Sparkles size={15} />
              <div><b>Model inputs</b><small>Portfolio assumptions</small></div>
              <ChevronDown className="sidebar-disclosure-chevron" size={16} />
            </summary>
            <div className="sidebar-disclosure-body">
              <ModelInputFields settings={effectiveSettings} onSettingChange={updateSetting} onPercentChange={updatePercentSetting} compact />
              <ModelControls settings={state.settings} onChange={updateSetting} compact />
              <PrivateLandlordInputs settings={state.settings} onSettingChange={updateSetting} compact />
            </div>
          </details>
          <button
            type="button"
            className="model-inputs-popup-trigger"
            aria-haspopup="dialog"
            onClick={() => {
              setMobileNavOpen(false)
              setModelInputsPopupOpen(true)
            }}
          >
            <Sparkles size={15} />
            <span><b>Model inputs</b><small>Portfolio assumptions</small></span>
            <Pencil size={15} />
          </button>
          <AccountProfileEditor settings={effectiveSettings} onChange={(key, value) => key === 'companyName' && isCompanyAccount ? updateCompany(activeCompany.id, key, value) : updateSetting(key, value)} />
          <button className={`sidebar-plan ${effectiveEntitlement.isPro ? 'pro' : ''}`} onClick={() => { setSection('Plan & billing'); setMobileNavOpen(false) }}><Sparkles size={17} /><span><b>{effectiveEntitlement.isPro ? 'Pro access' : 'Free · 1 BTL'}</b><small>{effectiveEntitlement.isOwner ? 'Owner account' : effectiveEntitlement.isPro ? 'Unlimited properties' : 'View upgrade options'}</small></span></button>
          {SUPPORT.enabled && showFreeSupport(effectiveEntitlement) && <a className="sidebar-support" href={SUPPORT.url} target="_blank" rel="noreferrer"><Coffee size={17} /><span><b>Buy me a coffee</b><small>Support BTL Portfolio</small></span><ExternalLink size={13} /></a>}
        </div>
        <div className="sidebar-foot">
          <div className="avatar">{avatarUrl ? <img src={avatarUrl} alt="" referrerPolicy="no-referrer" /> : initials}</div>
          <span><b>{visibleAccountName}</b><small>{user.email}</small></span>
          <button
            type="button"
            className="sidebar-settings"
            onClick={() => setSettingsOpen(true)}
            aria-label="Open settings"
            title="Settings"
          ><Settings size={16} /></button>
          <button className="sidebar-signout" onClick={signOutSafely} aria-label="Sign out" title="Sign out"><LogOut size={16} /></button>
        </div>
      </aside>

      {modelInputsPopupOpen && <ModelInputsPopup
        settings={effectiveSettings}
        onSettingChange={updateSetting}
        onPercentChange={updatePercentSetting}
        onClose={() => setModelInputsPopupOpen(false)}
      />}

      {privateIncomePromptOpen && <PrivateIncomePrompt currentIncome={state.settings.grossAnnualIncome} onConfirm={confirmPrivateAccountMode} onCancel={() => setPrivateIncomePromptOpen(false)} />}

      {prankEligible && prankDialog && <div className="prank-dialog-layer">
        <section
          className="prank-dialog"
          role="dialog"
          aria-modal="true"
          aria-labelledby="prank-dialog-title"
        >
          {prankDialog === 'choice' ? <>
            <div className="prank-dialog-icon" aria-hidden="true">♡</div>
            <h2 id="prank-dialog-title">Welcome back.</h2>
            <p><em>I have made some improvements since the last time you hurt my feelings.</em></p>
            <div className="prank-dialog-actions choice">
              <button type="button" className="prank-action primary" onClick={choosePrankNice}>I will be nice</button>
              <button type="button" className="prank-action secondary" onClick={choosePrankAsshole}>I am an asshole</button>
            </div>
          </> : prankDialog === 'nice' ? <>
            <div className="prank-dialog-icon success" aria-hidden="true">✓</div>
            <h2 id="prank-dialog-title">Thanks- That was unexpected.</h2>
            <button type="button" className="prank-action primary full" onClick={dismissPrankDialog}>Dismiss</button>
          </> : <>
            <div className="prank-dialog-icon success" aria-hidden="true">✓</div>
            <h2 id="prank-dialog-title">Congratulations!</h2>
            <p>Self-awareness is a good first step.</p>
            <button type="button" className="prank-action primary full" onClick={dismissPrankDialog}>Dismiss</button>
          </>}
        </section>
      </div>}

      {settingsOpen && <div className="settings-layer" onMouseDown={() => setSettingsOpen(false)}>
        <section
          className="settings-modal"
          role="dialog"
          aria-modal="true"
          aria-labelledby="settings-title"
          onMouseDown={(event) => event.stopPropagation()}
        >
          <header>
            <div>
              <span className="kicker">PREFERENCES</span>
              <h2 id="settings-title">Settings</h2>
              <p>Control appearance and quiet reminders for your portfolio.</p>
            </div>
            <button type="button" className="settings-close" onClick={() => setSettingsOpen(false)} aria-label="Close settings"><X size={19} /></button>
          </header>

          <div className="settings-section">
            <div className="settings-section-copy">
              <h3>Theme colour</h3>
              <p>Forest is the default. Each palette is tuned separately for light and dark mode.</p>
            </div>
            <div className="accent-choice-grid" role="radiogroup" aria-label="Theme colour">
              {accentOptions.map((option) => {
                const selected = accentHue === option.id
                return <button
                  key={option.id}
                  type="button"
                  className={`accent-choice ${selected ? 'selected' : ''}`}
                  role="radio"
                  aria-checked={selected}
                  onClick={() => setAccentHue(option.id)}
                  style={{ '--accent-swatch': option.swatch }}
                >
                  <span className="accent-swatch" aria-hidden="true">{selected && <Check size={16} strokeWidth={2.6} />}</span>
                  <span><b>{option.label}</b><small>{option.description}</small></span>
                </button>
              })}
            </div>
          </div>

          {polished && <div className="settings-section">
            <div className="settings-section-copy"><h3>Workspace layout</h3><p>Choose your navigation and property workspace. Your portfolio records are unchanged.</p></div>
            <div className="settings-toggle-row"><span><b>Consolidated layout</b><small>{experienceEnabled ? 'Grouped navigation and property workspace' : 'Classic navigation and workspaces'}</small></span><SettingsSwitch label="Consolidated layout" checked={experienceEnabled} onChange={toggleExperience} /></div>
          </div>}
          <div className="settings-section">
            <div className="settings-section-copy">
              <h3>Notifications</h3>
              <p>Quiet reminders for remortgage windows and upcoming property compliance dates.</p>
            </div>
            <div className="settings-notification-controls">
              <div className="settings-toggle-row">
                <span><b>Notifications</b><small>Show upcoming reminders in the app</small></span>
                <SettingsSwitch
                  label="Notifications"
                  checked={state.settings.notificationsEnabled !== false}
                  onChange={(enabled) => updateSetting('notificationsEnabled', enabled)}
                />
              </div>
              <div className="settings-toggle-row">
                <span><b>Push notifications</b><small>Also notify this browser/device when a reminder becomes actionable</small></span>
                <SettingsSwitch
                  label="Push notifications"
                  checked={state.settings.pushNotificationsEnabled === true}
                  disabled={state.settings.notificationsEnabled === false || pushStatus === 'working'}
                  onChange={changePushNotifications}
                />
              </div>
              {pushStatus === 'unsupported' && <p className="settings-push-status">Push notifications are not supported on this browser/device.</p>}
              {pushStatus === 'denied' && <p className="settings-push-status">Browser notification permission is blocked. Allow it in browser settings before enabling push.</p>}
              {pushStatus === 'not-configured' && <p className="settings-push-status">Push delivery is not configured on this deployment yet.</p>}
              {pushStatus === 'error' && <p className="settings-push-status">Push could not be updated. Your in-app reminders are unaffected.</p>}
            </div>
          </div>
        </section>
      </div>}

      <main>
        <header className="topbar">
          <div className="topbar-context"><button className="mobile-menu" onClick={() => setMobileNavOpen(true)} aria-label="Open navigation" aria-expanded={mobileNavOpen}><Menu /></button><span className="topbar-portfolio-name">{portfolioName}</span><b className="topbar-context-separator">/</b><strong>{prankWorkspaceLabel(section, prankMode)}</strong></div>
          <div className="topbar-actions"><AccountModeSwitch accountType={state.settings.accountType} onChange={requestAccountType} /><NotificationBell count={upcomingNotifications.length} enabled={state.settings.notificationsEnabled !== false} open={notificationsOpen} onClick={() => setNotificationsOpen((current) => !current)} /><button className="theme-toggle" onClick={() => setTheme((current) => current === 'dark' ? 'light' : 'dark')} aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} mode`} title={`Switch to ${theme === 'dark' ? 'light' : 'dark'} mode`}>{theme === 'dark' ? <Sun size={17} /> : <Moon size={17} />}</button><button className="secondary-button small topbar-reset" onClick={reset} title="Reset portfolio model assumptions"><RotateCcw size={15} /> Reset model</button></div>
        </header>

        <NotificationCenter
          open={notificationsOpen}
          enabled={state.settings.notificationsEnabled !== false}
          items={upcomingNotifications}
          onClose={() => setNotificationsOpen(false)}
          onSnooze={snoozeReminder}
          onDismiss={dismissReminder}
          onOpenSettings={() => { setNotificationsOpen(false); setSettingsOpen(true) }}
        />

        <div className="content">
          <div className="portfolio-save-status" role="status" aria-live="polite">
            {saveStatus === 'saved' ? 'All changes saved' : saveStatus === 'saving' ? 'Saving changes…' : 'Unsaved changes'}
          </div>
          {saveStatus === 'error' && <div className="portfolio-write-conflict" role="alert">
            Changes have not reached the server. Keep this tab open; retry when connected.
            <button type="button" className="secondary-button small" onClick={() => void saveQueue.current?.retry()}>Retry save</button>
          </div>}
          {saveStatus === 'conflict' && <div className="portfolio-write-conflict" role="alert">
            Another device changed the same data. Your edits are still here. Independent edits are merged automatically; choose which version to use for overlapping changes.
            <button type="button" className="secondary-button small" onClick={() => { if (window.confirm('Keep your version of conflicting fields or collections? This replaces the server version of those conflicts only.')) void saveQueue.current?.retry('local') }}>Keep my conflicting changes</button>
            <button type="button" className="secondary-button small" onClick={() => { if (window.confirm('Use the server version of conflicting fields or collections? Your conflicting edits will be discarded.')) void saveQueue.current?.retry('server') }}>Use server for conflicts</button>
          </div>}
          {saveStatus === 'recovery' && <div className="portfolio-write-conflict" role="alert">
            A recovery draft could not be applied because its records are no longer available. Saving is paused to protect the draft.
            <button type="button" className="secondary-button small" onClick={() => {
              const draft = window.sessionStorage.getItem(recoveryKey)
              if (!draft) return
              const url = URL.createObjectURL(new Blob([draft], { type: 'application/json' }))
              const link = document.createElement('a')
              link.href = url; link.download = 'portfolio-recovery-draft.json'; link.click()
              window.setTimeout(() => URL.revokeObjectURL(url), 1000)
            }}>Download recovery draft</button>
            <button type="button" className="secondary-button small" onClick={() => { if (window.confirm('Discard the unrecoverable session draft?')) saveQueue.current?.discardUnrecoverableDraft() }}>Discard draft and resume saving</button>
          </div>}
          <section className="hero-row">
            <div className="hero-copy">
              <h1>{pageMeta.title}</h1>
              {pageMeta.description && <p>{pageMeta.description}</p>}
            </div>
          </section>

          {!polished && isCompanyAccount && state.companies.length > 1 && ['Performance', 'Costs & Cash Flows', 'Company Financial Summary', 'Projections', 'Acquisition Simulator'].includes(section) && <label className="company-scope-selector">
            <span>Showing company</span>
            <select aria-label="Select company for this workspace" value={activeCompany.id} onChange={(event) => selectCompany(event.target.value)}>
              {state.companies.map((company) => <option key={company.id} value={company.id}>{company.name}{company.enabled ? '' : ' (excluded)'}</option>)}
            </select>
          </label>}

          {polished ? <div className="ux-scope-bar premium-scope" aria-label="Portfolio context">
            <span className="premium-scope-copy">
              <b>{lunaPropertySelection && LUNA_WORKSPACES[lunaPropertySelection.workspace] === section ? (calculated.find(p => String(p.id) === lunaPropertySelection.propertyId)?.name || 'Selected property') : section === 'Overview' ? 'Combined enabled portfolio' : section === 'Banking' ? 'Account-wide banking' : isCompanyAccount && ['Performance','Costs & Cash Flows','Company Financial Summary','Projections','Acquisition Simulator','Companies House'].includes(section) ? activeCompany.name : 'Portfolio records'}</b>
              <small>{includedProperties.length} {includedProperties.length === 1 ? 'property' : 'properties'} included across portfolio{simulatedVoidPropertyIds.size > 0 && <span className="premium-void-status"> · {simulatedVoidPropertyIds.size} simulated {simulatedVoidPropertyIds.size === 1 ? 'void' : 'voids'}{!modelWorkspace ? ' (model only)' : ''}</span>}</small>
            </span>
            <div className="premium-scope-actions">
              {isCompanyAccount && state.companies.length > 1 && ['Projections','Performance','Acquisition Simulator','Costs & Cash Flows','Company Financial Summary'].includes(section) && <label>Company focus<select aria-label="Select company for this workspace" value={activeCompany.id} onChange={e => selectCompany(e.target.value)}>{state.companies.map(c => <option key={c.id} value={c.id}>{c.name}{c.enabled ? '' : ' (excluded from combined totals)'}</option>)}</select></label>}
              {['Overview','Projections','Acquisition Simulator','Costs & Cash Flows','Performance'].includes(section) && <button type="button" className="secondary-button small" onClick={() => setModelInputsPopupOpen(true)}>Model inputs</button>}
            </div>
          </div> : <>
          <div className="ux-context"><span>{experienceEnabled ? 'Consolidated view' : 'Classic view'}</span>{experienceEnabled && <><strong>{lunaPropertySelection && LUNA_WORKSPACES[lunaPropertySelection.workspace] === section ? (calculated.find(p => String(p.id) === lunaPropertySelection.propertyId)?.name || 'Selected property') : section === 'Overview' ? 'Combined enabled portfolio' : ['Performance','Costs & Cash Flows','Company Financial Summary','Projections','Acquisition Simulator','Companies House'].includes(section) && isCompanyAccount ? activeCompany.name : section === 'Banking' ? 'Account-wide banking' : 'Portfolio records'}</strong>{simulatedVoidPropertyIds.size > 0 && <span>· {simulatedVoidPropertyIds.size} simulated void{simulatedVoidPropertyIds.size === 1 ? '' : 's'}</span>}</>}<button type="button" className="text-button" onClick={toggleExperience}>{experienceEnabled ? 'Use classic layout' : 'Try consolidated layout'}</button></div>
          {experienceEnabled && <div className="ux-scope-bar" aria-label="Portfolio context"><span><b>{section === 'Overview' ? 'Combined portfolio' : 'Current workspace'}</b><small>{includedProperties.length} properties included across portfolio · {simulatedVoidPropertyIds.size} simulated voids</small></span>{isCompanyAccount && ['Projections','Performance','Acquisition Simulator','Costs & Cash Flows','Company Financial Summary','Companies House'].includes(section) && <label>Company focus<select value={activeCompany.id} onChange={e => selectCompany(e.target.value)}>{state.companies.map(c => <option key={c.id} value={c.id}>{c.name}{c.enabled ? '' : ' (excluded from combined totals)'}</option>)}</select></label>}{['Overview','Projections','Acquisition Simulator','Costs & Cash Flows','Performance'].includes(section) && <button type="button" className="secondary-button small" onClick={() => setModelInputsPopupOpen(true)}>Model inputs</button>}</div>}
          </>}
          {(selectedModels.length > 0 || invalidModels.length > 0) && <div className="variation-banner" role="status"><div><strong>{modelWorkspace ? 'What-if model · ' : 'Original records · model variations not applied here'}{modelWorkspace && selectedModels.map(p => p.name + ': ' + p.modelVariationName + (p.active ? '' : ' (excluded)')).join(' · ')}</strong><small>{modelWorkspace ? 'Selected variations affect estimates, not actual records. ' : 'Saved variations are used in Overview, Costs & Cash Flows, Projections and Acquisition Simulator. '}{invalidModels.length > 0 && 'Invalid variation ignored; using original inputs.'}</small></div><button className="secondary-button small" onClick={() => setVariationSelections({})}>Reset to originals</button></div>}
          {section === 'Overview' && <>
            <div className="overview-desktop-summary-row">
              <OverviewPortfolioDashboard portfolio={modelPortfolio} settings={state.settings} />
              <aside className="overview-rent-rail" aria-label="Rent schedule">
                <RentMonthDial tenants={state.tenants} properties={includedProperties} />
              </aside>
            </div>

            {experienceEnabled && <><AttentionCentre properties={calculated} tenants={state.tenants || []} portfolio={portfolio} onOpen={openAttentionItem} onDiary={() => navigateExperience('Compliance')} /><div className="ux-context"><button type="button" className="secondary-button" onClick={() => setScenarioPreviewOpen(v => !v)} aria-expanded={scenarioPreviewOpen}>{scenarioPreviewOpen ? 'Hide what-if preview' : 'What if?'} <Sparkles size={16}/></button></div>{scenarioPreviewOpen && <ScenarioPreview properties={modelProperties} companies={state.companies || []} settings={state.settings} currentVoids={[...simulatedVoidPropertyIds]} includedIds={includedProperties.map(p => p.id)} onClose={() => setScenarioPreviewOpen(false)} />}</>}
            <OverviewScenarioStrip scenarios={modelPortfolio.scenarios} count={modelPortfolio.count} accountType={state.settings.accountType} allVoid={modelPortfolio.allPropertiesSimulatedVoid} onOpenProjections={() => setSection('Projections')} />

            <section className="overview-operating-grid" aria-label="Properties">
              <div className="overview-properties-main">
                <section className="properties-heading overview-properties-heading">
                  <div><span className="kicker">THE PORTFOLIO</span><h2>Properties</h2></div>
                  <div className="overview-properties-heading-actions">
                    <button type="button" className="primary-button overview-add-btl-button" onClick={() => addProperty()}><Plus size={16} /> Add BTL</button>
                    <button className="text-button" onClick={() => setSection('Properties')}>View full table <ArrowUpRight size={16} /></button>
                  </div>
                </section>

                <div className="overview-property-view-stage" data-view="rows">
                  <section className="overview-property-rows">
                    {modelCalculated.map((p) => <OverviewPropertyRow key={p.id} property={p} onEdit={editModelProperty} onClone={cloneProperty} onToggle={toggleProperty} onOpen={experienceEnabled ? openPropertyHub : editModelProperty} />)}
                  </section>
                </div>
              </div>
            </section>

          </>}

          {section === 'Companies' && isCompanyAccount && <>
            <section className="panel company-directory-intro">
              <header><div><span className="kicker">LEGAL OWNERSHIP</span><h2>{state.companies.length} {state.companies.length === 1 ? 'company' : 'companies'}</h2>
                <p>Each BTL has one legal owner. Company toggles control inclusion in combined portfolio figures, not ownership.</p></div>
                <button className="primary-button" type="button" onClick={addCompany}><Plus size={16} /> Add company</button>
              </header>
            </section>
            {state.companies.map((company) => {
              const companyOwned = calculated.filter((property) => property.companyId === company.id)
              const companyPortfolio = calculatePortfolio(
                propertiesWithLoans.filter((property) => property.companyId === company.id),
                companySettings(company, state.settings),
              )
              return <section key={company.id} className="panel company-directory-card">
                <header className="company-directory-header">
                  <div><span className="kicker">LEGAL ENTITY</span><h2>{company.name}</h2><small>{company.companyNumber || 'Companies House not linked'} · {companyOwned.length} BTL{companyOwned.length === 1 ? '' : 's'}</small></div>
                  <div className="company-directory-actions">
                    <label><span>Include in portfolio</span><SettingsSwitch checked={company.enabled} label={`Include company ${company.name}`} onChange={() => toggleCompany(company.id)} /></label>
                    <button className="secondary-button small" onClick={() => { selectCompany(company.id); setSection('Companies House') }}><Landmark size={15} /> Companies House</button>
                    <button className="secondary-button small" onClick={() => addProperty(company.id)}><Plus size={15} /> Add BTL</button>
                  </div>
                </header>
                <div className="company-directory-fields">
                  <label><span>Company name</span><BrainDrainNumericInput aria-label={`Legal name for ${company.name}`} value={company.name} onChange={(event) => updateCompany(company.id, 'name', event.target.value)} /></label>
                  <label><span>Cash held (£)</span><BrainDrainNumericInput aria-label={`Cash held for ${company.name}`} type="number" min="0" value={company.settings.cashHeld || 0} onChange={(event) => updateCompanyFinancial(company.id, 'cashHeld', Math.max(0, Number(event.target.value) || 0))} /></label>
                </div>
                <div className="company-directory-metrics" aria-label={`Financial summary for ${company.name}`}>
                  <span>Value <b>{currency(companyPortfolio.totalValue)}</b></span>
                  <span>Debt <b>{currency(companyPortfolio.totalLoans)}</b></span>
                  <span>Rent <b>{currency(companyPortfolio.rent)} /mo</b></span>
                  <span>Cashflow after tax <b>{currency(companyPortfolio.scenarios[0].cashflow)} /mo</b></span>
                </div>
                <div className="overview-property-view-stage"><section className="overview-property-rows">
                  {companyOwned.map((property) => <OverviewPropertyRow key={property.id} property={property} onEdit={setEditingId} onClone={cloneProperty} onToggle={toggleProperty} onOpen={experienceEnabled ? openPropertyHub : setEditingId} />)}
                  {!companyOwned.length && <p>No properties are assigned to this company yet.</p>}
                </section></div>
                {state.companies.length > 1 && !companyOwned.length && <button className="text-button" onClick={() => removeCompany(company.id)}><Trash2 size={14} /> Remove empty company</button>}
              </section>
            })}
          </>}

          {section === 'Properties' && <>
            <section className={`properties-controls-bar ${propertyWorkspaceView === 'single' ? 'property-single-controls' : ''}`} aria-label="Property workspace controls">
              <div className="table-tools properties-tools">
                <div className="property-view-mode property-workspace-mode" role="group" aria-label="Property workspace view">
                  {experienceEnabled && <button type="button" className={`property-view-choice ${propertyWorkspaceView === 'hub' ? 'active' : ''}`} data-ux-manage="true" aria-pressed={propertyWorkspaceView === 'hub'} onClick={() => changePropertyWorkspaceView('hub')}>Manage</button>}
                  <button type="button" className={`property-view-choice ${propertyWorkspaceView === 'compare' ? 'active' : ''}`} aria-pressed={propertyWorkspaceView === 'compare'} onClick={() => changePropertyWorkspaceView('compare')}>Compare</button>
                  <button type="button" className={`property-view-choice ${propertyWorkspaceView === 'timeline' ? 'active' : ''}`} aria-pressed={propertyWorkspaceView === 'timeline'} onClick={() => changePropertyWorkspaceView('timeline')}>Timeline</button>
                  <button type="button" className={`property-view-choice ${propertyWorkspaceView === 'single' ? 'active' : ''}`} aria-pressed={propertyWorkspaceView === 'single'} onClick={() => changePropertyWorkspaceView('single')}>Single property</button>
                </div>
                {propertyWorkspaceView === 'compare' && <div className="property-view-mode" role="group" aria-label="Property detail level">
                  <button
                    type="button"
                    className={`property-view-choice ${!advancedPropertyView ? 'active' : ''}`}
                    aria-pressed={!advancedPropertyView}
                    onClick={() => setAdvancedPropertyView(false)}
                  >
                    Essentials
                  </button>
                  <button
                    type="button"
                    className={`property-view-choice ${advancedPropertyView ? 'active' : ''}`}
                    aria-pressed={advancedPropertyView}
                    onClick={() => setAdvancedPropertyView(true)}
                  >
                    Full details
                  </button>
                </div>}
                {propertyWorkspaceView === 'compare' && <label className="properties-search"><Search size={17} /><BrainDrainNumericInput placeholder="Search BTLs" value={search} onChange={(e) => setSearch(e.target.value)} /></label>}
              </div>
            </section>

            {experienceEnabled && propertyWorkspaceView === 'hub' ? <PropertyHub key={mobileProperty?.id || 'empty'} property={mobileProperty} properties={calculated} companyName={isCompanyAccount ? state.companies.find(c => c.id === mobileProperty?.companyId)?.name : ''} tenants={state.tenants || []} loans={state.loans || []} expenses={state.expenses || []} timelineEvents={state.propertyTimelineEvents || []} onSelect={selectSingleProperty} onEdit={openPropertyEditor} onNavigate={openPropertyDestination} /> : propertyWorkspaceView === 'timeline' ? <PropertyTimeline
              property={mobileProperty}
              properties={calculated}
              loans={state.loans || []}
              tenants={state.tenants || []}
              contractors={state.contractors || []}
              expenses={state.expenses || []}
              timelineEvents={state.propertyTimelineEvents || []}
              onSelectProperty={(id) => { setMobilePropertyId(id); setSearch('') }}
              onSaveEvent={savePropertyTimelineEvent}
              onDeleteEvent={removePropertyTimelineEvent}
              onAddDocument={(propertyId) => { setDocumentCaptureRequest({ propertyId, nonce: Date.now() }); setSection('Documents & Expenses') }}
              onOpenSource={openTimelineSource}
            /> : propertyWorkspaceView === 'single' ? <div className="property-single-workspace">
              <label className="property-single-picker"><span>Selected BTL</span>
                <select aria-label="Select property to edit" value={mobileProperty?.id || ''} onChange={(event) => selectSingleProperty(event.target.value)} disabled={!calculated.length}>
                  {calculated.length === 0 && <option value="">No properties yet</option>}
                  {calculated.map((property) => <option key={property.id} value={property.id}>{property.name}{property.postcode ? ` · ${property.postcode}` : ''}</option>)}
                </select>
              </label>
              {singleProperty ? <EditDrawer key={singleProperty.id} inline companies={isCompanyAccount ? state.companies : []} property={singleProperty} loans={loansForProperty(state.loans || [], singleProperty.id)} availableLoans={state.loans || []} isNew={false} onDirtyChange={setSinglePropertyDirty} onSave={saveProperty} onClose={() => { if (discardSingleChanges()) { setSinglePropertyDirty(false); setPropertyWorkspaceView('compare') } }} onDelete={removeProperty} />
                : <section className="panel property-single-empty"><h2>No BTL selected</h2><p>Add a property from Overview to start editing.</p></section>}
            </div> : <>
            <div className="mobile-property-tabs-sticky" aria-label="Choose property">
              <div className="mobile-property-segments" role="tablist" aria-label="BTLs">
                {calculated.map((property) => <button type="button" role="tab" aria-selected={mobileProperty?.id === property.id} className={mobileProperty?.id === property.id ? 'active' : ''} key={property.id} onClick={() => { setMobilePropertyId(property.id); setSearch('') }}>{property.name}</button>)}
              </div>
            </div>

            <section className="mobile-property-switcher" aria-label="Selected property summary">
              {mobileProperty ? <div className="mobile-property-snapshot">
                <div className="mobile-property-snapshot-head">
                  <div><b>{mobileProperty.name}</b><span>{formatPropertyAddress(mobileProperty.flatNumber, mobileProperty.address) || 'Address not set'}{mobileProperty.postcode ? ` · ${mobileProperty.postcode}` : ''}</span></div>
                  <button type="button" className="mobile-property-edit" onClick={() => openPropertyEditor(mobileProperty.id)}><Pencil size={15} /> Edit</button>
                </div>
                <div className="mobile-property-snapshot-primary">
                  <span><small>Current value</small><strong>{propertyMetricSupported(mobileProperty, 'currentValue') ? currency(mobileProperty.latestValuation) : 'Not added'}</strong></span>
                  {propertyMetricSupported(mobileProperty, 'equity') && <span><small>Equity</small><strong>{currency(mobileProperty.equity)}</strong></span>}
                </div>
                {propertyMetricSupported(mobileProperty, 'ltv') && <div className="mobile-property-snapshot-ltv">
                  <span><small>Loan to value</small><b>{percent(mobileProperty.currentLtv, 1)}</b></span>
                  <OverviewLtvBar property={mobileProperty} />
                </div>}
                <div className="mobile-property-snapshot-kpis">
                  {propertyMetricSupported(mobileProperty, 'rent') && <span><small>Rent / mo</small><b>{currency(mobileProperty.rent)}</b></span>}
                  {propertyMetricSupported(mobileProperty, 'operatingCashflow') && <span className={mobileProperty.operatingCashflow >= 0 ? 'positive' : 'negative'}><small>Cash flow / mo</small><b>{currency(mobileProperty.operatingCashflow)}</b></span>}
                  {propertyMetricSupported(mobileProperty, 'netYield') && <span><small>Net yield</small><b>{percent(mobileProperty.netYield, 1)}</b></span>}
                </div>
                {(propertyMetricSupported(mobileProperty, 'mortgagePayment') || propertyMetricSupported(mobileProperty, 'interestRate') || propertyMetricSupported(mobileProperty, 'lender') || propertyMetricSupported(mobileProperty, 'nextRemortgage')) && <div className="mobile-property-snapshot-finance">
                  {propertyMetricSupported(mobileProperty, 'mortgagePayment') && <span><small>Mortgage / mo</small><b>{currency(mobileProperty.monthlyPayment)}</b></span>}
                  {(propertyMetricSupported(mobileProperty, 'interestRate') || propertyMetricSupported(mobileProperty, 'lender')) && <span><small>Rate / lender</small><b>{propertyMetricSupported(mobileProperty, 'interestRate') ? percent(mobileProperty.currentRate, 2) : ''}{propertyMetricSupported(mobileProperty, 'interestRate') && propertyMetricSupported(mobileProperty, 'lender') ? ' · ' : ''}{propertyMetricSupported(mobileProperty, 'lender') ? mobileProperty.lender : ''}</b></span>}
                  {propertyMetricSupported(mobileProperty, 'nextRemortgage') && <span><small>Next remortgage</small><b>{shortDate(mobileProperty.nextRemortgage)}</b></span>}
                </div>}
                <button
                  type="button"
                  className="mobile-property-detail-toggle"
                  aria-pressed={advancedPropertyView}
                  onClick={() => setAdvancedPropertyView((current) => !current)}
                >
                  {advancedPropertyView ? 'Show essentials only' : 'Show full details'}
                  {advancedPropertyView ? <ChevronUp size={17} /> : <ChevronDown size={17} />}
                </button>
              </div> : <div className="mobile-property-empty">No BTL selected</div>}
            </section>

            {filtered.length > 0 ? <section className="panel data-panel property-comparison-surface">
              <div className="data-table-wrap property-comparison-wrap">
                <table
                  className="data-table property-comparison-table"
                  style={{ '--property-count': Math.max(filtered.length, 1) }}
                >
                  <colgroup>
                    <col className="property-metric-column" />
                    {filtered.map((property) => <col className="property-value-column" key={`col-${property.id}`} />)}
                  </colgroup>
                  <thead>
                    <tr>
                      <th className="property-comparison-metric-head">Metric</th>
                      {filtered.map((property) => <th key={property.id}>
                        <button className="property-comparison-header-button" onClick={() => openPropertyEditor(property.id)}>
                          <span className="property-comparison-header-title"><b>{property.name}</b><small>{property.postcode || 'Postcode not set'}</small></span>
                          <span className="property-comparison-header-value"><b>{propertyMetricSupported(property, 'currentValue') ? currency(property.latestValuation) : 'Value not added'}</b><small>{propertyMetricSupported(property, 'ltv') ? `${percent(property.currentLtv, 1)} LTV` : 'Add finance details'}</small></span>
                          {propertyMetricSupported(property, 'ltv') && <OverviewLtvBar property={property} compact />}
                        </button>
                      </th>)}
                    </tr>
                  </thead>
                  <tbody>
                    {propertyGroups.map((group) => {
                      const rows = supportedPropertyRows(group.rows, advancedPropertyView, filtered)
                      if (!rows.length && !advancedPropertyView) return null
                      return <React.Fragment key={group.title}>
                        <tr className={`property-section-row ${group.tone}`}>
                          <th colSpan={filtered.length + 1}>
                            <span className="group-marker" />
                            <span><b>{group.title}</b>{group.description && <small>{group.description}</small>}</span>
                          </th>
                        </tr>
                        {rows.map(([label, getter, kind, advanced, editField, help, supportKey]) => <tr data-metric={label} data-kind={kind} key={`${group.title}-${label}`}>
                          <th className={advanced ? 'advanced-metric-label' : undefined}><span className="property-metric-label">{label}<PropertyMetricHelp label={label} help={help} /></span></th>
                          {filtered.map((property) => <td className={`${kind} ${label === 'Operating cash flow / month' && propertyMetricSupported(property, supportKey) ? (property.operatingCashflow >= 0 ? 'property-cashflow-positive' : 'property-cashflow-negative') : ''}`} key={property.id}><PropertyMetricValue property={property} label={label} getter={getter} kind={kind} editField={editField} supportKey={supportKey} onEdit={openPropertyEditor} /></td>)}
                        </tr>)}
                        {advancedPropertyView && rows.length === 0 && <tr className="property-group-empty-row"><td colSpan={filtered.length + 1}><span>{group.emptyLabel}</span></td></tr>}
                      </React.Fragment>
                    })}
                  </tbody>
                </table>
              </div>
            </section> : <section className="panel properties-empty-search"><Search size={19} /><b>No matching BTLs</b><span>Clear the search to show your properties again.</span></section>}

            <div className="mobile-property-details">
              {propertyGroups.map((group) => {
                const collapsed = collapsedPropertyGroups.has(group.title)
                const rows = supportedPropertyRows(group.rows, advancedPropertyView, mobileProperty ? [mobileProperty] : [])
                if (!rows.length && !advancedPropertyView) return null
                return <section className={`panel data-panel property-group-panel ${group.tone}`} key={group.title}>
                  <header className={collapsed ? 'collapsed' : ''}>
                    <button
                      type="button"
                      className="property-group-toggle"
                      aria-expanded={!collapsed}
                      onClick={() => togglePropertyGroup(group.title)}
                    >
                      <div>
                        <span className="group-marker" />
                        <div><h2>{group.title}</h2>{group.description && <p>{group.description}</p>}</div>
                      </div>
                      <span className="property-group-chevron" aria-hidden="true">{collapsed ? <ChevronDown size={19} /> : <ChevronUp size={19} />}</span>
                    </button>
                  </header>
                  {!collapsed && <div className="mobile-property-group-list">
                    {mobileProperty ? (rows.length ? rows.map(([label, getter, kind, advanced, editField, help, supportKey]) => <div className={`mobile-property-row ${advanced ? 'advanced' : ''}`} key={label}><span className="property-metric-label">{label}<PropertyMetricHelp label={label} help={help} /></span><span className="mobile-property-row-value"><strong className={`${kind} ${label === 'Operating cash flow / month' ? (mobileProperty.operatingCashflow >= 0 ? 'property-cashflow-positive' : 'property-cashflow-negative') : ''}`}><PropertyMetricDisplay property={mobileProperty} getter={getter} supportKey={supportKey} /></strong><PropertyMetricEditButton property={mobileProperty} label={label} editField={editField} onEdit={openPropertyEditor} /></span></div>) : <div className="mobile-property-empty property-group-empty"><span>{group.emptyLabel}</span><button type="button" className="text-button" onClick={() => openPropertyEditor(mobileProperty.id, group.emptyEditField)}><Plus size={14} /> Add details</button></div>) : <div className="mobile-property-empty">No BTL selected</div>}
                  </div>}
                </section>
              })}
            </div>
            </>}
          </>}

          {section === 'Performance' && <PerformanceWorkspace
            bankRefreshKey={bankRefreshKey}
            user={user}
            properties={focusedCalculated}
            loans={state.loans || []}
            expenses={state.expenses || []}
            timelineEvents={state.propertyTimelineEvents || []}
            performanceEvents={state.performanceEvents || []}
            settings={effectiveSettings}
            onEventsChange={updatePerformanceEvents}
            onTimelineEventDelete={removePropertyTimelineEvent}
            onAssumptionChange={updateSetting}
            onOpenExpenses={() => setSection('Documents & Expenses')}
            selectionRequest={lunaSelectionFor('performance')}
            showReconciliation={experienceEnabled}
            bankScopeKnown={!isCompanyAccount || state.companies.length === 1}
            onOpenBanking={() => navigateExperience('Banking')}
          />}

          {section === 'Costs & Cash Flows' && <CostsWorkspace properties={modelFocusedProperties} calculated={modelFocusedCalculated} settings={effectiveSettings} portfolio={modelFocusedPortfolio} onPropertyChange={(id, key, value) => { if (!modelFocusedCalculated.some(p => p.id === id && p.modelVariationName)) updatePropertyField(id, key, value) }} onPropertyCommit={(id, key, before, after) => { if (!modelFocusedCalculated.some(p => p.id === id && p.modelVariationName)) commitPropertyTimelineField(id, key, before, after) }} onLineItemChange={updateLineItem} onLineItemAdd={addLineItem} onLineItemRemove={removeLineItem} entryPeriodPreferences={state.costsCashflowPreferences} onEntryPeriodPreferencesChange={updateCostsCashflowPreferences} />}

          {section === 'Documents & Expenses' && <ExpensesWorkspace expenses={state.expenses} properties={experienceEnabled && lunaSelectionFor('expenses') ? state.properties : includedProperties} contractors={state.contractors || []} contractorTags={state.contractorTags || []} accountType={state.settings.accountType} companyName={effectiveSettings.companyName} captureRequest={documentCaptureRequest} onCaptureRequestConsumed={() => setDocumentCaptureRequest(null)} onChange={updateExpenses} selectionRequest={lunaSelectionFor('expenses')} />}

          {section === 'IDs & Credentials' && <CredentialsWorkspace credentials={state.credentials || []} onChange={updateCredentials} />}

          {section === 'Loans' && <LoansWorkspace loans={state.loans || []} properties={calculated} onSave={saveLoan} onDelete={removeLoan} onReorder={reorderLoansForDisplay} selectionRequest={lunaSelectionFor('loans')} />}

          {section === 'Tenants' && <TenantsWorkspace {...tenantDirectory} onSave={saveTenant} onRemove={removeTenant} />}

          {section === 'Contractors' && <ContractorsWorkspace contractors={state.contractors || []} contractorTags={state.contractorTags || []} properties={state.properties || []} documents={state.expenses || []} onSave={saveContractor} onDelete={removeContractor} onTagsChange={updateContractorTags} onOpenDocuments={(request) => { setDocumentCaptureRequest({ ...request, nonce: Date.now() }); setSection('Documents & Expenses') }} selectionRequest={lunaSelectionFor('contractors')} />}

          {section === 'Plan & billing' && <><BillingWorkspace entitlement={effectiveEntitlement} onRefresh={refreshEntitlement} />{billingError && <p className="billing-message error billing-load-error">{billingError}</p>}</>}

          {section === 'Portfolio Schedule' && <PortfolioScheduleWorkspace properties={state.properties || []} loans={state.loans || []} companies={isCompanyAccount ? state.companies : []} />}

          {section === 'Company Financial Summary' && <CompanyFinancialSummaryWorkspace key={activeCompany.id} bankRefreshKey={bankRefreshKey} bankTransactionsScoped={state.companies.length === 1} partialScope={summaryScope.partial} user={user} properties={summaryScope.properties} loans={state.loans || []} tenants={summaryTenants} settings={effectiveSettings} />}

          {section === 'Banking' && <>
            {isCompanyAccount && state.companies.length > 1 && <p className="panel company-bank-warning">Bank connections are account-wide. Accounts are not assigned to companies yet, so automatic bank cash updates are disabled to avoid mixing legal entities.</p>}
            <BankWorkspace user={user} properties={calculated} bankRefreshKey={bankRefreshKey} tenants={state.tenants} onCashHeldChange={updateConnectedCashHeld} />
          </>}

          {section === 'Projections' && <>
            <section className="metrics-grid"><MetricCard eyebrow="MONTHLY APPRECIATION" value={currency(modelFocusedPortfolio.appreciation)} delta={`${currency(modelFocusedPortfolio.appreciation * 12)} annually`} icon={TrendingUp} tone="green" /><MetricCard eyebrow="FIXED COSTS" value={currency(modelFocusedPortfolio.fixedCosts)} delta={`${currency(modelFocusedPortfolio.fixedCosts * 12)} annually`} icon={Landmark} /><MetricCard eyebrow="VARIABLE COSTS" value={currency(modelFocusedPortfolio.variableCosts)} delta="Voids, repairs & appliances" icon={Gauge} /><MetricCard eyebrow="EXTRACTIONS" value={currency(modelFocusedPortfolio.extractionTotal)} delta={state.settings.accountType === 'private' ? 'Not used for private landlords' : 'Cash paid out; tax treatment set per line'} icon={WalletCards} disabled={state.settings.accountType === 'private'} /></section>
            <section className="panel scenarios-panel overview-cashflow-panel projections-scenarios">
              <header>
                <div>
                  <span className="kicker">CURRENT CASH POSITION</span>
                  <h2>Cash flow scenarios</h2>
                  <p>Compare monthly cash available under different operating assumptions.</p>
                </div>
              </header>
              <ScenarioTable scenarios={modelFocusedPortfolio.scenarios} count={modelFocusedPortfolio.count} accountType={state.settings.accountType} variant="overview" allVoid={modelFocusedPortfolio.allPropertiesSimulatedVoid} />
            </section>
            {experienceEnabled && <PlanningComparison key={user.id + ':' + state.settings.accountType + ':' + (isCompanyAccount ? activeCompany.id : 'private')} storageKey={'btl-planning-v1:' + user.id + ':' + state.settings.accountType + ':' + (isCompanyAccount ? activeCompany.id : 'private')} properties={modelFocusedProperties} settings={effectiveSettings} onNavigate={navigateExperience} />}
            <ProjectionExplorer properties={modelFocusedProperties} settings={effectiveSettings} portfolio={modelFocusedPortfolio} onSettingChange={updateSetting} />
            <section className="panel assumptions-panel"><header><div><span className="kicker">MODEL INPUTS</span><h2>Portfolio assumptions</h2><p>Percentages are entered and displayed as true percentage values.</p></div></header><ModelInputFields settings={effectiveSettings} onSettingChange={updateSetting} onPercentChange={updatePercentSetting} /><PrivateLandlordInputs settings={state.settings} onSettingChange={updateSetting} /></section>
          </>}

          {section === 'Acquisition Simulator' && <AcquisitionSimulator
            acquisitions={state.acquisitionScenarios || []}
            onChange={updateAcquisitionScenarios}
            defaultJurisdiction={state.settings.taxJurisdiction === 'scotland' ? 'scotland' : 'england-ni'}
            existingPropertyCount={state.properties.length}
            properties={modelFocusedProperties}
            settings={effectiveSettings}
            portfolio={modelFocusedPortfolio}
            plannerPreferences={state.nextBtlPreferences}
            onPlannerPreferencesChange={updateNextBtlPreferences}
            allowRealisticRelease={effectiveEntitlement.isOwner}
            scenarioRequest={lunaAcquisitionRequest}
          />}

          {section === 'Remortgage Simulator' && <RemortgageSimulator
            properties={calculated}
            comparisons={state.remortgageComparisons || []}
            onChange={updateRemortgageComparisons}
            isPro={effectiveEntitlement.isPro}
            onUpgrade={() => setUpgradeOpen(true)}
            selectionRequest={lunaSelectionFor('remortgage')}
          />}

          {section === 'Compliance' && (experienceEnabled ? <OperationalDiary properties={calculated} onOpen={openAttentionItem} /> : <section className="panel compliance-panel"><header><div><span className="kicker">RELEVANT DATES</span><h2>Compliance & remortgage diary</h2></div></header><div className="compliance-list">{complianceDiaryItems(complianceProperties).map((item, index) => <div key={item.key}><span className={index < 3 ? 'date-badge urgent' : 'date-badge'}><CalendarClock size={17} /></span><p><b>{item.label}</b><small>{item.propertyName}</small></p><time>{shortDate(calendarDate(item.displayDate))}</time></div>)}</div></section>)}

          {section === 'Companies House' && isCompanyAccount && <section className="company-house-directory">
            <div className="company-directory-actions"><button className="secondary-button small" onClick={addCompany}><Plus size={15} /> Add company</button></div>
            {state.companies.length > 1 && <label className="company-scope-selector">
              <span>Companies House record</span>
              <select aria-label="Select Companies House company" value={activeCompany.id} onChange={(event) => selectCompany(event.target.value)}>
                {state.companies.map((company) => <option key={company.id} value={company.id}>{company.name}</option>)}
              </select>
            </label>}
            <CompaniesHouseWorkspace key={activeCompany.id} settings={effectiveSettings}
              onSettingChange={(key, value) => updateCompany(activeCompany.id, key, value)} />
          </section>}
        </div>
      </main>

      <LunaAssistant
        key={user.id}
        accessToken={accessToken}
        userId={user.id}
        contextLabel={experienceEnabled ? (section === 'Properties' && propertyWorkspaceView === 'hub' && mobileProperty ? mobileProperty.name + ' · ' + (state.companies.find(c => c.id === mobileProperty.companyId)?.name || 'Private landlord') : ['Performance','Costs & Cash Flows','Company Financial Summary','Projections','Acquisition Simulator','Companies House'].includes(section) && isCompanyAccount ? section + ' · ' + activeCompany.name : section + (section === 'Overview' ? ' · combined enabled portfolio' : '')) : ''}
        uiActionContext={{ properties: state.properties, accountType: state.settings.accountType,
          voidPropertyIds: [...simulatedVoidPropertyIds], advancedPropertyView, theme, accent: accentHue, propertySearch: search, notificationsOpen,
          currentWorkspace: settingsOpen ? 'settings' : Object.keys(LUNA_WORKSPACES).find(key => LUNA_WORKSPACES[key] === section),
          selectedPropertyId: lunaSelectionFor(Object.keys(LUNA_WORKSPACES).find(key => LUNA_WORKSPACES[key] === section))?.propertyId || (section === 'Properties' && propertyWorkspaceView !== 'compare' && mobileProperty ? String(mobileProperty.id) : undefined), propertyWorkspaceView, scenarioPreviewOpen }}
        onPortfolioChange={(portfolio, updatedAt) => {
          // Never replace pending local edits with a Luna response. The next
          // version-checked save will rebase against that server revision.
          if (updatedAt) saveQueue.current?.acceptRemote({ portfolio, version: updatedAt })
          else void saveQueue.current?.sync()
        }}
        onBankChange={() => setBankRefreshKey((current) => current + 1)}
        onUiActions={handleLunaUiActions}
      />

      <nav className="mobile-bottom-nav" aria-label="Mobile workspace navigation">
        {experienceEnabled ? [['Overview','Overview',Gauge],['Properties','Portfolio',Home],['Banking','Finances',WalletCards],['Projections','Planning',TrendingUp]].map(([label,shortLabel,Icon]) => <button type="button" key={label} className={mobileWorkspace(section) === label ? 'active' : ''} aria-current={mobileWorkspace(section) === label ? 'page' : undefined} onClick={() => navigateExperience(label)}><Icon size={20}/><span>{shortLabel}</span></button>) : visibleWorkspaceNavigation.slice(0, 4).map(([label, shortLabel, Icon]) => <button key={label} className={section === label ? 'active' : ''} onClick={() => navigateMobile(label)}><Icon size={20} /><span>{prankWorkspaceLabel(shortLabel, prankMode)}</span></button>)}
        <button className={(experienceEnabled ? mobileWorkspace(section) === 'More' : visibleWorkspaceNavigation.slice(4).some(([label]) => label === section)) ? 'active' : ''} onClick={() => setMobileNavOpen(true)}><Menu size={20} /><span>More</span></button>
      </nav>

        {variationProperty && <VariationEditor key={variationEditor.variant?.id || variationProperty.id} property={variationProperty} properties={state.properties} loans={state.loans || []} initial={variationEditor.variant} onSave={draft => saveVariationDraft(variationProperty.id, draft)} onClose={() => setVariationEditor(null)} />}
        {editing && <EditDrawer companies={isCompanyAccount ? state.companies : []} property={editing} loans={loansForProperty(state.loans || [], editing.id)} availableLoans={state.loans || []} isNew={!state.properties.some((p) => p.id === editing.id)} focusField={editingField} onSave={saveProperty} onClose={closeEditor} onDelete={removeProperty} />}
        {upgradeOpen && <BillingWorkspace entitlement={effectiveEntitlement} modal onClose={() => setUpgradeOpen(false)} />}
      {!state.settings.onboardingComplete && <AccountSetupModal onComplete={completeAccountSetup} />}
    </div>
  )
}



export default function App() {
  const [session, setSession] = useState(undefined)
  const [portfolioReadyUserId, setPortfolioReadyUserId] = useState(null)
  const [startupError, setStartupError] = useState('')
  const handlePortfolioReady = React.useCallback((userId) => setPortfolioReadyUserId(userId), [])

  useEffect(() => {
    if (!supabase) {
      setSession(null)
      return undefined
    }
    supabase.auth.getSession().then(({ data }) => setSession(data.session)).catch(() => setSession(null))
    const { data: listener } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      if (!nextSession) setPortfolioReadyUserId(null)
      setSession(nextSession)
    })
    return () => listener.subscription.unsubscribe()
  }, [])

  // A stalled auth request or portfolio fetch must never leave a permanent splash screen.
  // This only changes the loading UI; it does not sign out, mutate, or overwrite account data.
  const pendingUserId = session?.user?.id
  useEffect(() => {
    setStartupError('')
    if (session === null || (pendingUserId && portfolioReadyUserId === pendingUserId)) return undefined
    const timer = window.setTimeout(() => {
      setStartupError(pendingUserId
        ? 'Your portfolio could not finish loading. Your data has not been changed.'
        : 'We could not finish checking your sign-in.')
    }, 20000)
    return () => window.clearTimeout(timer)
  }, [pendingUserId, portfolioReadyUserId, session === undefined])

  if (!isSupabaseConfigured) return <div className="app-status-screen"><CloudOff size={32} /><h1>Authentication is not configured</h1><p>Add the Supabase project URL and publishable key to the deployment environment.</p></div>
  if (session === null) return <AuthScreen />
  if (startupError) return <div className="app-status-screen" role="alert"><CloudOff size={32} /><h1>BTL Portfolio could not open</h1><p>{startupError}</p><button className="primary-button" type="button" onClick={() => window.location.reload()}>Try again</button></div>

  // Keep one loader mounted while the session resolves and the private portfolio hydrates.
  // PortfolioApp renders nothing during hydration; the loading animation never restarts.
  return <>
    {session && <PortfolioCrashBoundary key={session.user.id} onError={() => handlePortfolioReady(session.user.id)}><PortfolioApp user={session.user} accessToken={session.access_token} onReady={handlePortfolioReady} /></PortfolioCrashBoundary>}
    {(session === undefined || portfolioReadyUserId !== session.user.id) && <BrandLoadingScreen />}
  </>
}
