# ADR-01: In-Memory Redis Lua vs. Relational Row Locking (`SELECT FOR UPDATE`)

## Context
During a flash sale launch (100x baseline traffic within 500ms), thousands of concurrent requests contend for the same `sale_id` inventory row. Using relational row locks (`SELECT ... FOR UPDATE`) forces requests into a serialized database lock wait queue, exhausting JDBC connection pools and collapsing throughput.

## Decision
Execute inventory validation, per-user deduplication (`SISMEMBER`), idempotency checking, stock decrement (`DECRBY`), and 300-second reservation TTL key creation inside a single atomic Redis Lua script (`reserve_stock.lua`). Persist orders asynchronously to PostgreSQL via Kafka (`order.reserved`).

## Consequences
- **Zero Race Conditions**: Redis executes Lua scripts atomically on its single-threaded event loop without distributed locks.
- **Sub-15ms p99**: Reservation latency is decoupled from disk I/O and relational lock contention.
- **Compensation Required**: Unpaid reservations expiring after 300s must be reclaimed via Redis Keyspace Notifications + `restore_stock.lua`.
