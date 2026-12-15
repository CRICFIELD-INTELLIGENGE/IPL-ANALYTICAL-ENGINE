# Live auction operations (IPL 2027, 16 Dec 2026)

## One ledger, one pipeline
Every result reaches state through `services/auction-ingest/hub.ts` `ingest()`: operator console, an authorised provider feed, the older admin routes (`/auction-plan/official/event`, lot entries on `/auction-2027/updates`) and the simulator all validate the same way, then append to one ledger (`store.ts`). `loadOfficialAuctionState()` replays that ledger; Pulse, Live room, Strategy, Playbook, Navigator, Market, Sets, Price Lab and the AI Advisor all recompute from it.

* **Production store:** Upstash Redis over REST. Atomic Lua append, idempotent on eventId, optimistic concurrency (expected list length). Reads are incremental (`LRANGE` from the cached length).
* **Without Upstash env vars** the ledger falls back to the committed file. On Vercel that is read-only, so writes are refused with `ledger_not_writable`; the operator console shows "store: file (NOT durable)".
* Stores nothing but events (id, type, lot, team, price, provenance, timestamps). No cricket data, rankings or strategies are copied.

## Configuration (Vercel project, Production)
| Variable | Purpose |
|---|---|
| `ADMIN_API_TOKEN` | 24+ characters. Enables the operator routes; without it they return 404. |
| `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN` (or `KV_REST_API_URL`, `KV_REST_API_TOKEN`) | Durable ledger. Vercel Marketplace → Upstash Redis injects these. |
| `AUCTION_FEED_URL`, `AUCTION_FEED_TOKEN` | Optional. Only for a feed that is authorised and verified; none exists today. |

Upstash free tier: 500K commands/month (hard cap), 256 MB, 10 GB bandwidth. Each warm instance reads Redis at most once per 2 s while polled, plus ~3 commands per operator entry: tens of thousands for the day at most, well inside the free cap. Pay-as-you-go ($0.20 per 100K) is a safe margin.

## Operating the auction
1. Open `/admin/auction-operator`, enter the token (kept in that tab only).
2. Check the status bar: **store: durable**, Connected.
3. Type the lot number, **Put on block**. Keys 1–9,0 = CSK, MI, RCB, KKR, SRH, DC, PBKS, RR, GT, LSG bid the next increment (or type a direct ₹Cr amount first). `S` sold to the leader, `U` unsold, `Z` undo the last entry, `/` lot box. Withdrawn, Deferred, Recall, Accelerated round, Auction complete are buttons.
4. A hammer our purse/squad model cannot hold is kept and shown under "Needs reconciliation"; it is never dropped.

## Provenance and honesty
Operator entries are **CricField-observed**, not an official BCCI feed. A provider feed is "verified" only if it is a licensed/official source. Missing intermediate bids stay missing. No authorised live source has been verified; `feed.liveFeedConnected` is false until one is registered.

## Publication latency
Public `GET /auction-plan/live-feed` sends `s-maxage=2`, but on production it is served through the `/api` rewrite and Vercel reports `X-Vercel-Cache: MISS` (measured 15 Dec 2026), so every visitor poll currently runs the function. Redis load stays small because each instance refreshes its ledger at most once per 2 s; clients poll every 3 s and refetch all auction queries when the ledger revision changes. Expect roughly 3–7 s from entry to a visitor's screen, not instant.

## Tests
`test/auction-ingest.test.ts` (file ledger, routes, providers, undo, reconciliation, desk summary), `test/auction-ingest-durable.test.ts` (fake Upstash REST server: persistence across cold instances, idempotency, simultaneous bids, stale writer, outage and recovery). The fake server tests our protocol, **not** Redis's Lua engine: run one trial entry against the real Upstash store before the auction.
