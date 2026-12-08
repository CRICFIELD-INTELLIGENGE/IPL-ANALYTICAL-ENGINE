# Dynamic Auction Intelligence — audit (2026-12-08)

Worktree `wt-tactical` (branch `feature/tactical-intelligence`). What exists, what is integrated, what is new.

## Already built — reuse, do not duplicate

| Piece | Where | What it gives |
|---|---|---|
| Official registry (282 players, 39 sets, reserve prices, identity, form, pressure, role DNA, composition fit) | `services/auction-2027/registry.ts`, `data/auction-2027/registry.json` | Player identity, set order, eligibility, cricket evidence |
| Player Intelligence valuation | `services/intelligence/*`, `modelValuation()` | Model market value for 64/282 (holdout MAE ₹2.15 Cr, 80% range 79.8%) |
| Auction Nexus multi-agent Monte Carlo | `services/auction-nexus/{engine,build}.ts`, `data/auction-2027/nexus.json` | 10 rule-based agents, official set order, within-set shuffle, accelerated pass, live-result prefix, seeded RNG; per player p10/p50/p90 price, sold share, likely buyers, bidding-war share, early-vs-late price (order sensitivity) |
| Scout Lab 3.0 | `services/scout-lab/*` | Franchise Fit Index (need/impact/form/pressure), feasibility, Plan A/B/C by role group |
| Curated recruitment mandates (67, all ten teams) | `data/retention/franchise-intelligence-2027.json` | Tactical requirement, P0–P2, IND/OS, deployment, gap type, preferred XI, Impact options |
| Squad state (purse, slots, overseas) | `officialRoom(2027, team)` via Nexus `buildInputs()` | Canonical purse and vacancies |

## Problems found

1. **Mandates are not connected to players.** The 67 mandates are text ("Indian powerplay pacer"). Nexus and Scout Lab only know coarse groups (batter / pace / spin), so a powerplay pacer and a death specialist are the same need.
2. **Duplicate valuation engine.** `auction-digital-twin-2027.json` (`scripts/compute-auction-twin.py`) is a second Monte Carlo over 80 *released* players (set "REL"), not the official 282-player list, with no backtest. Squad HQ Auction Strategy draws its candidates from it. It should be retired in favour of the registry + Nexus.
3. **Purse disagreements.** Official retention room (used by Nexus) vs curated intel file:
   - MI ₹32.60 Cr vs ₹30.25 Cr ("reported")
   - GT ₹8.75 Cr / 2 OS slots vs ₹9.75 Cr / 1 ("scenario")
   - PBKS ₹18.60 Cr / 6 slots vs ₹24.60 Cr / 7 ("scenario")

   The canonical state uses the official room. The curated figures are scenarios.
4. **No budget plan, set roadmap, demand matrix, ripple effect or accelerated shortlist** per franchise anywhere.
5. **Validation limits carried forward.** The Nexus history price prior does not beat the reserve price as a point estimate (MAE ₹1.55 Cr vs ₹1.54 Cr); its 80% range held 85%. So prices are shown as scenario ranges, never as calibrated probabilities.

## New in this increment (P0 core)

`services/auction-plan/` — one shared Dynamic Auction Planning service:

- `requirement.ts` turns each mandate into a structured requirement (nationality, discipline, pace/spin type, phase, batting slot, XI vs backup). It scores each registry player against it from role DNA phase records, jobs, pressure and composition fit. Ineligible players are excluded, never scored low.
- `plan.ts` covers:
  - canonical auction state, rebuilt from events (official live results + scenario events kept separate)
  - per-mandate Plan A/B/C with Nexus price ranges
  - budget plan (minimum / recommended / comfortable range / maximum / contingency) under seven spending strategies
  - Franchise × Player demand matrix per set
  - set roadmap with recommendations and waiting risk
  - order-sensitivity class (from Nexus)
  - ripple diff after any scenario event
  - accelerated-round shortlist
- API: `/api/auction-plan/*`.
- Squad HQ Auction Strategy reads it.

## Not in this increment (next)

- Mandate-level agents inside the Nexus simulator.
- User-edited nomination order re-simulated by Monte Carlo (Nexus currently gives early vs late only).
- Persistent user scenarios (scenarios are request-scoped).
- War Room / Scout Lab / Squad Builder wiring.
- Historical backtest of mandate matching (no historical mandates exist to test against).
