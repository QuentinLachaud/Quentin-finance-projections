# Consolidated portfolio experience
2026-12-11 — authorised UX consolidation. Baseline: cee385c022e0f286c3107c4aa70f50fe8ea2cbc0.

## Rollout and rollback
One feature branch and one PR; squash merge only after review and required CI. No database schema, authentication, storage format, billing or calculation-engine changes. Classic views remain available via Use classic layout; local preference only. For emergency fallback open /?classic=1 (no portfolio data change). A normal revert PR of the squash commit restores the previous application without resetting main or deleting subsequent user data. Do not revert unrelated commits.

## Delivered scope
- Grouped navigation and mobile destinations, all original routes retained.
- Property hub with summary, tenancy, finance, documents, compliance and activity links to the existing workflows; property and company selection kept separate from financial exclusion.
- Operational action centre and chronological compliance diary independent of financial inclusion, with explicit expired dates. Notification engine and push settings remain unchanged.
- Show actual company vs combined vs account-wide context and fix focused-company variable-cost display.
- Temporary scenario preview using the existing canonical multi-company/private calculation engines, rent/rate/void overlays, no persistence.
- Performance comparison of last prior month with both model and bank series; unallocated multi-company banking actuals hidden at company-wide scope. No automatic matching or recategorisation.
- Luna contextual label and explicit editable suggested question, no new server action or permission.

## Next iterations
Full cross-workspace persistent scope for every screen, exact document/transaction record deep links, integrated editing in all hub tabs, action snoozing/acknowledgement, saved multi-assumption scenarios and transaction-to-invoice/rent reconciliation need further design and dedicated regression tests. Multi-company banking account attribution requires separate high-risk authorisation. Luna server-side implicit contextual actions should be coordinated with open PRs #38 and #41.

## Acceptance checks
npm test; npm run build; compare classic layout, desktop and mobile; verify property and company scope, excluded and empty portfolios, preview reset and immutability, no accidental changes to financial records, known-vs-unknown actuals, and existing save protection. Manual merge review required because this is a broad cross-workspace change. Verify production deployment separately after merge.
