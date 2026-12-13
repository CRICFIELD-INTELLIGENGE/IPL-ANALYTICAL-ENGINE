# Evidence audit: IPL 2027 auction pool (11 Dec 2026)

Why so many of the 282 players showed "thin" or "profile" evidence, and what was fixed. No statistic was typed in by hand. Every number below comes from the Cricsheet warehouse or from a source file the code reads.

## Label counts (`/api/auction-2027/classification`, field `evidence`)

| | record | thin | profile |
|---|---|---|---|
| Before, all 282 | 60 | 108 | 114 |
| Before, list 1–87 | 32 | 40 | 15 |
| After the pipeline fix, old 3-label rule | 68 | 100 | 114 |
| **After, new 2-label rule**, all 282 | **265** (has match data) | — | **17** (no match data) |
| After, list 1–87 | 87 | — | 0 |

The owner's rule (11 Dec) is that there are two labels only: has match data, or no data at all. "Thin" was only ever a display label, and no ranking read it. Small samples are still shrunk inside each fit score (`requirement.ts`), and that shrinkage is unchanged.

## Root causes

1. **Pipeline bug (fixed).** The scout tables (`scout_batting_innings` and the other `scout_*` tables in `global.db`) were last built on 2026-10-10. `global:sync` never rebuilt them, so every match loaded afterwards had no batting positions. That covered all 133 SMAT 2026/27 matches, 956 recent T20Is, CPL, ILT20, MLC and more. `player-evidence.json` takes batting positions from these tables, so for example Vikalp Tiwari had 0 window innings despite 6 SMAT innings.
   - Fix: `scripts/src/global/sync.ts` now rebuilds the scout role tables for every competition it re-aggregates. It rebuilds the roles only; `scout:build`'s enrichment step would wipe `player_attributes`.
   - The tables were rebuilt once in the shared warehouse, with a backup at `lib/cricket-data/global/warehouse/backup-2026-12-11-pre-scout-roles/`. `player_attributes` was checked as unchanged (3,410 rows).
2. **Identity (5 fixed with owner approval).** Each of these players had exactly one Cricsheet candidate. Its SMAT 2026–27 record matches BCCI's official season review, cited in the owner's evidence-consolidation workbook:

   | Player | Cricsheet record | Official figure |
   |---|---|---|
   | M Nidheesh | 10 matches, 20 wickets | same |
   | Sukhdeep Singh Bajwa | 10 matches, 17 wickets | same |
   | Atit Sheth | 10 matches, 14 wickets | same |
   | Yash Kadam | 8 matches, 13 wickets | 9 matches, 15 wickets (see the Vidarbha gap below) |
   | Samant Jakhar | 5/23 v Bihar, 24 Nov | same |

   The owner approved them on 11 Dec. They are recorded in `identity-decisions.json`, and the registry was rebuilt (173 matched, up from 168).
3. **Threshold, not data.** Linked players with short recent records (Vikalp Tiwari, Tushar Raheja, Aman Mokhade, Yash Rathod) still get no Navigator fit of 50 or more. Each fit needs at least 60 balls in the relevant phase, and an all-rounder role needs a bowling record. This is the deliberate small-sample rule, and it was not tuned.

## Cross-check: Cricsheet vs official SMAT 2026–27 totals (workbook "New published evidence")

Matches exactly: Azharuddeen (8 matches, 448 runs), Dhull (10, 447), Dahiya (10, 342), Lomror (10, 320), Limbani (11 matches, 14 wickets).

These single-match highlights are present: Vikalp Tiwari 119(56) v Odisha, Ravi Singh 112(56) v J&K, Kunal Singh Rathore, Ankit Kumar.

**Gap:** one Vidarbha match is missing from Cricsheet. Vidarbha has 8 of 9 matches there; Taide is 44 runs short and Kadam 2 wickets short. Cricsheet lists 828 SMAT matches in total, the same as the warehouse, so the warehouse is current and the match is missing at the source.

## The 20 priority players

| # | Player | Before | Cause | Now |
|---|---|---|---|---|
| 115 | M Nidheesh | profile | identity (initials candidate) | linked; record; pace powerplay fit 56 |
| 91 | Atharva Taide | thin | pipeline (window positions missing) | record; 12 window innings; short 1 match at source |
| 54 | Tejasvi Dahiya | thin | pipeline | record; 12 innings |
| 165 | Tushar Raheja | thin | pipeline, then threshold | record; 6 innings, no fit of 50+ |
| 46 | Sukhdeep Singh Bajwa | profile | identity | linked; record |
| 39 | Yash Dhull | thin | pipeline | record |
| 50 | Mohammed Azharuddeen | thin | pipeline | record |
| 73 | James Coles | profile | identity (JM Coles candidate, nothing independent corroborates it) | record via the owner-verified audit form; still unlinked |
| 196 | Rohan Kunnummal | thin | pipeline | record |
| 207 | Yash Kadam | profile | identity | linked; spin all-rounder fit 59 |
| 246 | Atit Sheth | profile | identity | linked; record |
| 51 | Ravi Singh | thin | pipeline | record; 8 innings |
| 43 | Manvanth Kumar | profile | identity: the only candidate (MR Kumar) plays T20Is for the UAE, so he is a different person | audit form only; unlinked |
| 62 | Raj Limbani | thin | threshold (234 balls, under the old 300) | record |
| 148 | Paul Walter | profile | identity (PI Walter, uncorroborated) | audit form only; unlinked |
| 47 | Vikalp Tiwari | thin | pipeline (0 window innings), then threshold | record; 6 innings, 124 balls; no phase fit yet |
| 117 | Safvan Patel | profile | identity: the exact-name candidate plays for Panama | audit form only; unlinked |
| 79 | Will Sutherland | profile | identity (W Sutherland, uncorroborated) | audit form only; unlinked |
| 143 | Aman Mokhade | thin | small sample (4 matches) | record |
| 274 | Yash Rathod | thin | small sample (2 matches) | record |

## Competitions

| Competition | Cricsheet | Warehouse |
|---|---|---|
| SMAT 2026–27 (ended 6 Dec) | yes (`sma`) | 133 matches, 14 Nov–6 Dec; one Vidarbha match is missing at the source |
| Vitality Blast 2025 | yes (`ntb`, 1,570 matches) | yes, through the 2026 season (to 18 Jul 2026) |
| TNPL 2026 | **not on Cricsheet** | none |
| KCL 2026 | **not on Cricsheet** | none |
| DPL 2025–26 | **not on Cricsheet** | none |
| Maharaja Trophy | **not on Cricsheet** | none |

The owner needs to choose a trusted source for TNPL, KCL, DPL and the Maharaja Trophy. The workbook's DPL 2026 figures (Willow, CricTracker) conflict for Harsh Tyagi and are aggregates only, so they were not ingested.

## Players with no match data (17)

Rahul Bhutra (#124), Aditya Raval (#159), Aniket Rahal (#174), Jikku Bright (#176), Khairullah Nikmal (#178), Ramesh Kumar (#180), Sachin Yadav (#197), Atif Mushtaq (#210), Anirudh Singh (#221), Musaif Ajaz (#224), Daksh Kamra (#227), Ganesh Suthar (#235), Manit Jasrotia (#238), S Sooraj Varma (#241), Sayed Irfan Aftab (#257), Luckyraj Vaghela (#271), Siddhant Bansal (#281).

Four of them (Ramesh Kumar, Sachin Yadav, Anirudh Singh, Siddhant Bansal) have Cricsheet candidates in the review queue (`identity-review.csv`). The rest have none.

## Known test state

`auction-2027-registry.test.ts` "verified audit form … ≥100" already failed on main (97 players). It now reads 92, because the 5 newly linked players use their Cricsheet record instead of the audit form.
