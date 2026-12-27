# FlashStream — Unified Design System (`DESIGN.md`)

## 1. Architecture & Surface Separation

| Surface | Path | Port | Stack | Aesthetic & Mode |
|---|---|---|---|---|
| **Surface A: Storefront** | `flashstream-storefront/` | `5173` | React 19 + Vite + Tailwind CSS + Lucide | Light & Dark theme drop experience (`Operate / Experience`) |
| **Surface B: SRE Console** | `flashstream-simulator/` | `5174` | React 19 + Vite + Tailwind CSS + Lucide | Light & Dark high-density 4-page observability suite (`Operate`) |

---

## 2. Theme & Color Tokens

### Storefront (`flashstream-storefront/`, `localStorage: flashstream_theme`)
- **Light Theme:** Canvas `#F8F9FA`, Cards `#FFFFFF`, Borders `#E2E8F0`, Primary Text `#0F172A`
- **Dark Theme:** Canvas `#090D16`, Cards `#111827`, Borders `#1F2937`, Primary Text `#F9FAFB`
- **Accents:** Urgency/Drop `#F97316` / `#EF4444`, Verified/Confirmed `#10B981`, Warning `#F59E0B`

### SRE Console (`flashstream-simulator/`, `localStorage: flashstream_sim_theme`)
- **Light Theme (Clean Observability):**
  - Canvas: `#F8FAFC` | Cards: `#FFFFFF` | Borders: `1px solid #E2E8F0`
  - Primary Ink: `#0F172A` | Muted Ink: `#64748B`
  - Accents: Primary `#2563EB`, Pass/UP `#059669`, Warn/Burst `#D97706`, Error/429/503 `#DC2626`
- **Dark Theme (Flat Command Center):**
  - Canvas: `#0B0F17` | Cards: `#111827` | Borders: `1px solid #1F2937`
  - Primary Ink: `#F9FAFB` | Muted Ink: `#9CA3AF`
  - Accents: Primary `#3B82F6`, Pass/UP `#10B981`, Warn/Burst `#F59E0B`, Error/429/503 `#EF4444`

---

## 3. Typography & Numeric Discipline
- **UI Sans:** `IBM Plex Sans`, `-apple-system`, `BlinkMacSystemFont`, `"Segoe UI"`, `sans-serif`
- **Monospace Telemetry:** `JetBrains Mono`, `ui-monospace`, `SFMono-Regular`, `monospace` with `tabular-nums` on every counter, millisecond timestamp (`HH:MM:SS.sss`), latency percentile (`p50`/`p95`/`p99`), and stock value.

---

## 4. Navigation & Page Structure (`flashstream-simulator/`)
- **Responsive Shell:** Fixed left sidebar (`Overview`, `Campaigns`, `Load Simulator`, `Telemetry`, `Infra Health`) collapsing to a mobile/tablet drawer, paired with a sticky top bar (`FlashStream // SRE Console`, active drop badge, `GATEWAY 8080 UP/DOWN`, `Auto-poll 2s`, `Refresh`, Light/Dark toggle).
- **Page 1 (`CampaignsPage`):** Campaign table + summary strip + slide-over Redis Lua seeding/flush drawer.
- **Page 2 (`LoadSimulatorPage`):** 2-column burst controls (VU slider, request mix, invalid JWT toggle, `k6` CLI snippet) + live invariant banner, 4 KPI tiles, and latency histogram.
- **Page 3 (`TelemetryPage`):** Filterable millisecond log table + right-hand Trace & Payload Inspector with `X-Admission-Token` badge, `X-Idempotency-Key`, 3-hop execution waterfall, and formatted JSON payload.
- **Page 4 (`InfraHealthPage`):** Top service strip + 2x2 health grid (Redis 8, Kafka KRaft, PostgreSQL 19, Java 25 Virtual Threads) + `30s Fallback Expiration Sweep` log.
