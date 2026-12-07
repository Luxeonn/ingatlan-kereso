# Frontend SPA Engineering Directives (`frontend/AGENTS.md`)

Scoped rules for `frontend/src/` and `frontend/e2e/` (React 19, TypeScript 5.9, Tailwind CSS v4, Vite 8.4, Zustand, TanStack Query, Recharts, Vitest, Playwright). Inherits global governance from [../AGENTS.md](../AGENTS.md).

---

## 1. SPA Structure & State Boundaries

- **Decoupled View Panels (`src/components/`):** Keep views modular and free of pass-through wrapper bloat:
  - `TopNavBar` — navigation tabs (`Találatok`, `Kedvencek`, `Archívum`, `Piaci Elemzés`), DB status telemetry, reset, diagnostics trigger.
  - `FilterSidebar`, `CollapsedFilterSummary`, `SearchPresetsBar` — city/region selection, saved presets CRUD, property type tabs, and `AreaStepper` / `PriceStepper` built on the shared `NumericStepper` primitive.
  - `ListingsPanel`, `BulkActionBar`, `PropertyCard`, `PropertyDetailsDrawer` — virtualized/paginated views, sort options, multi-source agency drawer, hide/restore/viewed actions, and manual cluster merge/split (`useDedupActions`).
  - `MarketAnalyticsPanel` — KPI cards, Ft/m² and price distribution histograms (`buildHistogramBins`), city comparison charts, price-drop & bargain tables.
  - `DiagnosticsModal` & `IngatlanComImportModal` — per-portal scrape telemetry and offline Ingatlan.com HTML import workflow.
- **State Ownership:** UI/filter preferences live in Zustand (`src/store/`), server cache & mutations in TanStack Query (`src/hooks/`), and typed HTTP calls in `openapi-fetch` (`src/api/client.ts`).

---

## 2. Mandatory Domain & Contract Invariants (ESLint & CI Enforced)

1. **Multi-Source Cluster Pricing Invariant (`no-restricted-syntax`):**
   - Deduplicated `IngatlanItem` clusters aggregate multiple portal listings. **Never** access or destructure `item.priceInfo.amountHuf` or `item.detailsInfo.pricePerSquareMeter` directly in `src/components/`, `src/hooks/`, `src/utils/listingFilters.ts`, or `src/utils/marketAnalytics*.ts`.
   - Always compute prices through `getEffectivePrice(item)` and `getEffectiveSqmPrice(item)` from `src/utils/formatters.ts`.
2. **Safe External URL Opening:**
   - Direct `window.open` calls are forbidden (`no-restricted-properties` + `validate-skills.sh`). Always use `openExternalUrl` from `src/utils/formatters.ts` (enforces protocol validation and `noopener,noreferrer`).
3. **OpenAPI Type Derivation (`generated-api.ts`):**
   - `src/types/generated-api.ts` is auto-generated via `npm run generate-api` from [../openapi/api-spec.yaml](../openapi/api-spec.yaml) — never edit it manually.
   - Every handwritten file in `src/types/*.ts` **must** derive domain/DTO types from `components['schemas']` in `generated-api.ts` (verified by `validate-skills.sh`).

---

## 3. Strict Type-Safety & Clean Code Limits

- **Zero Suppressions & Unchecked Casts:**
  - `any`, `@ts-ignore`, `@ts-nocheck`, `@ts-expect-error`, and double type assertions (`as unknown as T`) are strictly banned across `src/` and `e2e/` (see [../docs/architecture/type-safety/allowlist.md](../docs/architecture/type-safety/allowlist.md)). Use runtime type guards (e.g., Recharts payload guards) or Zod schemas at boundaries.
  - Use explicit type-only imports (`import type { ... }`). Keep `"e2e"` in `tsconfig.json` `include` so `npm run typecheck` (`tsc --noEmit`) covers both app and Playwright code.
- **ESLint Complexity & File-Size Gates (`eslint.config.js`, `--max-warnings 0`):**
  - `max-lines <= 350` (skipping blank lines and comments), `complexity <= 15`, `max-depth <= 4`, `max-params <= 5`.
  - `no-console` allows only `console.warn` and `console.error`. Styling uses light-only Apple Liquid Glass Tailwind v4 tokens.

---

## 4. Accessibility (WCAG 2.2 AA) & Hermetic Testing

- **Accessible Micro-Interactions (WCAG 2.2 AA):** Use semantic HTML (`<button>`, `<nav>`, `<main>`, `<form>`), contrast ≥ `4.5:1` (UI/focus ≥ `3:1`), explicit labels (`<label htmlFor>` / `aria-label`, `aria-hidden="true"` on decorative icons), and live regions (`role="alert"` / `role="status"`). Status/category indicators (`<PropertyTypeBadge />`, `<BargainBadge />`, `<QualityScoreShield />`) must include explicit text/labels rather than color alone. Manage floating popovers and drawers with keyboard Escape support, focus restoration, and `useOutsideDismiss`.
- **Deterministic Offline Tests:**
  - **Unit & Component (`npm run test`):** Vitest + JSDOM + React Testing Library under `src/test/`. Reuse shared Object Mother factories in `src/test/testFixtures.ts` instead of ad-hoc inline mock objects.
  - **Browser E2E (`npm run test:e2e`):** Playwright tests in `e2e/` running deterministically against mocked/local endpoints without external portal network traffic.
