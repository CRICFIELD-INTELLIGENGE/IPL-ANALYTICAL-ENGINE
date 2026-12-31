// Unofficial fan tracker (https://shashankannan.github.io/ipl-auction-tracker-26/): hand-logged bids in a publicly readable
// database. Its player ids are the official list numbers, its team ids and lakh prices match ours. Entries are "observed",
// never "verified"; the registry, reserve and name checks in hub.ingest() still apply.

import { registryBySrNo } from "../auction-2027/registry";
import { buildState, TEAMS } from "../auction-plan/plan";
import { refreshLedger } from "./store";
import { UNLISTED_FROM, unlistedResults, type UnlistedResult } from "../auction-plan/official-state";
import { providerIds, registerProvider, type FeedProvider, type RawAuctionEvent } from "./hub";

export const FAN_TRACKER_ID = "fan-tracker";
const DB = "https://ipl-auction-tracker-26-default-rtdb.asia-southeast1.firebasedatabase.app";

type Bid = { t?: string; p?: number; ts?: number };
type Attempt = { res?: string | null; ts?: number; bids?: unknown };
const list = <T>(v: unknown): T[] => (v && typeof v === "object" ? (Object.values(v) as T[]).filter(Boolean) : []);

/** Only what the ledger does not already hold: a final lot is never resent (a correction is voided in the operator console). */
export function trackerEvents(lots: unknown, now: unknown, state: { status: Map<number, string>; onBlock: { srNo: number; currentBidLakh: number | null } | null }, extra: unknown = null, held: UnlistedResult[] = []): RawAuctionEvent[] {
  const out: RawAuctionEvent[] = [];
  const onNow = Number((now as { pid?: unknown } | null)?.pid) || null;
  for (const [key, lot] of Object.entries((lots ?? {}) as Record<string, { attempts?: unknown } | null>)) {
    const srNo = Number(key), player = Number.isInteger(srNo) ? registryBySrNo(srNo) : null;
    const attempts = list<Attempt>(lot?.attempts), a = attempts[attempts.length - 1];
    if (!a) continue;
    const added = (extra as Record<string, { name?: string; os?: boolean } | null> | null)?.[key];
    if (!player && srNo >= UNLISTED_FROM && added?.name) {
      const last = list<Bid>(a.bids).pop(), t = TEAMS.find((x) => x === last?.t), p = Math.round(Number(last?.p)) || undefined;
      const had = held.find((u) => u.srNo === srNo);
      const ev = { srNo, note: JSON.stringify({ name: added.name.slice(0, 80), overseas: !!added.os }) };
      if (a.res === "sold" && t && p && !had?.team) out.push({ ...ev, eventId: `${srNo}:${attempts.length}:sold:${t}:${p}`, eventType: "PLAYER_SOLD", team: t, priceLakh: p });
      else if (a.res === "unsold" && !had) out.push({ ...ev, eventId: `${srNo}:${attempts.length}:unsold`, eventType: "PLAYER_UNSOLD" });
      continue;
    }
    if (!player) continue;
    const bid = list<Bid>(a.bids).pop();
    const team = TEAMS.find((t) => t === bid?.t), price = Math.round(Number(bid?.p)) || undefined;
    const sold = a.res === "sold", unsold = a.res === "unsold", live = !a.res && onNow === srNo;
    const status = state.status.get(srNo);
    if (status === "sold" || status === "withdrawn" || (!sold && !unsold && !live)) continue;
    if (status === "unsold" && (attempts.length < 2 || unsold)) continue;
    const at = a.ts || bid?.ts;
    const id = `${srNo}:${attempts.length}`;
    const base = { srNo, ...(at ? { observedAt: new Date(at).toISOString() } : {}) };
    if (status === "unsold" || status === "deferred") out.push({ ...base, eventId: `${id}:recall`, eventType: "PLAYER_RECALLED" });
    if (live) {
      if (state.onBlock?.srNo !== srNo) out.push({ ...base, eventId: `${id}:block`, eventType: "PLAYER_ON_BLOCK" });
      if (team && price && !(state.onBlock?.srNo === srNo && (state.onBlock.currentBidLakh ?? 0) >= price)) out.push({ ...base, eventId: `${id}:bid:${team}:${price}`, eventType: "BID_UPDATED", team, priceLakh: price });
    } else if (sold && team && price) out.push({ ...base, eventId: `${id}:sold:${team}:${price}`, eventType: "PLAYER_SOLD", team, priceLakh: price });
    else if (unsold) out.push({ ...base, eventId: `${id}:unsold`, eventType: "PLAYER_UNSOLD" });
  }
  return out;
}

export function fanTrackerProvider(): FeedProvider {
  return {
    id: FAN_TRACKER_ID,
    provenance: "observed",
    intervalMs: 5000,
    async fetch() {
      const get = async (path: string) => {
        const res = await fetch(`${DB}/${path}.json`, { headers: { accept: "application/json" }, signal: AbortSignal.timeout(4000) });
        if (!res.ok) throw new Error(`tracker_http_${res.status}`);
        return res.json() as Promise<unknown>;
      };
      const [lots, now, extra] = await Promise.all([get("lots"), get("now"), get("extra")]);
      await refreshLedger(0);
      return trackerEvents(lots, now, buildState([]), extra, unlistedResults());
    },
  };
}

export function registerFanTrackerProvider(): void {
  if (process.env["AUCTION_OFFICIAL_SOURCE"] === "off" || providerIds().includes(FAN_TRACKER_ID)) return;
  registerProvider(fanTrackerProvider());
}
