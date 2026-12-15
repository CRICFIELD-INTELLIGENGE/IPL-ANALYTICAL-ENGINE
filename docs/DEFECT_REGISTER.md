# CricField defect register

Started 15 Dec 2026 against `main` at 2c21f94. "Fixed" means the code changed and the named check passed. "Verified" also needs a browser check and is not claimed for any item yet. Validation commands are at the end.

## Fixed

| ID | Module | Sev | Evidence | Root cause | Files | Correction | Regression check |
|---|---|---|---|---|---|---|---|
| AN-01 | Auction Nexus (all tabs via shared suitability) | Critical | 40 hard mismatches across 18,894 player × mandate pairs (e.g. 36 right-arm pacers listed for RCB's left-arm mandate; a non-keeper for KKR's WK opener) | `eligible()` returned early for any player added to a ranking board, skipping all mandate rules | api `auction-plan/requirement.ts` | An addition lifts only the specialism gate; nationality, arm, bowling/spin type, keeping, age and specialist rules still apply | `test/nexus-eligibility-audit.test.ts`: 0 mismatches |
| AN-02 | Tactical rankings | High | All-rounder mandates that name a lean were scored with ranks from the other lean's board | Board mapping always returned both all-rounder boards | api `auction-2027/v10-rankings.ts` | Named lean → that board only; unstated lean keeps both | Same audit; 24 boards match the JSON exactly |
| AN-03 | Playbook | High | Rank shown was the player's best rank on any of 24 boards | Client took the lowest rank across all boards | web `playbook-timeline.tsx`, api `plan.ts`, `requirement.ts` | Candidate carries the rank on its mandate's own board; no mandate → no rank | Typecheck |
| AN-04 | Price Lab / sale probability | High | Sale probability and Price Lab factor used best rank across all boards | `getPlayerV10Profile().bestRank` | api `auction-plan/collective-intel.ts` | Uses the best Tactical Rank among the mandates actually bidding for him | Audit test 3 |
| AN-05 | Competition / Market | High | Players with no evidence counted as "feasible bidding" demand | Threshold 48 equals the reliability prior given to unproven records; structural alternatives counted as matches | api `collective-intel.ts` | Actionable demand needs fit ≥ 50 and a non-structural match | Audit test 3 (no active demand below 50) |
| AN-06 | Pace pairs | Medium | A pair was "Feasible" when only the reserve prices fitted | Single reserve-price test | api `pace-pair-engine.ts`, web `war-room-panel.tsx` | Separate reserve, expected and contested (p90) affordability; sorted by tier; UI shows which | Typecheck, existing csk-war-room suite |
| AN-07 | Franchise rankings | Medium | No separate Tactical/Recruitment/Acquisition/Nomination outputs | Not modelled | api `collective-intel.ts` | `tacticalRank` (approved, fixed), `recruitmentRank`, `acquisitionPriority`, `nominationPriority` (accelerated/recall only) on `/auction-plan/collective/team/:team` | Audit test 3 |
| AN-08 | Role matrix | Medium | Primary/alternative membership came from "was added" | Ignored the approved classification label | web `role-matrix.tsx` | Approved label decides Primary/Alternative Role; Tactical Rank and Filtered Rank shown separately | — |
| LR-01 | Live room | Critical | After switching player, old player's calls stayed on screen (placeholder data) and "Sold" recorded `r.player.srNo`/`r.bidLakh` from them | No check that displayed data matched the selection | web `live-war-room.tsx` | Sold/Unsold/AI-step disabled until the displayed player and bid match the selection and the request has settled | Typecheck; browser test pending |
| LR-02 | Live room mock | High | Bid holder, winner, bid and log survived player, mode and seed changes; late AI responses applied to the next player | Resets scattered and incomplete | web `live-war-room.tsx` | One `resetBidding()` on every player/mode/seed/result change; AI responses for another player are ignored | Browser test pending |
| UI-01 | Public terminology | Medium | "V10", "user-added", "owner" shown on public pages and in reasons fed to AI | Internal labels in UI and API strings | role matrix, player pool, playbook, navigator, showcase, benchmark, registry, AI Coach prompt | Tactical Rank / Tactical Role Rankings / Primary·Alternative Role / Scouting Assessment; AI prompt forbids internal terms | grep |
| ST-01 | Stats venues | High | Mobile venue run rate = (runs₁+runs₂)/20 of the last match only (e.g. 17.50); unfiltered mobile used avg innings/40; missing data shown as 8.24 | Separate mobile formula; hard-coded default | web `pages/stats.tsx`, new `lib/run-rate.ts` | One calculation for mobile and desktop: runs × 6 ÷ legal balls with cricket overs notation; missing → "—" | `lib/run-rate.test.ts` |
| ST-02 | Record Book | Medium | Record links opened the first fixture between the teams in that season, or any match involving one team | Loose resolver | web `pages/stats.tsx` | Link only on an explicit match ID or a unique season + both-teams (+ date) match | — |
| PL-01 | Player profile | High | Missing jersey numbers derived from the player ID or shown as "04"; substring name matching could return another player's number | Fallbacks | web `pages/player.tsx` | Exact keys only; otherwise no number | — |
| ML-01 | Match Lab forecast | High | Fixed per-venue values labelled "MATCH DAY ACTUAL", "LIVE STADIUM SENSORS", "Telemetry"; unknown venue became Ahmedabad | Presentation labels | web `components/match/cinematic-forecast-view.tsx` | Labelled venue profile / typical, not measured; scenarios marked simulated; unknown venue stays unknown | — |
| HM-01 | Homepage / newsroom | Medium | Articles without a date showed "Nov 2026" / 26 Oct 2026 | Hard-coded fallback | web `pages/home.tsx`, `components/feed-newsroom.tsx` | No date shown when none is recorded | — |
| AN-09 | Auction Strategy | High | CSK had player-specific routes; other teams only generic Win/Miss; CSK fallbacks pointed at wrong lots (Tushar → Pathirana's lot) | Routes hard-coded for one team | web `lib/strategy-routes.ts`, `strategy-overview.tsx` | Authored routes for CSK, KKR, MI, RCB, DC, LSG, RR, PBKS, GT from each master spec, keyed by official lot; prices from spec or war-room expectation, skipped when neither exists. SRH keeps its existing routes | `strategy-routes.test.ts` (every lot/name matches the official list) |
| AN-10 | Nominations | High | Predefined name list; no fresh/recall/deferred split; priority from department budget size | Static card list | api `nominations.ts`, `war-room-engine.ts` | Pool per unresolved department from approved boards + mandate filter; status fresh accelerated / recall / deferred from the configured cutoff; joint greedy allocation over priority, fit, affordability, regular supply left and rival demand | `nominations.test.ts` |
| AN-11 | Price Lab | High | Price = model p50 × fixed bidder-count multiplier (×1.15/×1.05/×0.88) | Multipliers | api `collective-intel.ts` | English-auction clearing among genuine, financially feasible bidders: runner-up ceiling + one bid step, reserve when alone; model median shown separately; probabilities labelled scenario estimates | `nominations.test.ts` (Price Lab clearing) |
| AN-12 | Flexible IND/OS mandates | Medium | DC opener could only close on one nationality | One nationality per mandate | api `requirement.ts`, `plan.ts` | `ALTERNATIVE_MANDATE_ROUTES` (DC-01/DC-02): filling one closes the alternative | `nominations.test.ts` |
| AN-13 | Auction procedure | Medium | Regular-window cutoff (set 12 / lot 87) hard-coded in ~20 places | No shared config | api `auction-procedure.ts` + users | One `AUCTION_PROCEDURE` constant (basis: reported, not official) | existing suites |
| LR-03 | Live room mock | High | Mock needed manual "Step AI" and manual winner selection | Not built | api `mock-engine.ts`, route `/mock/nominations`; web `lib/mock-auction.ts`, `mock-auction-panel.tsx` | Automatic AI bidding (Price Lab ceilings + seeded variation, human ceiling never used), configurable timer, hammer settlement with sold/unsold animation, regular window → accelerated nominations from all ten plans → one recall per earlier unsold, legal-max/slot/overseas checks, stale responses dropped. Manual entry kept as a separate manual simulation | `mock-auction.test.ts` (api + web) |
| PU-01 | Pulse | Critical | Withdrawn players shown as shortlisted; upcoming counted only "pending" | Status came only from the static list + desk | api `pulse-coverage`; web `pulse-auction.ts` | Canonical per-player status applied (withdrawn/sold/unsold/deferred); upcoming = shortlisted + pending + deferred | `pulse-auction.test.ts` |
| SQ-01 | Squad HQ | Critical | Squad size included auction buys, purse and overseas stayed at the retention snapshot | Mixed sources | web `pages/squad-hq.tsx` | Banner/header use the canonical tracker Pulse uses; retention snapshot only as fallback | typecheck; not browser-tested |
| ST-04 | Stats filters (Stats page, Head-to-head) | High | (1) Mobile turned a failed query into an empty, valid-looking result; (2) while loading or after a failure the table showed season/career rows filtered only by season and team, ignoring phase, venue, pressure etc.; (3) previous-filter rows shown unlabelled while a new filter loaded; (4) mobile treated nationality, home/away, playoff, required/current rate and batting hand as "no filter" and showed career totals; (5) duel fallback ignored bowler type; (6) server ignored requiredRr/currentRr/playoff | Fallback chains and a hand-written mobile filter list | web `pages/stats.tsx`, `lib/stats-scope.ts`; api `routes/ipl.ts` | Failures stay failures (alert + Retry); season table used only when the selection is exactly season (+team); "previous filters" status while loading; one active-filter rule for both layouts; duel fallback only when it can apply every filter; unsupported filters refused (400); two unused queries removed | `stats-scope.test.ts`; `stats-raw-reconcile.test.ts` (3 slices equal raw-delivery SQL) |
| FI-01 | Fielding Intelligence / Season Impact | Medium | (1) Season picker offered seasons a franchise did not play; the API answered "team not in season" but the page fell back to the snapshot and showed "needs the live API" (the reported missing impact); (2) no statement of commentary coverage, so a low error count could read as clean fielding; (3) the real-data regression test always skipped on paths with spaces | (1) 404 treated as an outage; all 19 seasons listed for every team; (2) coverage table not used here; (3) `URL.pathname` keeps %20 | web `fielding-season-impact.tsx`; api `lib/fielding-season-impact.ts`; test | Seasons limited to those played; a definite 404 shown as "did not play in that season", only network failures use the labelled snapshot; checks report average commentary coverage and matches below 90%, with the not-proof-of-clean-fielding note; test path via `fileURLToPath` | `fielding-season-impact.test.ts` (12 pass, 0 skipped; real-data test now runs). Audit: 2008–2026 all compute, positions reproduced, recomputed NRR within 0.133 of official. Math reviewed: the three outputs are kept separate, one removal per delivery, all-out innings use 20 overs. Accounting still loads 3 seasons up front (2 extra cached requests): left as is |

## Open (not started unless noted)

| ID | Module | Sev | Finding / requirement | Blocker or note |
|---|---|---|---|---|
| ST-03 | Canonical IPL state | Critical | Purses, squads, withdrawals, refunds hard-coded in several places (`baseline.ts`, `SET1_AVAILABILITY_OVERRIDES`, retention snapshots) | Needs verification against official sources first (PBKS refund, LSG scenarios, DC/Miller, MI purse, Fraser-McGurk, Kusal Mendis); not done |
| IM-01 | Player photographs | Medium | One stable-ID resolver; same-name collisions (Lalit Yadav) | — |
| PF-01 | Performance | Medium | No measurements taken yet | — |
| QA-01 | Production build | — | `vite build` cannot start in the agent sandbox (spawn EPERM); must be run locally | Environment |

## Current-season source check (15 Dec 2026, auction reported for 16 Dec, Goa)

No official IPL release was found for these. Reports were compared against the baseline; the owner's decisions are recorded.

| Item | Code baseline | Reports | Decision |
|---|---|---|---|
| Fraser-McGurk | Withdrawn | Withdrew for a PSL deal (Multan Sultans) | Matches |
| Kusal Mendis | Available (lot 17) | Several reports: withdrew after a three-year PSL deal; one says his name could still come up | Owner: keep available until officially confirmed |
| PBKS | ₹25.60 Cr incl. ₹7 Cr Jansen refund | Refund reported (co-owner quoted); one earlier report said no exemption | Matches the later report |
| LSG | ₹50.85 Cr / 8 / 4 OS incl. Marsh ₹3.40 Cr refund | ₹47.45 Cr / 7 slots; refund only "could" apply; all-team total ₹302.60 Cr adds up only with ₹47.45 Cr | Owner: keep ₹50.85 Cr; ₹47.45 Cr stays the switchable alternative (`marshRefundApproved`) |
| MI | ₹30.25 Cr | ₹30.25 Cr (later), ₹32.60 Cr (older post) | Matches the later figure |
| DC / Miller | ₹39.50 Cr, Miller staying | ₹39.50 Cr; no report of a Miller refund | Matches |

Sources: olympics.com (IPL 2027 purse remaining), cricketnews.com mini-auction purse article, possible11.com (PBKS ₹7 Cr), mykhel.com (refund timing; withdrawals list), newsbytesapp.com and hindusthansamachar.in (Fraser-McGurk).

## Known baseline test failures (not caused by these changes)

auction-plan (4), auction-classification (3), plan-optimiser (1), auction-handbook (1), auction-2027-registry (2): identical before and after. API typecheck: 23 errors in files not changed here.

## Validation commands

```
cd artifacts/api-server
node --import tsx --import ./test/test-readonly-env.mjs test/nexus-eligibility-audit.test.ts
node --import tsx ../ipl-analytics/src/lib/run-rate.test.ts
cd ../ipl-analytics && pnpm build
```
