# AGENTS.md — operating manual for working on IES Hub

This file is the entry point for coding agents and new contributors. IES Hub
is a vanilla-JS (ES modules, **no build step**) single-page app for the GXO
IES Solutions Design team — 7 design tools + 6 hub sections over a Supabase
backend (Postgres + Auth + RLS + edge functions), currently deployed to
GitHub Pages. Everything below is operational law earned over ~18 months of
shipping; the *why* behind most rules lives in [docs/gotchas.md](docs/gotchas.md).

Pointer map — read these before writing code:

| Doc | What it covers |
|---|---|
| [ARCHITECTURE.md](ARCHITECTURE.md) | Layout, 3-layer pattern, routing, shared layer, data model, conventions |
| [SECURITY.md](SECURITY.md) | Auth posture (TOTP/AAL2 gate), reporting, scope |
| [docs/gotchas.md](docs/gotchas.md) | Debugging scar tissue — traps that each cost a real session |
| [README.md](README.md) | Environments (prod/staging Supabase refs), test suite split, versioning |
| [OWNERS.md](OWNERS.md) | Ownership + escalation |
| [scripts/README.md](scripts/README.md) | When to run each operational script |
| [supabase/migrations/README.md](supabase/migrations/README.md) | Migration workflow, naming, staging→prod discipline |
| [supabase/functions/README.md](supabase/functions/README.md) | Edge functions: deployed set, auth gates, redeploy |

## The layering law

Every non-trivial tool/section follows `types.js` / `calc.js` / `api.js` /
`ui.js` (details in [ARCHITECTURE.md §3](ARCHITECTURE.md)). The one rule that
is never negotiable:

> **`calc.js` stays pure.** No DOM, no `window`/`document`, no clocks, no
> network, no Supabase. It must run under bare Node — that is what makes the
> pure test suite possible.

`api.js` is the only layer that imports `shared/supabase.js`. `ui.js` is the
only layer that touches the DOM. Enforced by convention, not tooling — so
enforce it yourself.

- **One bucket-cost path per pricing surface.** Every surface that prices
  pricing buckets — the price-strip tiles, the rate-card table, What-If, the
  override validator — must derive from `computeAll().pricingSnapshot`, or at
  minimum pass the resolved `laborOpts` bag into `computeBucketCosts`. Dropping
  `laborOpts` silently reprices labor by the effective-hours factor
  `(1 + OT×0.5) × (1 − absence)` (0.902 on house defaults), so two surfaces on
  the same screen quote different rates. This shipped for three weeks in the
  Price station and was caught by eye, not by tests
  (`test-cm-pricing-table-parity.mjs`). Never let a UI file assemble bucket
  costs as a second source of truth.

- **Indirect labor rides the P&L as `LABOR_SALARY`.** The monthly engine's
  per-line path covers direct lines only; `computeSummary().indirectLaborCost`
  → `buildProjectionParams.baseIndirectLaborCost` →
  `base_indirect_labor_cost` books indirect (labor escalation only — no
  seasonality, ramp, learning or UPH divisor). Any new projection caller must
  pass it, or the P&L silently drops every lead, supervisor and manager
  (`test-cm-indirect-labor-pl.mjs`). Node tests take the legacy yearly path —
  see docs/gotchas.md.

## Non-negotiable workflow rules

1. **Run `npm test` before every push.** That runs `scripts/run-tests.mjs`:
   an ES-module parse pass over every `.js` in `tools/`+`hub/`+`shared/`
   (catches errors the tests can't, since tests never import UI modules),
   then every pure `test-*.mjs`. Live-net tests (`test-rls.mjs`,
   `test-rls-isolation.mjs`, `test-invite.mjs`, …) are **excluded by
   default** — they hit real Supabase projects and default to prod. Only CI
   runs them, against staging. Do not run them casually.

2. **Cache-bust pins cascade transitively — use the script, never hand-pin.**
   Every script/import URL carries `?v=YYYYMMDD-sN`. Changed bytes behind an
   unchanged URL serve **stale from the Pages CDN for up to ~30 minutes**.
   Re-pinning a file changes its importers' bytes, which re-pins *their*
   importers, to fixpoint. On every commit that changes a `.js`/`.css` file:

   ```bash
   node scripts/pin-cascade.mjs --pin <YYYYMMDD-sN> --seed <changed-file> [--seed ...]
   ```

   Commit exactly the changed-file list it prints.

3. **Build-info beacon on every deploy, then verify it live.** Run
   `scripts/emit-build-info.sh` immediately before `git push origin main`
   and fold `build-info.json` into the commit (exact loop in
   [scripts/README.md](scripts/README.md)). After pushing, poll the live
   `build-info.json` until its `sha` matches HEAD (propagation 30 s–6 min).
   This is also the fallback when the GitHub Actions API is unreachable.

4. **Nothing is "shipped" until walked on the live URL.** Pure tests assert
   at the calc layer and never import UI modules — they miss UI parse
   errors, broken selectors, and CSS/DOM regressions. Do an actual clickable
   walkthrough of the changed surface on the deployed site, in a **fresh
   tab** (the SPA caches aggressively). This rule has been proven necessary
   three separate times; see docs/gotchas.md.

5. **Schema changes are migration files, applied to BOTH environments.**
   No ad-hoc DDL. Every schema change is a file under `supabase/migrations/`
   (naming + header conventions in its README), applied via
   `scripts/apply-migration.sh` — staging first, prod second, always. After
   any apply cycle, the migration-ledger hash must match on both DBs.

6. **Append-only tables need RLS *and* a trigger.** The pattern of record is
   `deal_bid_snapshots` (`supabase/migrations/20260723120000_p2a_deal_bid_snapshots.sql`):
   no UPDATE/DELETE policies **plus** a BEFORE UPDATE/DELETE trigger that
   raises. RLS alone is not enough — `service_role` bypasses RLS but not
   triggers. Copy that migration when building the next append-only table.

7. **Audit actions are enum verbs only.** `recordAudit({table, id, action,
   fields})` (`shared/audit.js`) — `action` MUST be one of
   `insert|update|delete|link|unlink`. The DB CHECK constraint
   (`20260418211208_x15_audit_log.sql`) rejects anything else, and because
   audit writes are fire-and-forget, off-enum actions are **silently
   dropped**. Put descriptive verbs in `fields.op`. Capture the actor before
   any `await` (see the JSDoc on `recordAudit` and docs/gotchas.md).

8. **Consult `shared/deal-fk.js` before any new deal-linked table or query.**
   The deal FK is spelled three ways across the schema (`deal_deals_id`,
   `parent_deal_id`, `deal_id`) — documented, deliberately *not* renamed.
   New tables MUST use `deal_id` (uuid REFERENCES `deal_deals(id)`) and be
   added to the map + the pinning test (`test-c4-deal-fk-map.mjs`) in the
   same change.

9. **Grep the schema before writing SQL or payload code.** Real column names
   and CHECK constraints live in `supabase/migrations/`; do not guess them.

10. **Auth touchpoints live only behind the `shared/auth.js` seam.** No file
    outside it (plus `shared/supabase.js` client config) may call Supabase
    Auth directly — enforced by `test-auth-seam.mjs`; identity inventory for
    the GCP swap in [docs/auth-map.md](docs/auth-map.md).

## Invariants that look like bugs

Do **not** "fix" any of the following. Each is intentional, ruled on by the
product owner, and most are pinned by `test-invariants-soundness.mjs` or a
dedicated regression test. If you believe one is wrong, raise it — don't
patch it.

- **Deal card margin is ★-weighted.** Weighted by starred scenarios, not a
  simple average.
- **Deal grade math** (`tools/deal-manager/calc.js`): margin ×35% ·
  EBITDA ×25% · payback ×20% · NPV ×20%; thresholds A≥90 B≥75 C≥60 D≥45.
  It is user-visible via the grade ⓘ popover — change the popover if you
  change the math, and vice versa.
- **Σ★ (deal revenue roll-up) is engine-first.** Computed from starred
  scenarios' engines at read time, never from stored figures
  (`test-dm-rollup-engine-first.mjs`).
- **Total SQFT and Σ★ have different inclusion rules — on purpose.** Total
  SQFT is *scope* (all sites, estimates included, marked with an "est"
  pill); Σ★ is *priced* (starred sites only). They are not supposed to
  reconcile.
- **★ on `deal_sites` is the sole authority for bid membership.** The old
  `in_bid` column was dropped from both DBs (2026-07-22); do not resurrect
  it.
- **`deal_bid_snapshots` is append-only by design.** Re-submission = new
  row; the trigger blocks UPDATE/DELETE even for `service_role`. For
  `deal_outcomes` bid prefill, explicit values always beat snapshot values.
  Snapshot payloads carry `schema_version` (`buildBidSnapshotPayload`,
  `tools/deal-manager/calc.js`) — bump it on any shape change.
- **`feedback_votes` is deliberately NOT append-only** (unlike
  `deal_bid_snapshots`): deletes ARE the un-vote. One row per
  (feedback item, user), enforced by a unique constraint; no UPDATE policy
  and no immutability trigger — do not "fix" this by adding one.
- **`approve_scenario` is owner/admin-gated (2026-07-23 ruling).** Approval
  is a write-power: team/shared visibility grants READ, never approval — do
  not add a team arm to the gate. Never DROP this fn (ACL drift); always
  CREATE OR REPLACE.
- **An approved snapshot freezes OVERRIDES, not catalog defaults (2026-12-09,
  ruled by Brock).** `approve_scenario` snapshots each heuristic as
  COALESCE(override, catalog default) and never sees the model's project
  columns, so `resolveCalcHeuristics` takes the snapshot only for keys whose
  row carried an `override`; every other key resolves exactly as live.
  Approving must change no numbers (`test-cm-rate-lock-parity.mjs`). The
  fuller fix is to snapshot the client-resolved values at approval.
- **`deal_outcomes` reads through the parent deal's visibility** (aligned
  with siblings 2026-07-23); its WRITE policies stay row-owner-or-admin.
- **`paybackMonths === 0` is a sentinel** meaning "never recovers", not
  "instant payback". Zero-payback with startup cost scores 0 in the grade.
- **Cost Model landing is cold-start-gated.** A hard refresh shows the
  scenario landing; in-session re-entry keeps the editor. Both are expected.
- **CM deal-detach is an explicit confirmed modal** — not a silent action.
- **Market Explorer counts are not status-filtered** — deliberate.
- **Old WSC scenarios size bigger than new ones** — the Shell-W default
  changed; historical scenarios are not migrated.
- **Y1 learning-curve divergence is hidden in the UI** by owner ruling.
- **Ingest edge functions require dual auth**: a platform-valid Bearer
  (publishable key) *and* `x-ingest-secret`. Publishable-only gets 401.
  That's the gate working, not broken
  ([supabase/functions/README.md](supabase/functions/README.md)).
- **Monthly seasonality reads `getBlendedSeasonality(model)`, never
  `model.seasonalityProfile` directly (S7, 2026-07-28).** The blend is the
  volume-weighted mix of every outbound channel's curve; single-channel
  models pass through unchanged. The legacy field is a dual-write mirror of
  channels[0] only — reading it on a multi-channel model silently drops
  every other channel's curve (that was the pre-S7 bug). Same commit:
  channel Activity is outbound/returns ONLY (`normalizeChannelActivities`
  coerces stored inbound/transfer on load — they were cosmetic), and By-mix
  allocations are guarded to Σ=100% (`checkMixAllocations` /
  `normalizeMixAllocations` in calc.channels.js).
- **The channels→legacy dual-write is FULLY RETIRED (S7d, 2026-07-28).**
  `syncLegacyFromChannel` is deleted; channels[] is the sole volumes store.
  Labor lines source volumes via `line.volume_source = {channelKey, figure}`
  (resolved through `calc.channels.resolveVolumeSource`; saved
  `volume_source_idx` converts at hydrate via
  `api.migrateLaborVolumeSources`, numbers untouched). Sourcing is
  **copy-at-selection by ruling** (July). **REVERSED 2026-12-08 (Brock):**
  labor lines will link LIVE to a driver in `tools/cost-model/calc.drivers.js`
  (the driver register: pick mix, inbound profile, returns by handling
  unit); billing rates bill on the same drivers and lock at approval; any
  departure from a driver is an audited override (required reason, who,
  when, stale flag — `addOverride` / `exceptionRows`). Drivers are ON by
  default since pin 20261208-v5e (localStorage `ies.cm.drivers`='0' opts a
  browser out); linked lines sync on every render (`_syncDrivers`). Pick mix, inbound profile and returns-by-handling-unit live in
  `calc.channels` (`channelPickMix`, `channelInboundProfile`,
  `channelReturnsHandled`); `getChannelDerived` / `getTotalReturns` /
  `getAggregateInbound` honor audited driver overrides (`volumeOverrides`,
  target kind `driver`) so generators and labor read ONE set of figures.
  The Volumes page's 'Volume drivers' table is the only override surface;
  never reintroduce unaudited per-channel pins. Phase 2 (pin 20261208-v5j): variable
  rates bill on `calc.drivers.bucketBillingVolume` (explicit
  `bucket.billingDriver` > unit-matched line drivers > the lines' channels in
  the bucket unit > all channels); approval writes `model.pricingLock`
  (keyed to that project row, so clones re-derive) and the enrich step
  bills locked rate x current driver volume. Designer overrides beat the lock. Billing
  on drivers (Phase 2) is not built yet. Never
  reintroduce a legacy mirror or new readers of
  `volumeLines`/`orderProfile`/`seasonalityProfile` —
  `backfillChannelsFromLegacy` is the one-way legacy→channels hydration
  path for old saves.
- **SKU families cut across channels (2026-12-08, Brock).**
  `model.skuFamilies = [{key, name, unitsPerCase?, casesPerPallet?,
  returnsPercent?, palletizedPct?, shares: {<channelKey>: pct}}]`. Pack,
  returns rate and arrival are PRODUCT attributes; pick mix, lines/order and
  units/line stay CHANNEL attributes. `calc.channels.channelFamilySlices` is
  the one split (shares < 100% leave an "Other products" slice on the
  channel profile; > 100% scales down); pack-dependent channel figures are
  the SUM of slices in both the register and `getChannelDerived` (returns,
  inbound pallets), so generators and labor still read one set of figures.
  Family drivers are `<channel>~<family>:<figure>` and
  `__all__~<family>:<figure>`; site `__all__:<figure>` sums channel rows
  only. Orders / orders packed never split by family. A model with no
  families computes byte-identically (`test-cm-sku-families.mjs`).
- **Services are drivers too (2026-12-08, Brock: replen, kitting, VAS).**
  `model.services = [{key, name, channelKey|'__all__', familyKey?, basis:
  orders|units|cases|lines|fixed, rate (% of basis, or annual count when
  fixed), componentsPerKit?}]` → drivers `svc:<key>` (+ `svc:<key>:components`
  for kits), grouped as "Services", carrying their own billing `unit`. A
  VAS line on a service is LINKED, not an exception — never make users type
  VAS volumes. Case-pick replen is the `palletDrops` figure (cases picked ÷
  cases per pallet); it is deliberately NOT a required-coverage check.
  The old VAS section is NOT a second model of the same work: a service's
  `costPerUnit` (materials) is synced into one `vasLines` row tagged
  `_svc: <key>` whose volume is the service driver
  (`calc.drivers.syncServiceCostLines`, run with the labor sync); summary,
  monthly P&L and buckets keep reading `vasLines`. Hand-made VAS rows (no
  `_svc`) stay typed.
- **Inventory work is a site driver from CUBE (2026-12-08).**
  `__all__:storageLocations` = linked CUBE gross positions + shelving
  locations; `__all__:locationsCounted` = that × `model.inventory.
  cycleCountsPerYear` (default 4). No CUBE link → no inventory drivers.
  A SKU family may carry `seasonality.monthly_shares`; lines on its drivers
  (and family-scoped services) staff to that curve (`lineSeasonShares`).
- **A linked CUBE design outranks COST's rough facility-size estimate
  (2026-12-08).** When `project_data.linkedWscFacts.totalSf` is present
  (written by a CUBE save on a design whose `parent_cost_model_id` points at
  the model), the Total SF hint and the Summary heuristic cite CUBE; the
  pallet-only estimate (which ignores pick/pack/staging space) only runs
  without a link. Hearthwood Columbus is linked to its CUBE design.
- **COST Build % counts input sections only.** Derived views return 'na'
  from `_sectionCompleteness` and are excluded from the denominator; every
  input section needs a real rule (Implementation had none until
  2026-12-08). Y1 margin everywhere in COST (rail, Price station, review
  doc) is Y1 gross profit / revenue — never revenue − totalCost.
- **COST v2 is the default front end, not a second engine (2026-12-08).**
  `tools/cost-model/shell-v2.js` + a per-browser `ies.cm.layout` key
  (absent = page layout; `'classic'` = station layout via the
  "Classic layout" link in the page-list footer) swap
  the D shell's spine/sub-nav for five pages (Brief/Volumes/Operation/Price/Review — Volumes split out of Brief 2026-12-08)
  over the SAME sections, `computeAll()` and saved models. Never fork calc
  or persistence for v2; anything v2 shows must come from the shared seam.
  Headline figures on every page use ONE component, `renderStrip()` (one
  row, ≤7 sections, never wraps, no "+N more") — don't add card grids.
  The Volumes and Operation pages are PURE render modules
  (`v2-volumes.js`, `v2-operation.js`): ui.js passes state + the few
  ui-owned renderers through a `ctx` object and keeps all event wiring; each
  has a no-DOM render test (`test-cm-v2-*-render.mjs`). New v2 pages follow
  that pattern — never compute engine inputs inside them.
- **House-standard generators must pass COST's own checks (2026-12-08).**
  The four `autoGenerate*` functions are v2's "answer first" defaults and
  its "what differs from house standard" baseline. Their no-catalog
  fallbacks equal the reference-template spans (team lead 15, supervisor
  25, ops manager 75 rounded, inventory 50, IT 150); overhead must land in
  8–15% of cost and indirect in 15–25% of headcount on the Hearthwood
  fixture (`test-cm-standards-calibration.mjs`). Workers comp lives in the
  labor benefit load, never overhead; property insurance and utilities live
  in facility cost, never overhead; supplies scale per order; no LED
  start-up line when a TI allowance is set; no indirect Returns Processor
  when a direct line handles returns.
- **PULSE is the landing page; Command Center and Market Explorer are hidden
  (2026-12-09, Brock).** Default route is `pulse` (router + index.html
  fallbacks). `overview` / `marketmap` stay registered so old links work, but
  are out of the nav and out of search (`shared/search.js` HIDDEN set). Do not
  re-add them to the nav without a ruling.
- **CREW (hub/crew) is the DOS resourcing port; one hours table, not two
  (2026-12-09).** DOS used a Queue + Weekly table pair because Coda couldn't
  write consistently; `crew_hours` has unique(member, project, week_start,
  category) and every write is an upsert on that key — that IS the duplicate
  guard. Weeks are Mondays (DB CHECK). A member sees projects where they are
  a lead or in `crew_project_members`; Admin projects are visible to all.
  Hours are writable by the member (crew_members.user_id = auth.uid()) or an
  admin; team/projects/SF mirror are admin-write. IES stage numbers 1–6 use
  `DOS_STAGES` (tools/deal-manager/calc.js) names — never a second list.
- **PULSE pipeline is a Salesforce mirror (sf_accounts, sf_opportunities)
  seeded with FICTIONAL demo rows (is_demo = true, 2026-12-09).** The SF sync
  will write real rows via service role; UI labels the source from `is_demo`.
  Seed is re-runnable and deterministic (ids = md5(name), hours via hashtext)
  — edit `scripts/gen-crew-pulse-seed.py`, not the generated SQL. Hearthwood's
  opportunity/project link to the real [DEMO] Hearthwood deal; PULSE rows open
  it via `#deals?deal=<id>` (PURSUIT reads `readDealFromUrl` after loading).
- **PULSE divisions are GXO's five divisions (2026-12-09, Brock).**
  `division` = Aerospace & Government; Industrial, Food & Beverage;
  Technology; Retail; Ecommerce. `vertical` = the gxo.com/industries name.
  Never geographic regions, never the older revenue-vertical list. Map lives
  in `scripts/gen-crew-pulse-seed.py` (VERT); existing envs got it via
  20261209060000. Solutions sub-teams are Strategic / Enterprise / Direct
  (`crew_members.sols_team`); Engineering keeps Facility Design / Network &
  Modeling. Demo win rate runs ~20% (5 won / 20 lost in the 120-day lookback).
- **Utilization = project time ÷ time worked, ceiling 80% (2026-12-09,
  Brock).** `crew/calc.js` `projectPct` = project hours ÷ (hours logged −
  Holiday − PTO); above `PROJECT_CEILING` (80) a person or team is
  OVER-utilized — that is the primary measure everywhere (KPI bands, chart
  ceiling line, matrix default, outlook, signals, who-has-room). Hours ÷ 40 h
  capacity (`pct`) stays as the secondary "Hours vs capacity" view.
  **Utilization counts designers only: team leads (`is_leader`) are left out
  everywhere (2026-12-09, Brock)** — `teamTrend` defaults to
  `includeLeaders: false`; "Hours in" passes `includeLeaders: true`.
  **Available hours = `availableHours(project, worked)` = 80% × time worked −
  project hours, on a window's totals, floored at 0 (2026-12-09)** — the
  same basis as utilization, so nobody shows hours available while over
  80%. The old capacity basis (`roomUnderCeiling`, 80% × (40 − time off)
  per week) showed Ivy 6 h at 82%; it is kept only as a helper. UI says
  "available", never "room". Sub-team rows (`subTeamOutlook`) and
  `whoHasRoom` use the same pool and rule, so they add up. `whoHasRoom`
  returns everyone ranked by hours available, then lowest utilization
  ("closest to the ceiling" when nobody is under 80%). CREW opens on Team
  utilization by default; `#crew?tab=planning` deep-links Enter hours
  (PULSE's Your week chip uses it). The utilization chart's y-axis floor is
  dynamic (10 under the lowest point, rounded down to 10, never above 60).
- **Orange means over the 80% ceiling, nothing else (2026-12-09, Brock).**
  Every utilization number, bar, point, sparkline and label uses one color
  rule: over 80% project time = GXO orange `#ff3a00` (text and marks alike),
  at or under = ink. "This week" markers, rank #1, missing-hours dashes and
  PULSE's In design figure are ink or gray, never orange. Sparklines turn
  orange on the last 4 actual weeks' average, the same test as the KPI.
  Hours-vs-capacity mode keeps its own scale (orange over 105%, gray under 80%).
- **Utilization visuals have one home: `hub/crew/charts.js`** (shared by CREW
  and PULSE). One y-scale (%), dashed orange 80% project ceiling (points above
  it turn orange), forecast dashed; the current week plots the rate among
  people who have entered hours, never the raw partial total. People enter hours
  in CREW → "Enter hours"; PULSE's "Your week" card links there.
- **Weekly project updates: one row per (project, week) (2026-12-09).**
  `crew_project_updates` ports DOS Deal Updates TBL (updates, next steps,
  "no updates this week"), upserted on unique(project_id, week_start) — the
  latest is max(week_start), not a flag. Anyone on the project (lead or
  `crew_project_members`, via `crew_on_project()`) or an admin can write;
  `author_id` = last saver. Entered under the hours grid on CREW → Enter
  hours; history on CREW → Projects; latest next step on PULSE Deals in
  design. Demo rows are `is_demo` (seed 20261209040100, re-runnable).
- **One hub chrome: `shared/hub-page.js` (2026-12-09, Brock).** PULSE, CREW
  and PURSUIT (list views) render their header with `pageHeader()`, headline
  figures with `kpiBand()` (the black band, ≤7 figures) and every toggle with
  `segmented()`. Hover detail uses `data-tip` + `bindTips()` (one dark
  tooltip), never native `title`; the utilization chart keeps its own
  crosshair via `data-ut`. First-paint motion (`animateIn`) runs once per
  mount — count-up on `[data-count]`, `.hp-reveal` stagger, `.ut-draw` /
  `.hp-grow-x|y` chart draw-in — and respects reduced motion. Don't add a
  fourth header or KPI style to a hub section. COST keeps `renderStrip()`.
- **PULSE "This week" signals are computed, never typed**
  (`hub/pulse/calc.js signals()`): designs due ≤14 days, sub-team over
  over-utilized (forecast project time > 80%) / most room, deals without an
  update this week, deals built in the Hub. ≤4, each links where it is fixed.
  CREW "Who can take the next deal?" is `crew/calc.js whoHasRoom()` (project
  hours of room under the 80% ceiling, leaders excluded).
- **PULSE reads summary → demand vs capacity → drivers → detail (2026-12-09,
  Brock).** Order: header (with the personal "Your week" chip in its right
  slot) · division filter · KPI band · This week signals · Demand vs capacity
  (Expected to close + 90-day closes beside Team utilization + sub-team
  outlook, under one computed line from `pulse/calc.js demandVsCapacity`) ·
  pipeline by stage + division · Deals in design table last. Don't move the
  table back above the charts.
- **"DOS" is not user-facing (2026-12-09, Brock).** In the UI the six-stage
  framework is the "Solutions Cycle" ("Solution" where one word must do):
  PURSUIT's tab, workflow rail, toasts, tour, search keywords. Code names
  (`DOS_STAGES`, `detailTab === 'dos'`, table comments) stay as they are.
- **PURSUIT deal Overview shows the Design team from CREW (2026-12-09).**
  The CREW project with `deal_id` = the deal (attribute Pursuit): solutions
  lead, engineering lead, then `crew_project_members`; the header line
  shows the two leads on every tab. Tab order: Overview,
  Win Strategy, Sites, Solutions Cycle, Financials, Sensitivity, Compare,
  Package, Artifacts. CREW has no contractor toggle (GXO uses none).
- **PURSUIT has no hours view (2026-12-09, Brock).** The old "My Hours" tab
  synthesized hours from revenue and contradicted CREW; it is deleted and the
  header links to CREW. PURSUIT's sub line states "N of M in design" where M
  is PULSE's count (`pulse/calc.js countInDesign`) — PURSUIT lists only deals
  built in the Hub; never seed fake deals to close that gap.
- **ORBIT is center-of-gravity only (2026-12-10, Brock).** One four-page
  flow (Demand → Costs → Service → Results) with a live rail; no
  Quick/Engineering tiers, no NetOpt hand-off. Don't add network-optimization
  features (lanes, multi-echelon, flows) — that scope was ruled out.
- **ORBIT solves through `calc.solveScenario` only.** UI, Web Worker
  (`worker.js`) and tests all call it; `ui.js` renders its output and edits
  points/config. Auto-k lives there: with a cost per site the lowest total
  wins (k=1 included); without one, the knee. Service mode = fewest sites
  meeting the target (`serviceConstrainedSolve`).
- **ORBIT engine units are always miles and the scenario currency.** Metric
  (UK & IE) is display only: convert at the input/label edge with
  `toDisplay*/fromDisplay*` (region.js). `buildCostModelFacts` stamps
  `region`, `currency`, `distanceUnitInternal: 'mi'` so a £ result is never
  read as $ in COST.
- **ORBIT rate basis.** `for_hire` (default) = rate per loaded mile, ×1.0;
  `private_fleet` = cost per mile driven × round-trip factor. Saved scenarios
  with no `rateBasis` and rt > 1 open as `private_fleet` so their numbers
  don't move. Always read the multiplier via `roundTripFor(cfg)`.
- **ORBIT outlier cap is placement-only.** It sets `placementWeight`; cost,
  coverage and totals always use the real `weight`.
- **Hearthwood is the canonical demo/walkthrough deal** (see
  `run_offline_hearthwood.mjs` and many tests). Known quirks in its live
  data (as of 2026-07): the Memphis site is a byte-copy of Columbus's model
  and reprices on first save — intended; the Dallas Spoke site is an
  estimate (no priced model). Don't "clean up" the demo data.
## How work is organized

- **Multi-agent by default, disjoint file scopes.** Work fans out to
  parallel agents only when their file sets don't overlap. The main thread
  is the **integrator** and owns all cross-agent residue (pin cascades,
  shared-file conflicts, doc updates).
- **Waves that share a file run sequentially**, never in parallel.
- **Agent self-reports are unverified.** The integrator verifies claimed
  work against `git diff` and (for DB work) against the actual database
  before believing it.
- **Live verification uses the Hearthwood demo deal**, checked DB→UI in a
  fresh tab.
- **Commit before running mutation probes.** DB probes against append-only
  or prod tables use self-rolling-back `DO` blocks (insert-ok /
  update-blocked / delete-blocked, zero residue).
- **Re-verify "unused" inventories by grep before destructive action.**
  Stale internal audits have been wrong before.
- **User-reported dead inputs are ~90% real bugs.** When a user asks how a
  number works, expose the engine breakdown in the UI (the grade ⓘ
  pattern), don't write prose docs.
- **One deal-wide home for a concept** beats per-line duplicates.

## Maintenance contract

> **This file and docs/gotchas.md are updated as part of every shipped
> wave. If you shipped behavior that future maintainers could misread, or
> learned a rule the hard way, record it here in the same commit.**

Do not put secrets, tokens, connection strings, or personal-account details
in this file or anywhere else in the repo. Supabase project refs and public
URLs are fine (already in [README.md](README.md)).
