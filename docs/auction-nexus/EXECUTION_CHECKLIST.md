# Auction Nexus execution checklist

Work through the tasks in order on the development branch. For each task, record the evidence, checks and commit before advancing. Mark an item complete only when its pass condition is met. Keep the original forecasts, actual auction state, hypothetical scenarios and subjective forecasts distinct.

| # | Task | Pass condition |
| --- | --- | --- |
| 1 | Complete the baseline audit and verify the canonical inputs | The requirements matrix is linked to the implementation. Tests reconcile every registry lot to the official list, the first 87 forecast keys, the ten opening franchise budgets and vacancy totals, and the known identity holds. |
| 2 | Reconcile scouting and identity evidence | Produce a lot-level disposition for every open source, identity, position, pace phase, type and fitness question. Unsupported claims stay on hold with a recorded reason. |
| 3 | Validate the tactical role catalog | Reviewed tactical roles and secondary roles flow through existing consumers. Missing role evidence stays unknown, and coverage counts reconcile to the register. |
| 4 | Preserve and verify the regular-window forecast archive | Audit the 87 lot assessments and sparse revisions. Confirm publication history, hammers, bidder ranks and unknown cells survive projection into the existing surfaces. |
| 5 | Implement all ten franchise strategies | The 40 documented routes activate from explicit events where specified. Preserve priorities, shared purse allocations, fallbacks, saturation and franchise-specific differences. |
| 6 | Validate combinations and viable XI/XII routes | Test starter, backup, domestic and overseas permutations, disjoint budget allocations and structural upgrades through the existing lineup tools. |
| 7 | Complete scenario state and auction legality | Replay missed targets, overspend, bargains, duplicate players, eligibility, exhausted slots and repeated events. Preserve the separation between hypothetical and actual transactions. |
| 8 | Complete conditional forecast evolution | Apply supported acquisition, rival, demand and role effects to bids and hammers. Preserve unknowns and distinguish forecast revisions from probabilistic model output. |
| 9 | Verify historical calibration inputs | Establish the presentation and recall evidence available for 2023–26, validate known outcomes and document evidence gaps in denominators and sequence. |
| 10 | Complete recall proximity | Validate R1–R5, fresh-versus-recall choices, waiting risk, replacement feasibility, repeat recall and timing under representative saved scenarios. |
| 11 | Complete the accelerated nomination framework | Exercise fresh and mixed rounds, primary and insurance requests, union, capacity, allocations and non-requesting bids. Keep Sets 13–39 open for progressive research. |
| 12 | Complete the joint market and probability model | Validate request, call, bid, sale and joint outcomes independently across runs. Preserve branch dependencies, actual eligibility and documented uncertainty. |
| 13 | Verify Competition, Market and Sets | Check the meaning and branch consistency of 2,820 player-franchise cells and 390 franchise-set cells, including suppressed bids and unknown evidence. |
| 14 | Verify Strategy, Playbook and Projected Squads | Show consistent franchise, scenario, route, priority and XI data through existing entry points. |
| 15 | Verify Navigator, Role Matrix, Price Lab and Method | Check reviewed data, forecast versus model values, unknowns and market context using the existing UI. |
| 16 | Verify Franchises and Squad HQ | Reconcile purse, vacancies, depth, roles and strategy with Auction Nexus in the shared scenario. |
| 17 | Verify Live Room and Arena integration | Exercise shared choices and transitions without changing the recorded actual auction state. |
| 18 | Run independent acceptance and visual regression | Run the handoff cases, realistic permutations, relevant unit and integration tests, type checks, lint, production builds and visual comparisons against the existing UI. |
| 19 | Review release readiness | Update the requirements matrix, decision ledger and validation report. Review Git and Vercel release gates under the current authorization. |

## Completion record

| Task | State | Evidence |
| --- | --- | --- |
| 1 | Complete | Eight focused tests passed. [Requirements matrix](REQUIREMENTS_MATRIX.md), [December 12 source reconciliation](MARKET_RESEARCH_2026-12-12.md) and [validation results](VALIDATION_REPORT.md) record the baseline and unresolved evidence. |
| 2 | Complete for lot dispositions | [Evidence review](EVIDENCE_REVIEW.md) records 282 dispositions and imports the 134-player retrospective source ledger. All 134 independent match-level reviews remain open. The scouting ingestion validates official serial, name and set. |
| 3 | Complete | The final code passed all 30 focused tests across the auction suites. The local type-check overlay found zero diagnostics in the changed scouting and classification files. The API rejects stale batting evidence and the static fallback preserves reviewed style and career-window notes. Full workspace checks remain under Task 18. |
| 4–19 | Pending individual acceptance | The [implementation status](IMPLEMENTATION_STATUS.md) records work already present on the branch. |
