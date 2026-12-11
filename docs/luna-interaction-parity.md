# Luna interaction parity — rollout plan

Goal: conversational access to every supported application workflow without duplicating financial engines or bypassing permissions.

## Current delivery
1. Company ownership, settings, lifecycle and selection: existing PR #38 (not merged).
2. Bank review and document metadata: existing PR #41 (not merged).
3. This PR: live workspace/property context; guarded property hub and scenario panel navigation; direct administration answers; historical voids; overdue compliance; loan ordering and timeline events; validated contractor associations and tenant reassignment.
4. Follow-up: reconcile overlapping PRs against current main and run the combined test suite before declaring parity. Build a coverage inventory of each editable control with corresponding semantic read/write, validation, permission and confirmation tests. Extend per-workspace filters, performance and scenario controls, Companies House lookups, safe document import/export handoffs and bank syncing only through existing authorized integration flows. Keep credential secrets, payment initiation, account/billing changes and arbitrary browser execution outside model access; use explicit user-facing handoffs. No claims of full parity until verified.

## Safety
Use existing app calculation and mutation helpers, no migration or new permissions. Invalid references fail closed; no guessed targets. UI navigation respects unsaved changes. Existing financial/entity changes require manual merge approval. Roll back through one squash-merge revert PR. Do not bypass protected main or required CI.
