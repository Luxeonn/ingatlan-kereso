# Biztonsági irányelvek

## Támogatott ágak és bejelentés
- **Támogatott:** `develop`, `main`.
- **Sérülékenység jelentése (tilos nyilvános issue-ban):** Privát [Security Advisories](https://github.com/Luxeonn/ingatlan-kereso/security/advisories) űrlapon vagy közvetlenül `@Luxeonn`-nál (visszaigazolás 48 órán belül).

## AppSec védelmek
- **Hálózat és HTTP:** Loopback kötés (`127.0.0.1` az [`application.yml`](src/main/resources/application.yml)-ben), loopback CORS ([`WebCorsConfig`](src/main/java/ingatlanok/config/WebCorsConfig.java)), CSP/biztonsági fejlécek ([`SecurityHeadersFilter`](src/main/java/ingatlanok/config/SecurityHeadersFilter.java), [`frontend/nginx.conf`](frontend/nginx.conf)), egységes hibakezelés ([`GlobalExceptionHandler`](src/main/java/ingatlanok/web/GlobalExceptionHandler.java)).
- **Scraping és SSRF:** Egyetlen kimenő HTTP pont ([`HttpFetcher`](src/main/java/ingatlanok/common/HttpFetcher.java)) portál host-engedélylistával, 15s timeouttal és rate-limit/circuit-breaker védelemmel. Bemenet-tisztítás: [`SlugUtils`](src/main/java/ingatlanok/common/SlugUtils.java), [`CityUtils`](src/main/java/ingatlanok/common/CityUtils.java), [`PropertyParser`](src/main/java/ingatlanok/common/PropertyParser.java). Kézi HTML-import korlát: max. 5 MB, csak `ingatlan.com` hoszt ([`IngatlanComHtmlImportService`](src/main/java/ingatlanok/core/IngatlanComHtmlImportService.java)).
- **Frontend és konténer:** Külső linkek csak [`openExternalUrl`](frontend/src/utils/formatters.ts)-en át (`noopener,noreferrer`), nem-root Docker futtatás (`appuser` a [`Dockerfile`](Dockerfile)-ban), CI-ben Gitleaks, Trivy, CodeQL és ArchUnit.
