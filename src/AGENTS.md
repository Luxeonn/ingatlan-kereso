# Backend, Domain, Scrapers & Persistence Directives (`src/AGENTS.md`)

Scoped rules for `src/main/` and `src/test/` (Java 25 LTS, Spring Boot 4.2.0, Spring Data JPA, Jsoup, MapStruct, Lombok, JUnit 5, ArchUnit). Inherits global governance from [../AGENTS.md](../AGENTS.md).

---

## 1. 4-Layer Boundaries (`ArchitectureRulesTest`)

Strict top-down dependency flow across `ingatlanok.*` (21 bytecode rules enforced by `ArchitectureRulesTest` and `ArchitectureRulesNegativeTest`):

1. **Layer 1 — Presentation, Web & Config (`presentation/`, `web/`, `config/`):**
   - `RestApiController` and `DedupController` reside strictly in `web/`, return strongly typed DTOs (never `Map<String, Object>` or `ResponseEntity<?>`), and delegate exclusively to `DashboardPresentationService` / `DedupPresentationService` (never importing `core` engines directly).
   - `GlobalExceptionHandler` maps validation and runtime errors to structured `ApiErrorResponse`. `SecurityHeadersFilter` and `WebCorsConfig` enforce loopback CORS, CSP, and defensive headers.
2. **Layer 2 — Core Domain & Business Logic (`core/`, `core.dedup/`, `core.normalization/`, `model/`):**
   - `SearchExecutionEngine`, `ParallelPortalScrapeExecutor`, `ListingNormalizer`, `ListingValidator`, `PropertyFilterEngine`, `DeduplicationEngine`, `DataQualityEngine`, `MarketAnalyticsEngine`, `PersistedFallbackMerger`, `IngatlanComHtmlImportService`.
   - Never imports `presentation`, `web`, `config`, Spring Web/Servlet APIs, or JPA entities/repositories.
3. **Layer 3 — Pluggable Portal Scrapers (`portal/`, `portal.<id>/`, `portal.sidecar/`):**
   - Concrete scrapers (`dh`, `oc`, `jofogas`, `koltozzbe`, `ingatlanbazar`, `ingatlancom`) extend `AbstractAdapterPortalEngine` as `@Component` beans auto-discovered by `PortalEngineRegistry`.
   - Isolated from both `core` and `persistence`; uses `RawListingNormalizer` and `SidecarCliExecutor`.
4. **Layer 4 — Decoupled 3-Tier Persistence (`persistence/`):**
   - Exposed exclusively via `ListingStorage`, `ConfigStorage`, and `DedupOverrideStorage`. `JpaIngatlanStorage`, `JpaDedupOverrideStorage`, entities, mappers, and Spring Data repositories never leak outside `persistence`.
5. **Leaf Utilities (`common/`):**
   - `HttpFetcher`, `PropertyParser`, `CityUtils`, `SlugUtils`, `JsonSupport` remain independent of higher layers.

---

## 2. Business-Logic Invariants & Regression Test First

Before modifying deduplication, price/area parsing, normalization, medians, bargains, or quality scoring, follow the mandatory **Red → Green** cycle in [../docs/business-logic-regression.md](../docs/business-logic-regression.md): write a failing offline test first, prove failure, then apply the minimal fix against the golden datasets (`src/test/resources/fixtures/golden/`).

- **Canonical Normalization (`ListingNormalizer`):** Maps heterogeneous inputs to `PropertyType` (`LAKAS`, `HAZ`, `TELEK`, `GARAZS`, `IPARI_KERESKEDELMI`, `EGYEB_ISMERETLEN`) using Unicode-aware `(?iuU)` regexes and accessory negative lookaheads `(?!val|vel)` so *"lakás garázzsal"* stays `LAKAS`.
- **Multi-Signal Deduplication (`DeduplicationEngine`, `core.dedup.*`):**
  1. `O(1)` normalized URL merge.
  2. Cross-portal clustering within normalized city + `PropertyType` (`LAKAS`, `HAZ`, `TELEK`): area tolerance `<= 5%` (`<= 6%` for `HAZ`), room tolerance `<= 0.5` (adaptive on `>= 120 m²`), price band `<= 20%` (`<= 1%` with corroborating title/image when area is missing), guarded by district, street, construction-type, floor, and condition conflict detectors plus persisted `FORCE_SPLIT` / `FORCE_MERGE` overrides (`DedupOverrides`).
  3. Cluster consolidation (`ClusterConsolidationHelper`) selects `minActivePriceHuf` as primary price while preserving all `sourceListings` and inheriting missing metadata (`newConstruction`, area, rooms, thumbnail).
- **Data Quality & Market Medians (`DataQualityEngine`, `MarketAnalyticsEngine`):**
  - 0–100 score across 10 rules; listings scoring `< 70` are quarantined from statistical aggregations.
  - Segregates residential (`LAKAS`, `HAZ`) and plot (`TELEK`) Ft/m² medians — never blend them.
  - Requires `MIN_SAMPLE_SIZE = 5` (`insufficientData = true` when `< 5`). Bargains require `pctBelow >= 20.0%`, valid segment median, and `qualityScore >= 70`.

---

## 3. Cross-Portal Scraping, Resilience & AppSec

- **6-Portal Audit Rule:** When fixing a URL builder, pagination stop condition, price/room parser, or timeout bug in one portal (`dh`, `oc`, `jofogas`, `koltozzbe`, `ingatlanbazar`, `ingatlancom`), audit all 6 portals and `PortalGoldenDatasetRegressionTest` fixtures (`src/test/resources/fixtures/golden/portals/<portalId>/`) for the same defect.
- **Single-Point SSRF Isolation:** Every outbound HTTP call must route through `HttpFetcher`. Direct `Jsoup.connect` calls and `app.test-mode` checks outside `HttpFetcher.java` are strictly forbidden and blocked by CI. `IngatlanComHtmlImportService` parses user-pasted HTML strictly offline (5 MB limit, `ingatlan.com` host validation).
- **Multi-City & Partial Failure Resilience:** Wrap portal/WAF errors in `PortalScrapeResult` (`SUCCESS`, `EMPTY`, `BOT_PROTECTED`, `SPA_FALLBACK`, `FAILED`). Standard portal timeout is 15s; `ingatlancom` sidecar budget is 120s. Never let one failing city or portal abort sibling scrapes or wipe persisted history (`PersistedFallbackMerger`).

---

## 4. Java 25 Concurrency, Type-Safety, Mapping & JPA Rules

- **Virtual Thread Non-Pinning:** `spring.threads.virtual.enabled=true` and `Executors.newVirtualThreadPerTaskExecutor()` power request handling and parallel scraping. Zero `synchronized` keywords are permitted anywhere in `src/main/java/ingatlanok/` (use lock-free structures or `ReentrantLock` if locking is unavoidable).
- **Zero-Tolerance Type Safety (`javac -Werror -Xlint`, Checkstyle):**
  - Forbidden in production code: `@SuppressWarnings`, `Class.forName`, raw types, `Object[]` JPA projections (use typed Java `record` projections such as `PortalCountProjection`, `CityCountProjection`), and stringly-typed closed sets (use `@Enumerated(EnumType.STRING)` enums on entities). See [../docs/architecture/type-safety/allowlist.md](../docs/architecture/type-safety/allowlist.md).
  - Prefer Java `record` for immutable DTOs and value carriers. Allowed Lombok annotations: `@Getter`, `@Builder`, `@NoArgsConstructor` / `@AllArgsConstructor` / `@RequiredArgsConstructor` (never `@Data`, `@EqualsAndHashCode`, `@ToString`, `@SneakyThrows`, and never `@Setter` on read-only DTOs).
  - Cross-layer mappers (`JpaEntityMapper`, `PresentationMapper`, `SearchPresetMapper`) must use MapStruct with `componentModel = "spring"` and `unmappedTargetPolicy = ReportingPolicy.ERROR`.
- **Safe JPA Schema Evolution (`JpaSchemaIntegrityTest`):** Dev (H2 file) and prod (PostgreSQL 17) run with Hibernate `ddl-auto: update`. Never drop, rename, or narrow existing columns; new columns must be `nullable = true` or define explicit defaults.
- **Modularity & Hermetic Tests:** Keep Java files `<= 450` lines with 2-space indentation (`config/checkstyle/checkstyle.xml`). Tests run 100% offline on in-memory H2 (`create-drop`) with `WARN` logging (`logback-test.xml`) and shared builders in `TestFixtures.java` (JaCoCo gate `>= 80%`, target `>= 82%`).
