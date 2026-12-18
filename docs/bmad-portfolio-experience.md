# 2026-12-18 — Portfolio experience redesign

Full BMAD adapted in Chat. Source baseline e73fe5805d3f64be8ab6f9fdf02abafbb5ad80ae. User goal: reduce friction, improve financial decisions and unify property management. No schema/auth/financial engine changes. Existing classic layout remains the immediate rollback path.

## Stories and acceptance
1. Navigation: every eligible destination visible exactly once, including new destinations; mobile tab reflects its group; model scope and settings accessible from workspace. Existing toggles unchanged.
2. Planning: comparison uses the same focused model and existing projectPortfolio engine; zero offsets exactly match baseline; adjustments bounded, not persisted to actual records; selected horizon and operating case; monthly cash comparison; local named scenarios isolated by account/company. Existing acquisition/remortgage screens remain reachable. The preview includes a cash balance chart and reconciled principal and extracted cash totals. No new scheduled capex/loan event modelling or cross-device scenario persistence in this increment.
3. Property: improve contextual actions and document preview; ID takes precedence over ambiguous legacy name; responsive tabs and metrics; existing edit flows remain authoritative. Upcoming and recent activity are presented in the hub using the existing timeline builder; full inline CRUD and application-wide design-system migration are follow-ups.

## Risks and validation
- Never combine legal companies in focused planning; scope key changes remount the comparison. Browser-local saved assumptions only, not snapshots or real portfolio records.
- No duplicate navigation routes; preserve private-landlord restrictions; preserve current exclusion and void semantics.
- Validate zero offsets, limits, percentage points, input immutability, navigation completeness; run npm test and npm run build in required CI. Review mobile, keyboard, empty and long text states and compare against classic before release.
- Rollback: use classic layout or revert feature commits via a PR. Local scenario data is isolated from server records.
- High-risk overall redesign: manual merge approval; no automatic production deployment until verified CI and review.

Adversarial self-review: initial CI found the scenario-name field bypassed BrainDrainNumericInput (1 failed, 1151 passed). Corrected the application, not the assertion. Review also found that native document association needed to take precedence over legacy name matching; fixed and added explicit duplicate-name/company association tests. Added empty comparison render and output reconciliation tests. Re-run required CI on the revised head.
