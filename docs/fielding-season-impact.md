# Fielding Season Impact: audit and method (2026-12-10)

Squad HQ › Tactical Intelligence › Fielding Intelligence › **Season Impact** shows each franchise's actual vs fielding-adjusted
net run rate (NRR) and league position, IPL 2008–2026, league stage only. It is a scenario, not an official table.

- API: `GET /api/fielding/season-impact?season=2026[&team=SRH]`. With `team`, only that franchise's errors are removed.
- Computation: `artifacts/api-server/src/lib/fielding-season-impact.ts` (route, static build and tests share it).
- Static fallback: `artifacts/ipl-analytics/public/data/fielding-season-impact.json`. Rebuild it with
  `CRICFIELD_DB_PATH=…/sqlite.db node scripts/build-fielding-season-impact.ts` after a fielding warehouse rebuild.
- Tests: `artifacts/api-server/test/fielding-season-impact.test.ts`.

## Three outputs, never added together

1. **Direct fielding leakage**: extra runs from misfields, overthrows, throws and keeper byes. Each incident gets a value by rule:
   an overthrow counts the runs beyond the first (max 4); a misfield counts 2 on a four and 1 on a two or three. It is capped at the runs
   recorded on that ball.
2. **Recorded-ball adjustment**: runs taken off the scorecard. It covers the leakage balls plus the batter's runs off dropped-chance
   balls. Each delivery counts once and never for more runs than it recorded. Only this changes NRR. A run removed from one side's total
   also comes off the other side's conceded runs, so both teams' NRR move. Balls, points and results stay as played.
3. **Counterfactual wicket impact** (model estimate): P(catch) × (the reprieved batter's later runs − the balls they faced × the
   league runs-per-ball rate). P(catch) is the season's observed catch conversion. It is shown only and is not part of NRR.

Adjusted NRR = official NRR + (NRR recomputed from ball data with the runs removed − NRR recomputed without). This keeps the baseline
exactly official. The recomputation matches the official NRR to within 0.03 in 2022–2026 and 0.13 in the worst older season (2009);
rain-reduced matches count full overs. Positions rank on points, then wins, then NRR, which reproduces every official table from
2008 to 2026.

## Audit of the existing fielding model

| Item | Finding | Action |
|---|---|---|
| Fixed 72% catch probability | `estCatchProb = 0.72` for every drop, with no source | Builder now uses the season's observed conversion (catches ÷ (catches + drops), 0.79–0.90). It is still a league average, not the difficulty of each chance (no tracking data). |
| Sigmoid win probability | Hand-set coefficients (9.0 RRR pivot, 0.35 slope, −0.55 / −0.45 wicket shifts, 170 par), never fitted | Labelled "approximate, not calibrated" in the Pressure tab; model_version `v1.1-heuristic-wp`; Season Impact does not use it |
| Partnership impact | The stored `partnership_impact` is the reprieved batter's **own** later runs, not the partner's or the next batter's, so the reported concern does not apply to this code. It does have no replacement baseline and a misleading name. | Commented in the builder. Season Impact subtracts a replacement-batter baseline. |
| Seeded SRH 2026 benchmark | Infographic figures (65 errors, 45 runs…) seeded as "Unverified" and shown as an external reference | Seed removed; no longer returned by the API or shown |
| Commentary keyword classification | A random sample of 40 2026 incidents had about 7 misreads: "dropped a bit short" (a length) counted as a drop costing 4, "goes under the bat" counted as a misfield, "Overthrows? No…" counted as an overthrow | Pattern filter `likelyFalseIncident`, used by Season Impact and the builder (41 of 1,510 incidents in 2022–2026 removed). UI labels say keyword-derived, not video-verified. |

The production warehouse in Supabase still holds the old builder output until it is rebuilt. Season Impact reads the raw events and
applies the filter itself, so it does not wait on a rebuild.

## Comparison with the supplied reference (not tuned to it)

| SRH | Reference | CricField, SRH-only | CricField, all franchises |
|---|---|---|---|
| 2024 NRR | +0.414 → +0.566 (39-run debit) | +0.414 → +0.496 (21) | +0.414 → +0.391 |
| 2025 NRR | −0.241 → +0.023 (64) | −0.241 → −0.097 (35) | −0.241 → −0.175 |
| 2026 NRR | +0.524 → +0.792 (73) | +0.524 → +0.718 (53) | +0.524 → +0.660 |
| 2026 position | 3rd → 1st | 3rd → 2nd | 3rd → 2nd |

The actual NRRs match. Both sources move NRR by the same amount per run, about 0.0037–0.0041 for each run debited. So the reference
behaves like an SRH-only scenario, and the whole gap comes from how many runs are debited: CricField counts 21/35/53, the reference
39/64/73. CricField's rule removes only rule-valued leakage and the runs off the drop ball itself, and its keyword classifier finds
fewer incidents (47 registered SRH errors in 2026 against the reference's 65). In the all-franchises scenario SRH also loses the
runs opponents gave away to it, so its gain is smaller. In 2024 its NRR even falls.

## Known data issues

- `points-tables.json` listed DC 2025 NRR as −0.011. The ball data and ESPNcricinfo's final-day table both give +0.011, so it is corrected.
- The warehouse has no playoff flag and no washed-out matches. Playoffs come from `ipl-match-stages.json`; points come from the official
  points table.
