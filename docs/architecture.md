# Ingatlan Kereső — Architecture Reference

**Stack:** Java 25 LTS, Spring Boot 4.2, Spring Data JPA (H2 dev / PostgreSQL 17 Docker), React 19, TypeScript 5.9, Tailwind CSS v4, Vite 8, Nginx, Docker Compose.

## 1. 4-Layer Backend Architecture (ArchUnit-Enforced)

Unidirectional flow — lower layers never import `web`, `config`, or `presentation`:
1. **Presentation & Web (`web`, `presentation`, `config`):** Headless JSON REST API (`RestApiController`, `DedupController`, `GlobalExceptionHandler`), `DashboardPresentationService`, `DedupPresentationService`, MapStruct `PresentationMapper`, `WebCorsConfig`, `SecurityHeadersFilter`. OpenAPI contract: `openapi/api-spec.yaml` (26 paths, verified by `OpenApiSpecIntegrityTest`).
2. **Core & Model (`core`, `core.dedup`, `core.normalization`, `model`):** `SearchExecutionEngine`, `ParallelPortalScrapeExecutor` (Java 25 Virtual Threads; 15s portal / 120s `ingatlancom` sidecar timeout), `ListingNormalizer`, `PropertyFilterEngine`, `DeduplicationEngine`, `DataQualityEngine`, `MarketAnalyticsEngine`, `PersistedFallbackMerger`, `IngatlanComHtmlImportService`.
3. **Portal Layer (`portal`, `portal.*`, `portal.sidecar`):** Pluggable `AbstractAdapterPortalEngine` beans (`dh`, `oc`, `jofogas`, `koltozzbe`, `ingatlanbazar`, `ingatlancom` + Node.js Playwright sidecar `tools/sidecar-playwright.mjs`). Isolated from `core` and `persistence`.
4. **Persistence (`persistence.*`):** Abstracted behind `ListingStorage`, `ConfigStorage`, and `DedupOverrideStorage` (`JpaIngatlanStorage`, `JpaDedupOverrideStorage`).

- **Leaf utilities (`common`):** `HttpFetcher` (single SSRF-protected `Jsoup.connect` sink), `PropertyParser`, `SlugUtils`, `CityUtils`, `JsonSupport`.
- **Mapping & Immutability:** Lombok `@Getter`/`@Builder`/`@NoArgsConstructor` (no `@Data`, `@ToString`, `@EqualsAndHashCode`, `@SneakyThrows`), MapStruct with `ReportingPolicy.ERROR`, read-only DTOs without `@Setter`.

## 2. 3-Tier Domain & Persistence

- **Hierarchy:** `Property` (canonical physical property, `minActivePriceHuf`) → 1:N `SourceListing` (`ACTIVE`/`INACTIVE`) → 1:N `ListingObservation` (`NEW`, `UNCHANGED`, `PRICE_CHANGED`, `RELISTED`).
- **Modes:** Local dev uses H2 (`./data/ingatlanok_jpa`, `ddl-auto: update`), Docker Compose uses PostgreSQL 17 (`postgres_data` volume), tests use in-memory H2 (`create-drop`).
- **Schema evolution:** Never drop/rename columns or narrow types; new columns must be nullable or have defaults (`JpaSchemaIntegrityTest`).

## 3. Core Business Logic

- **Normalization (`ListingNormalizer`):** Maps portal types/titles to canonical `PropertyType` (`LAKAS`, `HAZ`, `TELEK`, `GARAZS`, `IPARI_KERESKEDELMI`, `EGYEB_ISMERETLEN`) with Hungarian Unicode word boundaries.
- **Deduplication (`DeduplicationEngine`):** O(1) URL merge → multi-signal clustering (city, type, area ±5% / ±6% for `HAZ`, rooms, price ±20%, conflict detectors) + persisted `FORCE_SPLIT`/`FORCE_MERGE` overrides → consolidated card with lowest active price.
- **Analytics (`MarketAnalyticsEngine`):** Deduplicated median Ft/m² with strict residential vs. plot (`TELEK`) separation, minimum sample size `N >= 5`, and bargain detection (`>= 20%` below median).
- **Quality (`DataQualityEngine`):** 0–100 score across 10 rules; listings `< 70` are quarantined from median calculations.

## 4. Frontend SPA (`frontend/`)

- Decoupled panels (`TopNavBar`, `FilterSidebar`, `ListingsPanel`, `MarketAnalyticsPanel`, `DiagnosticsModal`, `IngatlanComImportModal`) with Zustand + TanStack Query.
- All API types in `frontend/src/types/` derive from `generated-api.ts` (`openapi/api-spec.yaml`).
- Cluster pricing must always use `getEffectivePrice(item)` and `getEffectiveSqmPrice(item)` from `frontend/src/utils/formatters.ts`.

## 5. Security, Testing & Regression Protection

- **AppSec:** Default `127.0.0.1` binding (`0.0.0.0` in Docker), loopback CORS, CSP/security headers, single-point SSRF host allowlist in `HttpFetcher`, 5 MB limit on manual HTML import, zero `synchronized` in virtual-thread paths.
- **Verification:** Offline hermetic tests (JaCoCo ≥ 80%, Checkstyle, ArchUnit `ArchitectureRulesTest`), frontend typecheck/ESLint/Vitest/Playwright E2E, and `scripts/validate-skills.sh`.
- **Regression Test First & Golden Datasets:** Any business-logic change requires a failing offline test first (RED → GREEN), validated against read-only fixtures in `src/test/resources/fixtures/golden/business-regression-dataset.json` and `src/test/resources/fixtures/golden/portals/<portalId>/` (`source.html`/`.json`, `metadata.json`, `expected.json`).
- **Related:** [CONTRIBUTING.md](../CONTRIBUTING.md) · [Type-Safety Allowlist](architecture/type-safety/allowlist.md)
