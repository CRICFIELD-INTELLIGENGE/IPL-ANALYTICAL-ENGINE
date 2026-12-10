// Replay of the IPL 2026 auction with the Nexus agents, using only what was known before it.
// Priors are trained on auctions up to 2025; purses and slots are the published pre-auction figures.
// Scores the simulation against what actually happened, next to simple baselines, and sets publish gates.
import fs from "node:fs";
import path from "node:path";
import { registryPath } from "../auction-2027/registry";
import { cellLogs, fitCells, history, q } from "./build";
import { DEFAULT_CONFIG, TEAMS, type Lot, type TeamCode, type TeamStart } from "./engine";
import { simulate } from "./build";
import { CHEAP_BELOW_LAKH } from "./market";

const TEAM: Record<string, TeamCode> = {
  "Chennai Super Kings": "CSK", "Delhi Capitals": "DC", "Gujarat Titans": "GT", "Kolkata Knight Riders": "KKR", "Lucknow Super Giants": "LSG",
  "Mumbai Indians": "MI", "Punjab Kings": "PBKS", "Royal Challengers Bengaluru": "RCB", "Rajasthan Royals": "RR", "Sunrisers Hyderabad": "SRH",
};
const SPIN = /spin|orthodox|unorthodox|chinaman|leg|off/i;
type LotRow = { lot: number | null; player: string; country: string | null; role: string | null; set: string | null; capped: boolean; baseLakh: number; status: "sold" | "unsold"; team: string | null; soldLakh: number | null };

const dataDir = () => path.dirname(registryPath());
const readJson = <T,>(fp: string): T => JSON.parse(fs.readFileSync(fp, "utf8"));

/** Role group from whatever the sources give: 2026 player list role, lot role, or the set code. */
function roleOf(r: LotRow, listRole: Map<string, string>): "batter" | "wicketkeeper" | "all-rounder" | "bowler" | null {
  const raw = (listRole.get(r.player) ?? r.role ?? r.set?.match(/\((U?)(BA|AL|WK|FA|SP)\d\)/)?.[2] ?? "").toLowerCase();
  if (/bat|^ba$/.test(raw)) return "batter";
  if (/wicket|^wk$/.test(raw)) return "wicketkeeper";
  if (/all|^al$/.test(raw)) return "all-rounder";
  if (/bowl|^fa$|^sp$/.test(raw)) return "bowler";
  return null;
}

/**
 * Value priors as the 2027 build makes them: the published price model where the player has an IPL identity, else the
 * reserve-band history. The model file (scripts/intelligence/valuation-backtest.py) was trained on sales up to 2025
 * and scored on the whole 2026 pool, sold and unsold, so having a model prior says nothing about the outcome.
 */
function modelPriors(): Map<string, { median: number; sigma: number }> {
  const fp = path.join(dataDir(), "replay-2026-model-priors.json");
  return fs.existsSync(fp) ? new Map(Object.entries(readJson<{ players: Record<string, { median: number; sigma: number }> }>(fp).players)) : new Map();
}

export function replay2026(runs = 2000, seed = 2026, opts: { priors?: "model" | "history" } = {}) {
  const useModel = (opts.priors ?? "model") === "model";
  const model = useModel ? modelPriors() : new Map<string, { median: number; sigma: number }>();
  const base = path.join(dataDir(), "..", "..", "..", "ipl-analytics", "src", "data");
  const lotsFile = readJson<{ lots: LotRow[] }>(path.join(base, "auction-2026-lots.json"));
  const start = readJson<{ source: string; teams: { team: TeamCode; purseLakh: number; slots: number; overseasSlots: number }[] }>(path.join(dataDir(), "backtest-2026-start.json"));
  const listRole = new Map(readJson<{ name: string; role: string }[]>(path.join(dataDir(), "..", "players.json")).map((p) => [p.name, p.role]));
  const bio = new Map<string, string>();
  for (const b of Object.values(readJson<Record<string, { playerName: string; fullName?: string; bowlStyle?: string | null }>>(path.join(dataDir(), "..", "player-bio.json")))) {
    if (b.bowlStyle) { bio.set(b.playerName, b.bowlStyle); if (b.fullName) bio.set(b.fullName, b.bowlStyle); }
  }
  // No leakage: the price prior only sees auctions before 2026.
  const cells = fitCells(history().filter((r) => r.season < 2026));
  const rows = lotsFile.lots;
  // Order: official 2026 sequence of set types; the real within-set and accelerated order is not in our sources, so it is shuffled.
  const SEQ = ["BA", "AL", "WK", "FA", "SP"];
  const lots: Lot[] = rows.map((r, i) => {
    const overseas = !!r.country && r.country !== "India";
    const role = roleOf(r, listRole);
    const style = bio.get(r.player);
    const groups = role === "batter" ? ["batter"] : role === "wicketkeeper" ? ["wicketkeeper", "batter"]
      : role === "all-rounder" ? ["all-rounder", ...(style ? [SPIN.test(style) ? "spin" : "pace"] : []), "bowler"]
      : role === "bowler" ? [...(style ? [SPIN.test(style) ? "spin" : "pace"] : []), "bowler"] : [];
    const kind = role === "batter" ? "BA" : role === "wicketkeeper" ? "WK" : role === "all-rounder" ? "AL" : style && SPIN.test(style) ? "SP" : "FA";
    const logs = cellLogs(cells, r.baseLakh, r.capped, overseas);
    const m = model.get(r.player);
    return {
      id: i + 1, name: r.player, set: `${r.capped ? "" : "U"}${kind}`, setNo: (r.capped ? 0 : 5) + SEQ.indexOf(kind) + 1, overseas, reserve: r.baseLakh, groups,
      prior: m ? { median: Math.round(Math.max(r.baseLakh, m.median)), sigma: m.sigma } : { median: Math.round(r.baseLakh * Math.exp(q(logs, 0.5))), sigma: Math.max(0.3, (q(logs, 0.9) - q(logs, 0.1)) / 2.56) }, fit: {},
    };
  });
  // shortcut: no 2026 role mandates exist in our data, so agents buy on need-free depth (any open slot); add mandates if they are ever sourced.
  const teams: TeamStart[] = start.teams.map((t) => ({ team: t.team, purse: t.purseLakh, squad: 25 - t.slots, overseas: 8 - t.overseasSlots, need: {} }));
  const sim = simulate(lots, teams, { ...DEFAULT_CONFIG, runs, seed }, []);

  // ---- scoring -----------------------------------------------------------------------------------
  const pred = sim.players;
  const actual = rows.map((r) => ({ sold: r.status === "sold", team: r.team ? TEAM[r.team] ?? null : null, price: r.soldLakh }));
  // Sale: discrimination (AUC) and Brier against a constant equal to the simulation's own average sale rate.
  const ps = pred.map((p) => p.sold), meanP = ps.reduce((a, b) => a + b, 0) / ps.length;
  const brier = (f: (i: number) => number) => actual.reduce((a, x, i) => a + (f(i) - (x.sold ? 1 : 0)) ** 2, 0) / actual.length;
  let conc = 0, pairs = 0;
  actual.forEach((a, i) => { if (!a.sold) return; actual.forEach((b, j) => { if (b.sold) return; pairs++; conc += ps[i] > ps[j] ? 1 : ps[i] === ps[j] ? 0.5 : 0; }); });
  const ratio = lots.map((l) => l.prior.median / l.reserve);
  let conc2 = 0;
  actual.forEach((a, i) => { if (!a.sold) return; actual.forEach((b, j) => { if (b.sold) return; conc2 += ratio[i] > ratio[j] ? 1 : ratio[i] === ratio[j] ? 0.5 : 0; }); });
  const sale = { priorRatioAuc: 0, players: actual.length, actualSold: actual.filter((a) => a.sold).length, expectedSold: Math.round(ps.reduce((a, b) => a + b, 0)), auc: +(conc / pairs).toFixed(3), brier: +brier((i) => ps[i]).toFixed(3), baselineBrier: +brier(() => meanP).toFixed(3) };
  sale.priorRatioAuc = +(conc2 / pairs).toFixed(3); // value prior ÷ reserve as a ranking score: no fitting, so no 2026 leakage
  // Price: sold players only, simulated median vs the reserve as a guess.
  const priced = actual.map((a, i) => ({ a, p: pred[i].price, reserve: rows[i].baseLakh })).filter((x) => x.a.sold && x.a.price != null && x.p);
  const price = {
    players: priced.length,
    maeLakh: Math.round(priced.reduce((s, x) => s + Math.abs(x.p!.p50 - x.a.price!), 0) / priced.length),
    reserveMaeLakh: Math.round(priced.reduce((s, x) => s + Math.abs(x.reserve - x.a.price!), 0) / priced.length),
    coverage80: +(priced.filter((x) => x.a.price! >= x.p!.p10 && x.a.price! <= x.p!.p90).length / priced.length).toFixed(2),
  };
  // Range widening, one multiplier per tail: the smallest factor that moves each end of the simulated 10–90 range far
  // enough out to leave at most 10% of 2026 prices beyond it (p10 ÷ low, p90 × high). The top end is fitted separately
  // for players the simulation prices under ₹2 Cr: in 2026 nearly all misses were cheap lots that went big (two at
  // ₹14.2 Cr from a ₹1 Cr top end), and one shared factor stretched the stars' ranges to the record. Fit on 2026 alone
  // and applied to 2027: a calibration, not an out-of-sample result.
  const cheap = (x: (typeof priced)[number]) => x.p!.p50 < CHEAP_BELOW_LAKH;
  const share = (xs: typeof priced, f: (x: (typeof priced)[number]) => boolean) => (xs.length ? xs.filter(f).length / xs.length : 0);
  const fit = (miss: (k: number) => number) => { let k = 1; while (miss(k) > 0.1 && k < 5) k = +(k + 0.05).toFixed(2); return k; };
  const cheapLots = priced.filter(cheap), dearLots = priced.filter((x) => !cheap(x));
  const widenLow = fit((k) => share(priced, (x) => x.a.price! < x.p!.p10 / k));
  const widenHighCheap = fit((k) => share(cheapLots, (x) => x.a.price! > x.p!.p90 * k));
  const widenHigh = fit((k) => share(dearLots, (x) => x.a.price! > x.p!.p90 * k));
  const missBelow = share(priced, (x) => x.a.price! < x.p!.p10 / widenLow);
  const missAbove = share(priced, (x) => x.a.price! > x.p!.p90 * (cheap(x) ? widenHighCheap : widenHigh));
  const range = { widenLow, widenHigh, widenHighCheap, cheapBelowLakh: CHEAP_BELOW_LAKH, cheapLots: cheapLots.length, dearLots: dearLots.length,
    coverageBefore: price.coverage80, coverageAfter: +(1 - missBelow - missAbove).toFixed(2), missBelow: +missBelow.toFixed(2), missAbove: +missAbove.toFixed(2) };
  // Buyer: most likely buyer vs always naming the team with the most open slots.
  const bought = actual.map((a, i) => ({ a, top: pred[i].buyers[0]?.team })).filter((x) => x.a.sold && x.a.team);
  const mostSlots = [...start.teams].sort((x, y) => y.slots - x.slots)[0].team;
  const buyer = { players: bought.length, topBuyerHit: +(bought.filter((x) => x.top === x.a.team).length / bought.length).toFixed(3), baselineHit: +(bought.filter((x) => x.a.team === mostSlots).length / bought.length).toFixed(3) };
  // Team spend: simulated median vs the actual total.
  const spentActual = Object.fromEntries(TEAMS.map((t) => [t, rows.filter((r) => r.team && TEAM[r.team] === t).reduce((s, r) => s + (r.soldLakh ?? 0), 0)]));
  const spend = TEAMS.map((t) => ({ team: t, actualLakh: spentActual[t], p10: sim.teams[t].spend.p10, p50: sim.teams[t].spend.p50, p90: sim.teams[t].spend.p90 }));
  const spendCover = spend.filter((s) => s.actualLakh >= s.p10 && s.actualLakh <= s.p90).length;

  // Point price, three ways, on the same sold players: the simulated median (what the site publishes), the value
  // prior with no simulation, and the reserve. Ranges: the raw simulated 10–90 band vs the prior's own 80% band.
  const band = (l: number) => (l < 100 ? "under ₹1 Cr" : l < 500 ? "₹1–5 Cr" : "over ₹5 Cr");
  const score = (f: (x: (typeof priced)[number], i: number) => number, xs = priced) => {
    const e = xs.map((x, i) => Math.abs(f(x, i) - x.a.price!)).sort((a, b) => a - b);
    return { n: e.length, maeLakh: e.length ? Math.round(e.reduce((a, b) => a + b, 0) / e.length) : null, medianAeLakh: e.length ? Math.round(q(e, 0.5)) : null };
  };
  const pricedAll = actual.map((a, i) => ({ a, p: pred[i].price, reserve: rows[i].baseLakh, prior: lots[i].prior, hasModel: model.has(rows[i].player), sim: pred[i] })).filter((x) => x.a.sold && x.a.price != null);
  const z = 1.2816;
  const method = (xs: typeof pricedAll) => ({
    simMedian: score((x) => x.p?.p50 ?? x.reserve, xs as never),
    // The revised rule market.ts publishes: model-backed players get their value prior, everyone else keeps the simulation.
    revised: score((x) => { const y = x as never as (typeof pricedAll)[number]; return y.hasModel ? y.prior.median : y.p?.p50 ?? y.reserve; }, xs as never),
    priorMedian: score((x) => (x as never as (typeof pricedAll)[number]).prior.median, xs as never), reserve: score((x) => x.reserve, xs as never),
    coverage80: {
      sim: +(xs.filter((x) => x.p && x.a.price! >= x.p.p10 && x.a.price! <= x.p.p90).length / Math.max(1, xs.length)).toFixed(2),
      revised: +(xs.filter((x) => x.hasModel ? x.a.price! >= Math.max(x.reserve, x.prior.median * Math.exp(-z * x.prior.sigma)) && x.a.price! <= x.prior.median * Math.exp(z * x.prior.sigma) : !!x.p && x.a.price! >= x.p.p10 && x.a.price! <= x.p.p90).length / Math.max(1, xs.length)).toFixed(2),
      prior: +(xs.filter((x) => x.a.price! >= Math.max(x.reserve, x.prior.median * Math.exp(-z * x.prior.sigma)) && x.a.price! <= x.prior.median * Math.exp(z * x.prior.sigma)).length / Math.max(1, xs.length)).toFixed(2),
    },
  });
  const methods = {
    note: "Sold players only. simMedian = the Nexus simulated median (unsold-in-simulation players fall back to reserve, as the site does); priorMedian = the value prior the agents start from; reserve = the list price.",
    priors: useModel ? "model where available, else reserve-band history" : "reserve-band history",
    all: method(pricedAll),
    byBand: Object.fromEntries(["under ₹1 Cr", "₹1–5 Cr", "over ₹5 Cr"].map((b) => [b, method(pricedAll.filter((x) => band(x.a.price!) === b))])),
    withModelPrior: method(pricedAll.filter((x) => x.hasModel)), historyPriorOnly: method(pricedAll.filter((x) => !x.hasModel)),
    simOverPrior: +q(pricedAll.filter((x) => x.p).map((x) => x.p!.p50 / x.prior.median), 0.5).toFixed(2),
  };

  const gates = {
    saleChance: sale.auc >= 0.6 && sale.brier < sale.baselineBrier,
    pricePoint: price.maeLakh < price.reserveMaeLakh,
    priceRange: range.coverageAfter >= 0.8 && widenLow < 3 && widenHigh < 3, // published only after widening
    likelyBuyer: buyer.topBuyerHit > buyer.baselineHit,
    teamSpendRange: spendCover >= 7,
  };
  return {
    season: 2026, runs: sim.runs.valid, seed, startSource: start.source,
    limits: [
      "Only the 156 players actually presented are replayed; who got presented in the accelerated rounds is itself a demand signal.",
      "The real order inside each set is not in our sources, so it is shuffled.",
      "No 2026 role mandates: agents fill open slots without role targets.",
    ],
    sale, price, range, buyer, spend: { teams: spend, within80: spendCover }, methods, gates,
  };
}

export function writeReplay(out = replay2026()) {
  fs.writeFileSync(path.join(dataDir(), "backtest-2026.json"), JSON.stringify(out, null, 1));
  return out;
}
