# Ingatlan Kereső — Gemini Engineering Directives (`gemini.md`)

Single source of truth for AI-assisted development in **ingatlan-kereso**. Authoritative architecture reference: [docs/architecture.md](docs/architecture.md).

---

## 1. Stack & Layer Boundaries

- **Backend:** Java 25 LTS, Spring Boot 4.1.2, Virtual Threads (`spring.threads.virtual.enabled=true`), Spring Data JPA (embedded H2 for dev/CLI, PostgreSQL 17 for Docker Compose), headless JSON REST API (`src/main/java/ingatlanok/`).
- **Frontend:** React 19, TypeScript 5.9, Tailwind CSS v4, Vite, Zustand, TanStack Query, Recharts (`frontend/src/`).
- **4-Layer Unidirectional Flow (ArchUnit-enforced):** `web/` & `config/` & `presentation/` → `core/` → `portal/` (`tools/` Playwright sidecar) → `persistence/` (behind `ListingStorage`, `ConfigStorage`, `DedupOverrideStorage`). Lower layers never import `presentation/`, `web/`, or `config/`.
- **OpenAPI Contract:** `openapi/api-spec.yaml` is the single source of truth. Any DTO change in `presentation/` or `web/` must update `openapi/api-spec.yaml` and regenerate `frontend/src/types/generated-api.ts` via `npm run generate-api` (from `frontend/`). Never hand-edit `generated-api.ts` or hand-duplicate DTO interfaces in `frontend/src/types/`.

---

## 2. Verification Commands (Use Before Pushing)

- **Fast token-efficient check:** `bash scripts/ai-verify.sh [--backend | --frontend | --all]`
- **Full backend gate (JaCoCo >= 80%, target >= 82%):**
  `./gradlew checkstyleMain checkstyleTest test jacocoTestReport jacocoTestCoverageVerification check bootJar`
- **Full frontend gate:**
  `cd frontend && npm run generate-api && npm run typecheck && npm run lint && npm run test && npm run build`
- **Guardrails & PR compliance gate:** `bash scripts/validate-skills.sh -v`

*Note:* Javac (`-Werror -Xlint`), Checkstyle, ArchUnit, ESLint (`--max-warnings 0`), and TypeScript enforce formatting, file/method length, Lombok/MapStruct rules, and type-safety automatically. Rely on these gates instead of guessing rules; reuse `TestFixtures.java` and `frontend/src/test/testFixtures.ts` for offline deterministic tests.

---

## 3. Mandatory Domain & Engineering Invariants

1. **Multi-Source Cluster Invariant (Frontend):** Never read `item.priceInfo.amountHuf` or `item.detailsInfo.pricePerSquareMeter` directly. Always use `getEffectivePrice(item)` and `getEffectiveSqmPrice(item)` from `frontend/src/utils/formatters.ts`. Use `openExternalUrl` instead of `window.open`.
2. **Cross-Portal Fix Consistency:** When fixing a scraping, pagination, URL-building, or parsing defect in one portal (`dh`, `oc`, `jofogas`, `koltozzbe`, `ingatlanbazar`, `ingatlancom`), audit all 6 portals and apply the fix uniformly. Route all external HTTP calls through `HttpFetcher` (SSRF isolation).
3. **Multi-City & Partial Failure Resilience:** Portal failures or WAF challenges (`PARTIAL_SUCCESS`, `TOTAL_FAILURE`, `BOT_PROTECTED`) must degrade gracefully without throwing unhandled exceptions or false-empty views.
4. **Java 25 Concurrency & Type-Safety:** Zero `synchronized` in `src/main/java/ingatlanok/` (prevents virtual thread pinning). No `@Data`, `@EqualsAndHashCode`, `@ToString`, `@SneakyThrows`, `@SuppressWarnings`, `Class.forName`, raw `Object[]` JPA projections, `any`, `@ts-ignore`/`@ts-expect-error`, or `as unknown as T`. Any unavoidable exception must be registered in [docs/architecture/type-safety/allowlist.md](docs/architecture/type-safety/allowlist.md). No `app.test-mode` branching outside `HttpFetcher.java`.
5. **Regression Test First:** Before fixing business-logic bugs (deduplication, price parsing, medians, bargains, quality scoring), write a failing offline test first (Red), then apply the minimal fix (Green). Reference: [docs/business-logic-regression.md](docs/business-logic-regression.md).

---

## 4. Git, PR & Non-Tampering Governance

- **Branches:** Always branch from `develop` as `ik-<issue-number>`. Never push directly to `main` or `develop`. Never run `gh pr merge` (human owner merges).
- **Commits & PRs:** Conventional Commit subjects/titles. PR descriptions must be concise Hungarian UTF-8 (no BOM, via `--body-file`) with exactly the 2 required sections (`## 🎯 Miért készült?`, `## 🛠️ Mit módosít / Mit javít?`) and `Closes #<id>` / `Fixes #<id>`. Issues must follow `.github/ISSUE_TEMPLATE/`.
- **Anti-Scope-Creep:** Modify only what directly satisfies the target issue's acceptance criteria. Log out-of-scope improvements as separate issue proposals.
- **Self-Check Non-Tampering:** Never disable, weaken, or bypass verification gates (`build.gradle.kts`, `config/checkstyle/`, `frontend/eslint.config.js`, `frontend/tsconfig.json`, `ArchitectureRulesTest.java`, `scripts/validate-skills.sh`, `scripts/verify-pr-compliance.mjs`, `.github/workflows/*`, `docs/architecture/type-safety/allowlist.md`, `.github/CODEOWNERS`).

---

## 5. Lean Gemini Agent Policy

- **Single-Agent Default:** Complete tasks directly in the main context to avoid redundant token overhead.
- **Targeted Delegation Only:**
  - Broad read-only codebase exploration: built-in `research` subagent with `model: flash`.
  - Independent pre-PR audit for large or high-risk changes: `.agents/agents/pr-reviewer/agent.md` (`pr-reviewer`, read-only).
