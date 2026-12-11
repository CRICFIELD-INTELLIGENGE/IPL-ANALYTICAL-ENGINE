# Scenario intelligence and 282-player reconciliation (11 Dec 2026)

Two specs in one change, because they edit the same files (Competition Index, ledger, plan engine).

## Part 1: scenario intelligence

### One versioned scenario result (`auction-plan/plan.ts` `scenarioIntel`)
Every module reads one result per auction state: reconciled prices, financially credible demand and presentation odds.
`version` is a hash of the registry/Nexus version and the event list, and it appears in team plans (`intel`) and
Competition Index (`meta.intel`).

- **Official state:** the canonical Nexus prices, unchanged.
- **Scenario, bounded price-demand reconciliation:**
  1. Start from the canonical prices.
  2. Demand = teams whose bid ceiling reaches the player's low-end price.
  3. Price = the canonical range above reserve × (demand + 1) / (official demand + 1), bounded to 0.5–1.5.
  4. Stop when no median moves more than ₹1 L, or after 6 iterations. The last prices are kept and the result is marked `converged: false`.
- **No recursion between modules:** bid ceilings never read prices, so plans, Competition Index and Price Lab cannot call each other in a loop.
- **Bid ceiling:** purse − the cheapest credible low-end price of each other open P0/P1 role he does not fill − the minimum bid for every other empty slot.

### Affordability classes (Competition Index, `bidderAt`)
| Class | Rule |
|---|---|
| Comfortable | ceiling ≥ p90 |
| Feasible | ceiling ≥ p50 |
| Stretch | ceiling ≥ p10 only |
| Inaccessible | ceiling < p10 |
| Blocked | he is gone, no squad or overseas slot, or his reserve leaves too little purse to fill the squad |

A stretch bidder is still counted (`credible` = comfortable + feasible + stretch).

### Presentation odds that follow the scenario (`presentationAt`)
- **Baseline:** the 2,000-run pre-auction file (unchanged).
- **Scenario:** 300 presentation-mode runs of the remaining auction, from official results plus the scenario's, cached per state.
- **Outputs kept separate per player:**
  - presented and not presented;
  - sold and presented-but-unsold;
  - sold-if-presented;
  - recalled (called in nomination rounds);
  - per-franchise nomination intent.
- **Labelling:** these are simulation frequencies, not calibrated probabilities.

Example: six teams want Atharva Taide.

| Situation | Credible demand | Called |
|---|---|---|
| Baseline | | 41% |
| They land comparable early openers | 1 | 25% |
| The same openers go to other teams | 6 | 54% |

### Whole-side pathways (`auction-plan/pathways.ts`)
- **What is compared:** for a player credible for two or more of a team's open roles, one pathway per role he could fill, plus one without him.
- **Ladders:** each role gets a ladder: him first where placed, then up to two partners. Ladders are distinct, so nobody fills two roles in one outcome.
- **Scoring:** every outcome (which rung lands, or none) is scored with the existing best-XII optimiser on retained + bought + landed players (`bestSide`: batting slots, phase bowling, keeper, overseas cap) and weighted by each buy's land chance.
- **Land chance:** affordability weight × presentation chance × 0.5 if he is a rival's first choice. A heuristic weight, labelled as one.
- **Ranking:** by expected side strength; differences under 0.05 runs a match (or 0.5 fit points) are ties, decided by completion chance, then cost.
- **Option counts:** kept as `flexibility` only.
- **Unrated players:** only 65 of the 282 have a rating the optimiser can use (all with IPL records). Any decision involving one of the other 217 is compared on fit points and labelled `method: "fit"` (approximation). No ratings are invented.
- **Not modelled:** re-slotting a retained batter. Retained players keep their usual slot group, so the spec's "Pathway D" is not evaluated.

On the official state there are 9 multi-role decisions across the ten teams, and 3 can be scored on the whole side. Gains are small (0.03–0.06 runs a match) because those buys rarely displace a retained XII player. No team has two open roles Nitish Rana fits at 50+, so the Rana case is checked on a constructed squad.

### Everything reads the saved scenario
The Live room's events (`cricfield-war-room-events`, `lib/scenario-events.ts`) now drive:
- the target ledger (Navigator, Player pool, Squad HQ, franchise ranks);
- team plans (Strategy, Franchise, Price Lab picks);
- Competition Index;
- Nexus prices (Price Lab, Market, Sets, Teams).

A one-line notice shows when a scenario is active. Official data is never written.

### Cost of a scenario recalculation (this laptop)
| Step | Time |
|---|---|
| Reconciliation (`scenarioIntel`) | 60–360 ms (first one includes official demand) |
| Presentation odds, 300 runs | 2–4 s, once per scenario, then cached |
| Competition Index on a scenario | ~7 s before the first-choice memo, reused after |
| Team plan with pathways | ~0.5 s per team after warm-up; the warehouse load for retained squads is ~8 s once |

### Acceptance tests (`test/scenario-intelligence.test.ts`, 9 tests covering 12 checks)
All pass. The price-rise case (check 7) is shown on a constructed range: in this model, buys almost always lower demand (they use up purse, slots and roles), so scenario prices fall far more often than they rise.

## Part 2: 282-player reconciliation

Audit script: `scripts/auction-2027/audit-coverage.ts` writes one row per official player to
`docs/auction-2027/coverage-audit-<label>.json` (`before` = main at PR #76, `after` = this change).

| Check | Before | After |
|---|---|---|
| Official identities / sets | 282 / 39 | 282 / 39 |
| Navigator identity records | 229 | 282 |
| Navigator: in at least one role list | 229 | 265 (the other 17 are "role / phase to confirm" in the showcase) |
| Navigator: credible fit (50+) | 162 | 162 (unchanged: no fit invented) |
| Player × team assessments | 2,820 | 2,820 (each now has a reason) |
| Set × team cells | 390 | 390 |
| Set cells showing fewer names than active players | 259 | 0 |
| Ledger players without a franchise assessment | 32 | 0 |
| Market record | 282 (264 model, 18 reserve basis) | same |

### What changed
- **Navigator:**
  - every official player has an identity record;
  - after the scored candidates, each position lists players our records cannot score there, from the owner's showcase roles, with an explicit status: conditional (a listed role), developmental (projected only) or unassessed (watchlist);
  - no fit number is given to them, and they sit in the same table (the separate "not yet rated" block is gone);
  - franchise ranks ignore unscored entries, which already use the showcase score.
- **Competition Index:**
  - set cells list every active candidate as P, S, B or O, in that order, then the team's plan order;
  - names are keyed by list number, with full names on hover, and a click opens the player;
  - a dot now means no active candidate;
  - the footnote now describes what the cells actually show.
- **Ledger:** each player carries all ten franchise assessments (level and reason, same state as Competition Index).
- **Price Lab:** a search or filter shows every match; only the unfiltered "most wanted" list stays at 12.

### Still limited
- 217 players have no rating the XI optimiser can use. Their pathway comparisons fall back to fit points.
- Players with no showcase role for a position and no scored fit are not listed in that position. They still have an identity record, all ten franchise assessments and a dossier.

### Awaiting the owner's role validation (17)
The showcase marks only "Role / phase to confirm" for these players, so no position list can take them without guessing a
batting slot or bowling phase: #60 Onkar Tarmale, #146 Jay Jain, #169 Navpreet Singh, #170 Pranav Ragavendra, #173 Tom
Balkin, #208 Anshuman Hooda, #210 Atif Mushtaq, #215 Vijay Kumar, #221 Anirudh Singh, #224 Musaif Ajaz, #235 Ganesh Suthar,
#236 Jitender Rana, #238 Manit Jasrotia, #240 Dheeraj Kumar, #241 S Sooraj Varma, #243 Sumeir Zaveri, #253 Ajay Yadav.
Each still has a Navigator identity record, all ten franchise assessments, a price and a dossier.
