# Franchise Tactical Playbook 2027 — audit inventory

Audited 8 Dec 2026 against main @ c9d9559. This covers three briefs: Comparative Tactical Intelligence, Dynamic Player Deployment, and the Player Profile structure.

Status labels:
- **Ready**: exists and can be used now.
- **Integrate**: exists and needs wiring into the page.
- **Extend**: an existing engine needs a new layer.
- **New**: needs new code over existing data.
- **Data**: needs a sourced dataset first.
- **No**: there is no verified data, so the feature stays off.

## 1. Data foundation

| Need | Source | Status |
|---|---|---|
| IPL ball by ball 2008–2026: batter, non-striker, bowler, match state | `ball-context.ts` `BallState` over `sqlite.db` | Ready |
| IPL partnerships | `partnerships` table, plus the non-striker on every ball | Ready |
| Match facts: toss, result, margin, venue, stage | `MatchInfo` | Ready |
| Global T20 ball by ball | `global.db`: T20I 3,649 matches, Blast, SMAT, BBL, BPL, CPL, PSL, Super Smash, LPL, ILT20, SA20, MLC, NPL | Ready |
| Batting position and entry ball per innings, all competitions | `global.db` `scout_batting_innings` (`position`, `entry_legal_ball`, phase faced) | Ready |
| Competition strength adjustment | `global.db` `competition_baselines`; `true-talent-model.ts` | Ready to reuse |
| Pace vs spin | `bowlerType()`, derived from ball speeds | Ready |
| Bowling archetype: RA/LA pace, off-spin, leg-spin, LA orthodox, LA wrist | `player-profiles.ts` style map | Ready where the style is known; unknown stays unknown |
| Batting hand, styles, DOB | `global.db` `player_attributes` (3,410 sourced rows with confidence) | Ready, coverage varies by field |
| Win probability by ball | `decision-replay.ts` `chaseCurve` and `overWinProbability` | Ready |
| Pressure evidence | Pressure Reliability snapshots | Ready |
| 2027 retained squads and roles | Retention release and `role-dna-2027.json` | Ready (169 of 184 players matched) |
| Curated recruitment plans | Squad HQ recruitment tab and the Scout Lab strategy | Ready |
| Auction price history per player and franchise | Not in the repo | Data |
| Coaching and captaincy eras | Not in the repo | Data |
| Birthplace, height, debuts by format, injuries, availability | Not in the repo | Data, and only from verified sources |
| ESPNcricinfo IDs | `player_source_ids` partly; no ESPN link | Data |
| Line, length, speed, shot zones, fielding positions | Not available | No |

## 2. Squad HQ: Tactical Intelligence (Comparative brief)

| Section | Existing | Status |
|---|---|---|
| Season Review timeline and match case study | `listAltMatches`, `overWinProbability`, `buildReplay` | New `season-review` service over these engines |
| What worked and what went wrong | `weakness-detector` `scanPlayer` | Integrate; aggregating recurring problems across a season is new |
| Opposition War Room matrix (our team, league, best rival, recommendation) | `opposition-map` `buildOppositionMap` | Extend with the league benchmark and the best rival against the same opponent |
| Bowling combinations, and a partnership against a bowling pair | None | New `combinations` service: consecutive overs from two bowlers, with sample size and intervals |
| Captaincy Intelligence | `decision-replay` for one match | Integrate per match; aggregating across a season is new |
| Alternatives and simulation | `strategy-sim`, `alt-universe` | Integrate through deep links: `?match=` and `?opp=` already work; `from=` return links are new |
| Gap and Recruitment Diagnosis | `squadGaps()`, recruitment tab | Extend with the 7-way classification and evidence chain; keep the curated plans and show disagreements |

## 3. Dynamic Deployment Engine (Deployment brief)

| Capability | Existing | Status |
|---|---|---|
| Cross-competition usage: IPL franchises, T20I, domestic, overseas leagues | `scout_batting_innings` / `scout_bowling_innings`, `true-talent-model` | New `deployment` service; adjust for competition strength with the existing baselines and show sample sizes |
| Deployment options by position, entry over, wickets, required rate (preferred, viable, situational, insufficient) | `stats-engine` position splits (IPL), global innings rows | New classification over existing rows |
| Immediate acceleration (first 5/10/20 balls) and collapse recovery | Ball rows | New aggregations |
| Conditional batting decision tree | `match-model` outcome tables, `strategy-sim` | New ranking for each situation, reusing `match-model` batter profiles |
| Opposition bowling forecast: chance of bowling each over, spells, quota, response to wickets and expensive overs | `opposition-map` rotation (phase level only) | Extend to over by over, built from ball rows; keep historical and projected-2027 results separate |
| Batter vs forecast bowling window | `match-model` profiles × the forecast | New |
| Left/right handedness partnerships and Partnership Compatibility Matrix | Partnerships and non-striker rows; hand from `player_attributes` | New; adjust for player quality, phase and venue |
| Dynamic bowling rotations (several feasible plans) | `strategy-sim`, `decision-replay` option generator | Extend to return the top N rotations instead of one |
| Playbook against each of the nine opponents | All of the above | New composition layer; precompute per franchise pair |

## 4. Player profile (Profile brief)

`pages/player.tsx` is one large page; it has no eight-tab structure.

| Tab or record | Existing | Status |
|---|---|---|
| 01 Overview / `player_bio` | `players`, `player-bio.json`, `player_attributes` | Integrate. Show verified fields only; DOB and hand coverage vary |
| 02 Career / `player_career_history` | `player_team_history`, global `match_players` | Integrate. Auction, retention and trade history need data (see §1) |
| 03 Tactical DNA | `weakness-detector`, role DNA | New attribute set: aggression, spin and pace hitting, acceleration, etc. Store registered, actual, optimal and projected roles as four separate fields |
| 04 Performance | `stats-engine` splits | Integrate |
| 05 Deployment | Dynamic Deployment Engine (§3) | New |
| 06 Matchups and Combinations | `player_matchups`, compatibility matrix | Integrate + New |
| 07 Pressure Intelligence | Pressure Reliability | Integrate |
| 08 Recruitment / `player_recruitment_profile` | Player Intelligence: valuation, comparables, replacements, franchise fit | Integrate; marginal squad value is new |

## 5. Other pages

- **Dugout:** the Brain Map's tactical identity can reuse Squad DNA's team-season profiles. Recruitment and coaching-era analysis is blocked on the data in §1.
- **Scout Lab:** URL filters exist. Mapping a mandate to archetype and role filters is new.
- **Auction Intelligence:** reuse Auction Nexus and the war-room price model.
- **Export:** reuse the Stats slicing CSV helper; chart export is new.

## 6. Increments

Each increment works for all ten franchises before the next starts.

1. **Shared services:** `combinations`, the `deployment` service and the over-by-over bowling forecast, plus tests checking the totals against the scorecards.
2. **Squad HQ Season Review and match case study,** with the Investigate Decision deep link.
3. **Opposition War Room and Playbook for each opponent:** the comparative matrix, the bowling forecast, conditional promotions and bowling rotations.
4. **Player profile tabs:** Deployment, Tactical DNA, and Matchups and Combinations, then the remaining tabs.
5. **Captaincy season aggregation.**
6. **Gap and Recruitment Diagnosis:** the 7-way classification, Scout Lab and Auction links, and CSV export of the evidence chain.
7. **Franchise Brain Map in Dugout:** tactical identity now; recruitment and coaching once a sourced dataset exists.
