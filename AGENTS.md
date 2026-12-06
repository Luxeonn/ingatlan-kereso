# Ingatlan Kereső — AI Agent Engineering Directives (`AGENTS.md`)

Tool-agnostic root rulebook for AI coding agents working in **ingatlan-kereso**. Authoritative system specification: [docs/architecture.md](docs/architecture.md).

---

## 1. System Overview & Hierarchical Rule Map

**ingatlan-kereso** is a Hungarian real-estate aggregation, market-intelligence, and bargain-detection platform:
- **Parallel Multi-Portal Scraping:** Collects listings across 6 national portals (`dh`, `oc`, `jofogas`, `koltozzbe`, `ingatlanbazar`, `ingatlancom`) on Java 25 Virtual Threads with an on-demand Node.js Playwright sidecar and manual HTML import fallback for WAF-protected sources.
- **Normalization & Cross-Portal Deduplication:** Maps heterogeneous listings to canonical `PropertyType` values, clusters identical physical properties across portals via multi-signal heuristics (honoring persisted `FORCE_SPLIT` / `FORCE_MERGE` overrides), and surfaces the lowest active market price (`minActivePriceHuf`).
- **3-Tier Persistence & Time-Series Tracking:** Tracks `Property` → `SourceListing` → `ListingObservation` snapshots, price drops, status transitions, viewed/hidden states, and saved search presets in embedded H2 (dev/CLI) or PostgreSQL 17 (Docker Compose).
- **Market Analytics & Data Quality:** Scores listings on a 0–100 scale (`DataQualityEngine`), quarantines suspicious outliers (`< 70`), computes segregated residential vs. plot median Ft/m² (`MarketAnalyticsEngine`), and flags bargains priced `>= 20%` below city/type medians in an autonomous React 19 SPA.

### Scoped Directory Rulebooks (Loaded On-Demand by Path)

To preserve context budget, detailed layer invariants are partitioned into directory-scoped `AGENTS.md` files. Do **not** create duplicate `GEMINI.md` files in the repository:

| Scope | Rule File | Responsibility |
| :--- | :--- | :--- |
| **Repository Root** | `AGENTS.md` *(this file)* | Architecture overview, OpenAPI contract, verification gates, Git/PR/Non-Tampering governance, delegation policy |
| **Backend & Domain** | [src/AGENTS.md](src/AGENTS.md) | Java 25 / Spring Boot 4.2, 4-layer ArchUnit boundaries, 3-tier JPA storage, business engines, 6-portal scraper & SSRF rules, Regression Test First |
| **Frontend SPA** | [frontend/AGENTS.md](frontend/AGENTS.md) | React 19 / TypeScript 5.9 / Tailwind CSS v4, OpenAPI schema derivation, multi-source cluster price invariants, state, WCAG 2.2 AA, Vitest & Playwright |
| **Playwright Sidecar** | [tools/AGENTS.md](tools/AGENTS.md) | Node.js `sidecar-playwright.mjs` CLI contract, `ingatlan.com` WAF resilience, timeout bounds, stdout JSON schema |

---

## 2. Architecture & Cross-Stack OpenAPI Contract

- **4-Layer Unidirectional Backend Flow (ArchUnit-Enforced):** `web/` & `config/` & `presentation/` → `core/` → `portal/` (`tools/` sidecar) → `persistence/` (behind `ListingStorage`, `ConfigStorage`, `DedupOverrideStorage`). Lower layers never import `presentation/`, `web/`, or `config/`.
- **Headless API + Autonomous SPA:** Spring Boot serves pure JSON (`/api/*`) on Virtual Threads; React 19 SPA is served independently via Vite (dev `:5173`) or Nginx (Docker `:8080`).
- **OpenAPI Single Source of Truth:** [openapi/api-spec.yaml](openapi/api-spec.yaml) governs all 26 REST paths (`OpenApiSpecIntegrityTest`). Any DTO or endpoint change in `presentation/` or `web/` **must** update `openapi/api-spec.yaml` and regenerate `frontend/src/types/generated-api.ts` via `cd frontend && npm run generate-api`. Never hand-edit `generated-api.ts` or duplicate DTO interfaces in `frontend/src/types/`.

---

## 3. Verification Commands (Run Before Pushing)

- **Fast token-efficient check (preferred during iteration):**
  `bash scripts/ai-verify.sh [--backend | --frontend | --all]`
- **Full backend gate (Checkstyle, ArchUnit, JUnit 5, JaCoCo >= 80%, target >= 82%):**
  `./gradlew checkstyleMain checkstyleTest test jacocoTestReport jacocoTestCoverageVerification check bootJar`
- **Full frontend gate (OpenAPI sync, TypeScript, ESLint 0 warnings, Vitest, Vite build):**
  `cd frontend && npm run generate-api && npm run typecheck && npm run lint && npm run test && npm run build`
- **Sidecar unit tests (when touching `tools/` or `portal/sidecar/`):**
  `node --test tools/sidecar-playwright.test.mjs`
- **Governance, guardrails & PR compliance gate:**
  `bash scripts/validate-skills.sh -v`
  `node scripts/verify-pr-compliance.mjs --body-file pr_body.md --diff-base origin/develop -v`

---

## 4. Git, PR & Non-Tampering Governance

- **Branching:** Always branch from `develop` using `ik-<issue-number>` (see [CONTRIBUTING.md](CONTRIBUTING.md)). Never push directly to `main` or `develop`. Never run `gh pr merge` (the human repository owner merges).
- **Commits & Pull Requests:** Use English Conventional Commit subjects/titles. PR descriptions must be concise Hungarian UTF-8 (no BOM, passed via `--body-file`) following [.github/pull_request_template.md](.github/pull_request_template.md) with both mandatory sections (`## 🎯 Miért készült?`, `## 🛠️ Mit módosít / Mit javít?`) and a closing link (`Closes #<id>` or `Fixes #<id>`). Reference: [docs/pr-compliance.md](docs/pr-compliance.md).
- **Anti-Scope-Creep:** Modify only what directly satisfies the target issue's acceptance criteria. Log out-of-scope improvements as separate issue proposals following `.github/ISSUE_TEMPLATE/`.
- **Type-Safety Waiver Registry:** Ad-hoc suppressions (`@SuppressWarnings`, `@ts-ignore`, `@ts-expect-error`, `any`, `as unknown as T`) are forbidden. Any unavoidable exception requires registration in [docs/architecture/type-safety/allowlist.md](docs/architecture/type-safety/allowlist.md) with explicit owner review (`@Luxeonn`).
- **Self-Check Non-Tampering:** Never disable, weaken, or bypass verification gates (`build.gradle.kts`, `config/checkstyle/`, `frontend/eslint.config.js`, `frontend/tsconfig.json`, `ArchitectureRulesTest.java`, `scripts/validate-skills.sh`, `scripts/verify-pr-compliance.mjs`, `.github/workflows/*`, `docs/architecture/type-safety/allowlist.md`, `.github/CODEOWNERS`, `AGENTS.md`, `src/AGENTS.md`, `frontend/AGENTS.md`, `tools/AGENTS.md`).

---

## 5. Agent Execution & Delegation Policy

- **Single-Agent Default:** Execute implementation tasks directly in the main agent context to avoid unnecessary token overhead.
- **Targeted Delegation Only:**
  - Broad read-only codebase discovery: use the `research` subagent (`flash` model).
  - Pre-PR audit on large or high-risk diffs: invoke [.agents/agents/pr-reviewer/agent.md](.agents/agents/pr-reviewer/agent.md) (`pr-reviewer`, read-only), which reports using `[FINDING]`, `[NO_FINDING]`, `[NOT_APPLICABLE]`, or `[NOT_VERIFIED]`.
- **Mandatory Adversarial Self-Review:** Before opening a PR, audit your own diff against multi-source cluster pricing, multi-city partial-failure resilience, end-to-end OpenAPI traceability, and offline test / virtual-thread invariants ([docs/pr-compliance.md](docs/pr-compliance.md)).
