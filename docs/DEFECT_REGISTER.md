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

## Open (not started unless noted)

| ID | Module | Sev | Finding / requirement | Blocker or note |
|---|---|---|---|---|
| ST-03 | Canonical IPL state | Critical | Purses, squads, withdrawals, refunds hard-coded in several places (`baseline.ts`, `SET1_AVAILABILITY_OVERRIDES`, retention snapshots) | Needs verification against official sources first (PBKS refund, LSG scenarios, DC/Miller, MI purse, Fraser-McGurk, Kusal Mendis); not done |
| SQ-01 | Squad HQ | Critical | Retention snapshot + Pulse acquisitions combined; purse/OS not updated with squad | Depends on ST-03 |
| PU-01 | Pulse | Critical | Player rows, franchise summaries and spend from different sources; withdrawn shown as shortlisted | Depends on ST-03; no verified live feed exists — admin entry needed |
| LR-03 | Live room | High | Auto bidding, timer, hammer, settlement, accelerated rounds, recalls, AI franchises on budget routes | Large feature |
| AN-09 | Auction Strategy | High | Ten budget trees at CSK depth | Needs franchise master strategies per team |
| AN-10 | Nominations | High | Dynamic nomination portfolio across all mandates; separate fresh/unpresented/recall/deferred | Spec in docs/auction-nexus |
| AN-11 | Price Lab | High | Recalibration beyond bidder-count multipliers | — |
| AN-12 | Flexible IND/OS mandates (e.g. DC-02/DC-03) | Medium | Mandates carry one nationality | — |
| ST-04 | Stat filters, Scenario Intelligence, Batter Lens | High | Fallbacks to broader data when filters fail; mobile/desktop parity | — |
| FI-01 | Fielding Intelligence | Medium | Evidence coverage labelling, on-demand loading | — |
| IM-01 | Player photographs | Medium | One stable-ID resolver; same-name collisions (Lalit Yadav) | — |
| PF-01 | Performance | Medium | No measurements taken yet | — |
| QA-01 | Production build | — | `vite build` cannot start in the agent sandbox (spawn EPERM); must be run locally | Environment |

## Known baseline test failures (not caused by these changes)

auction-plan (4), auction-classification (3), plan-optimiser (1), auction-handbook (1), auction-2027-registry (2): identical before and after. API typecheck: 23 errors in files not changed here.

## Validation commands

```
cd artifacts/api-server
node --import tsx --import ./test/test-readonly-env.mjs test/nexus-eligibility-audit.test.ts
node --import tsx ../ipl-analytics/src/lib/run-rate.test.ts
cd ../ipl-analytics && pnpm build
```
