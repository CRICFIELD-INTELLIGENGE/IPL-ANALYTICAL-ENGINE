# Contextual recruitment: Phase 1 trace and first slice

Built 2026-12-11 against main at 692eaff7. Scope of this slice: phases 1, 2 and the Navigator and Competition Index part of phase 4 of the owner's upgrade spec. Later phases are listed at the end with the code that owns them.

## One engine, traced

Every page reads one chain. Nothing in the frontend ranks players or prices on its own.

- **Fit:** `requirement.ts` `suitability()`. It reads the record, owner showcase, owner scouting and benchmark bonus (`benchmark.ts`). The price simulation calls it with `owner:false`.
- **Ladder per mandate:** `plan.ts` `rankedFor()`. Order: direct, conditional, other; then fit + benchmark bonus; then price only as a tie-break.
- **Plan A (projected):** `plan.ts` `resolvedPlanA()`. It keeps at most `MAX_PLAN_A` = 2 claimants per player and moves weaker claims to an alternative.
- **Plans A–D, budgets:** `plan.ts` `teamPlan()` / `policy.ts` (90:10, 80:20, 70:30, custom).
- **Target ledger:** `target-ledger.ts`. It is read by Navigator, Role Matrix, Sets, Player pool and Live room.
- **Playbook, War Room, Assurance:** `playbook.ts`, `war-room.ts`, `assurance.ts` (+ `lib/arcade-rules`).
- **Scout Lab:** `scout-lab/service.ts` calls `teamPlan()`.
- **Price:** `auction-nexus/market.ts` `marketFor()` over the frozen Nexus simulation. It is the only price source, used by every module.
- **Timing:** `timing.ts`. `FORMAT` puts the regular rounds through player 87 (set 12). `outlookOf()` returns outlook bands, not probabilities.
- **Production:** `vercel.json` routes `/api` to the API function and the site falls back to `public/data/*.json`. Both are rebuilt from the same code in this slice.

## Fixed in this slice

1. **Navigator franchise order.** With a team selected, players on that team's open roles for the position come first, in the team's own plan order (the ledger, i.e. the same ladder and Plan A–C as Auction Strategy). Everyone else follows in the universal order. Before, the order was the universal one, and the team only showed in a column.
2. **Navigator team-priority mode.** It used to filter by `chasing`, the Competition Index primary/secondary team list. It now keeps the team's own list for that role, in plan order.
3. **Focused role from Auction Strategy.**
   - The position now comes from one server mapping (`navPos`, carried on every ledger role).
   - The old client mapping sent middle-overs pace roles to the death list: it checked `"middle"`, but the engine writes `"mid"`. Left-arm spin roles went to off-spin.
   - A focused role from one franchise is no longer shown after another team is selected.
4. **Within-set preference.** The owner's set orders are saved in the benchmark file: set 6 Parakh → Saharan → Dhull, set 13 Vihaan Malhotra → Shikhar Mohan, set 20 Mokhade → Ankit Kumar, set 27 Parth Choudhary → Kunnummal. Each list is checked so that every name belongs to that set. When a set is selected in Navigator, this order comes first. It is kept apart from the universal role order.
5. **Overseas top-order cross-role order.** Hope, Nissanka, Stokes (structural), Mendis, Fraser-McGurk, Rachin, Esterhuizen, Gous, Jayawardena now replace the earlier overseas "top" list. The earlier list is kept under `superseded` in the same file.
6. **Competition Index genuine demand.**
   - `originalPlanA()` keeps each mandate's own first choice from before the clash fix. A team whose P0/P1 first choice is a player now counts as a primary bidder, even if the projected plan moved it to an alternative.
   - Each team still counts once per player. A new `firstChoice` flag marks these teams.
   - Ten players gained primary bidders: Pathirana, Avesh Khan, Porel, Yash Kadam, Lomror, Forrester and Rohit Kumar went to 4; Stokes and Chahar to 3; Muzarabani from 3 to 4.
7. **Assurance first choices.** The frozen pre-auction first choice may now rest on approved owner scouting (`owner` evidence), not only on a ball-by-ball record. A bare profile still does not qualify. Order follows the plan ladder.

Prices, fits and Plan A–D picks are unchanged by this slice. Only the Navigator order, the Competition Index demand levels and the assurance first-choice pool change.

## Not done yet (later phases), with where each belongs

- **Shared marquee fund (aggressive / hybrid).**
  - Today: `policy.ts` splits the purse into priority and flexibility shares. `teamPlan` gives each mandate its own budget.
  - Needed: one marquee fund shared by 2–3 named departments, spent once on the first marquee buy, with the rest released on a miss. This means a new policy key and a change to the budget allocation in `teamPlan`.
- **Multi-role pathways (e.g. Nitish Rana at No. 3 or No. 4).**
  - Today: one player fills one mandate in `buildState` events, so a buy is never counted twice. But plans rank each mandate alone.
  - Needed: a bounded pairwise search over a team's open batting mandates in `teamPlan`, comparing "Rana at 3 + best 4" with "Rana at 4 + best 3".
- **Presentation vs sale for accelerated sets.**
  - Today: `timing.ts` `outlookOf()` gives a band from qualifying teams. The Nexus simulation counts sales, not presentations.
  - Needed: record presentation events per run in `auction-nexus/engine.ts`; report P(presented) and P(sold | presented); keep the bands until calibrated.
- **Price reconciliation with demand.** `marketFor()` reads the frozen simulation. A bounded, versioned re-run with the new primary-demand counts would follow the marquee and presentation changes.
- **Execution priority as its own field.** The ledger rank is the plan order. A separate execution rank needs the above: affordability, nomination risk and later-set alternatives (part of this already exists in Navigator "advice").
