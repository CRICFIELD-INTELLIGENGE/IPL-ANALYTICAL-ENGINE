# CricField — Stage 1 audit (no structural changes made)

Branch: `design/cricfield-ux-refinement` (local only). Homepage: untouched (Sprint 1 homepage edits were reverted; `pages/home.tsx` has no diff against HEAD).
Method: read `App.tsx`, `layout.tsx`, `site-footer.tsx`, the Player/Team/Venue/Match pages, every `ai-analyst-*` page, `stats.tsx`, and the API route files; browsed gobeyondscorecard.com in the browser pane.

## 1. Route inventory (every registered route in `src/App.tsx`)

Legend: **R** retain, **N** nest into a hub, **A** alias/redirect (already a redirect), **M** merge UI into hub but keep the route.

### Discover
| URL | Component | What it does | Action |
|---|---|---|---|
| `/stats` | `pages/stats.tsx` (5,845 lines) | Tabs: Batters, Bowlers, Venues, Teams, Record Book, Head to Head, Fielding; hidden tabs via query: dimensional, stat-builder, scenario-intelligence, tactics, batter-lens. Slicers for phase, pressure, hand, nationality | R = global Statistical Explorer; entity slices also surfaced in hubs |
| `/scores` | `pages/scores.tsx` | Live and recent scores, match list | R (Live → Match Centre) |
| `/match/:id` | `pages/match-detail.tsx` | Scorecard, momentum, graphs, commentary, squads, overs, `MatchIntelPanel` | R; link out to player/team/venue hubs |
| `/players/:slug` | `pages/player.tsx` (3,358 lines) | One long scroll: registry/profile, career milestones, season DNA, phase radar, Batter Lens, Player Dossier, Fielding tab, Matchup Battleground, recorded matchups, wagon wheel/heatmaps, retention card, `PlayerIntelPanel`, `PlayerIntelligenceSection`, all-leagues card (scout data) | **N → Player Hub tabs** |
| `/pressurelab/player/:id` | same `PlayerProfilePage` | Same page, different URL | A → canonical `/players/:slug` (keep URL working) |
| `/teams/:slug` | `pages/team.tsx` (759) | 11 numbered visuals (season win %, extremes, phases, toss, conditions, pace vs spin, clutch, venue record, captaincy, H2H), `TeamSquad`, `TeamAnalyticsDashboard`, `TeamIntelPanel` | **N → Team Hub tabs** |
| `/teams` | redirect | → `/dugout` | R (target should become a team index) |
| `/venues` | `FeedCategoryPage(venues)` | Venue hub list/editorial | R = venue index |
| `/venues/:slug` | `pages/venue.tsx` (44) → `VenueStadiumDashboard` | Hero, pitch analytics, innings run profile, records, 2nd-innings shift, match history. Anchors `#vd-*`. No `VenueIntelPanel` is mounted even though `/intel/venue/:key` exists | **N → Venue Hub tabs** |
| `/visualizations` | redirect | → `/pulse` | A (**do not list in nav**; Sprint 1 nav does, to be fixed) |

### Intelligence Lab
| URL | Component | What it does | Action |
|---|---|---|---|
| `/pressurelab` | `pressure-intelligence.tsx` | Pressure Intelligence home | R |
| `/pressurelab/results`, `/compare`, `/roles` | `scout-results`, `scout-compare`, `scout-roles` | Ranked results, side-by-side compare, role boards | R (Comparison Studio = `/pressurelab/compare`) |
| `/scout`, `/scout-lab` | `scout-lab-workspace.tsx` | IPL 2027 recruitment workspace | R |
| `/scout-lab/historical` | `scout-lab.tsx` | Historical pool | R |
| `/scout/*` | redirect | → `/pressurelab/*` | A |
| `/tactics` | `FeedCategoryPage(tactics)` | Editorial tactics feed (not the Tactical engine) | R |
| `/ai-analyst/weakness` | `ai-analyst-weakness` | Hidden Weakness Detector, per player (bowler type × over window, Bonferroni-corrected) | **Player Hub › Matchups** + global |
| `/ai-analyst/pressure` | `ai-analyst-pressure` | Pressure Genome, per player (0–100 index, similar profiles) | **Player Hub › Pressure** + global |
| `/ai-analyst/player-pool` | `ai-analyst-player-pool` | Player similarity graph | **Player Hub › Scouting** + global |
| `/ai-analyst/opposition-map` | `ai-analyst-opposition-map` | Franchise-vs-franchise pre-match briefing and toss sim | **Team Hub › Tactics** + Venue Hub › Tactics |
| `/ai-analyst/strategy-sim` | `ai-analyst-strategy-sim` | Defending-a-target bowling-plan simulator | Team Hub › Tactics + global |
| `/ai-analyst/alt-universe` | `ai-analyst-alt-universe` | Re-run an innings with a what-if | Match Intelligence + global |
| `/ai-analyst/decision-replay` | `ai-analyst-decision-replay` | Captain's decision replay | Match Intelligence + global |
| `/ai-analyst/playing-xi` | `ai-analyst-playing-xi` (15-line wrapper) | XI optimiser | Team Hub › Squad + global |
| `/ai-analyst/squad-dna` | `ai-analyst-squad-dna` | 38-dimension franchise-season DNA, twins, compare | **Team Hub › Overview/History** |
| `/ai-analyst/feed` | `ai-analyst-feed` | Daily 5 discoveries | Global (Ask CricField) |
| `/ai-analyst/squad-builder` | `ai-analyst-intelligence` | Player Intelligence model registry and squad planning | Franchise HQ |

### Franchise HQ
| URL | Component | Action |
|---|---|---|
| `/squad-hq`, `/squad-hq/:team` | `squad-hq.tsx`, tabs `overview, official, tactical, builder` via `?tab=` | R; **Team Hub › Squad/Recruitment** links in with `team` |
| `/ai-analyst/auction-nexus` (+ alias `/auction-war-room`) | `ai-analyst-auction-nexus.tsx`; tabs via `?tab=` `strategy, playbook, roles(navigator), competition, players(Price Lab), market, teams, sets, pool, live, actual`; also `team`, `player`, `scope`, `role`, `lot` | R (specialised workspace); Team Hub › Recruitment deep-links with `team` |
| `/ai-analyst/auction-valuation` | `ai-analyst-auction` ("War Room") | R |
| `/retentions`, `/feed/ipl-2027/retentions` | `ipl-2027-retentions` | R |
| `/retention-room[/:team]` | redirect → `/squad-hq` | A |
| `/auction-strategy` | `FeedCategoryPage(auction)` | R |
| `/pulse`, `/auction` | `pulse.tsx` tabs: Overview, Live Auction, Player Pool, Franchises, Retentions, Results, Transfers, Knowledge Graph, Live Blog, Archive | R (Live) |
| `/auction/live` | `auction.tsx` | R |
| `/mock-auction`, `/auction-arena`, `/arcade/auction-room` | redirect → `/pulse` | A. **"Auction Arena" is not a live feature today**: `AuctionRoomGame` is imported but all arcade auction routes redirect. Do not advertise it |

### Ask CricField
| URL | State |
|---|---|
| `/ai-analyst` | `ai-analyst.tsx` "Intelligence OS" bento hub, working |
| `/ai-analyst/ask` | **Redirects to `/editorials`.** `ai-analyst-ask.tsx` (551 lines) exists: plain-English → typed query → SQL over ball-by-ball, removable chips, Gemini tab, demo fallback. Backend `/ask`, `/ask/run`, `/history/overview` are live. Nav, launcher, mobile tab and ~10 other links point at this dead route |
| `/ai-analyst/exploit-map`, `/strategy` | redirect aliases |

### Beyond
`/dugout`, `/dugout/:team`, `/dugout/articles/:slug`, `/articles/:slug`, `/editorials`, `/intelligence`, `/feed`, `/feed/:category`, `/feed/ipl-2027`, `/storylines`, `/reports`, `/blogs`; redirects: `/arena`, `/beyond-xi`, `/fan-arena`, `/watch`, `/watch-and-analyze`, `/on-field*`, `/product`, `/revenue`, `/growth`, `/strategy`, `/insights`, `/account`, `/squad`, `/feed/squad`. `/feed/stars` is a deliberate 404. Arcade games live under `pages/arcade/`, reachable only from Dugout (no top-level route).

### Platform / admin / legal
`/about /methodology /data-sources /contact /disclaimer /terms /privacy`; `/admin/analytics`, `/admin/auction-operator` (always routed, token-protected); `/admin/photo-pipeline`, `/photo-pipeline`, `/admin/editorial-images` (dev or flag only). Fallback `NotFound`.

## 2. Header map (current, after Sprint 1)
Six groups are defined in `src/lib/site-nav.ts` and rendered by `components/site/primary-nav.tsx`.
Defects found in my own Sprint 1 nav, to fix in Stage 2:
1. **"Visualizations" → `/visualizations` redirects to `/pulse`.** Remove.
2. **"Teams" → `/dugout`** is a franchise stories hub, not a team index. Label honestly or point at the Team index once it exists.
3. **"Playing XI" and "Weakness finder"** under Ask CricField are tools, not Q&A. Ask CricField should lead with the restored Ask page.
4. Hover/focus only: **no touch tap-to-open, no Escape/arrow keys.** Needs a proper disclosure pattern.
5. **Nested-page highlight** is not implemented (only the parent group).
6. Below 1024px the **separate mobile shell** (`src/mobile/shell.tsx`) renders its own tabs: Home, Stats, Auction, Ask AI, Dugout, Scores, More. It must be mapped to the same data (`site-nav.ts`).

## 3. Footer map
`components/site-footer.tsx`: *Information* (About, Contact, Sitemap `/sitemap.xml`), *Legal & Privacy* (Privacy, Terms, Cookie Settings `/privacy#cookie-settings`, Disclaimer, Account & Data Deletion `/privacy#data-deletion`), social links via `SITE` profile (only rendered when set).
Gaps: no Explore/Intelligence/Franchise columns; **`/methodology` and `/data-sources` exist but are not linked**. To verify in Stage 2: the two `/privacy#…` anchors exist on that page.

## 4. Existing entity-intelligence layer (important: reuse, don't rebuild)
Backend `routes/decision-intel.ts` already exposes **entity-aware endpoints**: `/intel/player/:key`, `/intel/team/:key`, `/intel/venue/:key`, `/intel/match/:id`, plus `/tactical/*` (player, season-review, match, captaincy, deployment, war-room, combinations…), `/squad-dna/*`, `/opposition`, `/pool/:id`, and `intelligence.ts` (`/intelligence/players/:key/{valuation,retention,franchise-fit,comparables,replacements}`, `/teams/:team`, `/compare`). `fielding.ts` has player/team/match/leaderboard. `scout.ts` has `/t20/player/:id`, `/rankings`, `/compare`, `/roles`, `/win-probability`.
Frontend `components/decision/intel-panels` already exports `PlayerIntelPanel`, `TeamIntelPanel`, `MatchIntelPanel` (mounted in player/team/match pages). **There is no `VenueIntelPanel` on the venue page although the venue endpoint exists.**
AI: `/ai/analyst` and `/scout/analyst` are LLM-backed and gated by `AI_ANALYST_ENABLED`; `/ask`, `/ask/run` are typed-query SQL (not LLM). The deterministic analyst tools (weakness, pressure, sim) are not LLMs. Whether the LLM path is enabled on this machine's API was **not verified**.

## 5. Feature → hub mapping (summary)
| Feature | Player | Team | Venue | Match | Global workspace |
|---|---|---|---|---|---|
| Stats Centre slices | batting/bowling splits | team tab | venue tab | | **Statistical Explorer = `/stats`** |
| Batter Lens | Performance | | | | stats tab `batter-lens` |
| Fielding | Performance (Fielding sub-section) | Fielding | | match | stats › Fielding |
| Weakness / Matchup Battleground | **Matchups** | | | | `/ai-analyst/weakness` |
| Pressure Genome / Passport | **Pressure** | Pressure (phase) | | | `/pressurelab` |
| Scout comparison / Player Pool | **Scouting** | Recruitment | | | `/pressurelab/compare`, `/ai-analyst/player-pool` |
| Auction value, retention, franchise fit | Scouting & value | Recruitment | | | Auction Nexus |
| Squad HQ, Squad DNA, Playing XI | | **Squad, Overview** | | | `/squad-hq` |
| Opposition map, strategy sim, tactical | | **Tactics** | **Tactics** | Match | `/ai-analyst/*` |
| Season review, H2H, captaincy | | **History** | | | `/stats` › Head to Head |
| Pitch, innings profile, records | | | **Conditions/Batting/Bowling** | | Venue Atlas index `/venues` |
| Scorecard, momentum, replay, alt-universe | | | Matches | **Match** | |
| Ask (typed query) + LLM analyst | context-aware panel | context-aware panel | context-aware panel | | **Ask CricField** (restore route) |

Proposed hub tabs, mapped to existing code (no new calculations):
- **Player:** Overview · Performance (career, seasons, batting/bowling, fielding, Batter Lens) · Matchups (Matchup Battleground, recorded matchups, weakness) · Pressure · Conditions (venue/phase/wagon wheel) · Scouting (all-leagues, comparables, valuation, franchise fit, retention) · Career (milestones, season DNA, auctions).
- **Team:** Overview (Squad DNA, win %) · Squad (`TeamSquad`, Squad HQ link) · Batting · Bowling (pace vs spin, phases) · Fielding · Tactics (opposition map, tactical) · Recruitment (Nexus, playbook links, scoped by team) · History (season review, captaincy, H2H, venue record).
- **Venue:** Overview · Conditions (pitch, toss/chase) · Batting · Bowling (pace/spin economy) · Teams · Matches (history) · Tactics (`VenueIntelPanel`, venue-scoped tactical).

## 6. Beyond Scorecard (browsed 29 Dec 2026; only what was seen)
Verified:
- Home: single plain-language search box with example queries (e.g. "Babar Azam powerplay PSL", "Kohli weakness", "Best spin grounds"). Searching "Kohli weakness" opened the player page on tab `ana` (Analysis → plan).
- Nav: Matches (international formats, tournaments, series, leagues PSL/IPL/BBL/BPL/CPL/SA20/ILT20/The Hundred, Recent, Coming up), Records, Grounds, Insights, Match Preview; Men/Women/Domestic/Associates scopes; day/night; mobile/desktop toggle; sign-in.
- Player page tabs: Batting, Bowling, Impact, Analysis, Matchups, Pathway, Ball Tracking, Speed & Movement; "Compare with…"; filters for competition, format, season range, phase, innings, opposition; deep-linkable (`?tab=ana&part=plan`).
- Match Preview: pick competition, two teams, optional ground, format and season range.
- Insights: league-wide findings (chase collapse, mistakes, yorker bowlers, finishers, streaks, fielding) with competition/format/season/ground filters.
Not verified: output quality or accuracy, a visual query builder (none seen), contents of Pathway/Ball Tracking/Speed & Movement, and women's/domestic coverage depth.

| Capability | CricField today | Status | Complexity / dependency |
|---|---|---|---|
| Plain-language search | Header search is entity autocomplete only; Ask page exists but is unrouted | **Partial** | Low: restore `/ai-analyst/ask`, route header search "q" to it. Depends on `/ask` endpoints |
| Player tabs with deep links | One long page, no tabs | Missing | Medium: the hub work |
| Per-player filters (comp/format/season/phase/innings/opp) | Stats slicers + some per-section filters; not on profile | Partial | Medium: shared filter state in URL |
| Match Preview (pick two teams + ground) | Opposition Exploit Map (franchise vs franchise, IPL only) | Partial | Low-Med: add venue + route as "Match Preview" |
| Insights (league-wide) | `/ai-analyst/feed` daily discoveries; stats tabs | Partial | Low |
| Records / Grounds | Record Book tab; `/venues` index | **Exists** | Nav only |
| Compare players | `/pressurelab/compare` | **Exists** | Nav only |
| League/format coverage (PSL, BBL, internationals…) | IPL ball-by-ball + scout T20 "global" warehouse (`/t20/coverage`) | **Partial, data-dependent** | High: needs ball-by-ball for other leagues |
| Women / domestic / associates | Only incidental text mentions in scouting/editorial files; no dedicated coverage or routes found | Missing (not verified at data level) | High: data |
| Ball tracking / speed & movement | none found | Missing | High: data not in warehouse (unverified) |
| Query builder | `stat-builder` tab inside Stats | **Exists** (hidden) | Low: promote in nav |

## 7. Risks to flag before Stage 2
- **Working tree has 77 uncommitted files from earlier work.** Nothing of mine is committed. My edits: `site-nav.ts`, `site/primary-nav.tsx`, `layout.tsx`, `assistant-launcher.tsx`, `mobile/shell.tsx`, `universal-header-search.tsx` (width classes only), `public/sitemap.xml`.
- `Layout` is wrapped by two shells (desktop, and mobile via `MobileApp legacy={<Router/>}`); every hub must be checked in both.
- The Supabase editorial CMS is over its egress quota (HTTP 402), so Dugout/editorial pages are empty locally and in production until fixed. This affects testing the Beyond group.
- `player.tsx` is 3,358 lines; the tab split must lazy-load each tab's component and keep the existing sections intact, which means extracting JSX into tab components without changing calculations.

## 8. Proposed Stage 2 (needs your approval)
1. Header: fix nav defects above, add keyboard/touch disclosure, nested highlight; make the mobile shell read `site-nav.ts`.
2. Restore `/ai-analyst/ask` as a real route (remove the redirect). **First replace its API-failure fallback**: today it shows a canned `MOCK_ANSWER` (labelled "saved demo answer") when the API is down; that must become a plain error state so no mock answer is ever presented as a result.
3. Footer: add Explore/Intelligence/Franchise/Platform columns using verified routes; link Methodology and Data Sources.
4. Then Stage 3 hubs, one entity at a time: **Venue first** (smallest, 44-line wrapper, proves the tab pattern), then Team, then Player.
