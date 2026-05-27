# Backend Design — Order Intake Platform (Go · Kafka · PostgreSQL)

Backend for the React **Phone-Call Order Intake** app. Replaces the four `mock*`
modules with real services, persists every order to PostgreSQL, and uses Kafka to
drive **asynchronous order fulfillment** via the **transactional outbox** pattern.

- **Architecture:** Microservices (one Go service per domain) behind an API gateway
- **Messaging:** Apache Kafka — event-driven fulfillment + outbox relay
- **Storage:** PostgreSQL, **database-per-service**
- **Frontend contract:** REST/JSON via the gateway; order creation is **async** (202 + status stream)

> Companion to [DESIGN.md](DESIGN.md) (frontend). Read that first for the domain model.

---

## 1. Goals

| Goal | Design choice |
|---|---|
| Persist all order data durably | Each service owns its Postgres DB; orders are the system of record |
| Survive downstream failures | Outbox guarantees the event is published iff the DB write committed |
| Decouple order capture from fulfillment | `POST /orders` returns immediately; work orders are created asynchronously |
| Honor the existing UX (waitlist, slots) | Scheduling saga consumes the `waitlist` flag on slot contention |
| Replace mocks with no UI rewrite | Endpoint shapes mirror the current mock return types |

---

## 2. Service decomposition

Each domain in the frontend becomes an independently deployable Go service. The
React app talks **only** to the gateway.

```
                          React app (Vite SPA)
                                  │  REST/JSON  (+ SSE for order status)
                                  ▼
                    ┌─────────────────────────────┐
                    │      api-gateway (Go)        │  CORS, authn, routing,
                    │  /api/v1/*  -> services      │  request aggregation, SSE relay
                    └───────┬─────────┬─────────┬──┘
            ┌───────────────┘    │    │         └─────────────────┐
            ▼                    ▼    ▼                           ▼
  ┌──────────────────┐ ┌──────────────┐ ┌──────────────────┐ ┌──────────────────┐
  │ serviceability-  │ │  catalog-svc │ │  scheduling-svc  │ │    orders-svc    │
  │      svc         │ │              │ │ slots + work-    │ │  orders + product│
  │ address->market  │ │  plans       │ │ orders + saga    │ │  orders + OUTBOX │
  └────────┬─────────┘ └──────┬───────┘ └───────┬──────────┘ └────────┬─────────┘
           │ DB               │ DB             │ DB                   │ DB
           ▼                  ▼                ▼                      ▼
        Postgres           Postgres         Postgres               Postgres
                                              ▲        │                │
                                              │        │ produce        │ outbox relay
                                 consume      │        ▼                ▼ produces
                                 order.created│   ┌──────────────────────────────┐
                                              └───┤            KAFKA              │
                                  work_order.*    │ order.created                │
                              ┌───────────────────┤ work_order.scheduled/failed  │
                              ▼                    │ order.status.changed  (+DLQs)│
                    ┌──────────────────┐           └──────────────────────────────┘
                    │ notification-svc │                      ▲
                    │ (email/SMS/CRM)  │──────────────────────┘ consume events
                    └──────────────────┘
```

| Service | Owns | Replaces mock | Sync API | Kafka |
|---|---|---|---|---|
| **api-gateway** | routing, auth, CORS, SSE fan-out | — | all `/api/v1/*` | (relays status via SSE) |
| **serviceability-svc** | address → market / agent / tech | `mockServiceability` | `POST /serviceability/check` | — |
| **catalog-svc** | plan catalog | `mockCatalog` | `GET /catalog/plans` | — |
| **scheduling-svc** | install slots, work orders, slot reservation | `mockSkedulo.searchSlots` + work-order half of `createMockOrders` | `POST /scheduling/slots/search` | **consumes** `order.created`; **produces** `work_order.scheduled` / `work_order.failed` |
| **orders-svc** | orders, product orders, order lifecycle | order half of `createMockOrders` | `POST /orders`, `GET /orders/{id}`, `GET /orders/{id}/events` | **produces** `order.created` (outbox); **consumes** `work_order.*` |
| **notification-svc** | customer/CRM notifications | (new) | — | **consumes** `order.created`, `work_order.scheduled` |

> Start with these six; `serviceability-svc` and `catalog-svc` are thin and could be
> merged into a single `reference-svc` if you want fewer moving parts on day one.

---

## 3. API contract (gateway → services)

Base path `/api/v1`. Shapes intentionally mirror the current TypeScript mock return
types so the React layer changes minimally.

### Reference / read endpoints (synchronous)

```http
POST /api/v1/serviceability/check
  req:  { "address": "123 Main St" }
  res:  { "serviceable": true, "market": "Eastern", "agentId": "A-10293", "techId": "T-55421" }
        // 422 { "serviceable": false, "reason": "OUT_OF_FOOTPRINT" } for non-serviceable

GET  /api/v1/catalog/plans
  res:  [ { "id": "...", "name": "500 Mbps Internet", "speedMbps": 500, "marketingText": "..." } ]

POST /api/v1/scheduling/slots/search
  req:  { "market": "Eastern", "installDate": "2026-06-10" }   // YYYY-MM-DD
  res:  [ { "slotId": "...", "startUtcIso": "...Z", "endUtcIso": "...Z" } ]
```

### Order submission (asynchronous — the core change)

```http
POST /api/v1/orders
  req:  {
          "serviceability": { "address","market","agentId","techId" },
          "contact":        { "phone","email","callbackPreference","marketingOptIn","socialHandles" },
          "plan":           { "planId","name","speedMbps" },
          "fulfillment":    { "installDateUtcIso","slotId","slotStartUtcIso","slotEndUtcIso",
                              "waitlist","specialInstructions" }
        }
  res:  202 Accepted
        {
          "orderId": "ord_01J...",        // server-generated (UUIDv7)
          "status": "SUBMITTED",
          "productOrders": [ { "orderId","description","status":"PENDING" } ],
          "workOrders": []                // empty initially — created asynchronously
        }

GET  /api/v1/orders/{orderId}
  res:  full order incl. current status, productOrders[], workOrders[]

GET  /api/v1/orders/{orderId}/events       // Server-Sent Events
  stream: { "type":"order.status.changed", "status":"SCHEDULED", "workOrders":[...] }
```

**Why 202, not 201:** work orders aren't created in the request path anymore — they
arrive via the Kafka saga. The UI shows the order as `SUBMITTED` immediately, then
updates the Work Orders tab when `SCHEDULED` (or `WAITLISTED` / `NEEDS_ATTENTION`)
arrives over SSE.

---

## 4. Async fulfillment flow (the heart of the design)

```
 React          api-gateway        orders-svc(DB)        Kafka            scheduling-svc(DB)
   │  POST /orders   │                  │                  │                     │
   ├────────────────>├─────────────────>│                  │                     │
   │                 │   BEGIN TXN       │                  │                     │
   │                 │   INSERT order (SUBMITTED)           │                     │
   │                 │   INSERT product_orders (PENDING)    │                     │
   │                 │   INSERT outbox(order.created) ◄── same txn                │
   │                 │   COMMIT          │                  │                     │
   │  202 {order}    │<─────────────────┤                  │                     │
   │<────────────────┤                  │                  │                     │
   │                 │           outbox relay polls ───────>│ produce order.created
   │                 │                  │                  ├────────────────────>│ consume (key=orderId)
   │                 │                  │                  │   reserve slot + INSERT work_order (SCHEDULED)
   │                 │                  │                  │<────────────────────┤ produce work_order.scheduled
   │                 │      consume work_order.scheduled <──┤                     │
   │                 │   orders-svc: link WO, status=SCHEDULED, outbox order.status.changed
   │  SSE status     │<── gateway relays order.status.changed                    │
   │<════════════════╡                  │                  │                     │
```

### Saga branches (scheduling-svc on `order.created`)

| Situation | Emits | orders-svc reaction | Order status |
|---|---|---|---|
| Slot still available | `work_order.scheduled` | link work order | `SCHEDULED` |
| Slot taken **and** `waitlist=true` | `work_order.waitlisted` | record waitlist | `WAITLISTED` |
| Slot taken **and** `waitlist=false` | `work_order.failed` | flag for agent | `NEEDS_ATTENTION` |

This reuses the existing `waitlist` field from `FulfillmentDraft` as the saga's
compensation signal — no new UI concept needed.

---

## 5. Kafka design

### Topics

| Topic | Key | Partitions | Producer | Consumers |
|---|---|---|---|---|
| `order.created` | `orderId` | 6 | orders-svc (outbox) | scheduling-svc, notification-svc |
| `work_order.scheduled` | `orderId` | 6 | scheduling-svc | orders-svc, notification-svc |
| `work_order.waitlisted` | `orderId` | 6 | scheduling-svc | orders-svc |
| `work_order.failed` | `orderId` | 6 | scheduling-svc | orders-svc |
| `order.status.changed` | `orderId` | 6 | orders-svc (outbox) | gateway (SSE relay) |
| `*.DLT` | — | 6 | consumers | ops / replay tooling |

- **Keyed by `orderId`** → all events for one order land on one partition → **per-order
  ordering** is preserved.
- **Schema:** JSON with a Schema Registry (or Avro/Protobuf if you prefer hard
  contracts). Every message uses a CloudEvents-style envelope:

```json
{
  "eventId": "evt_01J...",        // unique; used for consumer idempotency
  "type": "order.created",
  "version": 1,
  "occurredAt": "2026-05-27T14:03:22Z",
  "key": "ord_01J...",
  "data": { /* domain payload */ }
}
```

### Delivery guarantees

- **Producers:** idempotent producer (`enable.idempotence=true`, `acks=all`). Combined
  with the outbox, this gives effectively-once *publishing*.
- **Consumers:** **at-least-once** + **idempotent handlers**. Each consumer records
  `eventId` in a `processed_events` table inside the same transaction as its state
  change; a replayed event is a no-op. (See §7.)
- **Failures:** retry with backoff → after N attempts route to `<topic>.DLT` for
  inspection/replay. Never block the partition indefinitely.

---

## 6. Data model (PostgreSQL, database-per-service)

Each service has its own database; **no cross-service joins** — services exchange
state via events only.

### orders-svc DB

```sql
CREATE TABLE orders (
  id              UUID PRIMARY KEY,              -- UUIDv7 (time-ordered)
  status          TEXT NOT NULL,                 -- SUBMITTED|SCHEDULED|WAITLISTED|NEEDS_ATTENTION|CANCELLED
  -- captured snapshot (denormalized from the call; services don't join back)
  address         TEXT NOT NULL,
  market          TEXT NOT NULL,
  agent_id        TEXT NOT NULL,
  tech_id         TEXT NOT NULL,
  contact         JSONB NOT NULL,                -- phone/email/callback/optIn/social
  plan_id         TEXT NOT NULL,
  plan_name       TEXT NOT NULL,
  plan_speed_mbps INT  NOT NULL,
  install_date    DATE NOT NULL,
  slot_id         TEXT NOT NULL,
  slot_start_utc  TIMESTAMPTZ NOT NULL,
  slot_end_utc    TIMESTAMPTZ NOT NULL,
  waitlist        BOOLEAN NOT NULL DEFAULT FALSE,
  special_instructions TEXT,
  work_order_id   TEXT,                          -- filled in by saga
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE product_orders (
  id           UUID PRIMARY KEY,
  order_id     UUID NOT NULL REFERENCES orders(id),
  description  TEXT NOT NULL,
  status       TEXT NOT NULL DEFAULT 'PENDING'
);

-- transactional outbox: written in the SAME txn as the state change
CREATE TABLE outbox (
  id            UUID PRIMARY KEY,
  aggregate_id  UUID NOT NULL,                   -- = orders.id (Kafka key)
  topic         TEXT NOT NULL,
  event_type    TEXT NOT NULL,
  payload       JSONB NOT NULL,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  published_at  TIMESTAMPTZ                      -- NULL until relay publishes
);
CREATE INDEX outbox_unpublished ON outbox (created_at) WHERE published_at IS NULL;

-- consumer idempotency (for work_order.* events)
CREATE TABLE processed_events ( event_id TEXT PRIMARY KEY, processed_at TIMESTAMPTZ DEFAULT now() );
```

### scheduling-svc DB

```sql
CREATE TABLE slots (
  slot_id      TEXT PRIMARY KEY,
  market       TEXT NOT NULL,
  start_utc    TIMESTAMPTZ NOT NULL,
  end_utc      TIMESTAMPTZ NOT NULL,
  capacity     INT NOT NULL DEFAULT 1,
  reserved     INT NOT NULL DEFAULT 0
);
CREATE TABLE work_orders (
  id           UUID PRIMARY KEY,
  order_id     UUID NOT NULL,                    -- correlation id from order.created
  job_type     TEXT NOT NULL DEFAULT 'ResDropInstall',
  region       TEXT NOT NULL,
  slot_id      TEXT NOT NULL,
  tech_id      TEXT NOT NULL,
  status       TEXT NOT NULL DEFAULT 'SCHEDULED'
);
CREATE TABLE outbox ( /* same shape as above */ );
CREATE TABLE processed_events ( event_id TEXT PRIMARY KEY, processed_at TIMESTAMPTZ DEFAULT now() );
```

`serviceability-svc` / `catalog-svc` hold simple reference tables (footprint by
market, plan catalog) and need neither outbox nor inbox.

> **Note vs. the old mock IDs:** IDs are now DB-generated UUIDs / sequences — this
> eliminates the deterministic-hash collision risks flagged in the earlier mock review.

---

## 7. Transactional outbox & idempotency

**Write path (orders-svc `POST /orders`):**
1. `BEGIN`
2. `INSERT orders`, `INSERT product_orders`
3. `INSERT outbox` row for `order.created` (payload = the order)
4. `COMMIT` — the order and its intent-to-publish commit atomically.

**Relay (publishes the outbox):** choose one —
- **Polling publisher (simplest):** a goroutine `SELECT … WHERE published_at IS NULL
  ORDER BY created_at LIMIT N FOR UPDATE SKIP LOCKED`, produce to Kafka, set
  `published_at`. Easy to run, at-least-once.
- **CDC (Debezium):** stream the `outbox` table from the Postgres WAL straight to
  Kafka. No polling, lower latency, more infra. Recommended once volume grows.

**Inbox (every consumer):** within its handler transaction, `INSERT … ON CONFLICT DO
NOTHING` into `processed_events(event_id)`; if the row already existed, skip the
side-effect. This makes at-least-once delivery safe (effectively-once processing).

---

## 8. Go tech stack & per-service layout

| Concern | Choice | Why |
|---|---|---|
| HTTP | `net/http` (Go 1.22+ `ServeMux`) or `chi` | stdlib-first; chi for middleware ergonomics |
| Postgres | `pgx/v5` + `sqlc` | type-safe queries, no ORM surprises |
| Migrations | `golang-migrate` (or `goose`) | versioned, CI-runnable |
| Kafka | `franz-go` (or `segmentio/kafka-go`) | modern, supports idempotent producer + consumer groups |
| Config | env vars (12-factor) via `envconfig` | container-friendly |
| Logging | `log/slog` (JSON) | structured, stdlib |
| Tracing/metrics | OpenTelemetry → Prometheus/Tempo | trace an order across services |
| Validation | `go-playground/validator` | request DTO validation |

Each service follows the same skeleton:

```
orders-svc/
  cmd/server/main.go            # wire config, db, kafka, http; start consumers + outbox relay
  internal/
    http/        handlers.go    # DTOs, routing, validation
    domain/      order.go        # entities, status state-machine, business rules
    store/       queries.sql     # sqlc -> generated Go
                 migrations/
    events/      producer.go      # outbox relay
                 consumer.go      # work_order.* handlers (idempotent)
                 schema/          # event envelope + payload types (shared module)
    platform/    db.go kafka.go   # connection helpers
  Dockerfile
```

Pull the **event envelope + payload structs** into a shared Go module
(`platform/events-schema`) imported by every service so producers and consumers agree
on the contract at compile time.

---

## 9. Frontend integration (what changes in this repo)

Swap the four `mock*` modules for a thin API client; **keep the existing function
signatures** so the step components barely change.

| Today | After |
|---|---|
| `src/api/mockServiceability.ts` | `checkServiceability()` → `POST /serviceability/check` |
| `src/api/mockCatalog.ts` | `getPlans()` → `GET /catalog/plans` |
| `src/api/mockSkedulo.ts › searchSlots` | → `POST /scheduling/slots/search` |
| `src/api/mockSkedulo.ts › createMockOrders` | **removed** — replaced by `POST /orders` (async) |

**The one real UX change — async order creation:** in `app.tsx`,
[`handleFulfillmentComplete`](src/app.tsx#L165) no longer synchronously builds work
orders. Instead, on the **Payment/Wrap-up "submit"** the app calls `POST /orders`,
receives `202` with `status: SUBMITTED` and an empty `workOrders`, then opens an
**SSE connection to `GET /orders/{id}/events`** and fills the Work Orders tab when
`order.status.changed → SCHEDULED` arrives. Add a `SUBMITTED → SCHEDULED/WAITLISTED`
indicator on the order tabs.

- Config: `VITE_API_BASE_URL` env var; gateway sets permissive CORS for the dev origin.

---

## 10. Local dev & infrastructure

A single `docker-compose.yml` (in the new backend repo) brings up the platform:

```yaml
services:
  postgres-orders:        # one Postgres per service (or one instance, schema-per-service for dev)
  postgres-scheduling:
  postgres-reference:
  kafka:                  # KRaft mode (no ZooKeeper) — e.g. bitnami/redpanda for a lighter dev Kafka
  schema-registry:
  kafka-ui:               # redpanda console / kafdrop for topic inspection
  api-gateway:
  serviceability-svc:
  catalog-svc:
  scheduling-svc:
  orders-svc:
  notification-svc:
```

- **Dev shortcut:** a single Postgres instance with a schema/database per service is
  fine locally; keep them logically separate so splitting to real per-service DBs later
  is trivial.
- **Migrations** run on service start (or as an init job) via `golang-migrate`.

---

## 11. Cross-cutting concerns

- **Auth:** gateway validates a bearer token (agent SSO/JWT); stamps `agentId` and a
  correlation id on every request; services trust the gateway on the internal network.
- **Idempotent submit:** client sends an `Idempotency-Key` header on `POST /orders`;
  orders-svc dedupes so a double-click can't create two orders.
- **Observability:** propagate a `traceparent` from the gateway through HTTP and Kafka
  headers so one order is traceable end-to-end.
- **Error contract:** uniform JSON `{ "error": { "code", "message", "details" } }`;
  the React `setError` path already expects a message string.
- **Backpressure/DLQ:** bounded retries → DLT topics → a small replay tool.

---

## 12. Rollout phases

1. **Phase 1 — reference services + DB:** stand up gateway, serviceability, catalog,
   scheduling (slot search only). Point the frontend at them (still synchronous reads).
   No Kafka yet.
2. **Phase 2 — orders + outbox:** orders-svc with `POST /orders`, Postgres persistence,
   outbox relay, `order.created`. Frontend switches to `202` + `GET /orders/{id}`.
3. **Phase 3 — async fulfillment:** scheduling-svc consumer + work-order saga +
   `work_order.*`; orders-svc status updates; SSE stream to the UI.
4. **Phase 4 — notifications, DLQ tooling, CDC outbox, observability hardening.**

---

## 13. Open questions (please confirm before I scaffold code)

1. **Repo layout:** one polyrepo per service, or a **monorepo** (`order-backend/` with
   `services/*` + shared `pkg/`)? (Monorepo recommended for a small team.)
2. **Kafka flavor for dev:** Redpanda (lighter, Kafka-API compatible) vs vanilla Kafka
   (KRaft)?
3. **Postgres per service vs schema-per-service** in production (not just dev)?
4. **Auth:** is there an existing SSO/IdP for agents, or should I stub JWT for now?
5. **Slot inventory truth:** is scheduling-svc the source of slot capacity, or does it
   call an external Skedulo-like system (current code is named after Skedulo)?
```
