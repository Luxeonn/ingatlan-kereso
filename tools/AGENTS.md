# Playwright Sidecar Engineering Directives (`tools/AGENTS.md`)

Scoped rules for `tools/` (`sidecar-playwright.mjs`, `sidecar-playwright.test.mjs`, Node.js ESM + `playwright-core`). Inherits global governance from [../AGENTS.md](../AGENTS.md) and scraper rules from [../src/AGENTS.md](../src/AGENTS.md).

---

## 1. Purpose & Java Integration Contract

- `tools/sidecar-playwright.mjs` is an on-demand, stateless CLI helper invoked by `SidecarCliExecutor` → `IngatlanComSidecarStrategy` (`src/main/java/ingatlanok/portal/sidecar/` and `portal/ingatlancom/`) to extract `ingatlan.com` search results using headless Chromium (`--headless=new`) when standard HTTP/TLS requests encounter Cloudflare challenges.
- **CLI Interface (`parseArgs`):** Supports `--portal` (`ingatlancom`), `--city`, `--type` (`lakas`, `haz`, `telek`, `garazs`, `nyaralo`, `iroda`, `osszes`), `--min-price`, `--max-price`, `--min-area`, `--max-area`, `--max-pages` (default `20`), and `--timeout-ms` (default `125000`). Keep CLI flags and slug generation (`buildSearchUrl`) synchronized with `SidecarCliExecutor.java`.

---

## 2. Stdout JSON Protocol, Timeouts & 0-Crash Fallback

- **Strict `stdout` Cleanliness:** Normal execution must emit **only** a single valid JSON object on `stdout` matching Java `SidecarResponse` (`portalId`, `status`, `items`, `errorMessage`, `elapsedMs`, `pagesProcessed`, `stopReason`). Never write unstructured `console.log` diagnostics to `stdout` (use `stderr` if diagnostic output is strictly required), as `SidecarCliExecutor` parses `stdout` directly.
- **Bounded Execution & Partial Results:** Respect `--timeout-ms` as a soft deadline (`SidecarCliExecutor` bounds child waits to 25–105s within the 120s `ingatlancom` scrape budget). On deadline expiry or mid-pagination block, close the browser cleanly and return already collected items rather than hanging or exiting with an unhandled rejection.
- **Graceful WAF Degradation:** When Cloudflare/turnstile challenges block access, return a structured status (`BOT_PROTECTED` / `FAILED` with `errorMessage`) — never attempt to solve or bypass CAPTCHAs/anti-bot challenges. The backend automatically degrades to Jsoup fallback, direct search links, and offline HTML import (`POST /api/portals/ingatlancom/import-html`).

---

## 3. Security, Container Runtime & Verification

- **SSRF Containment:** Restrict navigation strictly to `https://ingatlan.com` (`/lista/...`). Never accept arbitrary target origins via CLI flags.
- **Minimal Dependencies & Docker Compatibility:** Keep `tools/package.json` minimal (`playwright-core` only; install via `cd tools && npm ci`) and honor `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH` (used in the Alpine Docker image by non-root `appuser` with `/usr/bin/chromium-browser`).
- **Offline Unit Verification:** Cover any change to CLI parsing, URL slug building, DOM card extraction, pagination stop reasons, or timeout handling with deterministic offline tests in `tools/sidecar-playwright.test.mjs` and run:
  `node --test tools/sidecar-playwright.test.mjs`
