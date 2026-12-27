# ADR-02: Platform Threads vs. Java 25 Virtual Threads

## Context
Traditional servlet thread-per-request pools (e.g., 200 platform threads) exhaust OS memory or saturate under thousands of concurrent waiting-room polls and downstream I/O calls.

## Decision
Enable Java 25+ Virtual Threads (`spring.threads.virtual.enabled=true`) across `flashstream-gateway`, `flashstream-api`, and `flashstream-worker`.

## Consequences
- **High Concurrency**: Tens of thousands of concurrent HTTP connections scale with minimal memory footprint.
- **Simple Imperative Code**: Standard Spring MVC / `RestClient` / `StringRedisTemplate` code remains readable and debuggable without reactive callback complexity.
