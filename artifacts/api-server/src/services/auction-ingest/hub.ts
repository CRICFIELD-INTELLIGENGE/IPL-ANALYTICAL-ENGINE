// Provider-independent auction ingestion. Every source (an authorised feed or the operator console) hands raw
// events to ingest(), which validates them against the registry and the live state, then appends to the one
// canonical ledger (official-state.ts). State, Pulse, the Live room and every plan recalculate from that ledger,
// so there is no second copy to keep in sync. Nothing here invents a bid: gaps in the feed stay gaps.
//
// No provider is registered today: no authorised IPL 2027 auction feed has been confirmed. Until one is, the only
// writer is the authenticated operator route, and feedStatus().liveFeedConnected stays false.

import fs from "node:fs";
import { z } from "zod";
import { registryBySrNo } from "../auction-2027/registry";
import { normName } from "../intelligence/identity";
import { buildState, ScenarioError, TEAMS } from "../auction-plan/plan";
import { appendOfficialEvent, loadOfficialAuctionState, officialLogPath, type AnyOfficialLogEntry, type OfficialEventRecord, type OfficialEventType } from "../auction-plan/official-state";

export type Provenance = "verified" | "observed";

const LOT_EVENTS = ["PLAYER_ON_BLOCK", "BID_UPDATED", "PLAYER_SOLD", "PLAYER_UNSOLD", "PLAYER_WITHDRAWN", "PLAYER_DEFERRED", "PLAYER_RECALLED", "RESULT_CORRECTED"] as const;
const rawEvent = z.object({
  eventId: z.string().trim().min(1).max(100),
  eventType: z.enum([...LOT_EVENTS, "AUCTION_STARTED", "ROUND_CHANGED", "AUCTION_COMPLETED"]),
  /** Official list number: the stable player key. */
  srNo: z.number().int().min(1).max(282).optional(),
  /** Optional cross-check against the lot; never used to find the player. */
  player: z.string().trim().max(80).optional(),
  team: z.enum(TEAMS).optional(),
  priceLakh: z.number().int().min(0).max(5000).optional(),
  phase: z.enum(["regular", "accelerated", "complete"]).optional(),
  observedAt: z.string().datetime().optional(),
  note: z.string().max(300).optional(),
});
export type RawAuctionEvent = z.input<typeof rawEvent>;

export interface IngestResult {
  eventId: string;
  status: "accepted" | "duplicate" | "rejected";
  reason?: string;
  warnings?: string[];
}

const reject = (eventId: string, reason: string): IngestResult => ({ eventId, status: "rejected", reason });

function readLog(): AnyOfficialLogEntry[] {
  try { return JSON.parse(fs.readFileSync(officialLogPath(), "utf8")) as AnyOfficialLogEntry[]; } catch { return []; }
}

/** Validates one raw event and, if sound, appends it. Safe to call repeatedly with the same event. */
export function ingest(raw: unknown, source: { via: string; provenance: Provenance }): IngestResult {
  const parsed = rawEvent.safeParse(raw);
  const rawId = typeof (raw as { eventId?: unknown })?.eventId === "string" ? (raw as { eventId: string }).eventId : "?";
  if (!parsed.success) return reject(rawId, "invalid_event");
  const e = parsed.data;
  const eventId = `${source.via}:${e.eventId}`;
  if (readLog().some((x) => x.kind === "official_event" && x.eventId === eventId)) return { eventId, status: "duplicate" };

  const warnings: string[] = [];
  if ((LOT_EVENTS as readonly string[]).includes(e.eventType)) {
    if (e.srNo == null) return reject(eventId, "missing_lot");
    const listed = registryBySrNo(e.srNo);
    if (!listed) return reject(eventId, "unknown_lot");
    if (e.player && normName(e.player) !== normName(listed.displayName)) return reject(eventId, "lot_player_mismatch");
    const st = buildState([]);
    const status = st.status.get(e.srNo);
    const recalled = st.nominated.has(e.srNo);
    const needsTeamPrice = e.eventType === "BID_UPDATED" || e.eventType === "PLAYER_SOLD";

    if (e.eventType === "PLAYER_RECALLED") {
      if (status !== "unsold" && status !== "deferred") return reject(eventId, "not_recall_eligible");
    } else if (e.eventType !== "RESULT_CORRECTED") {
      if (status === "sold" || status === "withdrawn") return reject(eventId, "lot_already_final");
      if (status === "unsold" && !recalled && e.eventType !== "PLAYER_WITHDRAWN") return reject(eventId, "lot_already_final");
    }
    if (needsTeamPrice) {
      if (!e.team || e.priceLakh == null) return reject(eventId, "missing_team_or_price");
      if (e.priceLakh < listed.reservePriceLakh) return reject(eventId, "below_reserve");
      const open = st.onBlock?.srNo === e.srNo ? st.onBlock.currentBidLakh : null;
      // A bid can only rise: a lower or equal price is a late or repeated message, not a new bid.
      if (e.eventType === "BID_UPDATED" && open != null && e.priceLakh <= open) return reject(eventId, "stale_bid");
      if (e.eventType === "PLAYER_SOLD" && open != null && e.priceLakh < open) return reject(eventId, "sold_below_last_bid");
      const t = st.teams[e.team];
      if (t.purse < e.priceLakh || t.slots < 1 || (listed.overseas && t.overseasSlots < 1)) warnings.push("exceeds_modelled_capacity");
    }
    if (e.eventType === "PLAYER_SOLD") {
      // Applying a sale our model cannot hold would break every plan that replays the ledger, so it is refused here.
      try { buildState([{ type: "sold", srNo: e.srNo, team: e.team!, priceLakh: e.priceLakh! }]); }
      catch (err) { if (err instanceof ScenarioError) return reject(eventId, `sale_not_applicable: ${err.message}`); throw err; }
    }
  } else if (e.eventType === "ROUND_CHANGED" && !e.phase) {
    return reject(eventId, "missing_phase");
  }

  const record: OfficialEventRecord = {
    kind: "official_event", eventId, eventType: e.eventType as OfficialEventType, timestamp: new Date().toISOString(),
    srNo: e.srNo, team: e.team, priceLakh: e.priceLakh, phase: e.phase, source: source.via, confirmed: true, note: e.note,
    provenance: source.provenance, via: source.via, observedAt: e.observedAt,
  };
  try { appendOfficialEvent(record); }
  catch (err) { return reject(eventId, (err as NodeJS.ErrnoException).code === "EROFS" || (err as NodeJS.ErrnoException).code === "EACCES" ? "ledger_not_writable" : "ledger_write_failed"); }
  return warnings.length ? { eventId, status: "accepted", warnings } : { eventId, status: "accepted" };
}

// ---- providers ----------------------------------------------------------------------------------------
export interface FeedProvider {
  id: string;
  provenance: Provenance;
  intervalMs: number;
  /** Returns raw events since the last call. Throw RateLimited on HTTP 429/Retry-After; any other throw is a failure. */
  fetch(): Promise<unknown[]>;
}
export class RateLimited extends Error {
  constructor(public retryAfterMs: number) { super("rate_limited"); }
}
interface ProviderStatus {
  nextPollAt: number; failures: number; lastOkAt: number | null; lastError: string | null;
  lastBatch: { accepted: number; duplicate: number; rejected: number } | null;
}
const providers = new Map<string, { p: FeedProvider; s: ProviderStatus }>();
const MAX_BACKOFF_MS = 5 * 60_000;

export function registerProvider(p: FeedProvider): void {
  providers.set(p.id, { p, s: { nextPollAt: 0, failures: 0, lastOkAt: null, lastError: null, lastBatch: null } });
}
export function clearProviders(): void { providers.clear(); }

/** One poll. Backs off exponentially on failure, honours Retry-After, and resumes by itself after the next success. */
export async function pollOnce(id: string, now = Date.now()): Promise<void> {
  const entry = providers.get(id);
  if (!entry || now < entry.s.nextPollAt) return;
  const { p, s } = entry;
  try {
    const batch = (await p.fetch()).filter((x): x is Record<string, unknown> => !!x && typeof x === "object")
      .sort((a, b) => String(a["observedAt"] ?? "").localeCompare(String(b["observedAt"] ?? "")));
    const tally = { accepted: 0, duplicate: 0, rejected: 0 };
    for (const raw of batch) tally[ingest(raw, { via: p.id, provenance: p.provenance }).status]++;
    Object.assign(s, { failures: 0, lastOkAt: now, lastError: null, lastBatch: tally, nextPollAt: now + p.intervalMs });
  } catch (err) {
    if (err instanceof RateLimited) { s.lastError = "rate_limited"; s.nextPollAt = now + err.retryAfterMs; return; }
    s.failures++;
    s.lastError = err instanceof Error ? err.message.slice(0, 120) : "fetch_failed";
    s.nextPollAt = now + Math.min(MAX_BACKOFF_MS, p.intervalMs * 2 ** s.failures);
  }
}

/** Long-running hosts only; a no-op while no provider is registered. Returns a stop function. */
export function startFeedPolling(tickMs = 1000): () => void {
  const t = setInterval(() => { for (const id of providers.keys()) void pollOnce(id); }, tickMs);
  t.unref?.();
  return () => clearInterval(t);
}

export function feedStatus(now = Date.now()) {
  const list = [...providers.values()].map(({ p, s }) => ({
    id: p.id, provenance: p.provenance, lastOkAt: s.lastOkAt ? new Date(s.lastOkAt).toISOString() : null,
    delayed: s.lastOkAt == null || now - s.lastOkAt > 2 * p.intervalMs, failures: s.failures, lastError: s.lastError, lastBatch: s.lastBatch,
  }));
  return { liveFeedConnected: list.some((x) => !x.delayed), providers: list };
}

/** What the Live room and Pulse show about the lot on the block: only bids a source reported, labelled by provenance. */
export function liveFeedView(now = Date.now()) {
  const st = loadOfficialAuctionState();
  const events = readLog().filter((x): x is OfficialEventRecord => x.kind === "official_event" && x.confirmed);
  const lot = st.onBlock?.srNo ?? null;
  let bids: { team: string; priceLakh: number; at: string; provenance: Provenance | null }[] = [];
  if (lot != null) {
    const mine = events.filter((x) => x.srNo === lot);
    const start = mine.map((x) => x.eventType).lastIndexOf("PLAYER_ON_BLOCK");
    const from = Math.max(start, mine.map((x) => x.eventType).lastIndexOf("PLAYER_RECALLED"));
    bids = mine.slice(Math.max(from, 0)).filter((x) => x.eventType === "BID_UPDATED" && x.team && x.priceLakh != null)
      .map((x) => ({ team: x.team!, priceLakh: x.priceLakh!, at: x.timestamp, provenance: x.provenance ?? null }));
  }
  const last = events[events.length - 1] ?? null;
  const listed = lot != null ? registryBySrNo(lot) : null;
  return {
    officialHash: st.officialHash,
    lastConfirmedUpdate: st.lastConfirmedUpdate,
    auctionStarted: st.auctionStarted,
    auctionCompleted: st.auctionCompleted,
    onBlock: st.onBlock && listed ? { ...st.onBlock, name: listed.displayName, setCode: listed.setCode, reserveLakh: listed.reservePriceLakh, overseas: listed.overseas, bids } : null,
    lastEvent: last ? { type: last.eventType, srNo: last.srNo ?? null, via: last.via ?? null, provenance: last.provenance ?? null, at: last.timestamp } : null,
    feed: feedStatus(now),
    // Stated so no screen has to guess: confirmed ledger facts vs CricField's own model output.
    labels: { ledger: "Confirmed auction events (verified feed or authenticated operator entry)", prediction: "CricField prediction: not an auction fact" },
  };
}
