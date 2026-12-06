# Scout Lab 3.0 — IPL 2027 recruitment intelligence

`/scout` (and `/scout-lab`) is now one recruitment workspace over the official IPL 2027 auction registry. The previous pool page is kept at `/scout-lab/historical`. Built 2026-12-06 on branch `feature/auction-2027-official`. **Nothing is committed or deployed.** The plan is in [PLAN.md](PLAN.md).

## Registry and version
- Official list: *TATA IPL 2027 – Auction List – 3.12.26* (iplt20.com article + PDF, sha256 `50dfb5ba…`). It is parsed once into `artifacts/api-server/data/auction-2027/official-list.json`, which is never edited. An independent pdftotext fixture test checks order, sets, names and reserve prices.
- Counts are derived, not typed. They are tested in `test/scout-lab.test.ts`:
  - From the list: 282 players, 39 sets, 208 Indian, 74 overseas.
  - From the verified 2027 retention room: 66 squad slots, 25 overseas slots.
- Registry `registry.json` version **`auction27.ee8d11c432`** (cutoff 2026-12-05). It was rebuilt only to add the new form windows. Every existing field is byte-identical to the previous `auction27.7b1e479a38`, which I checked by diffing all 282 players.
- Auction statuses come from the append-only desk log (`POST /api/auction-2027/updates`). A lot only counts when its number and name both match the list.

## Identity — [identity-report.md](identity-report.md)
| Class | Rule | Players |
|---|---|---|
| Verified | Reviewer decision, a source-id link (Cricbuzz profile id), or ≥3 independent fields agree and none contradict | 48 |
| High confidence | Linked with corroboration, but fewer than 3 agreeing fields | 84 |
| Ambiguous | A same-name warehouse player exists but is not corroborated: review queue | 68 |
| Unmatched | No Cricsheet record for the name or its initials form | 82 |

The classes are computed from evidence the registry build already stored. Nothing is merged on name similarity.

## Recent form — [coverage-report.md](coverage-report.md), [missing-form.csv](missing-form.csv)
- **Source:** Cricsheet ball-by-ball (ODC-BY 1.0), 14 men's competitions including T20Is.
- **Windows** are precomputed per player at build time:
  - last 5, 10 and 20 appearances
  - 30, 90 and 180 days
  - 12 months (≈ season) and 36 months (≈ 3 seasons)
  - career
- **Coverage label** on every player: current 53, partial 79, identity review 68, no warehouse record 82.
- **Form score:** 65 of 282 players clear the 12-month gate (5 batting innings or 60 balls bowled). The other 217 have no score and are listed with the reason in `missing-form.csv`. Missing data is never scored as poor form (tested).
- **Admin refresh:** `pnpm --filter @workspace/api-server run auction2027:refresh`. It runs an incremental Cricsheet sync, rebuilds the registry, then rewrites these reports.

## Methodology
**Role DNA (reused).** Jobs come from batting position (1-3 / 4-5 / 6-8) and the phases bowled (1-6 / 7-15 / 16-20) over 36 months, compared with all men's T20 in the warehouse. See `docs/auction-2027/README.md`.

**Pressure (reused).** The Pressure Reliability Index from the RR hackathon engine (`services/pressure/`), via the published snapshot:
- It is career-since-2016 empirical Bayes runs per 100 pressure balls, with a 90% interval.
- It is shown only at ≥120 pressure balls and ≥10 matches. Below that the UI says *insufficient evidence* and the player sorts last; they are never ranked low.
- 49 batters and 63 bowlers in the pool qualify.

**Franchise Fit Index (FFI, 0–100).** All 282 × 10 pairs are computed once per registry version (`services/scout-lab/engine.ts`).

| Component | Weight | Evidence | Missing when |
|---|---|---|---|
| Need | 30 | Verified retention departures in the player's role group: 100 if the group was emptied, else departed ÷ (departed + remaining). The room's "bowler (style pending)" placeholder group is excluded. | never (0 is a known value) |
| Squad impact | 30 | Existing squad optimizer (`incrementalValue`) on the team's 2027 retained squad: runs/match added to the best XII, scaled to the 95th percentile of positive increments (1.62) | no IPL rating |
| Form | 20 | Pool percentiles over 12 months: runs/innings + SR (bat), economy + wickets per 24 balls (bowl). Uses the existing `percentileRanks` | below gate / no record |
| Pressure | 20 | Pool percentile of the PRI in the player's discipline(s) | below PRI gate |

- **Coverage policy:** missing components are dropped and the weights renormalised.
  - All 4 present = **full**.
  - Need + ≥1 evidence component = **partial** (shown with ᵖ and a dashed badge).
  - Need only = **insufficient**: no score, not ranked.
  - Across 2,820 pairs: 320 full, 720 partial, 1,780 insufficient.
- **Feasibility** is computed separately and never changes the FFI (tested):
  - It covers squad slots, overseas slots for overseas players, reserve ≤ verified purse, and sold or withdrawn status.
  - All 10 purses are verified from the official retention release.
- **Verdict:** deterministic thresholds (≥70 Priority target, ≥55 Shortlist, ≥40 Depth option, else Low fit). *Not feasible* and *Insufficient evidence* override these. Every statement carries its source.

**Valuation (Moneyball).** Three prices are kept apart:
- **Reserve:** the official figure.
- **Last paid:** the intelligence snapshot's sale history.
- **Model estimate:** the existing intelligence auction model, with its 80% range.
  - Validation shown in the UI: the 2024–26 holdout mean error is ₹2.15 Cr, median ₹0.61 Cr, and the 80% range held 79.8% of sales.
  - Only players with an IPL record have one. Others say so and use the reserve.
  - No other price forecast is made.

**Role scarcity index** = verified departures in a group ÷ pool players in that group with any performance evidence. Wicketkeeper is the scarcest (1.11), then batter (0.88).

**Strategy.** Plans are built for each departed role group:
- **Plan A:** best FFI.
- **Plan B:** the next two.
- **Plan C:** the two cheapest of the next ten with FFI ≥ 40.

Blocked players are excluded, each player is used once, and each target shows its set. The scenario builder (purse, slots, overseas, picked targets) is client-only and never writes records.

## UI
Franchise strip → compact hero (4 derived stats, radar globe) → mandate chips → 8 mode tabs → command bar → set timeline → table ~70% + dossier ~30% → strategy dock.
- **Command bar:** search, role, origin, capped, coverage and sort. Full-FFI-only, Scout/Analyst view and table/card toggles. Every control is URL-synced.
- **Modes:** Auction Sets (set roadmap), Tactical Roles (main-job chips), Franchise Fit (FFI heatmap), Recent Form, Pressure, Domestic Radar (uncapped Indian), Moneyball (value-vs-fit scatter, scarcity), Strategy (target ladder, scenario builder, vacancy map).
- **Dossier tabs:** Overview, Form, Role DNA, Pressure, Matchups, Franchise Fit, Value, Alternatives.
- **Mobile (<1024px):** the mobile shell renders the same workspace stacked, with filters and the dossier in bottom sheets.
- **Removed:** the old hero copy, the stat boxes and the scope tabs on `/scout`. The NLP hero search, mission cards and league status box named in the brief were not on the current `/scout` page (neither the live site nor this branch), so there was nothing to remove.
- **Screenshots:** [screenshots/](screenshots/).

## API (all GET, public, `cache-control: max-age=60`)
`/api/auction-2027/scout/` + `overview?team=` · `candidates?team=&q&role&set&overseas&capped&coverage&job&identityClass&feasible&minFfi&sort&page&pageSize` · `player/:listSrNo?team=` · `strategy?team=` · `heatmap` · `report`.
- **Vercel:** a rewrite was added in `vercel.json`, and the franchise-read regex in `warehouse-preview-entry.ts` was widened. These are file-only reads with no database.
- **DB:** no schema change.

## Benchmarks (local API, 60 runs each after warm-up; `scoutlab:bench`)
| Endpoint | p50 ms | p95 ms | Target |
|---|---|---|---|
| Cached rankings (all 282, sort FFI) | 13.9 | 33.5 | < 500 ✔ |
| Filtered query (5 filters + sort) | 4.0 | 5.9 | < 1000 ✔ |
| Dossier | 4.2 | 5.5 | < 1000 ✔ |
| Overview | 7.3 | 10.5 | < 1000 ✔ |
| Strategy | 4.4 | 5.9 | < 1000 ✔ |
| Heatmap 282 × 10 | 3.5 | 4.6 | < 1000 ✔ |

These were measured on localhost. Vercel cold starts and network time are not included. The first request after a registry change builds the cache once (about 1 s, seen on the first overview call).

## Tests
`node --import tsx --import ./test/test-readonly-env.mjs --test --test-isolation=none test/scout-lab.test.ts`: 9/9 pass. `auction-2027-registry.test.ts` passes. `auction-2027.test.ts` has the 2 known failures that also fail on main (desk-log tests).

## Remaining blockers / gaps
- **Indian domestic form:** SMAT after 2024-25 is not on Cricsheet, and bcci.tv's API is disallowed by robots.txt. Uncapped Indians mostly have partial or no form.
- **Identity:** 68 entries need a reviewer decision (`identity-review.csv`). The 82 unmatched entries have no Cricsheet record.
- **Squad impact** exists only for players with an IPL rating, so overseas uncapped and domestic players are partial at best.
- **Price model** covers IPL-record players only. There is no validated model for the rest, so no forecast is shown.
- **Matchups tab** shows opponents from the last 10 only. Batter-vs-bowler ball matchups are not in the registry.
- **Production:** on Vercel the registry is bundled at deploy, so a refreshed registry needs commit and deploy. Not deployed yet.
- **Before any commit:** delete `artifacts/ipl-analytics/vite.zz-preview.config.ts`.
