// The interchangeable sources behind hub.ingest(): a simulator (development and tests), and an HTTPS adapter that
// switches on only when a compatible, authorised feed is configured. The operator console is the third source and
// calls ingest() directly (routes/auction-ingest.ts). None of them touches the auction engine.

import { RateLimited, registerProvider, providerIds, type FeedProvider, type RawAuctionEvent } from "./hub";

/** Replays a scripted sequence, `perPoll` events at a time. Never registered by default. */
export function simulatedProvider(script: RawAuctionEvent[], opts: { id?: string; perPoll?: number; intervalMs?: number } = {}): FeedProvider {
  let i = 0;
  return {
    id: opts.id ?? "simulator",
    provenance: "observed",
    intervalMs: opts.intervalMs ?? 1000,
    async fetch() { const out = script.slice(i, i + (opts.perPoll ?? 1)); i += out.length; return out; },
  };
}

/**
 * Reads events from an authorised HTTPS source that serves CricField's raw event shape (or one `map` can convert to it).
 * Honours 429 / Retry-After. Credentials come from the environment and are only ever sent to the configured URL.
 */
export function httpFeedProvider(o: { id: string; url: string; token?: string; intervalMs?: number; map?: (body: unknown) => unknown[] }): FeedProvider {
  if (!/^https:\/\//i.test(o.url)) throw new Error("feed url must be https");
  return {
    id: o.id,
    provenance: "verified",
    intervalMs: o.intervalMs ?? 2000,
    async fetch() {
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 5000);
      try {
        const res = await fetch(o.url, { headers: { accept: "application/json", ...(o.token ? { Authorization: `Bearer ${o.token}` } : {}) }, signal: ctrl.signal });
        if (res.status === 429) throw new RateLimited(Math.max(1, Number(res.headers.get("retry-after")) || 30) * 1000);
        if (!res.ok) throw new Error(`feed_http_${res.status}`);
        const body: unknown = await res.json();
        return o.map ? o.map(body) : Array.isArray(body) ? body : ((body as { events?: unknown[] })?.events ?? []);
      } finally { clearTimeout(timer); }
    },
  };
}

/** Registers the configured authorised feed, if any. AUCTION_FEED_URL is unset today: no feed has been verified. */
export function registerEnvProviders(): string[] {
  const url = process.env["AUCTION_FEED_URL"]?.trim();
  if (url && !providerIds().includes("licensed-feed")) registerProvider(httpFeedProvider({ id: "licensed-feed", url, token: process.env["AUCTION_FEED_TOKEN"]?.trim() }));
  return providerIds();
}
