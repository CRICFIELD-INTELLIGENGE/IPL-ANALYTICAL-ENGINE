import { BRIEFING_WITHDRAWN_LOTS } from "../auction-plan/baseline";
// Auction Nexus — builds agent inputs from the official 2027 state, backtests the price prior,
// runs the Monte Carlo and aggregates it into one versioned snapshot (data/auction-2027/nexus.json).
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { formOf, getRegistry, needGroups, modelValuation, registryPath, type RegistryPlayer } from "../auction-2027/registry";
import { officialRoom } from "../retention/official";
import intelJson from "../../../data/retention/franchise-intelligence-2027.json";
import { functionalRole, parseMandate, suitability, PRIO_W, type Mandate, nexusGroup } from "../auction-plan/requirement";
import { DEFAULT_CONFIG, TEAMS, rng, runOnce, type Config, type Lot, type Observed, type RunResult, type TeamCode, type TeamStart } from "./engine";
import { calibrate, canonicalPrice, editorialFor, purseCap, RECORD_HAMMER_LAKH, type ValuePrior, type Widen } from "./market";
import { recommendPolicy, type PolicyResult } from "../auction-plan/policy";

const MEGA = new Set([2014, 2018, 2022, 2025]);
const TEAM_ALIASES: Record<string, TeamCode> = {
  "Chennai Super Kings": "CSK", "Delhi Capitals": "DC", "Delhi Daredevils": "DC", "Gujarat Titans": "GT", "Kolkata Knight Riders": "KKR",
  "Lucknow Super Giants": "LSG", "Mumbai Indians": "MI", "Punjab Kings": "PBKS", "Kings XI Punjab": "PBKS",
  "Royal Challengers Bangalore": "RCB", "Royal Challengers Bengaluru": "RCB", "Rajasthan Royals": "RR", "Sunrisers Hyderabad": "SRH",
};
export type Sold = { season: number; player: string; team: TeamCode | null; country: string | null; capped: boolean; base: number; sold: number };

function dataDir() { return path.dirname(registryPath()); }
export function history(): Sold[] {
  const fp = path.join(dataDir(), "..", "player-auctions.json");
  const rows = JSON.parse(fs.readFileSync(fp, "utf8")) as { season: number; player: string; teamCanonical: string; country: string | null; category: string | null; soldLakh: number | null; baseLakh: number | null }[];
  return rows.filter((r) => r.soldLakh && r.baseLakh).map((r) => ({ season: r.season, player: r.player, team: TEAM_ALIASES[r.teamCanonical] ?? null, country: r.country, capped: r.category === "Capped", base: r.baseLakh!, sold: r.soldLakh! }));
}

// ---- Price prior: sold price / reserve, by reserve band, capped status and nationality -------------
const band = (b: number) => (b <= 30 ? "30" : b < 100 ? "40-75" : b < 200 ? "100-150" : "200");
const cellKey = (b: number, capped: boolean, overseas: boolean) => `${band(b)}|${capped ? "C" : "U"}|${overseas ? "O" : "I"}`;
export const q = (a: number[], p: number) => { if (!a.length) return NaN; const s = [...a].sort((x, y) => x - y); const i = (s.length - 1) * p; const lo = Math.floor(i); return s[lo] + (s[Math.ceil(i)] - s[lo]) * (i - lo); };
type Cells = Map<string, number[]>;
export function fitCells(rows: Sold[]): Cells {
  const m: Cells = new Map();
  for (const r of rows) { const k = cellKey(r.base, r.capped, !!r.country && r.country !== "India"); (m.get(k) ?? m.set(k, []).get(k)!).push(Math.log(r.sold / r.base)); }
  return m;
}
/** Log-multipliers for a cell; falls back to the reserve band alone when the cell is thin. */
export function cellLogs(cells: Cells, b: number, capped: boolean, overseas: boolean) {
  const own = cells.get(cellKey(b, capped, overseas)) ?? [];
  if (own.length >= 8) return own;
  return [...cells.entries()].filter(([k]) => k.startsWith(band(b) + "|")).flatMap(([, v]) => v);
}

/** Chronological backtest on mini auctions: train on every earlier auction, predict the next one. */
export function backtest(rows: Sold[]) {
  const years = [...new Set(rows.map((r) => r.season))].filter((y) => !MEGA.has(y) && y >= 2016).sort();
  const res = { prior: [] as number[], reserve: [] as number[], covered: 0, n: 0, byYear: [] as { year: number; n: number; maeLakh: number; reserveMaeLakh: number; coverage80: number }[] };
  for (const y of years) {
    const cells = fitCells(rows.filter((r) => r.season < y));
    const test = rows.filter((r) => r.season === y);
    let ae = 0, re = 0, cov = 0;
    for (const r of test) {
      const logs = cellLogs(cells, r.base, r.capped, !!r.country && r.country !== "India");
      if (!logs.length) continue;
      const med = r.base * Math.exp(q(logs, 0.5)), lo = r.base * Math.exp(q(logs, 0.1)), hi = r.base * Math.exp(q(logs, 0.9));
      ae += Math.abs(med - r.sold); re += Math.abs(r.base - r.sold); if (r.sold >= lo && r.sold <= hi) cov++;
      res.prior.push(Math.abs(med - r.sold)); res.reserve.push(Math.abs(r.base - r.sold)); res.n++; res.covered += r.sold >= lo && r.sold <= hi ? 1 : 0;
    }
    res.byYear.push({ year: y, n: test.length, maeLakh: Math.round(ae / test.length), reserveMaeLakh: Math.round(re / test.length), coverage80: +(cov / test.length).toFixed(2) });
  }
  const mean = (a: number[]) => a.reduce((x, y) => x + y, 0) / a.length;
  return {
    method: "Sold price ÷ reserve, by reserve band × capped × overseas, trained only on earlier auctions. Sold players only: the record has no unsold history before 2026.",
    tested: res.n, maeLakh: Math.round(mean(res.prior)), medianAeLakh: Math.round(q(res.prior, 0.5)),
    reserveBaselineMaeLakh: Math.round(mean(res.reserve)), reserveBaselineMedianAeLakh: Math.round(q(res.reserve, 0.5)),
    coverage80: +(res.covered / res.n).toFixed(2), byYear: res.byYear,
  };
}

// ---- Franchise DNA: what each franchise actually bought in mini auctions --------------------------
export function franchiseDna(rows: Sold[]) {
  const mini = rows.filter((r) => !MEGA.has(r.season) && r.team);
  return Object.fromEntries(TEAMS.map((t) => {
    const mine = mini.filter((r) => r.team === t);
    const seasons = [...new Set(mine.map((r) => r.season))];
    const spend = mine.reduce((a, r) => a + r.sold, 0);
    const overseasSpend = mine.filter((r) => r.country && r.country !== "India").reduce((a, r) => a + r.sold, 0);
    const withCountry = mine.filter((r) => r.country !== null);
    const topShare = seasons.map((y) => { const s = mine.filter((r) => r.season === y); const tot = s.reduce((a, r) => a + r.sold, 0); return tot ? Math.max(...s.map((r) => r.sold)) / tot : 0; });
    return [t, {
      auctions: seasons.length, buys: mine.length, spendCr: +(spend / 100).toFixed(1),
      medianPriceLakh: Math.round(q(mine.map((r) => r.sold), 0.5)),
      overseasSpendShare: withCountry.length ? +(overseasSpend / Math.max(1, withCountry.reduce((a, r) => a + r.sold, 0))).toFixed(2) : null,
      topBuyShare: topShare.length ? +q(topShare, 0.5).toFixed(2) : null,
      uncappedBuyShare: mine.length ? +(mine.filter((r) => !r.capped).length / mine.length).toFixed(2) : null,
      premiumBuys: mine.filter((r) => r.sold >= 1000).length,
    }];
  })) as Record<TeamCode, { auctions: number; buys: number; spendCr: number; medianPriceLakh: number; overseasSpendShare: number | null; topBuyShare: number | null; uncappedBuyShare: number | null; premiumBuys: number }>;
}

/**
 * Players the performance model cannot value fall back to the reserve-band history, which does not beat the reserve
 * (2026 backtest). Where the editorial market research (unverified, 9 Dec 2026) gives an expected range, its geometric
 * midpoint is a better-informed anchor; its spread sets the uncertainty. Upper-only figures are never used as a prior.
 */
function editorialPrior(p: RegistryPlayer) {
  const e = editorialFor(p.displayName);
  if (!e || e.expectedLowLakh == null || e.expectedHighLakh == null) return null;
  const lo = Math.max(p.reservePriceLakh, e.expectedLowLakh), hi = Math.max(lo + 1, e.expectedHighLakh);
  // The quoted range is read as an 80% band (±1.28σ), widened to at least the history prior's 0.3.
  return { median: Math.sqrt(lo * hi), sigma: Math.max(0.3, Math.log(hi / lo) / 2.56), source: "editorial" as const, low: lo, high: hi };
}

/** The 2026 replay's per-tail range-widening factors (written by writeReplay, which the build script runs first). */
function replayWiden(): Widen {
  const fp = path.join(dataDir(), "backtest-2026.json");
  const r = fs.existsSync(fp) ? (JSON.parse(fs.readFileSync(fp, "utf8")) as { range: { widenLow?: number; widenHigh?: number; widenHighCheap?: number } }).range : null;
  return { low: r?.widenLow ?? 1, high: r?.widenHigh ?? 1, highCheap: r?.widenHighCheap ?? r?.widenHigh ?? 1 };
}

/**
 * The squad roles a player fills in the simulation, by what he does (functional role) rather than his auction category,
 * primary role first: a listed all-rounder who only bowls fills bowling demand, a listed batter who also bowls a
 * full share counts as an all-rounder. Without 8+ logged T20s the official category stands.
 */
export function demandGroups(p: RegistryPlayer): string[] {
  const g = needGroups(p), f = functionalRole(p)?.type;
  const bowling = g.filter((x) => x === "pace" || x === "spin" || x === "bowler");
  const batting = g.filter((x) => x === "batter" || x === "wicketkeeper");
  if (p.specialism === "ALL-ROUNDER") {
    if (f === "Specialist bowler" || f === "Bowler with secondary batting") return bowling;
    if (f === "Specialist batter" || f === "Batter with secondary bowling") return ["batter"];
    if (f === "Bowling-first all-rounder") return [...bowling.slice(0, 1), "all-rounder", ...bowling.slice(1)];
  }
  if ((p.specialism === "BATTER" || p.specialism === "WICKETKEEPER") && (f === "Batting-first all-rounder" || f === "Balanced all-rounder")) return [...batting, "all-rounder"];
  return g;
}

/**
 * A proven T20 player with no record in the last 12 months (e.g. an international who stopped playing T20) has no
 * phase record, so his mandate suitability falls to the profile score, under the fit line, and no franchise agent would
 * ever hold a slot for him. Missing recent data must not count against him: he enters the demand set on the fit line
 * (score 50), the same place an unproven record is held. 50+ career T20s keeps unproven players out.
 */
export const provenInactive = (p: RegistryPlayer) => (formOf(p)?.totalMatches ?? 0) >= 50 && (p.coverage.daysSinceLastMatch ?? 0) > 365;

// ---- Inputs -------------------------------------------------------------------------------------
export function buildInputs() {
  const reg = getRegistry();
  if (!reg) throw new Error("Auction registry missing");
  const rows = history();
  const cells = fitCells(rows.filter((r) => r.season <= 2026)); // everything before the 2027 auction
  // The franchise mandates Squad HQ plans against: agents want their credible fits while the mandate is open.
  const reqs = (intelJson as unknown as { teams: { team: string; mandates: Mandate[] }[] }).teams.filter((t) => (TEAMS as readonly string[]).includes(t.team)).flatMap((t) => t.mandates.map((m) => parseMandate(m, t.team)));
  const lots: Lot[] = reg.players.filter((p) => !BRIEFING_WITHDRAWN_LOTS.has(p.listSrNo)).map((p: RegistryPlayer) => {
    const mv = modelValuation(p);
    const logs = cellLogs(cells, p.reservePriceLakh, p.cappedStatus === "Capped", p.overseas);
    const prior = mv && mv.marketLakh > 0
      ? { median: Math.max(p.reservePriceLakh, mv.marketLakh), sigma: Math.max(0.25, Math.log(Math.max(mv.highLakh, mv.marketLakh + 1) / Math.max(1, mv.lowLakh)) / 2.56), source: "model" as const, low: mv.lowLakh, high: mv.highLakh }
      : editorialPrior(p) ?? { median: p.reservePriceLakh * Math.exp(q(logs, 0.5)), sigma: Math.max(0.3, (q(logs, 0.9) - q(logs, 0.1)) / 2.56), source: "history" as const, low: p.reservePriceLakh * Math.exp(q(logs, 0.1)), high: p.reservePriceLakh * Math.exp(q(logs, 0.9)) };
    const fit: Lot["fit"] = {};
    for (const f of p.fit?.teams ?? []) if ((TEAMS as readonly string[]).includes(f.team)) fit[f.team as TeamCode] = { rpm: f.runsPerMatch, enters: f.entersBestSide };
    const mandate: NonNullable<Lot["mandate"]> = {};
    const inactive = provenInactive(p);
    for (const q of reqs) {
      const s = suitability(p, q, { owner: false }); // prices ignore owner-collected evidence
      const score = s && s.score >= 50 ? s.score : s && s.evidence === "profile" && inactive ? 50 : null;
      if (score != null) (mandate[q.team as TeamCode] ??= []).push({ id: q.mandateId, w: +((score / 100) * PRIO_W[q.priority]).toFixed(3) });
    }
    const vp: ValuePrior = { source: prior.source, median: prior.median, low: prior.low, high: prior.high };
    return { id: p.listSrNo, name: p.displayName, set: p.setCode, setNo: p.setNo, overseas: p.overseas, reserve: p.reservePriceLakh, groups: demandGroups(p), prior: { median: Math.round(prior.median), sigma: +prior.sigma.toFixed(3) }, fit, mandate, _source: prior.source, _vp: vp } as Lot & { _source: "model" | "history" | "editorial"; _vp: ValuePrior };
  });
  const rooms = TEAMS.map((t) => ({ t, r: officialRoom(2027, t as never) as unknown as { summary: { retained: number; overseas: number }; purse: { valueLakh: number | null; status: string }; needs: { role: string; remaining: number; departures: number }[] } }));
  // roleTargets (league median of last season's count per role) is reported only; each team's role need is its open P0-P2 mandates.
  const roles = [...new Set(rooms.flatMap(({ r }) => r.needs.map((n) => n.role)))];
  const target = Object.fromEntries(roles.map((g) => [g, Math.round(q(rooms.map(({ r }) => { const n = r.needs.find((x) => x.role === g); return n ? n.remaining + n.departures : 0; }), 0.5))]));
  const policies = {} as Record<TeamCode, PolicyResult>;
  const teams: TeamStart[] = rooms.map(({ t, r }) => {
    if (r.purse.valueLakh == null) throw new Error(`${t} purse not verified`);
    const mine = reqs.filter((q) => q.team === t);
    policies[t] = teamPolicy(t, r.purse.valueLakh, r.summary.retained, mine, lots);
    const pol = policies[t].recommended;
    return { team: t, purse: r.purse.valueLakh, squad: r.summary.retained, overseas: r.summary.overseas, need: Object.fromEntries(roles.map((g) => [g, mine.filter((q) => nexusGroup(q) === g).length])), mandates: mine.map((q) => q.mandateId),
      ...(pol.feasible ? { priorityLakh: pol.priorityLakh, flexLakh: r.purse.valueLakh - pol.priorityLakh } : {}) };
  });
  return { reg, rows, lots, teams, target, roles, policies };
}

/**
 * A franchise's Priority–Flexibility policy from value priors (the same rule Squad HQ applies to market prices):
 * floor = cheapest credible candidate's low-end price, want = the best fit's price if sold.
 */
export function teamPolicy(team: TeamCode, purse: number, squad: number, mandates: { mandateId: string; priority: string }[], lots: Lot[]) {
  const z = 1.2816;
  return recommendPolicy({
    purseLakh: purse, squad, minBidLakh: DEFAULT_CONFIG.minBid,
    mandates: mandates.map((q) => {
      const c = lots.filter((l) => (l.mandate?.[team] ?? []).some((x) => x.id === q.mandateId));
      const w = (l: Lot) => l.mandate![team]!.find((x) => x.id === q.mandateId)!.w;
      const best = [...c].sort((a, b) => w(b) - w(a))[0];
      return {
        id: q.mandateId, priority: q.priority as "P0" | "P1" | "P2",
        floorLakh: c.length ? Math.min(...c.map((l) => Math.max(l.reserve, Math.round(l.prior.median * Math.exp(-z * l.prior.sigma))))) : 0,
        wantLakh: best ? Math.max(best.reserve, best.prior.median) : 0,
      };
    }),
  });
}

export function readObserved(): Observed[] {
  const fp = path.join(dataDir(), "live-results.json");
  if (!fs.existsSync(fp)) return [];
  const raw = JSON.parse(fs.readFileSync(fp, "utf8")) as { results: { srNo: number; team: string | null; priceLakh: number | null; source: string }[] };
  return raw.results.map((r) => ({ id: r.srNo, team: (r.team as TeamCode) ?? null, price: r.priceLakh }));
}

// ---- Monte Carlo + aggregation --------------------------------------------------------------------
export function simulate(lots: Lot[], teams: TeamStart[], cfg: Config, observed: Observed[] = []) {
  const r = rng(cfg.seed);
  const t0 = Date.now();
  const runs: RunResult[] = [];
  const invalid: string[] = [];
  for (let i = 0; i < cfg.runs; i++) {
    const res = runOnce(lots, teams, cfg, r, observed);
    if (res.violations.length) invalid.push(...res.violations.slice(0, 3)); else runs.push(res);
  }
  const ms = Date.now() - t0;
  const n = runs.length;
  const idx = new Map(lots.map((l, i) => [l.id, i]));
  const P = lots.map(() => ({ sold: 0, prices: [] as number[], buyers: {} as Record<string, number>, bidders: 0, wars: 0, early: [] as number[], late: [] as number[], earlyN: 0, lateN: 0, accel: 0 }));
  const T = Object.fromEntries(TEAMS.map((t) => [t, { spend: [] as number[], squad: [] as number[], buys: {} as Record<number, number>, groups: {} as Record<string, number>, fills: {} as Record<string, { n: number; by: Record<number, number[]> }> }]));
  const half = (k: number) => k < n / 2;
  const halfSold = [lots.map(() => 0), lots.map(() => 0)];
  runs.forEach((run, k) => {
    for (const s of run.sales) {
      const a = P[idx.get(s.id)!];
      const early = s.setSize > 1 && s.posInSet < s.setSize / 2;
      if (s.round === "main") { if (early) a.earlyN++; else a.lateN++; }
      if (!s.team || s.price == null) continue;
      a.sold++; a.prices.push(s.price); a.buyers[s.team] = (a.buyers[s.team] ?? 0) + 1; a.bidders += s.bidders; if (s.bidders >= 3) a.wars++;
      if (s.round === "accelerated") a.accel++;
      if (s.round === "main") (early ? a.early : a.late).push(s.price);
      halfSold[half(k) ? 0 : 1][idx.get(s.id)!]++;
      const tt = T[s.team]; tt.buys[s.id] = (tt.buys[s.id] ?? 0) + 1;
      if (s.mandate) { const f = (tt.fills[s.mandate] ??= { n: 0, by: {} }); f.n++; (f.by[s.id] ??= []).push(s.price); }
      const g = lots[idx.get(s.id)!].groups[0]; tt.groups[g] = (tt.groups[g] ?? 0) + 1;
    }
    for (const t of TEAMS) { const st = teams.find((x) => x.team === t)!; T[t].spend.push(st.purse - run.teams[t].purse); T[t].squad.push(run.teams[t].squad); }
  });
  // Convergence: sale rates from the first and second half of the runs should agree.
  const h = Math.floor(n / 2);
  const drift = Math.max(...lots.map((_, i) => Math.abs(halfSold[0][i] / Math.max(1, h) - halfSold[1][i] / Math.max(1, n - h))));
  const players = lots.map((l, i) => {
    const a = P[i]; const sold = a.sold / n;
    const buyers = Object.entries(a.buyers).sort((x, y) => y[1] - x[1]).map(([team, c]) => ({ team, share: +(c / n).toFixed(3) }));
    const med = (x: number[]) => (x.length >= 20 ? Math.round(q(x, 0.5)) : null);
    return {
      id: l.id, sold: +sold.toFixed(3), unsold: +(1 - sold).toFixed(3),
      price: a.prices.length >= 20 ? { p10: Math.round(q(a.prices, 0.1)), p50: Math.round(q(a.prices, 0.5)), p90: Math.round(q(a.prices, 0.9)), mean: Math.round(a.prices.reduce((x, y) => x + y, 0) / a.prices.length) } : null,
      buyers: buyers.slice(0, 4), bidders: a.sold ? +(a.bidders / a.sold).toFixed(2) : 0, war: +(a.wars / n).toFixed(3), accelerated: +(a.accel / n).toFixed(3),
      order: { earlyPrice: med(a.early), latePrice: med(a.late), earlySold: a.earlyN ? +(a.early.length / a.earlyN).toFixed(3) : null, lateSold: a.lateN ? +(a.late.length / a.lateN).toFixed(3) : null },
      prior: l.prior,
    };
  });
  // Heat: mean percentile of sale rate, competing bidders and price over reserve. Relative, not a probability.
  const pct = (vals: number[]) => { const s = [...vals].sort((x, y) => x - y); return vals.map((v) => (s.filter((x) => x < v).length + 0.5 * s.filter((x) => x === v).length) / s.length); };
  const a1 = pct(players.map((p) => p.sold)), a2 = pct(players.map((p) => p.bidders)), a3 = pct(players.map((p, i) => (p.price ? p.price.p50 / lots[i].reserve : 0)));
  const withHeat = players.map((p, i) => {
    const heat = Math.round(100 * (a1[i] + a2[i] + a3[i]) / 3);
    const sens = p.order.earlyPrice && p.order.latePrice && p.price ? +((p.order.latePrice - p.order.earlyPrice) / p.price.p50).toFixed(3) : null; // share of the median price
    return { ...p, heat, tier: p.sold < 0.05 ? "Low demand" : heat >= 95 ? "Hotcake" : heat >= 75 ? "High demand" : heat >= 50 ? "Selective" : "Low demand", orderSensitivity: sens };
  });
  const teamOut = Object.fromEntries(TEAMS.map((t) => {
    const x = T[t]; const st = teams.find((s) => s.team === t)!;
    return [t, {
      spend: { p10: Math.round(q(x.spend, 0.1)), p50: Math.round(q(x.spend, 0.5)), p90: Math.round(q(x.spend, 0.9)) },
      purseLeft: Math.round(st.purse - q(x.spend, 0.5)),
      squad: { p50: Math.round(q(x.squad, 0.5)), full: +(x.squad.filter((s) => s >= DEFAULT_CONFIG.maxSquad).length / n).toFixed(2) },
      targets: Object.entries(x.buys).sort((a, b) => b[1] - a[1]).slice(0, 12).map(([id, c]) => ({ id: +id, share: +(c / n).toFixed(3) })),
      roleBuys: Object.fromEntries(Object.entries(x.groups).map(([g, c]) => [g, +(c / n).toFixed(2)])),
      // How each Squad HQ priority gets filled: who, how often, at what price, and in which set.
      mandateFill: Object.fromEntries((st.mandates ?? []).map((mid) => {
        const f = x.fills[mid];
        const by = f ? Object.entries(f.by).sort((a, b) => b[1].length - a[1].length).slice(0, 5).map(([id, ps]) => { const l = lots[idx.get(+id)!]; return { id: +id, name: l.name, set: l.set, setNo: l.setNo, share: +(ps.length / n).toFixed(3), priceP50: Math.round(q(ps, 0.5)) }; }) : [];
        return [mid, { filled: +((f?.n ?? 0) / n).toFixed(3), by }];
      })),
    }];
  }));
  // Projected squads: real, internally consistent runs — the most typical one and the spend extremes.
  // Typical = likely buyers AND prices near each player's median, so one run's extreme price draws are not shown as typical.
  const med = P.map((a) => (a.prices.length ? q(a.prices, 0.5) : 0));
  const typicality = runs.map((run) => run.sales.reduce((acc, s) => { const i = idx.get(s.id)!; return acc + (s.team ? Math.log((P[i].buyers[s.team] ?? 1) / n) - 2 * Math.abs(Math.log(s.price! / Math.max(1, med[i]))) : Math.log(Math.max(1e-3, 1 - P[i].sold / n))); }, 0));
  const total = runs.map((run) => TEAMS.reduce((a, t) => a + (teams.find((s) => s.team === t)!.purse - run.teams[t].purse), 0));
  const order = total.map((v, i) => [v, i]).sort((a, b) => a[0] - b[0]);
  const pick = (i: number, label: string) => ({ label, run: i, totalSpend: Math.round(total[i]), teams: Object.fromEntries(TEAMS.map((t) => [t, { purseLeft: runs[i].teams[t].purse, squad: runs[i].teams[t].squad, buys: runs[i].sales.filter((s) => s.team === t).map((s) => ({ id: s.id, price: s.price! })) }])) });
  // Each scenario is the most typical run within its spend band (5% of runs around the median / 10th / 90th percentile).
  const band = (pct: number) => { const c = Math.floor(pct * (n - 1)), w = Math.max(1, Math.floor(0.025 * n)); let best = order[c][1]; for (let k = Math.max(0, c - w); k <= Math.min(n - 1, c + w); k++) { const i = order[k][1]; if (typicality[i] > typicality[best]) best = i; } return best; };
  const scenarios = n ? [pick(band(0.5), "Most typical"), pick(band(0.1), "Low spend"), pick(band(0.9), "High spend")] : [];
  return {
    runs: { requested: cfg.runs, valid: n, invalid: cfg.runs - n, invalidSamples: invalid.slice(0, 5), ms, convergence: { maxSaleRateDrift: +drift.toFixed(3), maxStdError: +Math.max(...players.map((p) => Math.sqrt(p.sold * (1 - p.sold) / Math.max(1, n)))).toFixed(3) } },
    players: withHeat, teams: teamOut, scenarios,
    market: { expectedSold: Math.round(players.reduce((a, p) => a + p.sold, 0)), expectedSpendLakh: Math.round(q(total, 0.5)) },
  };
}

export function buildNexus(opts: { runs?: number; seed?: number } = {}) {
  const { reg, rows, lots, teams, target, roles, policies } = buildInputs();
  const observed = readObserved();
  const cfg: Config = { ...DEFAULT_CONFIG, runs: opts.runs ?? 10000, seed: opts.seed ?? 2027 };
  const sim = simulate(lots, teams, cfg, observed);
  const bt = backtest(rows);
  const widen = replayWiden();
  const cap = purseCap(teams.map((t) => ({ purseLakh: t.purse, slots: cfg.maxSquad - t.squad })));
  const dna = franchiseDna(rows);
  const sets = [...new Set(lots.map((l) => l.setNo))].sort((a, b) => a - b).map((sn) => {
    const ls = lots.filter((l) => l.setNo === sn);
    const ps = ls.map((l) => sim.players.find((p) => p.id === l.id)!);
    return { setNo: sn, code: ls[0].set, players: ls.map((l) => l.id), expectedSold: +ps.reduce((a, p) => a + p.sold, 0).toFixed(1), expectedSpendLakh: Math.round(ps.reduce((a, p) => a + p.sold * (p.price?.p50 ?? 0), 0)) };
  });
  const out = {
    version: "nexus27." + crypto.createHash("sha256").update(JSON.stringify([reg.version, cfg, observed, teams])).digest("hex").slice(0, 10),
    builtAt: new Date().toISOString(), registryVersion: reg.version, cutoff: reg.cutoff,
    status: observed.length ? "live" : "pre-auction", observed: observed.length,
    config: cfg, rules: { minSquad: cfg.minSquad, maxSquad: cfg.maxSquad, maxOverseas: cfg.maxOverseas, increments: "5L to ₹1 Cr, 10L to ₹2 Cr, 20L to ₹5 Cr, 25L above" },
    market: { candidates: lots.length, sets: sets.length, slots: teams.reduce((a, t) => a + (cfg.maxSquad - t.squad), 0), overseasSlots: teams.reduce((a, t) => a + (cfg.maxOverseas - t.overseas), 0), purseLakh: teams.reduce((a, t) => a + t.purse, 0), ...sim.market },
    roleTargets: target, roles,
    teams: TEAMS.map((t) => { const s = teams.find((x) => x.team === t)!; return { team: t, purseLakh: s.purse, squad: s.squad, overseas: s.overseas, slots: cfg.maxSquad - s.squad, overseasSlots: cfg.maxOverseas - s.overseas, need: s.need, dna: dna[t], sim: sim.teams[t], policy: policies[t] }; }),
    // One calibrated range for every page (services/auction-nexus/market.ts); the raw simulated range is kept beside it.
    calibration: { widen, capLakh: cap, note: "price = canonical price if sold (market.ts canonicalPrice): the value prior and its 80% band for model/editorial players, else the simulated 80% range stretched by its 2026 replay factor and capped at the biggest spendable purse; priceSim = that simulated range; priceRaw = the simulation itself; upsideLakh = aggressive upside (simulated 90th percentile or the editorial upper figure)" },
    players: sim.players.map((p) => {
      const l = lots.find((x) => x.id === p.id)! as Lot & { _source: string; _vp: ValuePrior }; const rp = reg.players.find((x) => x.listSrNo === p.id)!;
      const priceSim = p.price && p.price.p50 != null ? calibrate(p.price.p50, p.price.p10, p.price.p90, l.reserve, widen, cap) : null;
      const canon = canonicalPrice(l._vp, priceSim, l.reserve);
      const ed = editorialFor(l.name);
      const upsideLakh = Math.min(cap, RECORD_HAMMER_LAKH, Math.max(canon.p90, p.price?.p90 ?? 0, ed?.upperLakh ?? 0));
      return { ...p, price: canon.basis === "reserve" ? null : { p10: canon.p10, p50: canon.p50, p90: canon.p90 }, basis: canon.basis, upsideLakh, priceSim, priceRaw: p.price, valuePrior: l._vp, name: l.name, set: l.set, setNo: l.setNo, reserve: l.reserve, overseas: l.overseas, country: rp.country, role: rp.specialism, capped: rp.cappedStatus, age: rp.age, groups: l.groups, valueSource: l._source, fit: l.fit };
    }),
    sets, scenarios: sim.scenarios, runs: sim.runs, backtest: bt,
  };
  return out;
}

export function writeNexus(out: ReturnType<typeof buildNexus>) {
  const dir = dataDir();
  fs.writeFileSync(path.join(dir, "nexus.json"), JSON.stringify(out));
  // Static copy for the site: production serves these pages without the API.
  const pub = path.join(dir, "..", "..", "..", "ipl-analytics", "public", "data");
  if (fs.existsSync(pub)) fs.writeFileSync(path.join(pub, "auction-nexus.json"), JSON.stringify(out));
  // The first pre-auction build is frozen and never overwritten: it is what Prediction vs Reality is scored on.
  const frozen = path.join(dir, "nexus-preauction.json");
  if (out.status === "pre-auction" && !fs.existsSync(frozen)) fs.writeFileSync(frozen, JSON.stringify(out));
}
