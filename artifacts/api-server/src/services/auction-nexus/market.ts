import { handoffForecast } from "./handoff";
// The one market estimate for an official-list player. Auction Nexus, Squad HQ / Auction Strategy, Scout Lab,
// the registry dossier, Player Intelligence and Auction Valuation all read it here, so a player shows the same
// price range and sale chance on every page. The range is calibrated once, when nexus.json is built (calibrate()),
// and no page re-derives it. The editorial market layer is attached beside it, never mixed into it.
import fs from "node:fs";
import path from "node:path";
import { registryPath } from "../auction-2027/registry";

export const MIN_BID = 30; // lowest reserve on the official list (lakh)
/** Reported for this mini-auction (unverified): an overseas player's salary stops at ₹18 Cr whatever the hammer price. */
export const OVERSEAS_SALARY_CAP_LAKH = 1800;

export interface Editorial {
  label: string; researchDate: string;
  /** Expected hammer range, lakh: only where the research gave one. */
  expectedLowLakh: number | null; expectedHighLakh: number | null;
  /** The research's "estimated upper price" / upside, lakh. */
  upperLakh: number;
}
export interface Market {
  /** 80% range and median of simulated hammer prices, lakh; the range is calibrated on the 2026 replay. */
  p10: number; p50: number; p90: number;
  /** Share of simulated auctions in which he is sold (simulation output: the 2026 replay did not validate it). */
  sold: number | null;
  bidders: number | null; war: number | null; buyers: { team: string; share: number }[];
  early: number | null; late: number | null; sensitivity: number | null;
  source: "forecast" | "reserve";
  /** What the price-if-sold rests on: the backtested price model, unverified editorial research, the simulation (reserve-band history prior) or the reserve alone. */
  basis: "model" | "editorial" | "simulation" | "reserve";
  /** Aggressive upside (lakh): what a bidding war could reach, the simulated 90th percentile or the editorial upper figure. Not a forecast. */
  upsideLakh: number;
  /** Overseas only: what he is paid if the hammer passes the cap (reported rule). */
  salaryCapLakh: number | null;
  editorial: Editorial | null;
  handoff?: NonNullable<ReturnType<typeof handoffForecast>>;
}

/**
 * Per-tail multipliers for the simulated 80% range (p10 ÷ low, p90 × high), fitted on the 2026 replay (backtest-2026.json).
 * The top end has its own multiplier for players the simulation prices under CHEAP_BELOW_LAKH.
 */
export type Widen = { low: number; high: number; highCheap: number };
export const CHEAP_BELOW_LAKH = 200;
/**
 * Highest hammer price in IPL auction history (Rishabh Pant, 2025: data/player-auctions.json). A range above it would
 * say a record sale is routine; no 2026 price was above it, so the cap leaves the replay's coverage unchanged.
 * Raise it if a sale ever beats the record.
 */
export const RECORD_HAMMER_LAKH = 2700;
/** Moves each end of a simulated 80% range out by its replay multiplier; the top is capped at the biggest spendable purse and the auction record. */
export function calibrate(p50: number, p10: number | null, p90: number | null, reserve: number, widen: Widen, capLakh: number) {
  const lo = p10 ?? reserve, hi = p90 ?? p50 * 2;
  const top = Math.min(capLakh, Math.max(RECORD_HAMMER_LAKH, p50));
  const up = p50 < CHEAP_BELOW_LAKH ? widen.highCheap : widen.high;
  return { p10: Math.max(reserve, Math.min(p50, Math.round(lo / widen.low))), p50, p90: Math.min(top, Math.max(p50, Math.round(hi * up))) };
}
/** Nobody can bid more than the biggest purse left after keeping the minimum for the rest of the squad. */
export const purseCap = (teams: { purseLakh: number; slots: number }[]) => Math.max(...teams.map((t) => t.purseLakh - MIN_BID * Math.max(0, t.slots - 1)));

/**
 * Canonical price-if-sold. A player with a model (or editorial) value prior is priced at that prior and its own 80%
 * band; the simulation only says whether and to whom he sells. On the 2026 replay (model trained on sales to 2025)
 * this beat publishing the simulated median: MAE ₹1.81 Cr vs ₹1.93 Cr, median error ₹0.32 Cr vs ₹0.55 Cr, raw 80%
 * coverage 0.83 vs 0.71 (data/auction-2027/backtest-2026.json → methods). Players with only the reserve-band history
 * keep the calibrated simulated range, which did better than that crude prior.
 */
export type ValuePrior = { source: "model" | "editorial" | "history"; median: number; low: number; high: number };
export function canonicalPrice(vp: ValuePrior | null, sim: { p10: number; p50: number; p90: number } | null, reserve: number): { p10: number; p50: number; p90: number; basis: Market["basis"] } {
  if (vp && vp.source !== "history") {
    const p50 = Math.max(reserve, Math.round(vp.median));
    return { p10: Math.min(p50, Math.max(reserve, Math.round(vp.low))), p50, p90: Math.min(RECORD_HAMMER_LAKH, Math.max(p50, Math.round(vp.high))), basis: vp.source };
  }
  if (sim) return { ...sim, basis: "simulation" };
  return { p10: reserve, p50: reserve, p90: reserve * 2, basis: "reserve" };
}

type NexusPlayer = {
  id: number; reserve: number; overseas: boolean; sold: number; price: { p10: number | null; p50: number | null; p90: number | null } | null;
  basis?: Market["basis"]; upsideLakh?: number; priceRaw?: { p90: number | null } | null;
  buyers: { team: string; share: number }[]; bidders: number; war: number; order?: { earlyPrice: number | null; latePrice: number | null }; orderSensitivity: number | null;
};
let cache: { fp: string; mtime: number; checked: number; version: string; players: Map<number, NexusPlayer>; out: Map<number, Market> } | null = null;
function load() {
  const fp = path.join(path.dirname(registryPath()), "nexus.json");
  if (cache && cache.fp === fp && Date.now() - cache.checked < 5000) return cache; // re-stat at most every 5 s
  const mtime = fs.statSync(fp).mtimeMs;
  if (!cache || cache.fp !== fp || cache.mtime !== mtime) {
    const raw = JSON.parse(fs.readFileSync(fp, "utf8")) as { version: string; players: NexusPlayer[] };
    cache = { fp, mtime, checked: Date.now(), version: raw.version, players: new Map(raw.players.map((p) => [p.id, p])), out: new Map() };
  }
  cache.checked = Date.now();
  return cache;
}
export const marketVersion = () => load().version;

type EditorialFile = { source: { label: string; researchDate: string }; players: [string, string, number, number?, number?][] };
let editorialCache: { fp: string; byName: Map<string, Editorial> } | null = null;
/** The editorial layer (external/market-buzz-2026-12-09), keyed by official list name. Unlisted names get nothing. */
export function editorialFor(name: string): Editorial | null {
  const fp = path.join(path.dirname(registryPath()), "external", "market-buzz-2026-12-09", "estimates.json");
  if (!editorialCache || editorialCache.fp !== fp) {
    const byName = new Map<string, Editorial>();
    if (fs.existsSync(fp)) {
      const e = JSON.parse(fs.readFileSync(fp, "utf8")) as EditorialFile;
      for (const [n, , upper, lo, hi] of e.players) byName.set(n, { label: e.source.label, researchDate: e.source.researchDate, upperLakh: Math.round(upper * 100), expectedLowLakh: lo == null ? null : Math.round(lo * 100), expectedHighLakh: hi == null ? null : Math.round(hi * 100) });
    }
    editorialCache = { fp, byName };
  }
  return editorialCache.byName.get(name) ?? null;
}

/** The canonical market estimate for one official-list player. */
export function marketFor(p: { listSrNo: number; displayName: string; reservePriceLakh: number; overseas: boolean }): Market {
  const c = load();
  const hit = c.out.get(p.listSrNo);
  if (hit) return hit;
  const n = c.players.get(p.listSrNo), pr = n?.price;
  const base = { sold: n?.sold ?? null, bidders: n?.bidders ?? null, war: n?.war ?? null, buyers: n?.buyers ?? [], sensitivity: n?.orderSensitivity ?? null, salaryCapLakh: p.overseas ? OVERSEAS_SALARY_CAP_LAKH : null, editorial: editorialFor(p.displayName) };
  const basis = n?.basis ?? (pr?.p50 != null ? "simulation" : "reserve");
  const m: Market = !pr || pr.p50 == null || basis === "reserve"
    // No value prior and never or almost never sold in the simulation: the reserve, labelled as such, not a forecast.
    ? { ...base, p10: p.reservePriceLakh, p50: p.reservePriceLakh, p90: p.reservePriceLakh * 2, early: null, late: null, source: "reserve", basis: "reserve", upsideLakh: n?.upsideLakh ?? p.reservePriceLakh * 2 }
    : { ...base, p10: pr.p10 ?? p.reservePriceLakh, p50: pr.p50, p90: pr.p90 ?? pr.p50 * 2, early: n?.order?.earlyPrice ?? null, late: n?.order?.latePrice ?? null, source: "forecast", basis, upsideLakh: n?.upsideLakh ?? pr.p90 ?? pr.p50 * 2 };
  const handoff = handoffForecast(p);
  // The archived normal band is from another checkpoint. Keep the model bounds unless they exclude the researched center.
  const p50 = handoff?.centralIfSoldLakh ?? m.p50;
  const forecast: Market = handoff ? { ...m, handoff, p50, p10: Math.min(m.p10, p50),
    p90: Math.max(m.p90, p50), source: "forecast", basis: "editorial", upsideLakh: Math.max(m.upsideLakh, p50) } : m;
  c.out.set(p.listSrNo, forecast);
  return forecast;
}
