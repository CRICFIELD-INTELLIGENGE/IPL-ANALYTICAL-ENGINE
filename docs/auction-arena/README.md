# CricField Auction Arena — Technical & Design Documentation

## 1. Game Design Overview
CricField Auction Arena is a server-authoritative, real-time multiplayer and solo IPL auction strategy simulation integrated directly into CricField's cricket analytics ecosystem (`artifacts/ipl-analytics`, `artifacts/api-server`, and `@workspace/arcade-rules`).

### Supported Season & Game Modes
- **IPL 2027 Mock Auction (`ipl-2027`)**: Pre-loads retained squads and remaining purses from CricField's `official-2027.json` retention dataset (`officialRelease` + `buildOfficialRoom`) and excludes retained players from the auction pool. Unconfirmed auction lots are clearly labeled as provisional.
- **Mega Auction (`mega`)**: Equal ₹120.00 Cr purse, fresh player pool, and 2 Right-to-Match (RTM) cards per franchise.
- **Quick Auction (`quick`)**: Curated 75-player pool with an 11-slot minimum for fast 15-minute sessions.
- **Mystery Auction (`mystery`)**: Hides player identity (`name`, `photo`, `team`) on active and upcoming lots during bidding; reveals identity upon settlement (`SOLD` or `UNSOLD`).
- **Historical Replay (`historical`)**: Replays historical auction pools with data cutoffs.
- **Custom Rules (`custom`)**: Host-configurable purse (₹40–200 Cr), max squad size (11–25), minimum squad size, overseas cap (0–8), bidding timer (15–30s), and RTM toggle.

---

## 2. Retention Mapping & Verification (`official.ts` & `auction-2027.ts`)
- **Purse Consensus Resolution**: `resolvePurse()` in `artifacts/api-server/src/services/retention/official.ts` prioritizes `official: true` franchise/BCCI sources. When no primary franchise source is available and multiple cricket media outlets report purses, a strict majority consensus (e.g., 2 of 3 sources agreeing on ₹28.05 Cr for CSK and ₹8.75 Cr for GT) resolves `valueLakh` with `status: "reported"` and `hasDisagreement: true` while preserving all individual claims for auditability.
- **Unified `/api/auction-2027` Baseline**: `artifacts/api-server/src/routes/auction-2027.ts` exports both `verified` and `reported` retention decisions and purses so all 10 IPL franchises are mapped across `/auction` (`FeedAuctionPage`) and `FranchiseDesk`.

---

## 3. Hidden Player Intelligence & Statistical Methodology
`computePlayerAttributes()` in `lib/arcade-rules/src/auction.ts` computes deterministic 0–100 player attributes from CricField's historical `squadPool` (`rar`, `rating`, `phaseValue`, `bowlingType`) and `arcadePlayer` (`matches`, `seasons`):
- **Empirical Bayesian Shrinkage**:
  $$\text{weight} = \frac{\text{matches}}{\text{matches} + k}, \quad k = 18$$
  Blends empirical IPL performance with a conservative role-based prior (`56` for AR, `55` for WK, `54` for BAT/BOWL).
- **Confidence Indicator**: `confidence = clamp((matches / 45) * 100, 15, 98)` with explicit sample labels (`High-Confidence IPL Sample`, `Moderate IPL Sample`, `Low-Sample Prior Blend`).
- **Server-Enforced Visibility**:
  - **Competitive Mode**: Strips `rating`, `rar`, `marketCr`, `marketLow`, `marketHigh`, and `attributes` from `/draft/pool?visibility=competitive` and `/draft/:code` while `state.done === false`.
  - **Analyst Mode**: Surfaces full scouting ranges, phase values, and bid ceilings.
  - **Mystery Mode**: Masks player identity on active and upcoming lots until settled.

---

## 4. AI Franchise Strategic Archetypes
`archetypeRivalLimit()` in `lib/arcade-rules/src/auction.ts` models 8 distinct franchise strategies across all 10 IPL teams:
- **CSK (`balanced`)**: Multi-phase experience and squad stability.
- **MI (`superstar`)**: Stretches for marquee match-winners (`valueCr >= 10`).
- **RCB (`aggressive`)**: Aggressive bidding across core lots.
- **KKR (`all-rounder`)**: Prioritizes dual-skill flexibility (`AR`).
- **SRH (`bowling-first`)**: Invests heavily in `BOWL` and `AR` strike options.
- **RR (`moneyball`)**: Targets undervalued high-RAR assets (`valueCr <= 6`) and avoids overpaying.
- **DC (`youth`)**: Targets emerging/lower-base-price upside (`baseCr <= 1`).
- **GT (`budget-conscious`)**: Strict purse discipline (`0.91x` cap).
- **LSG (`all-rounder`)**: Deep batting/all-round coverage.
- **PBKS (`aggressive`)**: Disruptive bidding on marquee lots.

Difficulty (`casual`, `pro`, `championship`) adjusts valuation variance (`±22%`, `±10%`, `±4%`) without leaking hidden ratings.

---

## 5. Auction State Machine & Multiplayer Architecture
- **Server-Authoritative Room State** (`artifacts/api-server/src/services/arcade/live-auction.ts`):
  - Actions: `setup`, `start`, `bid`, `pass`, `rtm`, `accelerate`, `pause`, `resume`, `nominate`, `finish`, `simulate-match`, `simulate-tournament`.
  - Enforces minimum squad budget reservation (`₹0.30 Cr` per remaining minimum slot), overseas cap, atomic lot settlement, 5-second late-bid clock extension, and `spectator` read-only mode.
  - Persists room state via `live-state-store.ts` with 2-hour TTL and revision monotonicity (`acceptsLiveSnapshot`).

---

## 6. Post-Auction Squad Evaluation & Match Simulation
- **Weighted Squad Evaluation (`evaluateAuctionSquads`)**:
  - Best Valid Playing XI Quality: **35%**
  - Batting & Bowling Phase Coverage (PP/Middle/Death): **20%**
  - Tactical Role Balance: **15%**
  - Squad Depth: **10%**
  - Venue/Matchup Adaptability: **10%**
  - Auction Value Efficiency: **10%**
- **Seeded Match & Tournament Simulation (`simulateT20Match`, `simulateIplTournament`)**:
  - Simulates toss, 20-over phase-weighted ball-by-ball outcomes, Net Run Rate (NRR), 10-team league table, and Qualifier/Eliminator/Final playoffs. Clearly labeled as a simulation.
