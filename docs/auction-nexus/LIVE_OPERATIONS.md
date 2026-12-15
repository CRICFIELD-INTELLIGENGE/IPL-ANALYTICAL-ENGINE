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

## Official IPL source (added 16 Dec 2026)

`https://www.iplt20.com/auction/2027` embeds the live auction state in its HTML (`teams[]` with purse remaining, squad size,
overseas count, plus `soldPlayers[]`). robots.txt allows the page (`/api/` is disallowed and never used). Checked before the
first hammer: `teams[]` populated and equal to our baseline to the lakh (all ten purses, 68 vacancies, 27 overseas slots);
`soldPlayers[]` was empty, so **its row layout is unverified**.

- `services/auction-ingest/official-ipl.ts` is a normal provider (`ipl-official`, provenance `verified`). A sold row becomes a
  ledger event only if the player maps to exactly one registry lot, the team is known, **and its price equals that team's official
  purse drop** (read as crore, lakh or rupees, whichever makes the numbers agree). Anything else is listed in
  `officialSource.unresolved` on `/api/auction-plan/live-feed` for the operator; nothing is guessed.
- Refresh model: read-through. `GET /live-feed` triggers at most one upstream fetch per provider interval (15 s) per server
  instance; visitors never call the IPL site. Event ids are deterministic (`sold:<lot>`), so several instances cannot deduct a
  purse twice. There is no background worker, so the feed refreshes only while someone (a visitor or the operator console) is
  loading it. `AUCTION_OFFICIAL_SOURCE=off` disables it.
- Players outside the 282-lot registry (the 17 late additions) cannot be mapped and are reported as `not_in_registry`.
- Unsold, on-the-block and bid data are **not** available from this page; keep using the operator console for those.

## Parser checks, media suggestions and source health (16 Dec 2026)

**Official page.** A sold row is applied only when the name maps to one registry lot, the team is known, the prices sum to the
team's official purse drop, and the squad and overseas counts grew by exactly those rows. Repeated identical rows collapse;
contradicting rows, rows that disagree with the ledger and failed checks are listed under "Official page rows not applied".
The sold-row layout has not been seen on the real page yet (the list was empty), so watch the first sale. No unsold field has
been seen on the page, so unsold results come from the operator.

**Media reports.** Sources: Google News RSS, Sportstar, Times of India, Indian Express (headlines and links only).
ESPNcricinfo and NDTV refuse automated requests and are not fetched. A headline that states a completed sale or unsold result
appears in the operator console under "Media reports to check". Nothing is written until the operator presses Confirm, and it
is then recorded as CricField-observed. "Media-reported" means two differently named publishers carried the same facts; they
may still share one original report. Intermediate bids and accelerated nominations are not extracted from headlines.
Feeds are read only when the console or `/api/auction-plan/news-discovery` is requested, cached 90 s per server instance.

**Store reads.** The public feed reads the ledger at most once per 2 s per instance. Browsers poll every 3 s during the
auction and every 10 s before it starts or after it ends; hidden tabs do not poll.
