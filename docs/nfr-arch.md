# Non-Functional Requirements Architecture

> **Scope Note:** The local repository runs a single-region Docker Compose stack focused on strict ACID correctness (Section 3). This document outlines the **production blueprint** designed to meet the availability, scalability, and performance targets below.

> SYSTEM DIAGRAM (excalidraw file) - _([non functional requirement diagram](./nfr-arch.excalidraw))_

---

![System Diagram](./nfr-arch.png)

## Summary

| Requirement      | Target                   | Budget / Load Estimate                            | Primary Enablers                                                                                     |
| :--------------- | :----------------------- | :------------------------------------------------ | :--------------------------------------------------------------------------------------------------- |
| **Availability** | **99.99%** (four nines)  | ≤ 52m 34s/yr (4m 19s/mo, 8.6s/day)                | Multi-AZ active-active compute, sync DB standby, Region B warm standby + Route 53 ARC                |
| **Scalability**  | **~1M DAU / ~50K peak**  | ~230 avg RPS; ~5K–10K read / ~1K–2.5K write spike | CDN, virtual waiting room, stateless HPA pods, Redis Cluster, PgBouncer, read replicas, async queues |
| **Performance**  | **Booking p95 < 500 ms** | ~200 ms hold / ~400 ms pay                        | Zero external I/O inside DB locks, pre-warmed PgBouncer pools, partial indexes, Redis cache          |

---

## 1. Availability — 99.99% (Four Nines)

Allowing only **4m 19s of downtime per 30-day month** makes manual recovery too slow—detection and failover must be automated. Target a **99.995% internal SLO** (26 min/yr) to protect the external 99.99% SLA.

- **Multi-AZ HA (Region A):** Stateless Next.js and API pods run across **3 AZs** behind a multi-AZ load balancer with automated health checks. PostgreSQL uses a synchronous standby (`RPO = 0` on AZ failure) with **10–30s** (Aurora) or **60–120s** (RDS) failover _(self-managed alternative: Patroni + etcd + HAProxy)_.
- **Multi-Region DR (Region B Warm Standby):** Eliminates single-region outages. Keeps pre-warmed compute (**20–50%** capacity, scaling to 100%) and an async Global DB (**lag < 1s**). **Route 53 ARC** routing controls shift traffic without waiting on DNS caches (**RTO 1–3 min, RPO < 1s**).
- **Fault Isolation & Releases:** Circuit breakers isolate PSP timeouts without overselling (`PENDING` holds expire safely via the reaper). Redis failures fall back to read replicas. Canary/blue-green deploys use automated rollback on SLO burn-rate alerts, backed by quarterly failover drills and continuous WAL PITR.

---

## 2. Scalability — ~1M DAU / ~50K Peak Concurrent

_Estimated load:_ `1M DAU × ~20 reqs ≈ 20M req/day` (~230 avg RPS), spiking to **5K–10K read RPS** and **1K–2.5K write/hold RPS** during flash drops.

- **Edge & Traffic Smoothing:** CDN + WAF absorbs **~95%** of static and event-metadata reads. A token-bucket rate limiter and **virtual waiting room** smooth the 50K burst into steady batches so the DB does not thrash.
- **Stateless Compute:** Zero in-memory session state allows Kubernetes HPA to auto-scale pods across 3 AZs (**10 → 120+ pods**).
- **Read Offload & Pooling:** A Multi-AZ **Redis Cluster** handles **90%+** of hot browse/stock-hint reads (`< 5 ms`). PostgreSQL **read replicas** absorb remaining `GET` lookups. **PgBouncer** (transaction pooling) maps 50K clients to **~100–200** active DB connections.
- **Async Decoupling:** Emails, PDFs, webhooks, and refund retries leave the hot path via a **Transactional Outbox → SQS/Kafka workers**.
- **Write Scaling:** Partition bookings by `event_id` / month; shard hot events across independent DB clusters if a single writer hits its CPU ceiling.

---

## 3. Performance — Booking p95 < 500 ms

| Step                                              | `POST /api/v1/bookings` (Hold)  |   `POST /paymentbookings/:id/pay`   |
| :------------------------------------------------ | :-----------------------------: | :---------------------------------: |
| Edge CDN / TLS / ALB                              |             ~40 ms              |               ~40 ms                |
| API Auth, Validation & Redis Rate Limit           |             ~30 ms              | ~40 ms _(incl. `PROCESSING` lease)_ |
| PgBouncer + Atomic PG TX (`UPDATE` + `SAVEPOINT`) |             ~90 ms              |                  —                  |
| External PSP Charge _(outside DB lock)_           |                —                |               ~220 ms               |
| Settle TX / Sync Multi-AZ WAL Commit              |             ~40 ms              |               ~100 ms               |
| **Estimated p95 Total**                           | **~200 ms** _(300 ms headroom)_ |   **~400 ms** _(100 ms headroom)_   |

### Tail-Latency Protections

- **No I/O in DB Locks:** The two-phase payment lease runs the ~220 ms PSP call completely outside PostgreSQL row locks.
- **Pre-warmed Pools:** PgBouncer removes per-request TCP/TLS handshake and backend fork overhead.
- **Targeted Indexing:** Composite and partial indexes on `(event_id, tier_id)` and active `(status, expires_at)` keep conditional updates and reaper scans fast.
- **Guardrails & Verification:** Enforce strict `lock_timeout` and `statement_timeout` to fail fast. Verify with **k6 / Locust** 50K VU flash-drop load tests and OpenTelemetry / Prometheus histograms.
