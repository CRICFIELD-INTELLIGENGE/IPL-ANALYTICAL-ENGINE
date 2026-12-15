# Master Auction Intelligence Engine & Live Auction Pulse — Implementation Status

Branch: `feat/master-auction-intelligence-engine`
Date: 2026-12-15

## Completed Integrations
1. **Unified Official Auction State (`artifacts/api-server/src/services/auction-plan/official-state.ts`)**
   - Reconciles `AUCTION_LOG_PATH` (`data/auction-2027-updates.json`) and `data/auction-2027/live-results.json` into one deterministic event stream.
   - Supports all official lifecycle events (`AUCTION_STARTED`, `PLAYER_ON_BLOCK`, `BID_UPDATED`, `PLAYER_SOLD`, `PLAYER_UNSOLD`, `PLAYER_WITHDRAWN`, `PLAYER_ADDED`, `PLAYER_DEFERRED`, `PLAYER_NOMINATED`, `PLAYER_RECALLED`, `ROUND_CHANGED`, `RESULT_CORRECTED`, `AUCTION_COMPLETED`).
   - Enforces `eventId` deduplication and latest-outcome-wins correction replay so purses/slots are never double-deducted.
   - Strictly isolated from private browser scenario/mock events.

2. **Central Auction Intelligence Engine (`artifacts/api-server/src/services/auction-plan/intelligence-engine.ts`)**
   - Single derived intelligence layer (`createEngineContext`, `queryTacticalMatches`, `buildPulseIntelligence`, `evaluateLiveDecision`) powering Auction Nexus and Public Auction Pulse.
   - `buildStateVersionMeta` (`collective-intel.ts`) now includes `officialHash` and `lastConfirmedUpdate`; `classifyTenTeamCompetition`, `priceLabCollectiveProfile`, and `rankFranchiseCandidates` use scenario- & official-event-aware `marketAt(st, p)` instead of static `marketOf(p)`.
   - `scenarioIntel(st)` (`plan.ts`) now dynamically re-prices remaining players on both official live events and private scenario events.

3. **Shared Tactical Recruitment Matching (`services/auction-plan/tactical-matcher.ts` & `src/lib/tactical-matcher.ts`)**
   - Reusable candidate retrieval across Batting, Bowling, All-rounder, and Recruitment context filters, supporting `LHB`/`RHB`, Match All/Any, hard franchise slot/overseas/purse constraints applied before ranking, and separate preservation of `approvedTacticalRank` vs `filteredRank` vs `availableCandidateRank`.
   - Exposed via `POST /api/auction-plan/match`.

4. **API Routes & Live Cache Headers (`artifacts/api-server/src/routes/auction-plan.ts`)**
   - Removed 600s CDN caching on live `/auction-plan` GETs (`Cache-Control: no-store`).
   - Keyed `pbMemo` and `ldMemo` on `stateVersion` (including `officialHash`).
   - Removed hardcoded `282` / `39` Zod bounds where pool size can grow.
   - Added `GET /api/auction-plan/pulse-intel`, `POST /api/auction-plan/match`, and admin-authenticated `POST /api/auction-plan/official/event`.
   - Enhanced `POST /api/auction-plan/live/advisor` with grounded tactical-filter and 6-nomination query handling.

5. **Live War Room & Public Auction Pulse (`live-war-room.tsx`, `pulse-auction.ts`, `pulse.tsx`, `ai-analyst-auction-nexus.tsx`)**
   - Live War Room now includes the interactive Selected-Franchise Tactical Alternative Finder, renders `AdvisorResponse.alternatives`, and polls every 10s in Real Live mode.
   - Public Auction Pulse polls `/api/auction-2027`, `/api/auction-plan/pulse-coverage`, and `/api/auction-plan/pulse-intel` every 10s while retaining the last valid snapshot (`placeholderData`) with a stale-data indicator on failure.
   - Pulse Live Auction displays on-block valuation, likely contenders, post-sale purchase assessment & rival alternatives, 10-franchise intelligence, and live market scarcity.

## Files Changed
- `artifacts/api-server/src/services/auction-plan/official-state.ts` (new)
- `artifacts/api-server/src/services/auction-plan/tactical-matcher.ts` (new)
- `artifacts/api-server/src/services/auction-plan/intelligence-engine.ts` (new)
- `artifacts/api-server/src/services/auction-plan/plan.ts`
- `artifacts/api-server/src/services/auction-plan/collective-intel.ts`
- `artifacts/api-server/src/routes/auction-plan.ts`
- `artifacts/ipl-analytics/src/lib/tactical-matcher.ts` (new)
- `artifacts/ipl-analytics/src/lib/pulse-auction.ts`
- `artifacts/ipl-analytics/src/components/auction/live-war-room.tsx`
- `artifacts/ipl-analytics/src/pages/pulse.tsx`
- `artifacts/ipl-analytics/src/pages/ai-analyst-auction-nexus.tsx`
- `artifacts/api-server/test/master-auction-intelligence.test.ts` (new)

## Architecture Decisions
- Preserved all approved tactical role rankings (`vacancy-preferences-v10.json`) and franchise strategies (`franchise-strategy.ts`, `franchise-profiles-all.ts`) untouched; layered dynamic matching, valuation, and Pulse intelligence on top.
- Used zero additional Supabase tables/buckets; official state uses existing `AUCTION_LOG_PATH` / `live-results.json` and in-memory deterministic replay.

## Tests Passed & Remaining Blockers
- `master-auction-intelligence.test.ts`: 6/6 passed.
- `ipl-analytics` TypeScript check (`tsc -p tsconfig.json --noEmit`): 0 errors.
- `nexus-eligibility-audit.test.ts` (3/3), `nominations.test.ts` (5/5), `mock-auction.test.ts` (4/4), `war-room.test.ts` (4/4), `auction-plan-routes.test.ts` (1/1) passed prior to/during final integration.
- **Environment blocker**: `pnpm build` / `vite build` hits `spawn EPERM` in this Windows sandbox (also noted in `DEFECT_REGISTER.md` QA-01) and must be executed in a non-sandboxed local shell before Vercel deployment.
- **Production persistence note**: Vercel serverless functions (`/api/warehouse-preview`) have a read-only filesystem and block `POST /api/auction-2027/updates` (405); live auction-day official updates require either a writable persistent backend/laptop origin (`CRICFIELD_ANALYTICS_MODE`) or redeploying updated log JSON.
