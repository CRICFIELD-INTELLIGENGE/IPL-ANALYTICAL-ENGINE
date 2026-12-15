# Recruitment correctness: regression report

Scope: Auction Strategy, Playbook nominations, Sets and the department rankings now draw every candidate from the approved
tactical board that matches the department, in the approved order. The approved ranking JSON is unchanged.

## What was wrong

1. **Board membership was dropped by a scouting caution.** `suitability()` returned nothing for a player whose profile note said
   "not automatically a proven finisher", even when he is ranked first on the board for that mandate. Ben Stokes (overseas
   batting-first pace all-rounder, rank 1) was absent from MI's overseas pace all-rounder list.
2. **One board's rank bonus was applied to the wrong board.** The bonus took the first board the player appeared on, and a
   mandate that named a batting lean used only that lean's board, so Matthew Forde (bowling-first board, rank 1) was classed
   "structural" and sorted below lower-ranked players.
3. **Departments were joined to mandates by id string.** Strategy departments (`MI-01 Primary overseas AR`) and recruitment
   mandates (`MI-01 Indian leg-spinner`) share id formats but are different roles. The department's nomination and ranking pools
   were then built from label patterns and generic fit, which put Dushmantha Chameera (a death-over bowler, on no all-rounder
   board) into MI's "Primary overseas AR" nominations, and an opener into its ranking.
4. **A purchase credited the wrong department.** A bought player was assigned to the mandate with the best fit score and that
   mandate id was treated as the department id.
5. **Nominations were sorted by fit and price and capped at four.**
6. **Set cards always opened the openers.**

## What changed

| Area | Change | File |
|---|---|---|
| Boards | Named-lean board is primary, the other orientation's board is secondary; unstated lean accepts both | `auction-2027/v10-rankings.ts` |
| Eligibility | Approved-board membership lifts the playing-specialism gate and is never removed by a scouting caution. Nationality, arm, bowling type, keeping, age and handedness still apply. New `leftHand` requirement | `auction-plan/requirement.ts` |
| Grouping and order | Own board = direct, other orientation = conditional, ordered by approved rank. Fit orders only players on no board | `requirement.ts`, `plan.ts` |
| Department pool | Department to requirement by content, not id. Complete ordered pool with tier, board, approved rank, filtered rank, available rank. Nationality-flexible departments interleave the Indian and overseas boards by position | `auction-plan/mandate-pool.ts` (new) |
| Nominations | Full pool in approved order, no cap; every row carries board, approved rank, available rank, lot, set, expected range, bid cap, eligibility, rival likelihood and reason. Three views: best available, own requests, rival-led and recalls. Marked conditional until the accelerated round starts | `nominations.ts`, `war-room-engine.ts` |
| Strategy | Department top five and a complete `pool` come from the same pool as nominations | `assurance-strategy.ts` |
| Rankings | Department tactical rank is the approved order; players outside the department's boards are not ranked for it | `war-room-engine.ts` |
| Purchases | A purchase fills the first department (strategy order) whose board carries him | `war-room-engine.ts` |
| UI | Set cards open the Navigator on the department the set serves | `strategy-overview.tsx` |

Not changed on purpose: the fit score keeps its meaning (50+ is a credible, actionable fit), so demand and competition are not
inflated by thin-evidence board members. Board membership decides the pool through `tier`, not through the score.

## MI overseas pace all-rounder, before and after

| | Before | After |
|---|---|---|
| Regular-window pool, first choice | Dian Forrester (Stokes missing from the list) | **Ben Stokes** (pace batting-first board, rank 1) |
| Bevon Jacobs (Set 1) | not applicable | absent: he is on no all-rounder board. Presented first, never promoted |
| First accelerated candidate | Chameera and Topley were the requested nominations | **Matthew Forde** (bowling-first board, rank 1, requested), then Zak Foulkes, Paul Walter, Daniel Sams |
| Dushmantha Chameera | Requested nomination for "Primary overseas AR" | Not in the pool |
| If Forde is sold | not defined | Next exact accelerated candidate takes his place; approved ranks unchanged, available rank moves up one |
| Strategy first choices | label-pattern list | Stokes, Forde, Foulkes, Walter, Sutherland (approved order) |

## Tests

`test/mandate-board-recruitment.test.ts` (13 tests): A. MI pool from the right boards. B. Chameera not an exact match.
C. Stokes ahead of Jacobs. D. Forde first accelerated. E. next candidate promoted when Forde is sold. F. a set view lists only
its players (all sets). G. left-handed middle order. H. wicketkeepers keep wicket. I. death pace uses the death-pace board.
J. Strategy and nominations carry the same board, tier and approved rank (all ten teams). K. no overseas slot, no overseas
nomination. L. a fulfilled department takes no requests. Plus a sweep of every department of every franchise.

## Not covered

- Sets tab: the per-player columns asked for (matched department, fit tier, buy or wait) are not added to the Sets screen.
  The data they need is in the department pool.
- Playbook screen: the per-set "recommended action" wording is unchanged. Its candidate data now comes from the corrected
  pools, but the three accelerated views are exposed in the data only; the screen still shows its existing layout.
- Departments with no recognisable role in their label ("Flexible overseas acquisition", "Four flexible depth acquisitions")
  keep their previous label rules.
- Nothing was checked in a browser.
