# ⚡ FlashStream Suite

> **Enterprise-Grade, Distributed High-Concurrency Flash Sale Engine with Atomic Redis Lua Inventory, Virtual Waiting Room, Async Kafka Persistence, Timeout Compensation & Dual React Observability Consoles.**

[![Java](https://img.shields.io/badge/Runtime-Java%2025%2B%20Virtual%20Threads-ed8b00?logo=openjdk)](pom.xml)
[![Spring Boot](https://img.shields.io/badge/Backend-Spring%20Boot%204.2.0-6db33f?logo=springboot)](flashstream-api/)
[![React](https://img.shields.io/badge/Frontend-React%2019%20%2B%20Vite%20%2B%20Tailwind-61dafb?logo=react)](flashstream-storefront/)
[![Redis](https://img.shields.io/badge/In--Memory-Redis%208%20Lua%20Engine-dc382d?logo=redis)](flashstream-api/src/main/resources/lua/reserve_stock.lua)
[![Kafka](https://img.shields.io/badge/Event%20Bus-Apache%20Kafka%20KRaft-231f20?logo=apachekafka)](flashstream-worker/)
[![PostgreSQL](https://img.shields.io/badge/Ledger-PostgreSQL%2017-4169e1?logo=postgresql)](infra/sql/init.sql)
[![k6](https://img.shields.io/badge/Load%20Testing-k6%20Benchmarks-7d64ff?logo=k6)](infra/k6/flash_sale_load_test.js)
[![Docker](https://img.shields.io/badge/Orchestration-Docker%20Compose-2496ed?logo=docker)](infra/docker-compose.yml)

**FlashStream** solves launch-second thundering-herd bottlenecks and database row-lock collapse (`SELECT FOR UPDATE`) by executing inventory validation and decrement atomically inside **Redis Lua** while persisting orders asynchronously via **Apache Kafka** to **PostgreSQL**, guaranteeing **zero overselling**:

$$\text{Initial Stock} = \text{Available Stock}_t + \text{Active Reservations (300s TTL)}_t + \text{Confirmed Orders}_t$$

---

## Table of Contents

- [Screenshots & UI Showcase](#screenshots--ui-showcase)
- [System Architecture](#system-architecture)
- [End-to-End Reservation & Compensation Flow](#end-to-end-reservation--compensation-flow)
- [Technology Stack](#technology-stack)
- [Key Engineering Features](#key-engineering-features)
- [Repository Structure](#repository-structure)
- [Quickstart (Docker Compose & Local)](#quickstart-docker-compose--local)
- [Load Testing & SQL Reconciliation Proof](#load-testing--sql-reconciliation-proof)
- [Architecture & Design Docs](#architecture--design-docs)

---

## Screenshots & UI Showcase

| Customer Storefront (`:5173`) | SRE Console — Overview (`:5174`) |
| :---: | :---: |
| ![FlashStream Storefront](./docs/screenshots/storefront/1440x900.png) | ![FlashStream SRE Console Overview](./docs/screenshots/simulator/1440x900.png) |

| SRE Console — Campaigns & Seeding | SRE Console — Load & k6 Simulator |
| :---: | :---: |
| ![SRE Console Campaigns](./docs/screenshots/simulator-campaigns/1440x900.png) | ![SRE Console Load Simulator](./docs/screenshots/simulator-load/1440x900.png) |

| SRE Console — Live Telemetry & Traces | SRE Console — Infra Health & Nodes |
| :---: | :---: |
| ![SRE Console Telemetry](./docs/screenshots/simulator-telemetry/1440x900.png) | ![SRE Console Infra Health](./docs/screenshots/simulator-infra/1440x900.png) |

<details>
<summary><b>Click to view responsive mobile captures (390×844)</b></summary>

| Storefront Mobile | SRE Overview Mobile |
| :---: | :---: |
| ![Storefront Mobile](./docs/screenshots/storefront/390x844.png) | ![SRE Console Mobile](./docs/screenshots/simulator/390x844.png) |

| Campaigns Mobile | Infra Health Mobile |
| :---: | :---: |
| ![Campaigns Mobile](./docs/screenshots/simulator-campaigns/390x844.png) | ![Infra Health Mobile](./docs/screenshots/simulator-infra/390x844.png) |

</details>

---

## System Architecture

FlashStream separates **customer commerce**, **SRE telemetry**, **edge admission**, **hot-path reservation**, and **async persistence** into cleanly decoupled tiers:

```mermaid
flowchart TB
    Buyer([Customer Browser]) -->|"HTTP :5173"| SF["Surface A: flashstream-storefront<br/>(React 19 + Tailwind · Light/Dark Drop UI)"]
    SRE([SRE / Engineer Browser]) -->|"HTTP :5174"| SIM["Surface B: flashstream-simulator<br/>(React 19 + Tailwind · APM & k6 Console)"]

    SF -->|"CORS /api/v1/**"| GW["Edge: flashstream-gateway (:8080)<br/>(Load Shedding 503 · Token Bucket 429 · JWT 401)"]
    SIM -->|"CORS /api/v1/**"| GW

    GW -->|"/api/v1/flash-sales/*, /queue/*, /products/*, /admin/*"| API["Hot Path: flashstream-api (:8081)<br/>(Java 25 Virtual Threads · Lua · L1/L2 Cache · k6 Runner)"]
    GW -->|"/api/v1/payments/*"| WRK["Async Worker: flashstream-worker (:8082)<br/>(Kafka Consumer · Payment Circuit Breaker · Compensator)"]

    API <-->|"Atomic Lua Scripts & ZSET Queue"| RD[("Redis 8<br/>AOF everysec + Keyspace Ex")]
    API -->|"Publish order.reserved (by sale_id)"| KF[("Apache Kafka KRaft<br/>6 Partitions")]
    KF -->|"Consume order.reserved"| WRK
    WRK -->|"JPA / HikariCP"| PG[("PostgreSQL 17<br/>Orders & Inventory Ledger")]
    RD -.->|"__keyevent@*__:expired (300s TTL)"| WRK
```

---

## End-to-End Reservation & Compensation Flow

```mermaid
sequenceDiagram
    autonumber
    participant UI as Storefront (:5173)
    participant GW as Gateway (:8080)
    participant API as API Service (:8081)
    participant RD as Redis 8 (Lua)
    participant KF as Kafka (order.reserved)
    participant WRK as Order Worker (:8082)
    participant PG as PostgreSQL

    UI->>GW: POST /api/v1/queue/{saleId}/join
    GW->>API: Forward (Token-Bucket Check)
    API->>RD: ZADD flashstream:queue:{saleId}:fifo
    API-->>UI: 200 OK (QUEUED / ADMITTED + X-Admission-Token JWT)

    UI->>GW: POST /api/v1/flash-sales/{saleId}/reserve (X-Admission-Token, X-Idempotency-Key)
    GW->>GW: Verify JWT & Rate Limit
    GW->>API: Forward
    API->>RD: EVALSHA reserve_stock.lua (Atomic Check + DECRBY + 300s TTL)
    RD-->>API: OK
    API-)KF: Publish OrderReservedEvent (async)
    API-->>UI: 202 Accepted { reservationId, expiresAt }

    KF->>WRK: Deliver OrderReservedEvent
    WRK->>PG: INSERT orders (status = PENDING_PAYMENT)

    alt Payment Confirmed within 300s
        UI->>GW: POST /api/v1/payments/{reservationId}/confirm
        GW->>WRK: Forward
        WRK->>PG: UPDATE status = CONFIRMED
        WRK->>RD: DEL flashstream:reservation:{reservationId}
    else 300s Hold Expires Unpaid
        RD--)WRK: Keyspace Expired (__keyevent@*__:expired)
        WRK->>PG: UPDATE status = EXPIRED
        WRK->>RD: EVALSHA restore_stock.lua (INCRBY stock + SREM claimed_users)
    end
```

---

## Technology Stack

| Layer | Technologies | Purpose |
|---|---|---|
| **Storefront UI** | **React 19**, **Vite 6**, **Tailwind CSS**, **TypeScript**, **Lucide** | Light/Dark drop storefront, Virtual Waiting Room, 300s countdown checkout, error recovery |
| **SRE Console UI** | **React 19**, **Vite 6**, **Tailwind CSS**, **TypeScript**, **SVG Charts** | Invariant hero bar, Apdex & latency percentiles, trace waterfall inspector, `k6` runner, infra health |
| **Edge Gateway** | **Spring Boot 4.2.0**, **Java 25+ Virtual Threads**, **JJWT** | Lock-free CAS token-bucket rate limiter, 85% CPU/heap load shedding (`503`), JWT gatekeeper, CORS |
| **Core API** | **Spring Boot 4.2.0**, **Redis Lua**, **Caffeine**, **Guava BloomFilter** | Atomic stock reservation (`202 Accepted`), ZSET Waiting Room, L1/L2 cache protection, `k6` runner |
| **Async Worker** | **Spring Kafka**, **Spring Data JPA**, **HikariCP**, **PostgreSQL** | Idempotent order persistence, payment circuit breaker, Redis Keyspace Notification + 30s sweep compensator |
| **Infra & Bench** | **Redis 8**, **Kafka KRaft**, **PostgreSQL 17**, **NGINX**, **Prometheus**, **k6** | Containerized backing stack, edge reverse proxy, metrics scraping, and distributed load testing |

---

## Key Engineering Features

### 1. Atomic Inventory Reservation (`reserve_stock.lua`)
* Executes idempotency lookup, campaign window validation, per-user deduplication (`SISMEMBER`), stock check, `DECRBY`, and 300s TTL key creation inside a single atomic Redis Lua execution—zero distributed locks, zero race conditions.

### 2. Virtual Waiting Room & Edge Admission Control
* Excess launch traffic queues in a Redis Sorted Set (`ZSET`), receives short-lived HMAC-SHA256 `X-Admission-Token` JWTs on admission, and is protected at `:8080` by a lock-free CAS token-bucket (`429`) and 85% CPU/heap load shedding (`503` + `Retry-After`).

### 3. Multi-Tier Caching & Protection (`ProductCatalogService`)
* **L1 Caffeine + L2 Redis** cache-aside architecture.
* **Cache Penetration:** Pre-populated Guava `BloomFilter` + 60s null-object caching.
* **Cache Stampede:** Single-flight Redis mutex (`SET NX PX 5000`).
* **Cache Avalanche:** Randomized TTL jitter (`+5s` to `+60s`).

### 4. Dual Production React Applications
* **`flashstream-storefront/` (`:5173`):** Customer drop experience with persistent Light/Dark themes, 3-angle hardware gallery, live stock bar, waiting room polling, 300s hold timer (`amber < 60s`, `pulsing red < 15s`), and `429`/`503`/`401`/`409`/`410` recovery.
* **`flashstream-simulator/` (`:5174`):** Sticky collapsible sidebar, global Time Frame + Custom Calendar + Timezone controls, live `Available + Holds + Confirmed = Initial` invariant bar, real-time APM charts with `Info` popovers & tooltips, APM span waterfall & cURL replay inspector, and live `k6` benchmark runner.

---

## Repository Structure

```text
FlashStream/
├── flashstream-common/          # Shared DTOs, Kafka events, RedisKeys, AdmissionTokenService
├── flashstream-gateway/         # Port 8080: Pure edge proxy, rate limiter, load shedding, CORS
├── flashstream-api/             # Port 8081: Lua reservation engine, waiting room, L1/L2 cache, k6 runner
├── flashstream-worker/          # Port 8082: Kafka consumer, PostgreSQL orders, payment & expiration compensator
├── flashstream-storefront/      # Port 5173: Customer-facing Light/Dark flash sale storefront
├── flashstream-simulator/       # Port 5174: Internal SRE observability & load-testing console
├── infra/
│   ├── docker-compose.yml       # Redis 8, Kafka KRaft, PostgreSQL 17, NGINX, Prometheus
│   ├── k6/flash_sale_load_test.js
│   ├── nginx/nginx.conf
│   ├── prometheus/prometheus.yml
│   └── sql/init.sql
├── docs/
│   ├── ADR-01-redis-lua-vs-row-locking.md
│   └── ADR-02-virtual-threads.md
├── PRODUCT.md                   # Impeccable surface & product definitions
└── DESIGN.md                    # Unified design tokens & theme specification
```

---

## Quickstart (Docker Compose & Local)

### 1. Start Infrastructure (Redis, Kafka, PostgreSQL, NGINX, Prometheus)
```bash
docker compose -f infra/docker-compose.yml up -d
```

### 2. Install Shared Artifacts & Run Backend Services
```bash
mvn install -DskipTests

# Run in 3 separate terminal tabs:
mvn -pl flashstream-api spring-boot:run
mvn -pl flashstream-worker spring-boot:run
mvn -pl flashstream-gateway spring-boot:run
```

### 3. Start Both React Frontends
```bash
npm --prefix flashstream-storefront install
npm --prefix flashstream-simulator install

# Run in 2 separate terminal tabs:
npm --prefix flashstream-storefront run dev   # http://localhost:5173
npm --prefix flashstream-simulator run dev    # http://localhost:5174
```

---

## Load Testing & SQL Reconciliation Proof

Run the distributed `k6` script from CLI or directly from the **Load Simulator** page in `flashstream-simulator` (`http://localhost:5174`):

```bash
k6 run --vus 500 --duration 30s infra/k6/flash_sale_load_test.js
```

Verify zero overselling in PostgreSQL after any load test:

```sql
SELECT
    (SELECT stock_count FROM inventory WHERE sale_id = 'FS-2026-L5') +
    (SELECT COUNT(*) FROM orders WHERE flash_sale_id = 'FS-2026-L5' AND status IN ('CONFIRMED', 'PENDING_PAYMENT'))
    AS total_reconciled_inventory;
```

Run the backend test suite and frontend production builds:

```bash
mvn test
npm --prefix flashstream-storefront run build
npm --prefix flashstream-simulator run build
```

---

## Architecture & Design Docs

- [PRODUCT.md](PRODUCT.md) — Surface context and feature scope
- [DESIGN.md](DESIGN.md) — Light/Dark theme tokens, typography, and UX safeguards
- [docs/ADR-01-redis-lua-vs-row-locking.md](docs/ADR-01-redis-lua-vs-row-locking.md) — Atomic Redis Lua vs. relational row locking
- [docs/ADR-02-virtual-threads.md](docs/ADR-02-virtual-threads.md) — Java 25 Virtual Threads vs. platform thread pools
