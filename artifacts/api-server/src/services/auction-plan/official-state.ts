// Unified Official Auction State & Event Log
// Reconciles:
//   1. Desk updates log (AUCTION_LOG_PATH / data/auction-2027-updates.json)
//   2. Canonical live-results.json (if present)
// Supports all official lifecycle events, deduplication by eventId, and deterministic
// correction handling (latest confirmed result per lot wins on replay so purses/slots
// are never double-deducted). Never reads or mixes private scenario/mock events.

import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { registryPath } from "../auction-2027/registry";
import type { AuctionEvent, Team } from "./plan";

export type OfficialEventType =
  | "AUCTION_STARTED"
  | "PLAYER_ON_BLOCK"
  | "BID_UPDATED"
  | "PLAYER_SOLD"
  | "PLAYER_UNSOLD"
  | "PLAYER_WITHDRAWN"
  | "PLAYER_ADDED"
  | "PLAYER_DEFERRED"
  | "PLAYER_NOMINATED"
  | "PLAYER_RECALLED"
  | "ROUND_CHANGED"
  | "RESULT_CORRECTED"
  /** Undo: cancels the event named in targetEventId on replay. The original stays in the ledger as an audit trail. */
  | "EVENT_VOIDED"
  | "AUCTION_COMPLETED";

export interface OfficialEventRecord {
  kind: "official_event";
  eventId: string;
  eventType: OfficialEventType;
  timestamp: string;
  srNo?: number;
  srNos?: number[];
  team?: Team;
  priceLakh?: number;
  phase?: "regular" | "accelerated" | "complete";
  source: string;
  confirmed: boolean;
  note?: string;
  /** "verified": official or licensed feed. "observed": typed in by an authenticated operator watching the auction. Absent on legacy records. */
  provenance?: "verified" | "observed";
  /** Ingestion source id (auction-ingest/hub.ts). */
  via?: string;
  /** When the source says it happened; `timestamp` is when we recorded it. */
  observedAt?: string;
  /** For EVENT_VOIDED: the event being undone. */
  targetEventId?: string;
}

interface DeskLotUpdate {
  kind: "lot";
  lot: number;
  player: string;
  status: "registered" | "shortlisted" | "pending" | "on-block" | "sold" | "unsold" | "withdrawn";
  team?: string;
  priceLakhs?: number;
  sourceUrl?: string;
  recordedAt: string;
}

interface DeskOtherUpdate {
  kind: "purse" | "announcement" | "retention";
  recordedAt: string;
  [k: string]: unknown;
}

export type AnyOfficialLogEntry = OfficialEventRecord | DeskLotUpdate | DeskOtherUpdate;

export interface OfficialOnBlock {
  srNo: number;
  currentBidLakh: number | null;
  currentBidder: Team | null;
  updatedAt: string | null;
  source: string;
}

export interface OfficialStateSnapshot {
  events: AuctionEvent[];
  onBlock: OfficialOnBlock | null;
  auctionStarted: boolean;
  auctionCompleted: boolean;
  lastConfirmedUpdate: string | null;
  officialHash: string;
  recentLog: {
    eventId: string;
    eventType: OfficialEventType;
    srNo?: number;
    team?: Team;
    priceLakh?: number;
    timestamp: string;
    source: string;
  }[];
}

const TEAM_SET = new Set<string>(["CSK", "MI", "RCB", "KKR", "SRH", "RR", "DC", "PBKS", "GT", "LSG"]);
const asTeam = (v: unknown): Team | undefined => (typeof v === "string" && TEAM_SET.has(v) ? (v as Team) : undefined);

export function officialLogPath(): string {
  return process.env["AUCTION_LOG_PATH"] ?? path.resolve(process.cwd(), "data", "auction-2027-updates.json");
}

function liveResultsPath(): string {
  return path.join(path.dirname(registryPath()), "live-results.json");
}

/**
 * Events held in a durable remote store (auction-ingest/store.ts). Production reads them from here; the committed
 * desk file stays for editorial entries. The cache is filled asynchronously before a request is handled, so the
 * rest of the engine can keep reading state synchronously.
 */
let remoteLedger: OfficialEventRecord[] = [];
export const setRemoteLedger = (events: OfficialEventRecord[]) => { remoteLedger = events; };
export const getRemoteLedger = () => remoteLedger;

function readJsonSafe<T>(fp: string, fallback: T): T {
  try {
    if (!fs.existsSync(fp)) return fallback;
    return JSON.parse(fs.readFileSync(fp, "utf8")) as T;
  } catch {
    return fallback;
  }
}

export function appendOfficialEvent(record: OfficialEventRecord): OfficialStateSnapshot {
  const file = officialLogPath();
  const dir = path.dirname(file);
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  const existing = readJsonSafe<AnyOfficialLogEntry[]>(file, []);
  if (existing.some((e) => e.kind === "official_event" && e.eventId === record.eventId)) {
    return loadOfficialAuctionState();
  }
  const tmp = `${file}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify([...existing, record], null, 1));
  fs.renameSync(tmp, file);
  return loadOfficialAuctionState();
}

/** Players added during the auction who are not on the official list: numbered from 1001, name carried in the event note. */
export const UNLISTED_FROM = 1001;
export interface UnlistedResult { srNo: number; name: string; overseas: boolean; team: string | null; priceLakh: number | null }
export function unlistedResults(): UnlistedResult[] {
  const all = [...readJsonSafe<AnyOfficialLogEntry[]>(officialLogPath(), []), ...remoteLedger].filter((e): e is OfficialEventRecord => e.kind === "official_event" && e.confirmed);
  const voided = new Set(all.filter((e) => e.eventType === "EVENT_VOIDED").map((e) => e.targetEventId));
  const out = new Map<number, UnlistedResult>();
  for (const e of all) {
    if ((e.srNo ?? 0) < UNLISTED_FROM || voided.has(e.eventId)) continue;
    const sold = e.eventType === "PLAYER_SOLD";
    if (!sold && e.eventType !== "PLAYER_UNSOLD") continue;
    const info = JSON.parse(e.note ?? "{}") as { name?: string; overseas?: boolean };
    out.set(e.srNo!, { srNo: e.srNo!, name: info.name ?? `#${e.srNo}`, overseas: !!info.overseas, team: sold ? e.team! : null, priceLakh: sold ? e.priceLakh! : null });
  }
  return [...out.values()];
}

export function loadOfficialAuctionState(): OfficialStateSnapshot {
  const logEntries: AnyOfficialLogEntry[] = [...readJsonSafe<AnyOfficialLogEntry[]>(officialLogPath(), []), ...remoteLedger];
  const voided = new Set<string>();
  for (const e of logEntries) if (e.kind === "official_event" && e.confirmed && e.eventType === "EVENT_VOIDED" && e.targetEventId) voided.add(e.targetEventId);
  const liveRaw = readJsonSafe<{
    phase?: "regular" | "accelerated" | "complete";
    updatedAt?: string;
    results?: { srNo: number; team: string | null; priceLakh: number | null; status?: string }[];
  } | null>(liveResultsPath(), null);

  const seenIds = new Set<string>();
  // Latest canonical outcome per lot (srNo) so corrections cleanly supersede earlier outcomes.
  const lotOutcome = new Map<number, AuctionEvent & { srNo: number }>();
  const nominated = new Set<number>();
  let phase: "regular" | "accelerated" | "complete" | null = null;
  let onBlock: OfficialOnBlock | null = null;
  let auctionStarted = false;
  let auctionCompleted = false;
  let lastConfirmedUpdate: string | null = null;
  const recentLog: OfficialStateSnapshot["recentLog"] = [];

  const bumpTimestamp = (ts: string | undefined) => {
    if (ts && (!lastConfirmedUpdate || ts > lastConfirmedUpdate)) lastConfirmedUpdate = ts;
  };

  // 1. Replay live-results.json first (if present)
  if (liveRaw?.results) {
    bumpTimestamp(liveRaw.updatedAt);
    for (const r of liveRaw.results) {
      const team = asTeam(r.team);
      if (team && r.priceLakh != null && r.priceLakh > 0) {
        lotOutcome.set(r.srNo, { type: "sold", srNo: r.srNo, team, priceLakh: r.priceLakh });
      } else if (r.status === "withdrawn") {
        lotOutcome.set(r.srNo, { type: "withdrawn", srNo: r.srNo });
      } else if (r.status === "deferred") {
        lotOutcome.set(r.srNo, { type: "deferred", srNo: r.srNo });
      } else {
        lotOutcome.set(r.srNo, { type: "unsold", srNo: r.srNo });
      }
    }
    if (liveRaw.phase === "regular" || liveRaw.phase === "accelerated" || liveRaw.phase === "complete") {
      phase = liveRaw.phase;
      if (liveRaw.phase === "complete") auctionCompleted = true;
      else auctionStarted = true;
    }
  }

  // 2. Replay official desk & event log in chronological order
  for (const entry of logEntries) {
    if (!entry || typeof entry !== "object") continue;

    if (entry.kind === "lot") {
      bumpTimestamp(entry.recordedAt);
      const srNo = entry.lot;
      const team = asTeam(entry.team);
      if (entry.status === "on-block") {
        onBlock = {
          srNo,
          currentBidLakh: entry.priceLakhs ?? null,
          currentBidder: team ?? null,
          updatedAt: entry.recordedAt,
          source: entry.sourceUrl ?? "Official Desk",
        };
        auctionStarted = true;
      } else if (entry.status === "sold" && team && entry.priceLakhs != null && entry.priceLakhs > 0) {
        lotOutcome.set(srNo, { type: "sold", srNo, team, priceLakh: entry.priceLakhs });
        if (onBlock?.srNo === srNo) onBlock = null;
        auctionStarted = true;
        recentLog.push({ eventId: `desk-${srNo}-${entry.recordedAt}`, eventType: "PLAYER_SOLD", srNo, team, priceLakh: entry.priceLakhs, timestamp: entry.recordedAt, source: "Official Desk" });
      } else if (entry.status === "unsold") {
        lotOutcome.set(srNo, { type: "unsold", srNo });
        if (onBlock?.srNo === srNo) onBlock = null;
        auctionStarted = true;
        recentLog.push({ eventId: `desk-${srNo}-${entry.recordedAt}`, eventType: "PLAYER_UNSOLD", srNo, timestamp: entry.recordedAt, source: "Official Desk" });
      } else if (entry.status === "withdrawn") {
        lotOutcome.set(srNo, { type: "withdrawn", srNo });
        if (onBlock?.srNo === srNo) onBlock = null;
        recentLog.push({ eventId: `desk-${srNo}-${entry.recordedAt}`, eventType: "PLAYER_WITHDRAWN", srNo, timestamp: entry.recordedAt, source: "Official Desk" });
      } else if (entry.status === "shortlisted" || entry.status === "pending" || entry.status === "registered") {
        // Correction back to available if previously marked sold/unsold
        lotOutcome.delete(srNo);
      }
      continue;
    }

    if (entry.kind !== "official_event") {
      bumpTimestamp(entry.recordedAt);
      continue;
    }

    if (!entry.confirmed) continue;
    if (seenIds.has(entry.eventId)) continue;
    seenIds.add(entry.eventId);
    bumpTimestamp(entry.timestamp);
    if (entry.eventType === "EVENT_VOIDED" || voided.has(entry.eventId)) continue;
    // Off-list players never enter the registry-keyed state; unlistedResults() carries them.
    if ((entry.srNo ?? 0) >= UNLISTED_FROM) continue;
    recentLog.push({
      eventId: entry.eventId,
      eventType: entry.eventType,
      srNo: entry.srNo,
      team: entry.team,
      priceLakh: entry.priceLakh,
      timestamp: entry.timestamp,
      source: entry.source,
    });

    switch (entry.eventType) {
      case "AUCTION_STARTED":
        auctionStarted = true;
        phase = phase ?? "regular";
        break;
      case "AUCTION_COMPLETED":
        auctionCompleted = true;
        phase = "complete";
        onBlock = null;
        break;
      case "ROUND_CHANGED":
        if (entry.phase) phase = entry.phase;
        if (entry.phase === "complete") auctionCompleted = true;
        else auctionStarted = true;
        break;
      case "PLAYER_ON_BLOCK":
        if (entry.srNo != null) {
          onBlock = {
            srNo: entry.srNo,
            currentBidLakh: entry.priceLakh ?? null,
            currentBidder: entry.team ?? null,
            updatedAt: entry.timestamp,
            source: entry.source,
          };
          auctionStarted = true;
        }
        break;
      case "BID_UPDATED":
        if (entry.srNo != null) {
          onBlock = {
            srNo: entry.srNo,
            currentBidLakh: entry.priceLakh ?? onBlock?.currentBidLakh ?? null,
            currentBidder: entry.team ?? onBlock?.currentBidder ?? null,
            updatedAt: entry.timestamp,
            source: entry.source,
          };
          auctionStarted = true;
        }
        break;
      case "PLAYER_SOLD":
      case "RESULT_CORRECTED":
        if (entry.srNo != null) {
          if (entry.team && entry.priceLakh != null && entry.priceLakh > 0) {
            lotOutcome.set(entry.srNo, { type: "sold", srNo: entry.srNo, team: entry.team, priceLakh: entry.priceLakh, eventId: entry.eventId });
          } else {
            lotOutcome.delete(entry.srNo);
          }
          if (onBlock?.srNo === entry.srNo) onBlock = null;
          auctionStarted = true;
        }
        break;
      case "PLAYER_UNSOLD":
        if (entry.srNo != null) {
          lotOutcome.set(entry.srNo, { type: "unsold", srNo: entry.srNo, eventId: entry.eventId });
          if (onBlock?.srNo === entry.srNo) onBlock = null;
          auctionStarted = true;
        }
        break;
      case "PLAYER_WITHDRAWN":
        if (entry.srNo != null) {
          lotOutcome.set(entry.srNo, { type: "withdrawn", srNo: entry.srNo, eventId: entry.eventId });
          if (onBlock?.srNo === entry.srNo) onBlock = null;
        }
        break;
      case "PLAYER_DEFERRED":
        if (entry.srNo != null) {
          lotOutcome.set(entry.srNo, { type: "deferred", srNo: entry.srNo, eventId: entry.eventId });
          if (onBlock?.srNo === entry.srNo) onBlock = null;
        }
        break;
      case "PLAYER_NOMINATED":
        for (const id of entry.srNos ?? (entry.srNo != null ? [entry.srNo] : [])) {
          nominated.add(id);
        }
        break;
      case "PLAYER_RECALLED":
        if (entry.srNo != null) {
          nominated.add(entry.srNo);
          onBlock = {
            srNo: entry.srNo,
            currentBidLakh: entry.priceLakh ?? null,
            currentBidder: null,
            updatedAt: entry.timestamp,
            source: entry.source,
          };
          phase = "accelerated";
        }
        break;
      case "PLAYER_ADDED":
        // Additions without lot numbers are surfaced in baseline/briefing; numbered additions are available by default.
        break;
    }
  }

  const events: AuctionEvent[] = [...lotOutcome.values()];
  if (nominated.size > 0) events.push({ type: "nominated", srNos: [...nominated] });
  if (phase) events.push({ type: "phase", phase });

  const hashPayload = JSON.stringify({ events, onBlock, auctionStarted, auctionCompleted, lastConfirmedUpdate });
  const officialHash = crypto.createHash("sha1").update(hashPayload).digest("hex").slice(0, 12);

  return {
    events,
    onBlock,
    auctionStarted,
    auctionCompleted,
    lastConfirmedUpdate,
    officialHash,
    recentLog: recentLog.slice(-30).reverse(),
  };
}
