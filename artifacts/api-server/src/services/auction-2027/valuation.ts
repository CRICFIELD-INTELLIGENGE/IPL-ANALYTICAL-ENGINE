// One valuation record per official-list player, kept in separate fields so no page mixes them:
// reserve, cricketing value (an index, never rupees), price if sold (market.ts, the canonical price), sold
// probability, aggressive upside, profile, availability and evidence reliability. Franchise acquisition value and
// recommended max bid are per team and live in auction-plan/plan.ts. Every explanation line is built from these
// outputs; nothing here computes a second price.
import fs from "node:fs";
import path from "node:path";
import { formOf, getRegistry, modelValuation, registryPath, type RegistryPlayer } from "./registry";
import { marketFor, type Market } from "../auction-nexus/market";
import { functionalRole } from "../auction-plan/requirement";
import { getSnapshot, getSnapshotPlayer } from "../intelligence/service";
import { normName } from "../intelligence/identity";

export type Profile = "comeback" | "international star" | "IPL-established" | "emerging prospect" | "domestic veteran";
export interface PlayerValuation {
  srNo: number; reserveLakh: number;
  cricketingValue: { index: number | null; basis: string };
  form: { index: number | null; basis: string };
  priceIfSold: Pick<Market, "p10" | "p50" | "p90" | "basis" | "source">;
  soldProbability: { value: number | null; validated: false; note: string };
  upsideLakh: number;
  profile: Profile;
  availability: { status: "active" | "inactive" | "no record"; lastT20: string | null; daysSince: number | null };
  evidence: { reliability: "high" | "medium" | "low"; coverage: string; identity: string };
  explanation: string[];
}

const cr = (l: number) => `₹${(l / 100).toFixed(2)} Cr`;
const MIN_INNINGS = 8, MIN_BALLS = 120;

/** Percentile (0–100) of a value within the pool; higher = better after `dir`. */
function ranks(vals: (number | null)[], dir: "higher" | "lower") {
  const xs = vals.filter((v): v is number => v != null).sort((a, b) => a - b);
  return vals.map((v) => v == null ? null : Math.round(100 * (dir === "higher" ? xs.filter((x) => x < v).length + 0.5 * xs.filter((x) => x === v).length : xs.filter((x) => x > v).length + 0.5 * xs.filter((x) => x === v).length) / xs.length));
}
/** Pool percentile of runs per innings, strike rate, economy and wickets per 24 balls in one window; role-aware. */
function windowIndex(players: RegistryPlayer[], key: "season1" | "season3") {
  const w = (p: RegistryPlayer) => formOf(p)?.windows?.[key] ?? null;
  const bats = (p: RegistryPlayer) => p.specialism !== "BOWLER", bowls = (p: RegistryPlayer) => p.specialism === "BOWLER" || p.specialism === "ALL-ROUNDER";
  const batOk = (p: RegistryPlayer) => bats(p) && (w(p)?.batting.innings ?? 0) >= MIN_INNINGS;
  const bowlOk = (p: RegistryPlayer) => bowls(p) && (w(p)?.bowling.balls ?? 0) >= MIN_BALLS;
  const rpi = ranks(players.map((p) => (batOk(p) ? w(p)!.batting.runs / w(p)!.batting.innings : null)), "higher");
  const sr = ranks(players.map((p) => (batOk(p) ? w(p)!.batting.strikeRate : null)), "higher");
  const eco = ranks(players.map((p) => (bowlOk(p) ? w(p)!.bowling.economy : null)), "lower");
  const wk = ranks(players.map((p) => (bowlOk(p) ? (24 * w(p)!.bowling.wickets) / w(p)!.bowling.balls : null)), "higher");
  return new Map(players.map((p, i) => {
    const parts = [rpi[i], sr[i], eco[i], wk[i]].filter((x): x is number => x != null);
    const label = key === "season1" ? "last 12 months" : "last 36 months";
    return [p.listSrNo, parts.length ? { index: Math.round(parts.reduce((a, b) => a + b, 0) / parts.length), basis: `Pool percentile over the ${label}: ${[rpi[i] != null ? `runs/inns P${rpi[i]}, SR P${sr[i]}` : null, eco[i] != null ? `economy P${eco[i]}, wkts/24 balls P${wk[i]}` : null].filter(Boolean).join("; ")}` }
      : { index: null, basis: `Too little T20 cricket in the ${label} to rank (${MIN_INNINGS} innings or ${MIN_BALLS} balls)` }] as const;
  }));
}

let cache: { version: string; ability: ReturnType<typeof windowIndex>; form: ReturnType<typeof windowIndex>; dupNames: Set<string> } | null = null;
function ctx() {
  const reg = getRegistry()!;
  if (cache?.version === reg.version) return cache;
  const counts = new Map<string, number>();
  for (const s of getSnapshot()?.players ?? []) counts.set(normName(s.name), (counts.get(normName(s.name)) ?? 0) + 1);
  return (cache = { version: reg.version, ability: windowIndex(reg.players, "season3"), form: windowIndex(reg.players, "season1"), dupNames: new Set([...counts].filter(([, n]) => n > 1).map(([k]) => k)) });
}

let replayCache: { mtime: number; auc: number | null } | null = null;
function replaySaleAuc() {
  const fp = path.join(path.dirname(registryPath()), "backtest-2026.json");
  const mtime = fs.existsSync(fp) ? fs.statSync(fp).mtimeMs : 0;
  if (!replayCache || replayCache.mtime !== mtime) replayCache = { mtime, auc: mtime ? (JSON.parse(fs.readFileSync(fp, "utf8")) as { sale: { auc: number } }).sale.auc : null };
  return replayCache.auc;
}

export function profileOf(p: RegistryPlayer): Profile {
  const f = formOf(p);
  if ((f?.totalMatches ?? 0) >= 50 && (p.coverage.daysSinceLastMatch ?? 0) > 365) return "comeback";
  if ((p.overseas && ((p.t20Caps ?? 0) >= 20 || (p.testCaps ?? 0) >= 20)) || (!p.overseas && (p.t20Caps ?? 0) >= 10)) return "international star";
  if ((p.iplCaps ?? 0) >= 30) return "IPL-established";
  if ((p.age ?? 99) <= 23) return "emerging prospect";
  return "domestic veteran";
}

export function valuationFor(p: RegistryPlayer): PlayerValuation {
  const c = ctx(), m = marketFor(p), mv = modelValuation(p);
  const ability = c.ability.get(p.listSrNo)!, form = c.form.get(p.listSrNo)!;
  const days = p.coverage.daysSinceLastMatch, last = formOf(p)?.lastMatch?.date ?? null;
  const availability = { status: (!formOf(p) ? "no record" : days != null && days > 365 ? "inactive" : "active") as PlayerValuation["availability"]["status"], lastT20: last, daysSince: days };
  const s1 = formOf(p)?.windows?.season1?.matches ?? 0;
  const reliability: PlayerValuation["evidence"]["reliability"] = p.identity.status !== "matched" ? "low" : p.coverage.status === "current" && s1 >= 10 ? "high" : s1 >= 5 ? "medium" : "low";
  const auc = replaySaleAuc();
  const out: string[] = [];
  // 1. Price if sold, from the basis it actually rests on.
  if (m.basis === "model" && mv) {
    const sp = p.identity.canonicalId ? getSnapshotPlayer(p.identity.canonicalId) : null;
    const lastSale = sp?.history?.length ? sp.history[sp.history.length - 1] : null;
    out.push(`Price if sold ${cr(m.p50)} (80% band ${cr(m.p10)}–${cr(m.p90)}), from the CricField price model. Largest factors: ${mv.factors.map((f) => `${f.label.toLowerCase()} ${f.percent > 0 ? "+" : ""}${f.percent}%`).join(", ")}.`);
    if (lastSale) out.push(`His last auction price on record is ${cr(lastSale.paidLakh)} (${lastSale.team}, ${lastSale.season}); the model weighs it with his record, not as a floor.`);
    if (c.dupNames.has(normName(p.displayName))) out.push("Part of his IPL sale history is filed under a second identity in the intelligence snapshot, so the previous-price factor may rest on an older sale. A repair was tested and did not improve the backtest, so it is not applied.");
  } else if (m.basis === "editorial" && m.editorial) {
    out.push(`Price if sold ${cr(m.p50)} (band ${cr(m.p10)}–${cr(m.p90)}), from editorial market research (${m.editorial.label}, ${m.editorial.researchDate}; unverified). The performance model has no value for him (no IPL record in its window).`);
  } else if (m.basis === "simulation") {
    out.push(`Price if sold ${cr(m.p50)} (80% range ${cr(m.p10)}–${cr(m.p90)}), from 10,000 simulated auctions. His value prior is only the reserve-band history, which does not beat the reserve price as a guess.`);
  } else {
    out.push(`No price forecast: he has no model or research value and rarely or never sells in the simulation, so only his reserve (${cr(p.reservePriceLakh)}) is shown. That is the list price, not a prediction.`);
  }
  // 2. Sale chance, apart from the price.
  out.push(m.sold == null ? "No simulated sale chance." : `Sold in ${Math.round(m.sold * 100)}% of simulated auctions${m.buyers.length && m.sold > 0 ? `; most often to ${m.buyers.slice(0, 3).filter((b) => b.share > 0).map((b) => `${b.team} ${Math.round(b.share * 100)}%`).join(", ")}` : ""}. Sale chances are not validated${auc != null ? ` (2026 replay AUC ${auc})` : ""}.`);
  if (m.upsideLakh > m.p90) out.push(`Bidding-war upside ${cr(m.upsideLakh)}: what a contested sale could reach, not a forecast.`);
  // 3. Cricket, then evidence, availability and role — reported, never priced as a penalty.
  out.push(`Cricketing value index ${ability.index ?? "n/a"} and recent form ${form.index ?? "n/a"} (pool percentiles; ${form.index == null ? form.basis.toLowerCase() : "last 12 months"}).`);
  if (availability.status === "inactive") out.push(`No T20 since ${last} (${days} days before the cutoff): availability is a question for buyers, shown apart from his price and not used to cut it.`);
  if (p.specialism === "ALL-ROUNDER") { const fr = functionalRole(p); if (!fr || !/all-rounder/i.test(fr.type)) out.push(`Listed all-rounder, but ${fr ? `plays as a ${fr.type.toLowerCase()} on his last ${fr.matches} T20s` : "too few logged T20s to confirm both skills"}.`); }
  if (reliability === "low") out.push(`Evidence reliability low (${p.identity.status === "matched" ? `${p.coverage.status}, ${s1} T20s in 12 months` : `identity ${p.identity.status}`}).`);
  return {
    srNo: p.listSrNo, reserveLakh: p.reservePriceLakh, cricketingValue: ability, form,
    priceIfSold: { p10: m.p10, p50: m.p50, p90: m.p90, basis: m.basis, source: m.source },
    soldProbability: { value: m.sold, validated: false, note: `Simulation share; the 2026 replay did not validate sale chances${auc != null ? ` (AUC ${auc})` : ""}.` },
    upsideLakh: m.upsideLakh, profile: profileOf(p), availability,
    evidence: { reliability, coverage: p.coverage.status, identity: p.identity.status }, explanation: out,
  };
}
