// Provider-independent auction ingestion. Every source (an authorised feed, the operator console, or the simulator)
// hands raw events to ingest(), which validates them against the registry and the live state, then appends to the one
// canonical ledger (store.ts -> official-state.ts). State, Pulse, the Live room and every plan recalculate from that
// ledger, so there is no second copy to keep in sync. Nothing here invents a bid: gaps in the feed stay gaps.
//
// No authorised IPL 2027 auction feed has been verified. Until one is, the operator console is the writer and
// feedStatus().liveFeedConnected stays false.

import { z } from "zod";
import { registryBySrNo } from "../auction-2027/registry";
import { normName } from "../intelligence/identity";
import { buildState, ScenarioError, TEAMS } from "../auction-plan/plan";
import { getRemoteLedger, loadOfficialAuctionState, officialLogPath, unlistedResults, UNLISTED_FROM, type AnyOfficialLogEntry, type OfficialEventRecord, type OfficialEventType } from "../auction-plan/official-state";
import fs from "node:fs";
import { appendLedger, ledgerLength, ledgerStatus, refreshLedger } from "./store";

export type Provenance = "verified" | "observed";

const LOT_EVENTS = ["PLAYER_ON_BLOCK", "BID_UPDATED", "PLAYER_SOLD", "PLAYER_UNSOLD", "PLAYER_WITHDRAWN", "PLAYER_DEFERRED", "PLAYER_RECALLED", "RESULT_CORRECTED"] as const;
const rawEvent = z.object({
  eventId: z.string().trim().min(1).max(100),
  eventType: z.enum([...LOT_EVENTS, "AUCTION_STARTED", "ROUND_CHANGED", "AUCTION_COMPLETED", "EVENT_VOIDED"]),
  /** Official list number: the stable player key. */
  srNo: z.number().int().min(1).max(9999).optional(), // the registry lookup is the real check
  /** Optional cross-check against the lot; never used to find the player. */
  player: z.string().trim().max(80).optional(),
  team: z.enum(TEAMS).optional(),
  priceLakh: z.number().int().min(0).max(5000).optional(),
  phase: z.enum(["regular", "accelerated", "complete"]).optional(),
  observedAt: z.string().datetime().optional(),
  note: z.string().max(300).optional(),
  /** EVENT_VOIDED only: the ledger eventId to undo (as shown in recentEvents). */
  targetEventId: z.string().max(140).optional(),
});
export type RawAuctionEvent = z.input<typeof rawEvent>;

export interface IngestResult {
  eventId: string;
  status: "accepted" | "duplicate" | "rejected";
  reason?: string;
  warnings?: string[];
}

const reject = (eventId: string, reason: string): IngestResult => ({ eventId, status: "rejected", reason });

function fileLog(): AnyOfficialLogEntry[] {
  try { return JSON.parse(fs.readFileSync(officialLogPath(), "utf8")) as AnyOfficialLogEntry[]; } catch { return []; }
}
/** Every confirmed ledger event: committed desk file plus the durable store. */
function allEvents(): OfficialEventRecord[] {
  return [...fileLog().filter((x): x is OfficialEventRecord => x.kind === "official_event"), ...getRemoteLedger()].filter((x) => x.confirmed);
}

type Checked = { result: IngestResult } | { record: OfficialEventRecord; warnings: string[] };

function validate(raw: unknown, source: { via: string; provenance: Provenance }): Checked {
  const parsed = rawEvent.safeParse(raw);
  const rawId = typeof (raw as { eventId?: unknown })?.eventId === "string" ? (raw as { eventId: string }).eventId : "?";
  if (!parsed.success) return { result: reject(rawId, "invalid_event") };
  const e = parsed.data;
  const eventId = `${source.via}:${e.eventId}`;
  const events = allEvents();
  if (events.some((x) => x.eventId === eventId)) return { result: { eventId, status: "duplicate" } };

  const warnings: string[] = [];
  if (e.eventType === "EVENT_VOIDED") {
    if (!e.targetEventId) return { result: reject(eventId, "missing_target") };
    if (!events.some((x) => x.eventId === e.targetEventId && x.eventType !== "EVENT_VOIDED")) return { result: reject(eventId, "unknown_target") };
    if (events.some((x) => x.eventType === "EVENT_VOIDED" && x.targetEventId === e.targetEventId)) return { result: reject(eventId, "already_voided") };
  } else if ((e.srNo ?? 0) >= UNLISTED_FROM && source.via === "fan-tracker") {
    // Added by the tracker during the auction: only a final result is recorded.
    if (!e.note || (e.eventType !== "PLAYER_SOLD" && e.eventType !== "PLAYER_UNSOLD")) return { result: reject(eventId, "unknown_lot") };
    if (e.eventType === "PLAYER_SOLD" && (!e.team || e.priceLakh == null)) return { result: reject(eventId, "missing_team_or_price") };
    if (unlistedResults().some((u) => u.srNo === e.srNo && u.team)) return { result: reject(eventId, "lot_already_final") };
  } else if ((LOT_EVENTS as readonly string[]).includes(e.eventType)) {
    if (e.srNo == null) return { result: reject(eventId, "missing_lot") };
    const listed = registryBySrNo(e.srNo);
    if (!listed) return { result: reject(eventId, "unknown_lot") };
    if (e.player && normName(e.player) !== normName(listed.displayName)) return { result: reject(eventId, "lot_player_mismatch") };
    const st = buildState([]);
    const status = st.status.get(e.srNo);
    const recalled = st.nominated.has(e.srNo);
    const needsTeamPrice = e.eventType === "BID_UPDATED" || e.eventType === "PLAYER_SOLD";

    if (e.eventType === "PLAYER_RECALLED") {
      if (status !== "unsold" && status !== "deferred") return { result: reject(eventId, "not_recall_eligible") };
    } else if (e.eventType !== "RESULT_CORRECTED") {
      if (status === "sold" || status === "withdrawn") return { result: reject(eventId, "lot_already_final") };
      if (status === "unsold" && !recalled && e.eventType !== "PLAYER_WITHDRAWN") return { result: reject(eventId, "lot_already_final") };
    }
    if (needsTeamPrice) {
      if (!e.team || e.priceLakh == null) return { result: reject(eventId, "missing_team_or_price") };
      if (e.priceLakh < listed.reservePriceLakh) return { result: reject(eventId, "below_reserve") };
      const open = st.onBlock?.srNo === e.srNo ? st.onBlock.currentBidLakh : null;
      // A bid can only rise: a lower or equal price is a late or repeated message, not a new bid.
      if (e.eventType === "BID_UPDATED" && open != null && e.priceLakh <= open) return { result: reject(eventId, "stale_bid") };
      if (e.eventType === "PLAYER_SOLD" && open != null && e.priceLakh < open) return { result: reject(eventId, "sold_below_last_bid") };
      const t = st.teams[e.team];
      if (t.purse < e.priceLakh || t.slots < 1 || (listed.overseas && t.overseasSlots < 1)) warnings.push("exceeds_modelled_capacity");
    }
    if (e.eventType === "PLAYER_SOLD") {
      // A confirmed hammer is a fact. If our purse/squad model cannot hold it, keep it and flag it for reconciliation
      // (state.discrepancies) rather than losing the official result.
      try { buildState([{ type: "sold", srNo: e.srNo, team: e.team!, priceLakh: e.priceLakh! }]); }
      catch (err) { if (err instanceof ScenarioError) warnings.push(`needs_reconciliation: ${err.message}`); else throw err; }
    }
  } else if (e.eventType === "ROUND_CHANGED" && !e.phase) {
    return { result: reject(eventId, "missing_phase") };
  }

  return {
    warnings,
    record: {
      kind: "official_event", eventId, eventType: e.eventType as OfficialEventType, timestamp: new Date().toISOString(),
      srNo: e.srNo, team: e.team, priceLakh: e.priceLakh, phase: e.phase, source: source.via, confirmed: true, note: e.note,
      provenance: source.provenance, via: source.via, observedAt: e.observedAt, targetEventId: e.targetEventId,
    },
  };
}

/**
 * Validates one raw event against a fresh view of the ledger and appends it. Safe to call repeatedly with the same
 * event (idempotent on eventId). If another writer lands between validation and append, it re-validates (max 4 tries).
 */
export async function ingest(raw: unknown, source: { via: string; provenance: Provenance }): Promise<IngestResult> {
  let eventId = "?";
  for (let attempt = 0; attempt < 4; attempt++) {
    await refreshLedger(0);
    const checked = validate(raw, source);
    if ("result" in checked) return checked.result;
    eventId = checked.record.eventId;
    const out = await appendLedger(checked.record, ledgerLength());
    if (out === "conflict") continue;
    if (out === "duplicate") return { eventId, status: "duplicate" };
    if (out === "failed") return reject(eventId, ledgerStatus().mode === "file" ? "ledger_not_writable" : "ledger_unavailable");
    await refreshLedger(0);
    return checked.warnings.length ? { eventId, status: "accepted", warnings: checked.warnings } : { eventId, status: "accepted" };
  }
  return reject(eventId, "busy_try_again");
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
export const providerIds = () => [...providers.keys()];

/** One poll. Backs off exponentially on failure, honours Retry-After, and resumes by itself after the next success. */
export async function pollOnce(id: string, now = Date.now()): Promise<void> {
  const entry = providers.get(id);
  if (!entry || now < entry.s.nextPollAt) return;
  const { p, s } = entry;
  try {
    const batch = (await p.fetch()).filter((x): x is Record<string, unknown> => !!x && typeof x === "object")
      .sort((a, b) => String(a["observedAt"] ?? "").localeCompare(String(b["observedAt"] ?? "")));
    const tally = { accepted: 0, duplicate: 0, rejected: 0 };
    for (const raw of batch) tally[(await ingest(raw, { via: p.id, provenance: p.provenance })).status]++;
    Object.assign(s, { failures: 0, lastOkAt: now, lastError: null, lastBatch: tally, nextPollAt: now + p.intervalMs });
  } catch (err) {
    if (err instanceof RateLimited) { s.lastError = "rate_limited"; s.nextPollAt = now + err.retryAfterMs; return; }
    s.failures++;
    s.lastError = err instanceof Error ? err.message.slice(0, 120) : "fetch_failed";
    s.nextPollAt = now + Math.min(MAX_BACKOFF_MS, p.intervalMs * 2 ** s.failures);
  }
}

/** Long-running hosts only; a no-op while no provider is registered. On Vercel use POST /ingest/poll from a cron. */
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

/** Ledger results as desk-style lot rows, so the desk summary (Pulse rows, totals) reads the one ledger too. */
export function ledgerLotUpdates() {
  const events = allEvents();
  const voided = new Set(events.filter((x) => x.eventType === "EVENT_VOIDED" && x.targetEventId).map((x) => x.targetEventId!));
  const status = { PLAYER_ON_BLOCK: "on-block", PLAYER_SOLD: "sold", PLAYER_UNSOLD: "unsold", PLAYER_WITHDRAWN: "withdrawn", PLAYER_DEFERRED: "pending" } as const;
  const out: { kind: "lot"; lot: number; player: string; status: (typeof status)[keyof typeof status]; team?: (typeof TEAMS)[number]; priceLakhs?: number; sourceUrl: string; recordedAt: string }[] = [];
  for (const e of events) {
    const s = status[e.eventType as keyof typeof status];
    const p = e.srNo != null ? registryBySrNo(e.srNo) : null;
    if (!s || !p || voided.has(e.eventId)) continue;
    out.push({ kind: "lot", lot: p.listSrNo, player: p.displayName, status: s, ...(s === "sold" ? { team: e.team, priceLakhs: e.priceLakh } : {}), sourceUrl: "https://www.cricfield.in/pulse", recordedAt: e.timestamp });
  }
  return out;
}

/** What the Live room, Pulse and the operator console show: only reported events, labelled by provenance. */
export function liveFeedView(now = Date.now()) {
  const st = loadOfficialAuctionState();
  const events = allEvents();
  const voided = new Set(events.filter((x) => x.eventType === "EVENT_VOIDED" && x.targetEventId).map((x) => x.targetEventId!));
  const live = events.filter((x) => x.eventType !== "EVENT_VOIDED" && !voided.has(x.eventId));
  const lot = st.onBlock?.srNo ?? null;
  let bids: { team: string; priceLakh: number; at: string; provenance: Provenance | null }[] = [];
  if (lot != null) {
    const mine = live.filter((x) => x.srNo === lot);
    const kinds = mine.map((x) => x.eventType);
    const from = Math.max(kinds.lastIndexOf("PLAYER_ON_BLOCK"), kinds.lastIndexOf("PLAYER_RECALLED"), 0);
    bids = mine.slice(from).filter((x) => x.eventType === "BID_UPDATED" && x.team && x.priceLakh != null)
      .map((x) => ({ team: x.team!, priceLakh: x.priceLakh!, at: x.timestamp, provenance: x.provenance ?? null }));
  }
  const brief = (x: OfficialEventRecord) => ({ eventId: x.eventId, type: x.eventType, srNo: x.srNo ?? null, team: x.team ?? null, priceLakh: x.priceLakh ?? null, via: x.via ?? null, provenance: x.provenance ?? null, at: x.timestamp });
  const last = live[live.length - 1] ?? null;
  const listed = lot != null ? registryBySrNo(lot) : null;
  return {
    officialHash: st.officialHash,
    lastConfirmedUpdate: st.lastConfirmedUpdate,
    auctionStarted: st.auctionStarted,
    auctionCompleted: st.auctionCompleted,
    onBlock: st.onBlock && listed ? { ...st.onBlock, name: listed.displayName, setCode: listed.setCode, reserveLakh: listed.reservePriceLakh, overseas: listed.overseas, bids } : null,
    lastEvent: last ? brief(last) : null,
    recentEvents: events.slice(-40).reverse().map((x) => ({ ...brief(x), voided: voided.has(x.eventId) })),
    discrepancies: buildState([]).discrepancies,
    unsold: [...[...buildState([]).status].filter(([, v]) => v === "unsold").map(([sr]) => ({ srNo: sr, name: registryBySrNo(sr)!.displayName })), ...unlistedResults().filter((u) => !u.team).map((u) => ({ srNo: u.srNo, name: u.name }))],
    lateAdded: unlistedResults(),
    feed: feedStatus(now),
    ledger: ledgerStatus(now),
    // Stated so no screen has to guess: confirmed ledger facts vs CricField's own model output.
    labels: { ledger: "Confirmed auction events (verified feed, or CricField-observed operator entry)", prediction: "CricField prediction: not an auction fact" },
  };
}
