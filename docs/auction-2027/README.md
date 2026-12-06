# IPL 2027 official auction registry

One versioned, source-attributed registry of the 282 players on the BCCI list of 3 Dec 2026, with recent T20 form. The Auction hub, live auction page, Scout Lab, AI Analyst, Retention Room, Pulse and Auction Room all read it.

## Files
| File | What it is |
|---|---|
| `artifacts/api-server/data/auction-2027/official-list.json` | The parsed PDF: order, set, name, country, DOB, specialism, caps, C/U/A, reserve. Includes the PDF's sha256. |
| `.../identity-decisions.json` | Reviewer decisions for entries the build won't link. Each decision must repeat the listed name. |
| `.../registry.json` | Build output: list + identity + coverage + form windows + match log + pressure. Version = content hash. |
| `.../identity-review.csv` | Reviewer queue: every unlinked entry, with candidates and evidence. |
| `artifacts/ipl-analytics/src/data/auction-2027-official-list.json` | Compact copy for client-only pages (Pulse, offline fallback). |

## Commands
```
# only when BCCI publishes a new list (needs `pip install pymupdf`)
python -I artifacts/api-server/scripts/auction-2027/parse_official_pdf.py list.pdf "<pdf url>" "<article url>"
# rebuild registry from the current global.db
pnpm --filter @workspace/api-server run auction2027:build [-- --cutoff YYYY-MM-DD]
# scheduled refresh: incremental Cricsheet sync, then rebuild
pnpm --filter @workspace/api-server run auction2027:refresh
```
**Schedule:** run `auction2027:refresh` daily, e.g. as a Cloud Run Job triggered by Cloud Scheduler (`0 21 * * *` UTC, which is 02:30 IST). Put global.db on durable storage. Point `AUCTION_REGISTRY_PATH` at a mounted volume so the API reloads the new file (it checks mtime). Vercel bundles `data/**` at deploy, so on Vercel a refreshed registry has to be committed and deployed.

## Rules
- **Identity:** candidates come from an exact register name, an exact Cricbuzz-profile name (linked by source id), an exact IPL-snapshot name, or Cricsheet initials plus surname. A link needs independent corroboration and no contradiction:
  - Corroborating fields: IPL 2026 franchise appearances, T20I country, T20I cap count (within 2), IPL cap count (within 2), state association.
  - Initials-only candidates need two corroborations.
  - DOBs in global.db were copied from the 2026 list by name, so they are not used.
  - Anything else goes to review.
- **Form:** only matches dated on or before the cutoff, super overs excluded. Windows: last 5/10/20 appearances, 30/90/180 days, 12/36 months, career. Scout Lab 3.0 (`docs/scout-lab-3/`) builds franchise fit, strategy and coverage reports on top of this registry.
- **Role DNA (jobs):** from the 36 months to the cutoff. Batting position is the order of first arrival at the crease: 1-3 top order, 4-5 middle order, 6-8 finisher. Bowling phases are overs 1-6, 7-15 and 16-20. A "main" job needs ≥40% of innings or ≥35% of balls bowled; an "also" job needs ≥20% / ≥15%. Phase numbers are compared with all men's T20 in the warehouse over the same window.
- **Team fit:** the intelligence snapshot's squad optimizer (best XII, runs above replacement per match), run on each franchise's 2027 retained squad. A team with no overseas slot left scores 0 for an overseas player. Ratings are IPL-only, so a player with no IPL record is not rated, never scored as zero. The Player Pool page (`/ai-analyst/player-pool`) shows this alongside jobs, last-10 log, base vs expected price and chance sold.
- **Pressure Reliability:** taken from the published pressure snapshot, shown only at ≥120 pressure balls and ≥10 matches. It is career-since-2016, not recent form.
- **Retention guard:** the build fails if any retained or traded-in player appears in the pool, or if two entries resolve to one warehouse player.

## Data sources and known gaps
- Cricsheet (ODC-BY 1.0): 14 men's competitions incl. T20Is, all ball-by-ball, so no scorecard-only matches.
- **SMAT after 2024-25 is missing.** Cricsheet hasn't published it, and bcci.tv's API is disallowed by robots.txt. Every Indian player's form is therefore marked partial.
- Afghanistan T20Is are withheld by Cricsheet. US domestic T20s are not ingested.
- Registered-but-not-shortlisted players: BCCI did not publish that list, so it is not represented.
