# BTL Portfolio project context

- React/Vite, Vitest. Use npm ci --no-audit --no-fund, npm test, npm run build; required GitHub Actions job validate-btl-portfolio.
- Follow docs/chat-github-delivery.md: isolated braindrain branches, PR to main, never bypass protections; high-risk finance/auth/data/architecture changes need explicit merge approval. Cloudflare deployment is verified separately.
- Use established components and CSS variables, preserve classic layout and user data. Company focus, combined inclusion, actual tenancy and simulated void are distinct. Scenario previews use existing calculation functions without mutating records. Do not duplicate calculation logic.
- Keep tests behavioural where possible. Preserve account/company scoping and unsaved-change protections.

- Premium UI: theme.css remains the palette authority; premiumUi.css uses scoped shared sizing/motion tokens and is loaded last. Preserve semantic colours independently of accent, classic mode, and the ?polish=0 styling/shell fallback. Chart geometry is presentation-only; never infer underlying financial data.
