import { currency, percent } from './calculations.js'
import { executePortfolioAction } from './lunaCapabilities.js'
import { chatActionsForPortfolioResult } from './lunaChatActions.js'

const clean = (value) => String(value ?? '').trim()

const referenceParts = (value) => clean(value).toLowerCase()
  .replace(/([a-z])([0-9])/g, '$1 $2')
  .replace(/([0-9])([a-z])/g, '$1 $2')
  .split(/[^a-z0-9]+/)
  .filter(Boolean)

const referencePattern = (reference) => {
  const parts = referenceParts(reference)
  if (!parts.length || parts.join('').length < 3) return null
  // Parts contain only ASCII letters and digits. Capture the leading boundary
  // so replacing the reference cannot consume surrounding words.
  return new RegExp('(^|[^a-z0-9])' + parts.join('[^a-z0-9]*') + '(?![a-z0-9])', 'i')
}

const mentionedProperty = (portfolio, message) => {
  const matches = []
  for (const property of Array.isArray(portfolio?.properties) ? portfolio.properties : []) {
    const references = [property?.name, property?.address, property?.postcode, property?.id]
      .map(referencePattern).filter(Boolean)
      .filter((pattern) => pattern.test(message))
    if (references.length) matches.push({ property, references })
  }
  return matches.length === 1 ? matches[0] : null
}

const STATIC_FIELDS = [
  ['rent', 'rent', 'rent'],
  ['epc', 'EPC band', 'epc(?: band| rating)?'],
  ['councilTaxBand', 'council tax band', 'council tax band'],
  ['address', 'address', 'address'],
  ['postcode', 'postcode', 'post\\s?code'],
  ['latestValuation', 'latest valuation', '(?:latest |current )?valuation'],
  ['purchasePrice', 'purchase price', 'purchase price'],
  ['purchaseDate', 'purchase date', 'purchase date'],
  ['bedrooms', 'bedrooms', 'bedrooms?'],
  ['areaSqm', 'floor area (m²)', '(?:floor )?area'],
  ['homeReportPurchase', 'purchase home report value', 'home report(?: at purchase| value)?'],
  ['factorsFees', 'monthly factors fees', '(?:monthly )?factors fees'],
  ['repairs', 'monthly repairs budget', '(?:monthly )?repairs budget'],
  ['factorsProvider', 'factors provider', 'factors provider'],
  ['factorsAccountNumber', 'factors account number', 'factors account number'],
  ['buildingsInsuranceProvider', 'buildings insurance provider', '(?:buildings )?insurance provider'],
  ['buildingsInsurancePolicyNumber', 'buildings insurance policy number', '(?:buildings )?insurance policy number'],
  ['buildingsInsuranceInsuredValue', 'buildings insurance insured value', '(?:buildings )?insurance insured value'],
  ['depositScheme', 'deposit scheme', 'deposit scheme'],
  ['depositRegistrationNumber', 'deposit registration number', 'deposit registration number'],
  ['gasExpiry', 'gas certificate expiry', 'gas(?: safety)? certificate expiry(?: date)?'],
  ['eicrExpiry', 'EICR expiry', 'eicr expiry(?: date)?'],
  ['epcExpiry', 'EPC expiry', 'epc expiry(?: date)?'],
  ['patExpiry', 'PAT expiry', 'pat expiry(?: date)?'],
]

const simpleFieldQuestion = (shape, fieldPattern) => new RegExp(
  '^(?:(?:what is |what are |what\\x27s |show(?: me)? |tell me |give me )?(?:the )?' +
  fieldPattern + ' (?:for |of |on )?@property|(?:what is |what are |what\\x27s |show(?: me)? |tell me |give me )?@property(?:\\x27s)? (?:the )?' +
  fieldPattern + ')$',
).test(shape)

export const detectDeterministicPortfolioRead = (portfolio, rawMessage) => {
  const message = clean(rawMessage).toLowerCase().replace(/’/g, "'")
  if (!message) return null
  const match = mentionedProperty(portfolio, message)
  const stripPunctuation = (value) => value.trim().replace(/[?.!]+$/, '').trim().replace(/\s+/g, ' ')
  if (!match) {
    // Never treat a failed property lookup as a portfolio-wide request.
    return /^(?:who are the tenants|list (?:all )?tenants|show (?:me )?(?:all )?tenants)$/.test(stripPunctuation(message))
      ? { operation: 'tenant.list', target: null, data: null } : null
  }
  const { property, references } = match
  if (!property.id) return null
  const target = property.id
  // Full-question patterns, not keyword searches. Any extra qualifiers,
  // hypothetical scenario, second entity or requested mutation go to the model.
  const shape = stripPunctuation(message.replace(references[0], '$1@property'))
  if (simpleFieldQuestion(shape, '(?:(?:net|operating) monthly (?:income|cash ?flow)|monthly (?:net|operating) (?:income|cash ?flow))')) {
    return { operation: 'property.financial_summary', target, data: null }
  }
  if (simpleFieldQuestion(shape, '(?:loans?|mortgages?|financing)')
    || /^what (?:loan|mortgage) does @property have$/.test(shape)) {
    return { operation: 'property.loans', target, data: null }
  }
  if (/^who (?:is|are) the tenants? (?:for|of|at) @property$/.test(shape)
    || simpleFieldQuestion(shape, 'tenants?')) {
    return { operation: 'property.tenants', target, data: null }
  }
  if (simpleFieldQuestion(shape, '(?:void history|historical void rate|void rate since ownership|void days since ownership)')) {
    return { operation: 'property.void_history', target, data: null }
  }
  for (const [field, , pattern] of STATIC_FIELDS) {
    if (simpleFieldQuestion(shape, pattern)) return {
      operation: 'property.get', target, data: field === 'rent' ? null : { field },
    }
  }
  return null
}

const propertyName = (result) => clean(result?.property?.name || result?.name) || 'This property'

const formatLoanAnswer = (result) => {
  const name = propertyName(result)
  if (!result.loans.length) return `**${name}** has no linked loans.`
  const lines = result.loans.map((loan) => {
    const lender = clean(loan.lender) || 'Lender not set'
    const repayment = loan.interestOnly ? 'interest-only' : 'repayment'
    return `- **${lender}** — ${currency(loan.balance)} balance at ${percent(loan.rate, 2)} (${repayment}); ${currency(loan.monthlyPayment)} per month`
  })
  const heading = result.loans.length === 1
    ? `**${name} has 1 linked loan:**`
    : `**${name} has ${result.loans.length} linked loans:**`
  return `${heading}\n${lines.join('\n')}\n\n**Total balance:** ${currency(result.summary.loanAmount)} · **Total monthly payment:** ${currency(result.summary.monthlyPayment)}`
}

const formatTenantAnswer = (result, portfolio) => {
  const tenants = Array.isArray(result) ? result : result.tenants
  const properties = Array.isArray(portfolio?.properties) ? portfolio.properties : []
  const prefix = Array.isArray(result) ? '**Stored tenants:**' : `**Tenants for ${propertyName(result)}:**`
  if (!tenants.length) return Array.isArray(result)
    ? 'There are no stored tenants.'
    : `**${propertyName(result)}** has no linked tenants.`
  const lines = tenants.map((tenant) => {
    const property = properties.find((candidate) => candidate.id === tenant.propertyId)
    const details = [clean(property?.name), clean(tenant.email), clean(tenant.phone)].filter(Boolean)
    return `- **${clean(tenant.name) || 'Unnamed tenant'}**${details.length ? ` — ${details.join(' · ')}` : ''}`
  })
  return `${prefix}\n${lines.join('\n')}`
}

const formatFinancialAnswer = (result) => {
  const { components } = result
  return [
    `**${propertyName(result)} ${result.metricLabel}:** ${currency(result.operatingCashflow)}.`,
    'This is the same property-level metric shown in the app: rent less mortgage payment, property operating allowances, and management when enabled.',
    `- Rent: ${currency(components.rent)}`,
    `- Mortgage payment: ${currency(components.mortgagePayment)}`,
    `- Other fixed and variable property costs: ${currency(components.fixedCosts + components.variableCosts - components.mortgagePayment)}`,
    `- Management: ${currency(components.management)}`,
    '',
    'It excludes portfolio/company tax, company-level costs, and extractions.',
  ].join('\n')
}

const formatAnswer = (portfolio, args, result) => {
  if (args.operation === 'property.get') {
    const field = args.data?.field || 'rent'
    const label = STATIC_FIELDS.find(([key]) => key === field)?.[1] || field
    const value = result[field]
    const display = value == null || value === ''
      ? 'Not recorded'
      : ['rent', 'latestValuation', 'purchasePrice', 'homeReportPurchase', 'factorsFees', 'repairs', 'buildingsInsuranceInsuredValue'].includes(field)
        ? currency(value) + (['rent', 'factorsFees', 'repairs'].includes(field) ? ' per month' : '')
        : String(value)
    return '**' + (clean(result.name) || 'Property') + ' ' + label + ':** ' + display + '.'
  }
  if (args.operation === 'property.void_history') return `**${propertyName(result)} recorded void history:** ${result.voidDays} of ${result.ownedDays} ownership days (${percent(result.voidRate, 1)}). ${result.note}`
  if (args.operation === 'property.loans') return formatLoanAnswer(result)
  if (args.operation === 'property.tenants' || args.operation === 'tenant.list') return formatTenantAnswer(result, portfolio)
  if (args.operation === 'property.financial_summary') return formatFinancialAnswer(result)
  return ''
}

export function answerDeterministicPortfolioQuestion(portfolio, message) {
  const action = detectDeterministicPortfolioRead(portfolio, message)
  if (!action) return null
  const { result } = executePortfolioAction(portfolio, action)
  return {
    operation: action.operation,
    message: formatAnswer(portfolio, action, result),
    chatActions: chatActionsForPortfolioResult(portfolio, action, result),
  }
}
