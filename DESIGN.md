# Phone-Call Order Intake — Design Document

A single-page React app that a contact-center **agent** uses to capture a new
residential fiber order while on a live phone call. The agent walks the customer
through an ordered, gated workflow; data accumulates into one order draft; mock
services stand in for the real serviceability, catalog, and scheduling backends.

- **Stack:** React 19 + TypeScript + Vite 8
- **State:** Local React state only (no router, no global store, no backend)
- **Brand:** Omni Fiber (purple), "Order Intake Console"
- **Status:** Prototype — steps 5–6 (Payment, Wrap up) are stubs

---

## 1. Goals & constraints

| Goal | How it shows up in the design |
|---|---|
| Keep the agent fast on a timed call | 6-minute call timer with live progress bar ([`TARGET_CALL_MS`](src/app.tsx#L17)) |
| Never lose entered data | Navigation preserves the full draft; `draftEquals*` guards avoid churn |
| Prevent out-of-order entry | Steps are gated — a step unlocks only when all prior steps are `complete` |
| Be demoable without a backend | All I/O goes through `mock*` modules with artificial latency |
| Easy to extend | Each step is an isolated component behind a uniform prop contract |

---

## 2. Architecture overview

```
                       ┌──────────────────────────────────────────┐
                       │                 App (src/app.tsx)          │
                       │  • currentStepIndex / stepStatuses         │
                       │  • OrderDraft (single source of truth)     │
                       │  • navigation gating + call timer          │
                       └──────────────────────────────────────────┘
                          │ renders                  │ passes draft slice + callbacks
            ┌─────────────┼───────────────┐          ▼
            ▼             ▼               ▼      ┌──────────────────────────┐
   Top bar / timer   Left rail        Step panel │  Step components          │
   (brand + clock)   (step nav)       (active step)  CheckServiceability     │
                                                 │  ContactOptions           │
   ScriptBubble ─ CustomerHeader (live summary)  │  PlanSelect               │
   OrdersTable / WorkOrdersTable (generated)     │  FulfillmentDetails        │
                                                 │  Payment / WrapUp (stubs)  │
                                                 └────────────┬──────────────┘
                                                              │ async calls
                                                              ▼
                                          ┌───────────────────────────────────┐
                                          │ Mock services (src/api)           │
                                          │  mockServiceability · mockCatalog  │
                                          │  mockSkedulo (slots + order gen)   │
                                          └───────────────────────────────────┘
```

**Data flows down, completion flows up.** `App` owns all state; each step receives
its slice of the draft (`value`) plus four callbacks and reports outward via
`onComplete` / `setStatus` / `setError`.

---

## 3. The workflow state machine — [src/flow/stepMachine.ts](src/flow/stepMachine.ts)

The workflow is an ordered list of six steps. The machine itself is intentionally
declarative — it defines *what* the steps are and their status vocabulary; the
*transition rules* live in `App`.

```
StepKey:    checkServiceability → contactOptions → planSelect
            → fulfillmentDetails → payment → wrapUp

StepStatus: idle | in_progress | complete | error
```

- `stepsMeta` — ordered `{ key, label }` array; the order here defines the pipeline.
- `createInitialStepStatuses()` — every step starts `idle`.
- `stepIndexByKey()` / `stepCount` — index helpers.
- `formatClock(ms)` — `mm:ss` formatter for the call timer.

### Transition rules (in [App](src/app.tsx))

- **Reachability** — [`isStepReachable(i)`](src/app.tsx#L94): a step is reachable if
  it is the current/earlier step, **or** every step before it is `complete`. This
  lets the agent jump straight to any unlocked step via the rail.
- **Forward** — [`goNext()`](src/app.tsx#L112): allowed only when the current step is
  `complete`; the Next button is disabled otherwise (`canGoNext`).
- **Backward** — [`goBack()`](src/app.tsx#L119): always allowed except on step 1.
- **Direct jump** — [`goToStep(i)`](src/app.tsx#L104): blocked if the target is not reachable.
- **Reset** — [`cancelAll()`](src/app.tsx#L125): clears statuses, draft, and tab back to initial.

> Data is never discarded on navigation — only `cancelAll()` resets the draft.

---

## 4. Data model — [src/types/order.ts](src/types/order.ts)

`OrderDraft` is the single accumulating record for the whole call:

```ts
OrderDraft {
  serviceability: ServiceabilityDraft | null   // address, market, agentId, techId
  contact:        ContactDraft | null           // phone, email, callbackPref, optIn, social
  plan:           PlanDraft | null              // planId, name, speedMbps
  fulfillment:    FulfillmentDraft | null        // installDate, slot (UTC), waitlist, notes
  productOrders:  ProductOrder[]                // generated on fulfillment complete
  workOrders:     WorkOrder[]                   // generated on fulfillment complete
}
```

**Time handling:** install dates and slot times are stored as **UTC ISO strings**
and rendered in a fixed display timezone (`America/New_York`) via `Intl.DateTimeFormat`
in [FulfillmentDetails](src/components/steps/FulfillmentDetails.tsx#L7). This keeps stored
data unambiguous regardless of the agent's local clock.

---

## 5. Steps

Every step component shares the same prop contract:

```ts
{ value, onComplete(next), setStatus(s), setError(msg) }   // + step-specific extras
```

Steps fall into two completion patterns:

| Pattern | Steps | Behavior |
|---|---|---|
| **Action-gated** | Check Serviceability | Completes only after an explicit async action succeeds |
| **Live-validated** | Contact, Plan, Fulfillment | An effect re-derives `complete`/`idle` whenever inputs change |
| **Auto-complete stub** | Payment, Wrap up | Marks `complete` on mount; informational only |

1. **Check Serviceability** — [CheckServiceability.tsx](src/components/steps/CheckServiceability.tsx)
   Address input → `checkServiceability()` → market + agent/tech IDs. Min 3 chars;
   `"london"` resolves to the London market, everything else to "Eastern". This is
   the only step that gates everything after it (it supplies `market` + `techId`).

2. **Contact options** — [ContactOptions.tsx](src/components/steps/ContactOptions.tsx)
   Phone/email/callback-preference/marketing-opt-in/social. Completes as soon as a
   phone **or** email is present.

3. **Plan & Order** — [PlanSelect.tsx](src/components/steps/PlanSelect.tsx)
   Loads plans from `getPlans()` (250 / 500 / 1000 Mbps) on mount; completes when one
   is selected.

4. **Fulfillment details** — [FulfillmentDetails.tsx](src/components/steps/FulfillmentDetails.tsx)
   Pick install date → `searchSlots(market, date)` → choose a time window. Optional
   waitlist + special instructions. Completing this step is what **triggers order
   generation** in `App`.

5. **Payment** / 6. **Wrap up** — stubs that auto-complete and describe what's next.

---

## 6. Order generation (the key side effect)

[`handleFulfillmentComplete()`](src/app.tsx#L165) is the most important piece of business
logic. When fulfillment completes **and** serviceability + plan already exist, it calls
[`createMockOrders()`](src/api/mockSkedulo.ts#L63) to derive:

- **Product orders** — Internet service + equipment bundle (`S-<n>`, status `Pending`).
- **Work order** — one `ResDropInstall` for the market/tech/slot (`WO-<n>`, status `Scheduled`).

IDs are **deterministic**: a small string hash over `planId | market | slotId | installDate`
means the same inputs always yield the same IDs (stable across re-renders / re-entry).

These populate the **Product Orders / Work Orders** tabs at the bottom of the console
([OrdersTable](src/components/OrdersTable.tsx) / [WorkOrdersTable](src/components/WorkOrdersTable.tsx)).

---

## 7. Mock services — [src/api/](src/api/)

All async, all add artificial latency so the UI exercises loading/error states.

| Module | Export | Returns |
|---|---|---|
| [mockServiceability.ts](src/api/mockServiceability.ts) | `checkServiceability(address)` | market + `agentId` + `techId` (rejects < 3 chars) |
| [mockCatalog.ts](src/api/mockCatalog.ts) | `getPlans()` | 3 plans with opaque catalog-style IDs |
| [mockSkedulo.ts](src/api/mockSkedulo.ts) | `searchSlots({market, date})` | 3 install windows (UTC, hash-biased) |
| | `createMockOrders({...})` | deterministic product + work orders |

Swapping in a real backend means replacing these four functions while keeping their
signatures — no component changes required.

---

## 8. Visual / design system

### Design tokens — [src/styles/tokens.css](src/styles/tokens.css)

Single source of truth for color, type, surfaces, effects, and layout. All component
styling in [App.css](src/App.css) references these variables (`oc-` class prefix).

| Group | Key tokens |
|---|---|
| Brand | `--brand-primary #6b1fb1`, `--brand-accent #8a3fd1`, `--brand-light #f1e9fb`, `--brand-dark #3f1370` |
| States | `--state-active #e0731a`, `--success #16a34a`, `--danger #c0182b` (+ bg/border) |
| Typography | `--prompt-text`, `--text-default #1b1726`, `--text-muted #6b6478` |
| Surfaces | `--bg #f4f2f8`, `--surface #fff`, `--surface-2`, `--divider` |
| Effects | `--ring`, `--shadow-sm` / `--shadow` / `--shadow-lg` |
| Layout | `--app-max-width 1280px`, `--topbar-height 64px` |

### Layout

- **Top bar** — brand mark + live call timer (`mm:ss / 06:00`) with progress fill.
- **Left rail** — the six steps with status badges (`Complete` ✓ / `Needs attention`
  / `In progress` / `Ready` / `Locked`); locked steps are disabled buttons.
- **Main content** —
  - [ScriptBubble](src/components/ScriptBubble.tsx): fixed greeting line for the agent.
  - [CustomerHeader](src/components/CustomerHeader.tsx): live summary cards (Customer,
    Address & Market, Contact, Agent/Tech) that fill in as the draft grows.
  - **Step panel**: header (step N of 6 + status pill), error banner, active step,
    and the Cancel / Back / Next button row.
  - **Orders tabs**: Product Orders / Work Orders tables.

### Accessibility notes

- Rail uses `aria-current="step"` on the active step; locked steps are real `disabled`
  buttons.
- Inputs carry `aria-label`s; the script line is `role="note"`.

---

## 9. Extension points

- **New step** — add to `stepsMeta`, create a component matching the prop contract,
  wire a `case` in `App`'s `stepPanel` switch and a draft slice + completion handler.
- **Real backend** — replace the four `mock*` functions (keep signatures).
- **Build out stubs** — Payment (card / bank / Finish & Pay) and Wrap up (customer
  confirmation + CRM actions) per the placeholders already in those components.

---

## 10. Run / build

```bash
npm run dev      # Vite dev server
npm run build    # tsc -b && vite build
npm run lint     # eslint
npm run preview  # preview production build
```
