# Közreműködői útmutató

## 1. Branch és commit szabályok
- Közvetlen push a `main` és `develop` ágakra tilos; minden fejlesztés `develop`-ról induló `ik-<issue-szám>` ágon készül (`git worktree add -b ik-<id> ../worktrees/ik-<id> develop`).
- Commit üzenetek és PR címek: angol **Conventional Commits** (`<type>(<scope>): <description>`).

## 2. Kötelező helyi ellenőrzések
```bash
# Gyors összefoglaló
bash scripts/ai-verify.sh --all

# Teljes backend (Checkstyle, ArchUnit, JUnit 5, JaCoCo >= 80%)
./gradlew checkstyleMain checkstyleTest test jacocoTestReport jacocoTestCoverageVerification check bootJar

# Teljes frontend (OpenAPI, TypeScript, ESLint, Vitest, build, E2E)
cd frontend && npm run generate-api && npm run typecheck && npm run lint && npm run test && npm run build

# Governance és PR-megfelelőség
bash scripts/validate-skills.sh -v
node scripts/verify-pr-compliance.mjs --body-file pr_body.md --diff-base origin/develop -v
```

## 3. Pull Request és biztonság
- **PR leírás:** Tömör magyar szöveg (UTF-8, BOM nélkül) a [`.github/pull_request_template.md`](.github/pull_request_template.md) két szekciójával (`## 🎯 Miért készült?`, `## 🛠️ Mit módosít / Mit javít?`) és `Closes #<id>` hivatkozással. DTO módosításkor frissítsd az [`openapi/api-spec.yaml`](openapi/api-spec.yaml) és `frontend/src/types/generated-api.ts` fájlokat.
- **Merge:** Saját PR merge-elése (`gh pr merge`) tilos.
- **Kötelező önellenőrzés (PR előtt):** (1) multi-source árképzés csak `getEffectivePrice`/`getEffectiveSqmPrice` segítségével, (2) többvárosos / részleges portálhiba hibatűrő kezelése, (3) végpont-DTO ↔ OpenAPI ↔ `generated-api.ts` szinkron, (4) offline tesztek és nulla `synchronized` a produkciós Java kódban.
- **AppSec:** Kimenő portál HTTP hívások kizárólag a [`HttpFetcher`](src/main/java/ingatlanok/common/HttpFetcher.java)-en át mehetnek. Sérülékenységet ne nyilvános issue-ban jelents — lásd: [`SECURITY.md`](SECURITY.md).
