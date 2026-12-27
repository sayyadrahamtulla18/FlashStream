# FlashStream — Product & Design Context

## Product Overview
FlashStream is an enterprise-grade, distributed flash sale engine built on Java 25+ Virtual Threads, Spring Boot 4.2.0, Redis Lua, Apache Kafka, and PostgreSQL. It guarantees zero overselling under extreme launch-second concurrency (`Initial Stock = Available Stock + Active Reservations + Confirmed Orders`).

## UI Surfaces

### Surface A: `flashstream-storefront/` (Customer-Facing E-Commerce Drop App)
- **Mode:** Operate / Experience
- **Purpose:** Customer-facing high-concurrency limited drop app with Light & Dark themes, real-time queue, 300s holding reservation state, and order completion.
- **Themes:**
  - **Light Theme:** `#F8F9FA` canvas, `#FFFFFF` cards, `#0F172A` text, `#EF4444` / `#F97316` live accents.
  - **Dark Theme:** `#090D16` canvas, `#111827` cards, `#F9FAFB` text, `#F97316` countdown accent.
  - Persistent `localStorage` theme preference with navbar toggle next to Account badge `USR-44992`.
- **4-Stage Flow:**
  1. **Drop Landing & Catalog:** Sticky header (`FS-2026-LS • LIVE`), drop-end countdown, 58/42 asymmetric 2-column layout with console gallery, specs, authenticity badge, live stock progress bar, and sticky checkout panel.
  2. **Virtual Waiting Room:** Real-time polling (`GET /api/v1/queue/status`), queue position (`#42 of 240`), estimated wait (`01:14`), linear progress bar, live batch feed, waiting tips, and automatic transition on admission.
  3. **Active Hold & 300s Checkout:** `X-Admission-Token` locked in memory, `tabular-nums` monospace countdown (`04:38`, amber `< 60s`, pulsing red `< 15s`), depleting bar, copyable Reservation ID, `Confirm & Pay $299.99` (`POST /api/v1/payments/{reservationId}/confirm`), plus `429` / `503` `Retry-After` / expiration handling.
  4. **Order Confirmed Receipt:** `ORDER CONFIRMED` receipt (`ORD-...`), animated checkmark, async Kafka -> PostgreSQL persistence note, delivery details, order summary, and `Return to Drops`.

### Surface B: `flashstream-simulator/` (High-Density SRE & Load Console)
- **Mode:** Operate
- **Purpose:** Internal SRE console, invariant verifier, and synthetic burst load-test driver.
- **Aesthetic:** Dark-theme observability dashboard (`#070A0F` canvas, `#0E141F` panels), zero marketing fluff, `tabular-nums` monospace telemetry.
- **3-Row Layout:**
  - **Header:** `FlashStream // SRE CONSOLE`, `FS-2026-LS`, `GATEWAY | 8080 UP`, auto-poll 2s, refresh.
  - **Row 1 (Invariant Hero Card):** Visual stacked horizontal bar (`Available Stock` + `Active Holds` + `Confirmed` = `Initial Stock`), `PASS: INVARIANT VERIFIED • ZERO OVERSELL` pill, and 4 KPI metrics (`Engine Status`, `Queue Depth`, `P95 Latency`, `Error Rate`).
  - **Row 2 (35% / 65% Controls & Real-Time Chart):** Left: Seed Inventory + Synthetic Concurrency Burst (`Fire Burst`) + copyable `k6` CLI snippet. Right: Live multi-series SVG line chart tracking Available Stock vs. Active Holds vs. Confirmed Orders over time.
  - **Row 3 (Live Telemetry Stream):** Filter pills (`All`, `2xx`, `401`, `429`, `503`), search bar, clear button, and high-density tabular log with millisecond timestamps.
