# Ingestion audit: sourced evidence for the 17 no-data players (11 Dec 2026)

**Source file:** owner-supplied `cricfield_17_player_evidence.json` (schema 1.0, created 2026-12-11).
- Stored unchanged at `artifacts/api-server/data/auction-2027/external/player-evidence-17/evidence.json`.
- sha256 `d7aa970a577dcf0e1d1297badb83a098ffd7793b9614d43578cec113fd91784c`.

**Code:**
- `src/services/auction-2027/sourced-evidence.ts`, attached in `getRegistry()`.
- Tests are in `test/auction-sourced-evidence.test.ts` (4/4 pass).

## Rules as implemented

| Rule | How |
|---|---|
| Identity join | List number **and** set code **and** DOB **and** listed name; never name alone. 17/17 joined. |
| Rahul (124) vs Rohan (125) Bhutra | Joined by serial. #125 has no sourced evidence; a test checks this. |
| Cricsheet records preserved | The importer never writes `form`, `external`, `role` or `fit`, so existing records are untouched. |
| Formats kept separate | Each record keeps its `format`. The player panel groups records by format, and nothing is summed across rows or formats. |
| Unknown is null | Metrics absent from a record are not shown and never become 0. |
| `hold_identity` / non-supported identity | Status **held**: shown struck through with the reason, and never used. |
| 7 Dec 2026 cutoff | Dated records after the file's `original_record_window.end` (2026-12-07) are **held** with the reason "needs an explicitly updated window". |
| No phase or pressure metrics | Nothing feeds role phases, the Navigator, Nexus prices or pressure, so no powerplay, middle or death figure is derived. |
| No score inflation | Sourced evidence changes only the display label (has data / no data). Every fit, rank and price is unchanged; see below. |

## Records

| | Count |
|---|---|
| Players joined | 17 of 17 |
| Records | 42 |
| Numbers (shown, display only) | 26 |
| Context (no metrics) | 10 |
| Held | 6 |
| Duplicates of Cricsheet records | **0** |

**Why there are no duplicates:** every dated record was checked against the warehouse by date and team, and no fixture matched.
- Cricsheet has no SMAT 2025/26 season; it goes from 2024/25 to 2026/27. That rules out Vaghela's three SMAT 2025 games.
- Cricsheet has no U23 or club matches.
- None of the 17 names appears among Cricsheet players. "VM Vaghela" and "MJ Suthar" have different initials.

**By format:**

| Format | Records |
|---|---|
| U23 T20 | 7 |
| U23 multi-day | 6 |
| Senior T20 | 5 |
| Club (format not stated) | 3 |
| First-class | 3 |
| U23 one-day | 2 |
| Club (mixed formats) | 2 |
| Club one-day | 1 |
| Regional T20 | 1 |
| List A | 1 |
| Youth multi-day | 1 |
| Profile and identity only | 10 |

**By the file's policy:**

| Policy | Records |
|---|---|
| context_only | 21 |
| aggregate_or_partial_only | 9 |
| staging_only | 8 |
| hold_identity | 4 |

None is production-approved for valuation.

### Held (6)

| Evidence | Player | Reason |
|---|---|---|
| IPL2027-159-03 | #159 Aditya Raval | 9 Dec, after the 7 Dec cutoff |
| IPL2027-174-02 | #174 Aniket Rahal | 9 Dec, after the 7 Dec cutoff |
| IPL2027-210-02 | #210 Atif Mushtaq | identity probable (CricHeroes, no DOB) |
| IPL2027-238-01 | #238 Manit Jasrotia | identity probable (scorecard says "Manit" only) |
| IPL2027-281-02 | #281 Siddhant Bansal | identity probable (historical DDCA scorecard) |
| IPL2027-281-03 | #281 Siddhant Bansal | identity conflicting (orthodox vs official wrist spin) |

### Flags

- **#224 Musaif Ajaz**: CricketArchive gives left-arm orthodox; the official auction list gives right-arm off spin.
- **#271 Luckyraj Vaghela**: BCCI profile gives right-arm off-break; the official auction list gives right-arm medium-fast.

Both styles are kept, and the panel shows the conflict.

## Affected player classifications

The display label changed from **no data → has data** for 12 players:
- 124 Rahul Bhutra
- 159 Aditya Raval
- 174 Aniket Rahal
- 176 Jikku Bright
- 180 Ramesh Kumar
- 197 Sachin Yadav
- 210 Atif Mushtaq
- 221 Anirudh Singh
- 224 Musaif Ajaz
- 235 Ganesh Suthar
- 257 Sayed Irfan Aftab
- 271 Luckyraj Vaghela

This equals the file's own `has_supported_numeric_evidence`, and a test checks it.

The label stays **no data** for 5 players:
- 178 Khairullah Nikmal: profile only
- 227 Daksh Kamra: profile only
- 241 S Sooraj Varma: profile only
- 238 Manit Jasrotia: only held numbers
- 281 Siddhant Bansal: only held numbers

The pool is now 277 has data / 5 no data, up from 265 / 17.

## Valuation and recommendation changes

All snapshots were rebuilt and compared field by field against main:

| Snapshot | Change caused by this file |
|---|---|
| Nexus prices (`nexus.json`, `auction-nexus.json`) | **none**: identical |
| Navigator fits, ranks, advice | **none**: only the build time changed |
| Competition index | **none**: the 12 keep "unknown" team interest, because sourced evidence cannot produce a fit |
| Target ledger / Plan A–C | **none**: identical with and without this file |
| Classification | `evidence` label only, for the 12 players above |

The ledger also changed in this PR, for an unrelated reason. Main's ledger was built before PR #61's final war-room-baseline rebuild. Rebuilding it brings 8 of 67 roles in line with that baseline: for example, MI-01's Plan C becomes #67 (fit 57) instead of #121 (fit 56). It is identical with and without the sourced file.

**Tactical role eligibility and scouting confidence are unchanged for all 17.** Eligibility needs ball-by-ball phase records, and these records are scorecards and reports. They can become quantitative only after the owner approves specific `staging_only` rows for production and confirms the held identities.
