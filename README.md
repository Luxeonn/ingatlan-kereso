# Ingatlan Kereső

[![CI](https://img.shields.io/github/actions/workflow/status/Luxeonn/ingatlan-kereso/ci.yml?branch=develop&style=flat-square&label=CI)](https://github.com/Luxeonn/ingatlan-kereso/actions/workflows/ci.yml)
[![Release](https://img.shields.io/github/v/release/Luxeonn/ingatlan-kereso?style=flat-square&label=Verzi%C3%B3)](https://github.com/Luxeonn/ingatlan-kereso/releases)
[![License](https://img.shields.io/badge/Licenc-GPL--3.0-6e6e73?style=flat-square)](LICENSE)

Hazai ingatlanhirdetés-aggregátor, keresztportál-deduplikátor és piaci elemző motor.

## Fő funkciók
- **6 portál párhuzamosan:** `dh.hu`, `oc.hu`, `jofogas.hu`, `koltozzbe.hu`, `ingatlanbazar.hu`, `ingatlan.com` (Java 25 Virtual Threads + Playwright sidecar / HTML import fallback).
- **Deduplikáció:** Azonos ingatlanok összevonása a legkedvezőbb aktív árral, manuális split/merge felülbírálással.
- **Piaci elemzés:** Külön lakó- és telekpiaci medián Ft/m², alkalmi vétel jelzés (`>= 20%` árelőny), adatminőségi szűrés (`0–100`).
- **Követés:** Ártörténet, megtekintett/rejtett állapotok és mentett keresési presetek.

## Technológiai stack
| Réteg | Technológia |
| :--- | :--- |
| **Frontend** | React 19 · TypeScript 5.9 · Tailwind CSS 4 · Vite 8 |
| **Backend** | Java 25 LTS · Spring Boot 4.2 · Virtual Threads · OpenAPI |
| **Adatgyűjtés** | Jsoup · REST · Node.js Playwright Sidecar · `HttpFetcher` |
| **Adatbázis** | Spring Data JPA · PostgreSQL 17 (Docker) · H2 (dev/teszt) |

## Indítás (Docker)
```bash
docker compose pull backend frontend && docker compose up -d --no-build
# vagy helyi build:
docker compose up -d --build
```
Felület: [http://localhost:8080](http://localhost:8080) *(Windows: `scripts/start-docker.bat`)*

---
[Architektúra](docs/architecture.md) · [OpenAPI](openapi/api-spec.yaml) · [Közreműködés](CONTRIBUTING.md) · [Biztonság](SECURITY.md) · [Licenc](LICENSE)
