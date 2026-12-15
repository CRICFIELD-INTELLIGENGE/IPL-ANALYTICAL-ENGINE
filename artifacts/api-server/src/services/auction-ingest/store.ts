// Durable ledger for live auction events. Production writes go to Upstash Redis over its REST API (plain fetch, no new
// dependency); development and tests fall back to the local file ledger in official-state.ts.
//
// Only auction events live here: current state is replayed from them, so the lot on the block, bids, sales, provenance,
// revision and corrections are all just entries in one append-only list. Cricket history, rankings and franchise
// strategies stay where they are.
//
// Reads are made synchronous for the rest of the engine by filling an in-process cache before each request
// (refreshLedger). Cache fills are incremental (only entries past the cached length), so a poll costs one tiny command.

import { appendOfficialEvent, getRemoteLedger, setRemoteLedger, type OfficialEventRecord } from "../auction-plan/official-state";

// Upstash direct names, or the names the Vercel Marketplace integration injects.
const url = () => process.env["UPSTASH_REDIS_REST_URL"] ?? process.env["KV_REST_API_URL"];
const token = () => process.env["UPSTASH_REDIS_REST_TOKEN"] ?? process.env["KV_REST_API_TOKEN"];
const ns = () => process.env["AUCTION_LEDGER_NS"] ?? "cf:auction2027:v1";
export const durableConfigured = () => !!url() && !!token();

/** Atomic append: idempotent on eventId, and refuses (2) if another writer got in after the caller validated. */
const APPEND = `
local len = redis.call('LLEN', KEYS[1])
if redis.call('SISMEMBER', KEYS[2], ARGV[1]) == 1 then return {0, len} end
if tonumber(ARGV[3]) >= 0 and tonumber(ARGV[3]) ~= len then return {2, len} end
redis.call('RPUSH', KEYS[1], ARGV[2])
redis.call('SADD', KEYS[2], ARGV[1])
return {1, len + 1}`;

async function command(args: (string | number)[]): Promise<unknown> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 4000);
  try {
    const res = await fetch(url()!, { method: "POST", headers: { Authorization: `Bearer ${token()}`, "content-type": "application/json" }, body: JSON.stringify(args), signal: ctrl.signal });
    const body = (await res.json().catch(() => ({}))) as { result?: unknown; error?: string };
    if (!res.ok || body.error) throw new Error(body.error ?? `redis_http_${res.status}`);
    return body.result;
  } finally { clearTimeout(timer); }
}

const status = { lastRefreshAt: 0, lastOkAt: null as number | null, lastError: null as string | null };
let inflight: Promise<void> | null = null;

/** Pulls entries newer than the cache. A failure keeps the last good cache and is reported, never thrown. */
export function refreshLedger(maxAgeMs = 2000): Promise<void> {
  if (!durableConfigured()) return Promise.resolve();
  if (inflight) return inflight;
  if (Date.now() - status.lastRefreshAt < maxAgeMs) return Promise.resolve();
  inflight = (async () => {
    try {
      const have = getRemoteLedger();
      const rows = (await command(["LRANGE", `${ns()}:events`, have.length, -1])) as string[];
      if (rows.length) setRemoteLedger([...have, ...rows.map((r) => JSON.parse(r) as OfficialEventRecord)]);
      status.lastOkAt = Date.now();
      status.lastError = null;
    } catch (err) {
      status.lastError = err instanceof Error ? err.message.slice(0, 120) : "refresh_failed";
    } finally {
      status.lastRefreshAt = Date.now();
      inflight = null;
    }
  })();
  return inflight;
}

export type AppendOutcome = "appended" | "duplicate" | "conflict" | "failed";

/** Appends one record. `expectedLen` is the ledger length the caller validated against (ignored for the file ledger). */
export async function appendLedger(record: OfficialEventRecord, expectedLen: number): Promise<AppendOutcome> {
  if (!durableConfigured()) {
    try { appendOfficialEvent(record); return "appended"; } catch { return "failed"; }
  }
  try {
    const [code] = (await command(["EVAL", APPEND, 2, `${ns()}:events`, `${ns()}:ids`, record.eventId, JSON.stringify(record), expectedLen])) as [number, number];
    return code === 1 ? "appended" : code === 0 ? "duplicate" : "conflict";
  } catch (err) {
    status.lastError = err instanceof Error ? err.message.slice(0, 120) : "append_failed";
    return "failed";
  }
}

export const ledgerLength = () => (durableConfigured() ? getRemoteLedger().length : -1);

/** Where events are stored and how fresh this instance's view is, for the operator console and public Pulse. */
export function ledgerStatus(now = Date.now()) {
  return {
    mode: durableConfigured() ? ("durable" as const) : ("file" as const),
    lastOkAt: status.lastOkAt ? new Date(status.lastOkAt).toISOString() : null,
    stale: durableConfigured() && (status.lastOkAt == null || now - status.lastOkAt > 15_000),
    lastError: status.lastError,
    length: durableConfigured() ? getRemoteLedger().length : null,
  };
}
