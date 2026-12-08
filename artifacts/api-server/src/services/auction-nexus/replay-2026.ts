// Replay of the IPL 2026 auction with the Nexus agents, using only what was known before it.
// Priors are trained on auctions up to 2025; purses and slots are the published pre-auction figures.
// Scores the simulation against what actually happened, next to simple baselines, and sets publish gates.
import fs from "node:fs";
import path from "node:path";
import { registryPath } from "../auction-2027/registry";
import { cellLogs, fitCells, history, q } from "./build";
import { DEFAULT_CONFIG, TEAMS, type Lot, type TeamCode, type TeamStart } from "./engine";
import { simulate } from "./build";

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

export function replay2026(runs = 2000, seed = 2026) {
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
    return {
      id: i + 1, name: r.player, set: `${r.capped ? "" : "U"}${kind}`, setNo: (r.capped ? 0 : 5) + SEQ.indexOf(kind) + 1, overseas, reserve: r.baseLakh, groups,
      prior: { median: Math.round(r.baseLakh * Math.exp(q(logs, 0.5))), sigma: Math.max(0.3, (q(logs, 0.9) - q(logs, 0.1)) / 2.56) }, fit: {},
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
  const sale = { players: actual.length, actualSold: actual.filter((a) => a.sold).length, expectedSold: Math.round(ps.reduce((a, b) => a + b, 0)), auc: +(conc / pairs).toFixed(3), brier: +brier((i) => ps[i]).toFixed(3), baselineBrier: +brier(() => meanP).toFixed(3) };
  // Price: sold players only, simulated median vs the reserve as a guess.
  const priced = actual.map((a, i) => ({ a, p: pred[i].price, reserve: rows[i].baseLakh })).filter((x) => x.a.sold && x.a.price != null && x.p);
  const price = {
    players: priced.length,
    maeLakh: Math.round(priced.reduce((s, x) => s + Math.abs(x.p!.p50 - x.a.price!), 0) / priced.length),
    reserveMaeLakh: Math.round(priced.reduce((s, x) => s + Math.abs(x.reserve - x.a.price!), 0) / priced.length),
    coverage80: +(priced.filter((x) => x.a.price! >= x.p!.p10 && x.a.price! <= x.p!.p90).length / priced.length).toFixed(2),
  };
  // Range widening: smallest log-scale stretch of the simulated 10–90 range that would have held 80% of 2026 prices.
  // Fit on 2026 alone and applied to 2027, so it is a calibration, not an out-of-sample result.
  const covered = (k: number) => priced.filter((x) => { const m = x.p!.p50; return x.a.price! >= m * (x.p!.p10 / m) ** k && x.a.price! <= m * (x.p!.p90 / m) ** k; }).length / priced.length;
  let widen = 1; while (covered(widen) < 0.8 && widen < 3) widen = +(widen + 0.05).toFixed(2);
  const range = { widen, coverageBefore: price.coverage80, coverageAfter: +covered(widen).toFixed(2) };
  // Buyer: most likely buyer vs always naming the team with the most open slots.
  const bought = actual.map((a, i) => ({ a, top: pred[i].buyers[0]?.team })).filter((x) => x.a.sold && x.a.team);
  const mostSlots = [...start.teams].sort((x, y) => y.slots - x.slots)[0].team;
  const buyer = { players: bought.length, topBuyerHit: +(bought.filter((x) => x.top === x.a.team).length / bought.length).toFixed(3), baselineHit: +(bought.filter((x) => x.a.team === mostSlots).length / bought.length).toFixed(3) };
  // Team spend: simulated median vs the actual total.
  const spentActual = Object.fromEntries(TEAMS.map((t) => [t, rows.filter((r) => r.team && TEAM[r.team] === t).reduce((s, r) => s + (r.soldLakh ?? 0), 0)]));
  const spend = TEAMS.map((t) => ({ team: t, actualLakh: spentActual[t], p10: sim.teams[t].spend.p10, p50: sim.teams[t].spend.p50, p90: sim.teams[t].spend.p90 }));
  const spendCover = spend.filter((s) => s.actualLakh >= s.p10 && s.actualLakh <= s.p90).length;

  const gates = {
    saleChance: sale.auc >= 0.6 && sale.brier < sale.baselineBrier,
    pricePoint: price.maeLakh < price.reserveMaeLakh,
    priceRange: range.coverageAfter >= 0.8 && widen < 3, // published only after widening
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
    sale, price, range, buyer, spend: { teams: spend, within80: spendCover }, gates,
  };
}

export function writeReplay(out = replay2026()) {
  fs.writeFileSync(path.join(dataDir(), "backtest-2026.json"), JSON.stringify(out, null, 1));
  return out;
}
