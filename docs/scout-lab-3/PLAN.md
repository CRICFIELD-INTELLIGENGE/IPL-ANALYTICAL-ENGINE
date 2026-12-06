# Scout Lab 3.0 — implementation plan (2026-12-06)

Extends the official IPL 2027 auction registry (`docs/auction-2027/README.md`). No second pool, no new formulas where one exists.

## Audit: what already exists and is reused
| Need | Existing piece | Use |
|---|---|---|
| Official list, immutable | `data/auction-2027/official-list.json` (PDF sha256) + pdftotext fixture test | Counts verified from it (test), never hardcoded |
| Auction statuses | `/api/auction-2027` desk log → `lotStatuses()` | Joined onto every row |
| Identity | build-registry `resolve()` (corroboration, no name-only links) | Mapped to 4 classes from the stored evidence |
| Form | build-registry `formFor()` | Add last 20 / 180 days / career windows |
| Role DNA | build-registry `roleFor()` | Tactical Roles mode, dossier tab |
| Franchise impact | squad optimizer `incrementalValue()` on 2027 retained cores | FFI "squad impact" component; store raw increment so overseas blocking stays a feasibility fact |
| Needs, slots, purse | `buildOfficialRoom()` (verified retentions, trades, purse claims) | Squad-gap engine, feasibility |
| Pressure | Pressure Reliability snapshot via `priFor()` (gate ≥120 balls, ≥10 matches) | Pressure mode + FFI component; below the gate = insufficient evidence |
| Price | intelligence snapshot `market` (holdout MAE + 80% interval coverage) and `history` (paid prices) | Moneyball, labelled with its validation |
| Percentiles | `percentileRanks()` in scout-service | Form/pressure component scaling |

## Build order
1. **Data** — extend `build-registry.ts` (windows, raw increment), rebuild; identity classes; coverage report + missing-data list (`scripts/auction-2027/scout-lab-report.ts`).
2. **Engines** — `services/scout-lab/engine.ts` (pure): FFI, feasibility, squad gaps, role scarcity, verdict, alternatives, strategy plans. `service.ts` caches the 282×10 matrix per registry version.
3. **API** — `/api/auction-2027/scout/{overview,candidates,player/:sr,strategy,heatmap,report}`; Vercel rewrites + franchiseRead.
4. **UI** — `pages/scout-lab-workspace.tsx` at `/scout`: franchise strip → hero (4 stats) → mandate chips → 8 mode tabs → command bar (6 filters, URL-synced) → set timeline → table 70% + dossier 30% → strategy dock. Scout/Analyst view toggle. Old page kept at `/scout-lab/historical`.
5. **Visuals** — FFI heatmap, vacancy map, set roadmap, form pulse strip, value-vs-fit scatter, target ladder (SVG/CSS, real data only).
6. **Strategy** — Plan A/B/C per need tied to sets; client-only scenario builder.
7. **Integration** — mobile shell route, tests, benchmarks, screenshots, docs.
