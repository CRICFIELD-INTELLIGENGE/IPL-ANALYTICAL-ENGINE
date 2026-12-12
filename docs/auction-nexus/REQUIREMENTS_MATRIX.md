# Requirements traceability matrix

Paths below are relative to the API server unless identified otherwise. Implemented describes code present at the pinned audit baseline. Runtime verification is tracked separately.

| ID | Handoff requirement | Existing implementation | Audit status / gap |
|---|---|---|---|
| REG-01 | §02, §30 canonical 282-player, 39-set registry | data/auction-2027/official-list.json, registry.ts, build-registry.ts | Implemented; verify runtime integrity and first 87 alignment |
| EVD-01 | §02, §28, App D–E evidence, positions, phases and uncertainty | classification.ts, registry.ts, requirement.ts, sourced-evidence.ts, benchmark.ts | Partial; reconcile HOLD, role corrections and identity/fitness conflicts before treating data as verified |
| HIS-01 | §01, §03, App C replay and uncapped calibration | auction-nexus/replay-2026.ts, market.ts and backtests | Requires verification; compare historical classifications against actual event provenance |
| BASE-01 | §04 opening and post-regular reference states | retention/official.ts, auction-nexus/build.ts, franchise DNA | Conflicting inputs; snapshot purse/slots differ by vintage and discussion, and aggregate-only outcomes must remain hypothetical |
| STR-01 | §05–09, §22 complete A–D routes and transitions | plan.ts teamPlan/selectTargets, combo.ts, handbook.ts | Partial; whole combinations exist, but the specific route transitions are mainly narrative |
| STR-02 | §02 P0–P3, assurance, budget policies, shared marquee | policy.ts, assurance.ts, lib/arcade-rules recruitment assurance, plan.ts | Partial; protect purchased role contribution, confirm handling for P3 and starter vs depth |
| STR-03 | §28 CSK and other reconstructed roles/XII | pathways.ts, alternatives.ts, xi-permutations.ts, handbook.ts | Partial; bounded existing XI alternatives and CSK pairs, missing explicit nationality/phase route triggers and portfolio caps |
| PROB-01 | §10–25, §28 immutable 87-lot forecast evolution and nulls | target-ledger.ts, valuation.ts, scenarioIntel | Missing handoff history at audit baseline. Current forecast models do not encode original/revised deliberations |
| PROB-02 | §25, §30 distinct request, nomination, bid, sale and joint outcomes | engine.ts, timing.ts, scenarioIntel, competition-index.ts | Partial; different metrics exist, verify conditions and avoid equating model odds with owner forecasts |
| STATE-01 | §22, §30 replay, provenance, separate actual/mock | plan.ts buildState, routes/auction-2027.ts, live room and Arena | Partial; separate replay input exists. Verify duplicate retries, event source semantics, integer prices, stale caches and consistency between live lookup paths |
| LEGAL-01 | §02, §31 budget, player uniqueness, squad/OS/eligibility | buildState, bidCeiling, engine.ts, decision/playing-xi.ts | Partial; sale rules cover purse/slots/duplicate, check lifecycle, minimum squad, retained conflicts and Impact rule in relevant contexts |
| RECALL-01 | §26–28 franchise × branch × role × round R1–R5 | timing.ts, target-ledger.ts, acceleratedShortlist | Missing R1–R5 and fresh-vs-recall comparison; existing accelerated status is broad |
| NOM-01 | §03, §27, §30 fresh AR1, later mixed and repeated recalls | engine.ts regularThrough/nominationsPerTeam; timing.ts and buildState | Conflicting; one accelerated pass can mix earlier unsold with fresh lots and state lacks per-round request boundaries |
| NOM-02 | §26–27 department allocations, union, unused capacity, non-requesters | engine.ts presentationOdds, plan.ts acceleratedShortlist | Partial; simulator can union requests and other teams can bid. Department allocation and research status need explicit handling |
| UI-01 | §29 Strategy, Playbook, Navigator, Role Matrix and Price Lab | auction-plan routes, playbook, ledger, navigator, classification, valuation | Partial; shared data exists; run same-scenario/plan tests and verify evidence and forecast distinctions |
| UI-02 | §29 Competition, Market, Franchises/HQ, Sets, Squads, Live/Arena and Method | competition-index, market, franchise-dna, sets, Nexus snapshots, war-room and UI | Partial; static and scenario consumers coexist, sync/up-to-date behavior unverified |
| QA-01 | §31 acceptance cases, UI preservation, lint/type/build/regression | current auction test suites and production build | Requires verification; prior tests did not cover all handoff paths or all 390 decisions |
| DOC-01 | §31 persistent source, audit, decisions, progress and validation | docs/auction-2027 and docs/auction-plan | Partial at baseline; this directory adds durable entry points |

Duplication risks: War Room baseline ceilings coexist with the scenario ceiling. Simulator uses its own bid calculation and may differ from the planner. Static snapshots can age independently from scenario data. Team and role ledgers should share identifiers and state while retaining each calculation's purpose. Existing fit/valuation scores are inputs; do not add an overall weights formula. Verify broad fit thresholds and hard budget floors before promoting depth to essential coverage.

## December 12 baseline acceptance

| ID | Verified on the development branch | Outstanding |
| --- | --- | --- |
| REG-01 | All 282 runtime lots match the parsed official register in order, set, identity, country, cap status and reserve across 39 sets. Exactly the first 87 resolve to the 12.9 subjective forecast. | Audit the contents and revisions of the 87 forecasts in task 4. |
| BASE-01 | All ten verified opening rooms match the December 12 IPL overview. The league opens with 66 vacancies, 25 overseas vacancies and ₹295.60 crore. | Evaluate the hypothetical post-regular baselines separately in scenario tests. |
| EVD-01 | The public dossiers exclude all three unresolved alias segments and the conflicting Lot 1 excerpt. | Resolve the evidence backlog in task 2. |

## Development branch changes after the audit

| ID | Branch status | Remaining acceptance |
|---|---|---|
| REG-01, PROB-01 | 87 recovered forecasts and 1,360 team/metric observations preserved. Official list cross-check passes. | Consume recovered snapshots in the existing scenario engine. Implement the specific conditioned deltas. |
| BASE-01, STR-01 | Ten reference baselines and 40 written strategy routes structured. | Bind reference definitions to event-driven route selection. Verify official baseline separately. |
| RECALL-01 | Provisional team API comparison for remaining open mandates. | Derive R4 from the XI optimizer, compare waiting risk, and validate real cases through APIs. |
| NOM-01, NOM-02 | Opt-in simulator round rules and request traces. | Connect actual round/request lifecycle and validate complete branch behavior. No later final shortlists. |
| QA-01 | Source integrity and focused test coverage. | Full acceptance and independent integration review. |
