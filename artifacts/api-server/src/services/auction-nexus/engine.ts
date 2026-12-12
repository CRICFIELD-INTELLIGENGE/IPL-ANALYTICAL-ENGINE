import { recruitmentCap } from "../auction-plan/handbook";
import { handoffRoute } from "./handoff";
// Auction Nexus — multi-agent Monte Carlo auction simulator. Pure: no I/O, so tests can build small markets.
// Ten rule-based franchise agents bid in an English auction on the official set sequence.
// Policy parameters are stated assumptions (no bid logs exist to fit them); see METHOD in build script.

export const TEAMS = ["CSK", "DC", "GT", "KKR", "LSG", "MI", "PBKS", "RCB", "RR", "SRH"] as const;
export type TeamCode = (typeof TEAMS)[number];

export interface Lot {
  id: number;            // official list serial number
  name: string;
  set: string;           // official set code, e.g. BA1
  setNo: number;         // official set sequence
  overseas: boolean;
  reserve: number;       // lakh
  groups: string[];      // need groups the player can fill (batter, wicketkeeper, all-rounder, pace, spin, bowler)
  prior: { median: number; sigma: number }; // value if wanted, lakh, lognormal
  fit: Partial<Record<TeamCode, { rpm: number; enters: boolean }>>;
  /** Credible fits (suitability ≥ 50) to each team's auction mandates, the same mandates Squad HQ plans against; w = suitability/100 × priority weight. */
  mandate?: Partial<Record<TeamCode, { id: string; w: number }[]>>;
}
/**
 * priorityLakh / flexLakh: the franchise's Priority–Flexibility policy (auction-plan/policy.ts). Mandate buys may spend
 * both; anything else only the flexible part, until every mandate is filled. Absent = one undivided purse.
 */
export interface TeamStart { team: TeamCode; purse: number; squad: number; overseas: number; need: Record<string, number>; mandates?: string[]; priorityLakh?: number; flexLakh?: number }
export interface Observed { id: number; team: TeamCode | null; price: number | null } // null team = unsold
export interface Config {
  runs: number; seed: number;
  minSquad: number; maxSquad: number; maxOverseas: number; minBid: number;
  valueScale: number; teamSigma: number; accelerated: boolean; shuffleWithinSet: boolean;
  /** Nomination-order scenario: set sequence (setNo list; unlisted sets keep their place after it), and lot ids called first/last inside their set. */
  setOrder?: number[]; early?: number[]; late?: number[];
  /** Presentation mode (off by default, so the canonical price build is unchanged): regular rounds call lot ids up to
   *  this one; after that each franchise nominates its highest current valuations: twice its open slots (it expects
   *  to be outbid on some), capped at nominationsPerTeam when given from the never-called and unsold, and only nominated players are presented again. */
  regularThrough?: number; nominationsPerTeam?: number;
  /** Optional research scenario. Each entry is a separate round with a league-wide per-team request limit. */
  nominationRounds?: readonly { pool: "fresh" | "mixed"; maxRequestsPerTeam: number }[];
  /** Require an open recruitment need or an evidenced XII upgrade in research scenarios. */
  recruitmentSaturation?: boolean;
}
/** Stated assumption: a full-weight mandate fit raises a team's valuation by half. */
export const MANDATE_PULL = 0.5;
/** Handoff stress-test settings, not a confirmed IPL format. */
export const HANDOFF_NOMINATION_ROUNDS = [
  { pool: "fresh", maxRequestsPerTeam: 6 },
  { pool: "mixed", maxRequestsPerTeam: 6 },
  { pool: "mixed", maxRequestsPerTeam: 6 },
] as const;
export const HANDOFF_RECRUITMENT = { nominationRounds: HANDOFF_NOMINATION_ROUNDS, recruitmentSaturation: true } as const;
export const DEFAULT_CONFIG: Config = { runs: 1000, seed: 2027, minSquad: 18, maxSquad: 25, maxOverseas: 8, minBid: 30, valueScale: 1, teamSigma: 0.25, accelerated: true, shuffleWithinSet: true };

/** Bid ladder (lakh). shortcut: commonly reported IPL increments, unverified for 2027; update if the auction rules say otherwise. */
export const increment = (p: number) => (p < 100 ? 5 : p < 200 ? 10 : p < 500 ? 20 : 25);
export const nextBid = (p: number) => p + increment(p);

export function rng(seed: number) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const gauss = (r: () => number) => Math.sqrt(-2 * Math.log(r() || 1e-12)) * Math.cos(2 * Math.PI * r());

/** English auction: highest value wins and pays one ladder step above the runner-up (or reserve if alone). */
export function settle(reserve: number, values: number[]): { winner: number; price: number; bidders: number } | null {
  let w = -1, s = -1;
  values.forEach((v, i) => { if (v < reserve) return; if (w < 0 || v > values[w]) { s = w; w = i; } else if (s < 0 || v > values[s]) s = i; });
  if (w < 0) return null;
  let price = reserve;
  if (s >= 0) { let p = reserve; while (nextBid(p) <= values[s]) p = nextBid(p); price = nextBid(p) <= values[w] ? nextBid(p) : p; }
  // Competing bidders: teams still willing at 80% of the hammer price, not everyone who would open at reserve.
  return { winner: w, price, bidders: values.filter((v) => v >= Math.max(reserve, 0.8 * price)).length };
}

export interface Sale { id: number; team: TeamCode | null; price: number | null; bidders: number; position: number; posInSet: number; setSize: number; round: "main" | "accelerated" | "observed" | "unpresented"; /** The buyer's Squad HQ priority this purchase filled. */ mandate?: string }
export interface NominationRoundResult {
  pool: "fresh" | "mixed";
  requests: Partial<Record<TeamCode, number[]>>;
  eligibleLots: number[];
  calls: (Sale & { callType: "fresh" | "recall" })[];
}
export interface RunResult { nominationRounds?: NominationRoundResult[]; /** Presentation mode: who each franchise nominated. */ nominated?: Partial<Record<TeamCode, number[]>>; sales: Sale[]; teams: Record<TeamCode, { purse: number; squad: number; overseas: number; bought: number[] }>; violations: string[] }

/** One complete auction. Agents see only the current state: no future draws, no rival values. */
export function runOnce(lots: Lot[], start: TeamStart[], cfg: Config, r: () => number, observed: Observed[] = []): RunResult {
  const st = Object.fromEntries(start.map((t) => [t.team, { purse: t.purse, squad: t.squad, overseas: t.overseas, need: { ...t.need }, open: new Set(t.mandates ?? []), bought: [] as number[], prio: t.priorityLakh ?? null, flex: t.flexLakh ?? null }])) as Record<TeamCode, { purse: number; squad: number; overseas: number; need: Record<string, number>; open: Set<string>; bought: number[]; prio: number | null; flex: number | null }>;
  const claims = new Map<TeamCode, { srNo: number; mandateId: string | null }[]>();
  const routePriority = new Map<TeamCode, string>();
  const mandateFit = (t: TeamCode, l: Lot) => {
    let best: { id: string; w: number } | null = null;
    const priority = routePriority.get(t);
    for (const mandate of l.mandate?.[t] ?? []) {
      if (!st[t].open.has(mandate.id)) continue;
      if (mandate.id === priority) return mandate;
      if (!best || mandate.w > best.w) best = mandate;
    }
    return best;
  };
  const sales: Sale[] = [];
  const done = new Set<number>();
  const byId = new Map(lots.map((l) => [l.id, l]));
  const curatedTeams = new Set(start.filter(t => t.mandates?.length).map(t => t.team));
  const genericNeed = (t: TeamCode, l: Lot) =>
    curatedTeams.has(t) ? null : l.groups.find(g => (st[t].need[g] ?? 0) > 0) ?? null;
  const buy = (t: TeamCode, l: Lot, price: number) => {
    const s = st[t]; s.purse -= price; s.squad++; if (l.overseas) s.overseas++; s.bought.push(l.id);
    for (const g of l.groups) if (s.need[g] > 0) { s.need[g]--; break; } // one player covers one role, not every role he could play
    const m = mandateFit(t, l);
    if (s.prio != null && s.flex != null) { const fromPrio = m ? Math.min(price, Math.max(0, s.prio)) : 0; s.prio -= fromPrio; s.flex -= price - fromPrio; }
    if (m) s.open.delete(m.id); // and fills at most one mandate
    if (cfg.recruitmentSaturation) {
      const bought = claims.get(t) ?? [];
      bought.push({ srNo: l.id, mandateId: m?.id ?? null });
      claims.set(t, bought);
      const route = handoffRoute(t, bought);
      for (const id of route?.retiredMandates ?? []) s.open.delete(id);
      if (route?.priorityMandate) routePriority.set(t, route.priorityMandate);
      else routePriority.delete(t);
    }
  };
  // Verified results first: the live auction prefix is fixed, the rest is simulated.
  // Use the latest observed row for a lot that was unsold and later acquired.
  for (const o of new Map(observed.map(row => [row.id, row])).values()) {
    const l = byId.get(o.id); if (!l) continue; done.add(o.id);
    if (o.team && o.price != null) buy(o.team, l, o.price);
    sales.push({ id: o.id, team: o.team, price: o.price, bidders: 0, position: sales.length, posInSet: 0, setSize: 0, round: "observed" });
  }
  // Each run draws its own read of every player's value (scouting uncertainty).
  const v = new Map(lots.map((l) => [l.id, l.prior.median * Math.exp(cfg.valueScale * l.prior.sigma * gauss(r))]));
  const leagueAvg = () => { let p = 0, n = 0; for (const t of TEAMS) { const s = st[t]; const open = cfg.maxSquad - s.squad; if (open > 0) { p += s.purse; n += open; } } return n ? p / n : 1; };
  const open = lots.filter((l) => !done.has(l.id));
  const natural = [...new Set(open.map((l) => l.setNo))].sort((a, b) => a - b);
  const sets = cfg.setOrder ? [...cfg.setOrder.filter((s) => natural.includes(s)), ...natural.filter((s) => !cfg.setOrder!.includes(s))] : natural;
  const early = new Set(cfg.early ?? []), late = new Set(cfg.late ?? []);
  const remaining = new Set(open.map((l) => l.id));
  // Credible mandate candidates still to be called, per mandate: a team holds a slot for each open mandate with one left.
  const left = new Map<string, number>();
  for (const l of open) for (const t of TEAMS) for (const m of l.mandate?.[t] ?? []) left.set(m.id, (left.get(m.id) ?? 0) + 1);

  const rivalsFor = (c: Lot, self: TeamCode) => {
    let n = 0;
    for (const o of TEAMS) if (o !== self && st[o].squad < cfg.maxSquad && !(c.overseas && st[o].overseas >= cfg.maxOverseas) && (c.mandate?.[o] ?? []).some((x) => st[o].open.has(x.id))) n++;
    return n;
  };
  const values = (l: Lot, accelerated: boolean) => {
    const avg = leagueAvg();
    const altCount = new Map<string, number>(); // remaining comparable players per role: same for every team, so count once per lot
    return TEAMS.map((t) => {
      const s = st[t];
      if (s.squad >= cfg.maxSquad || (l.overseas && s.overseas >= cfg.maxOverseas)) return 0;
      const mustKeep = cfg.minBid * Math.max(0, cfg.minSquad - s.squad - 1);
      const md = mandateFit(t, l);
      // Policy: a non-priority buy may not touch the priority budget while a mandate is still open.
      const policyCap = s.prio == null || s.flex == null ? Infinity : md || !s.open.size ? s.prio + s.flex : s.flex;
      const maxBid = Math.min(s.purse - mustKeep, policyCap);
      if (maxBid < l.reserve) return 0;
      const fit = l.fit[t];
      const roleNeed = l.groups.some((g) => (s.need[g] ?? 0) > 0);
      // The initial XII fit can be stale once a competing target has already covered the player's role.
      if (cfg.recruitmentSaturation && !md && !genericNeed(t, l) &&
          (!fit?.enters || (l.mandate?.[t]?.length ?? 0) > 0)) return 0;
      // Squad HQ priorities drive tendencies: slots held for open mandates go only to mandate fits while candidates
      // remain. Anyone else is bid on only with a slot no priority is holding (PR #24 let role gaps take held slots,
      // which sent CSK after Shai Hope and Ben Stokes, neither a fit for any CSK priority).
      if (!md) { let held = 0; for (const id of s.open) if ((left.get(id) ?? 0) > 0) held++; if (cfg.maxSquad - s.squad <= held) return 0; }
      const needed = !!md || roleNeed;
      const needTotal = Object.values(s.need).reduce((a, b) => a + Math.max(0, b), 0);
      const spare = cfg.maxSquad - s.squad > needTotal; // slots beyond the role gaps: best-available depth
      const belowMin = s.squad < cfg.minSquad;
      if (!needed && !fit?.enters && !spare && !belowMin && !accelerated) return 0;
      // A role gap outside the priorities is worth less to the team than a priority fit.
      let m = md ? 1 : roleNeed ? 0.8 : 0.6;
      // "Walks into the best XI" and "fits a priority" both say the team needs him: take the larger premium, never both.
      m *= Math.max(fit?.enters ? 1.3 : 1, md ? 1 + MANDATE_PULL * md.w : 1);
      // Alternatives: how many comparable players are still to come in this player's role.
      const g = l.groups.find((x) => (s.need[x] ?? 0) > 0) ?? l.groups[0];
      let alts = altCount.get(g);
      if (alts === undefined) { alts = 0; for (const id of altsOf(lots).get(l.id)?.get(g) ?? []) if (remaining.has(id)) alts++; altCount.set(g, alts); }
      const need = Math.max(1, s.need[g] ?? 0);
      m *= alts >= 2 * need ? 0.85 : alts < need ? 1.15 : 1;
      m *= Math.sqrt((s.purse / Math.max(1, cfg.maxSquad - s.squad)) / avg); // budget pressure
      const val = recruitmentCap(t,l.overseas,l.groups,l.prior.median,v.get(l.id)! * m * Math.exp(cfg.teamSigma * gauss(r)),s.bought.map(id => {const player=byId.get(id)!;return {groups:player.groups,overseas:player.overseas,price:sales.find(s=>s.id===id)?.price ?? 0};}));
      // Priority tactics: why overpay for this opener now if an equally useful one comes later? The team keeps the
      // surplus it expects from the best later candidate, discounted by the rivals chasing that profile too.
      if (md && !accelerated) {
        let wait = 0;
        for (const c of candidatesOf(lots).get(`${t}|${md.id}`) ?? []) {
          if ((cfg.regularThrough != null && c.id > cfg.regularThrough) || c.id === l.id || !remaining.has(c.id) || (c.overseas && s.overseas + 1 >= cfg.maxOverseas)) continue;
          const cw = c.mandate![t]!.find((x) => x.id === md.id)!.w;
          const surplus = c.prior.median * MANDATE_PULL * cw; // public prior, never a hidden future valuation draw
          if (surplus <= wait) continue;
          wait = Math.max(wait, surplus / (1 + rivalsFor(c, t)));
        }
        if (wait > 0) return Math.min(maxBid, Math.max(0, val - wait));
      }
      return Math.min(val, maxBid);
    });
  };
  const auctionLot = (l: Lot, position: number, posInSet: number, setSize: number, round: Sale["round"]) => {
    remaining.delete(l.id);
    if (round === "main") for (const t of TEAMS) for (const m of l.mandate?.[t] ?? []) left.set(m.id, (left.get(m.id) ?? 1) - 1);
    const res = settle(l.reserve, values(l, round === "accelerated"));
    if (!res) { sales.push({ id: l.id, team: null, price: null, bidders: 0, position, posInSet, setSize, round }); return false; }
    const t = TEAMS[res.winner]; const filled = mandateFit(t, l)?.id; buy(t, l, res.price);
    sales.push({ id: l.id, team: t, price: res.price, bidders: res.bidders, position, posInSet, setSize, round, ...(filled ? { mandate: filled } : {}) });
    return true;
  };
  let pos = sales.length;
  for (const sn of sets) {
    const inSet = open.filter((l) => l.setNo === sn);
    const mixed = cfg.shuffleWithinSet ? shuffle(inSet, r) : inSet;
    const order = [...mixed.filter((l) => early.has(l.id)), ...mixed.filter((l) => !early.has(l.id) && !late.has(l.id)), ...mixed.filter((l) => late.has(l.id))];
    const called = cfg.regularThrough == null ? order : order.filter((l) => l.id <= cfg.regularThrough!);
    called.forEach((l, i) => auctionLot(l, pos++, i, called.length, "main"));
  }
  if (cfg.regularThrough != null && cfg.nominationRounds) {
    const nominationRounds: NominationRoundResult[] = [];
    const nominated: Partial<Record<TeamCode, number[]>> = {};
    for (const round of cfg.nominationRounds) {
      if (!Number.isInteger(round.maxRequestsPerTeam) || round.maxRequestsPerTeam < 0) {
        throw new Error("The round request limit must be a nonnegative integer");
      }
      const outcomes = new Map(sales.map(sale => [sale.id, sale]));
      const pool = lots.filter((lot) => {
        const result = outcomes.get(lot.id);
        if (round.pool === "fresh") return lot.id > cfg.regularThrough! && remaining.has(lot.id);
        return remaining.has(lot.id) || result?.team === null;
      });
      const estimates = pool.map((lot) => ({ lot, ceilings: values(lot, true) }));
      const requests: NominationRoundResult["requests"] = {};
      const accepted = new Set<number>();
      TEAMS.forEach((team, teamIndex) => {
        const ranked = estimates.filter(({ lot, ceilings }) => ceilings[teamIndex] >= lot.reserve)
          .sort((a, b) => b.ceilings[teamIndex] - a.ceilings[teamIndex]);
        const selected = new Set<number>();
        const covered = new Set<string>();
        if (cfg.recruitmentSaturation) {
          const state = st[team];
          let purse = state.purse, slots = cfg.maxSquad - state.squad, overseas = cfg.maxOverseas - state.overseas;
          const targetRole = (lot: Lot) => mandateFit(team, lot)?.id ?? genericNeed(team, lot) ?? (lot.fit[team]?.enters ? "xii-upgrade" : null);
          const primary = new Map<string, { lot: Lot; expected: number }>();
          for (const { lot, ceilings } of ranked) {
            if (selected.size >= round.maxRequestsPerTeam || slots === 0) break;
            const role = targetRole(lot);
            if (!role || covered.has(role) || (lot.overseas && !overseas)) continue;
            const expected = Math.max(lot.reserve, Math.min(lot.prior.median, ceilings[teamIndex]));
            const reserve = cfg.minBid * Math.max(0, cfg.minSquad - (cfg.maxSquad - slots) - 1);
            if (expected + reserve > purse) continue;
            selected.add(lot.id);
            covered.add(role);
            primary.set(role, { lot, expected });
            purse -= expected;
            slots--;
            if (lot.overseas) overseas--;
          }
          // Insurance can replace a selected player for the same department. It is not another vacancy.
          const insured = new Set<string>();
          for (const { lot, ceilings } of ranked) {
            if (selected.size >= round.maxRequestsPerTeam) break;
            const role = targetRole(lot);
            const replaced = role ? primary.get(role) : undefined;
            if (!role || role === "xii-upgrade" || !replaced || insured.has(role) || selected.has(lot.id)) continue;
            const expected = Math.max(lot.reserve, Math.min(lot.prior.median, ceilings[teamIndex]));
            const reserve = cfg.minBid * Math.max(0, cfg.minSquad - (cfg.maxSquad - slots));
            if (expected + reserve > purse + replaced.expected ||
                (lot.overseas && overseas + Number(replaced.lot.overseas) < 1)) continue;
            selected.add(lot.id);
            insured.add(role);
          }
        } else {
          // Give distinct open departments a request before taking insurance for the same role.
          for (const { lot } of ranked) {
            if (selected.size >= round.maxRequestsPerTeam) break;
            const mandate = mandateFit(team, lot);
            if (!mandate || covered.has(mandate.id)) continue;
            selected.add(lot.id);
            covered.add(mandate.id);
          }
          for (const { lot } of ranked) {
            if (selected.size >= round.maxRequestsPerTeam) break;
            if (mandateFit(team, lot) || lot.groups.some((group) => (st[team].need[group] ?? 0) > 0)) selected.add(lot.id);
          }
        }
        if (!selected.size) return;
        requests[team] = [...selected];
        nominated[team] = [...new Set([...(nominated[team] ?? []), ...selected])];
        for (const id of selected) accepted.add(id);
      });
      const calls: NominationRoundResult["calls"] = [];
      for (const lot of shuffle(pool.filter((candidate) => accepted.has(candidate.id)), r)) {
        if (!TEAMS.some((team) => st[team].squad < cfg.maxSquad)) break;
        const prior = sales.findIndex((sale) => sale.id === lot.id);
        if (prior >= 0) sales.splice(prior, 1);
        auctionLot(lot, pos++, 0, 1, "accelerated");
        calls.push({ ...sales[sales.length - 1], callType: prior >= 0 ? "recall" : "fresh" });
      }
      nominationRounds.push({ pool: round.pool, requests, eligibleLots: pool.map((lot) => lot.id), calls });
    }
    for (const id of remaining) sales.push({ id, team: null, price: null, bidders: 0, position: -1, posInSet: 0, setSize: 0, round: "unpresented" });
    return { nominationRounds, nominated, sales, teams: Object.fromEntries(TEAMS.map((t) => [t, { purse: st[t].purse, squad: st[t].squad, overseas: st[t].overseas, bought: st[t].bought }])) as RunResult["teams"], violations: validate(lots, start, cfg, sales, st) };
  }
  if (cfg.regularThrough != null) {
    // Nominations: each franchise lists the players it values most right now (it has to want to bid on them).
    // Pool: never called, plus unsold in the regular rounds or in the results already recorded (recalls).
    const pool = lots.filter((l) => remaining.has(l.id) || sales.some((s) => s.id === l.id && (s.round === "main" || s.round === "observed") && s.team === null));
    const vals = pool.map((l) => values(l, true));
    const nominated = new Set<number>(), byTeam: Partial<Record<TeamCode, number[]>> = {};
    TEAMS.forEach((t, ti) => {
      const k = Math.min(cfg.nominationsPerTeam ?? Infinity, 2 * Math.max(0, cfg.maxSquad - st[t].squad));
      pool.map((l, i) => ({ id: l.id, v: vals[i][ti] })).filter((x) => x.v > 0).sort((a, b) => b.v - a.v).slice(0, k).forEach((x) => { nominated.add(x.id); (byTeam[t] ??= []).push(x.id); });
    });
    for (const l of pool) {
      const prior = sales.findIndex((s) => s.id === l.id);
      if (!nominated.has(l.id)) { if (prior < 0) { remaining.delete(l.id); sales.push({ id: l.id, team: null, price: null, bidders: 0, position: -1, posInSet: 0, setSize: 0, round: "unpresented" }); } continue; }
      if (!TEAMS.some((t) => st[t].squad < cfg.maxSquad)) { if (prior < 0) { remaining.delete(l.id); sales.push({ id: l.id, team: null, price: null, bidders: 0, position: -1, posInSet: 0, setSize: 0, round: "unpresented" }); } continue; }
      if (prior >= 0) sales.splice(prior, 1); // one row per player: the accelerated result replaces the main-round unsold
      auctionLot(l, pos++, 0, 1, "accelerated");
    }
    return { nominated: byTeam, sales, teams: Object.fromEntries(TEAMS.map((t) => [t, { purse: st[t].purse, squad: st[t].squad, overseas: st[t].overseas, bought: st[t].bought }])) as RunResult["teams"], violations: validate(lots, start, cfg, sales, st) };
  }
  // shortcut: one accelerated pass over unsold players in list order; the real list is picked by franchises.
  if (cfg.accelerated) {
    const unsold = sales.filter((s) => s.round === "main" && s.team === null).map((s) => byId.get(s.id)!);
    for (const l of unsold) {
      if (!TEAMS.some((t) => st[t].squad < cfg.maxSquad)) break;
      const i = sales.findIndex((s) => s.id === l.id && s.round === "main");
      const before = sales.length;
      if (auctionLot(l, pos++, 0, 1, "accelerated")) sales.splice(i, 1); else sales.splice(before, 1); // keep one row per player
    }
  }
  return { sales, teams: Object.fromEntries(TEAMS.map((t) => [t, { purse: st[t].purse, squad: st[t].squad, overseas: st[t].overseas, bought: st[t].bought }])) as RunResult["teams"], violations: validate(lots, start, cfg, sales, st) };
}

/** Stated assumption: a team weighs at most this many other candidates for the same priority when deciding to wait. */
const WAIT_CANDIDATES = 8;
const CANDS = new WeakMap<Lot[], Map<string, Lot[]>>();
/** Candidates for each team's priority ("CSK|CSK-01"), best fit first. Static, so built once. */
function candidatesOf(lots: Lot[]) {
  let m = CANDS.get(lots);
  if (!m) {
    m = new Map();
    for (const l of lots) for (const [t, ms] of Object.entries(l.mandate ?? {})) for (const x of ms ?? []) { const k = `${t}|${x.id}`; (m.get(k) ?? m.set(k, []).get(k)!).push(l); }
    for (const [k, ls] of m) { const id = k.split("|")[1], t = k.split("|")[0] as TeamCode; ls.sort((a, b) => (b.mandate![t]!.find((x) => x.id === id)!.w) - (a.mandate![t]!.find((x) => x.id === id)!.w)); m.set(k, ls.slice(0, WAIT_CANDIDATES + 1)); }
    CANDS.set(lots, m);
  }
  return m;
}
const ALTS = new WeakMap<Lot[], Map<number, Map<string, number[]>>>();
/** Comparable players per role: same need group, prior value at least 80% of this player's. Static, so built once. */
function altsOf(lots: Lot[]) {
  let m = ALTS.get(lots);
  if (!m) {
    m = new Map(lots.map((l) => [l.id, new Map(l.groups.map((g) => [g, lots.filter((o) => o.id !== l.id && o.groups.includes(g) && o.prior.median >= 0.8 * l.prior.median).map((o) => o.id)]))]));
    ALTS.set(lots, m);
  }
  return m;
}
function shuffle<T>(a: T[], r: () => number) { const b = a.slice(); for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; } return b; }

/** Hard constraints every published run must pass. */
export function validate(lots: Lot[], start: TeamStart[], cfg: Config, sales: Sale[], st: Record<TeamCode, { purse: number; squad: number; overseas: number }>): string[] {
  const out: string[] = [];
  const byId = new Map(lots.map((l) => [l.id, l]));
  const seen = new Set<number>();
  const spend: Record<string, number> = {};
  for (const s of sales) {
    if (seen.has(s.id)) out.push(`player ${s.id} auctioned twice`); seen.add(s.id);
    const l = byId.get(s.id);
    if (!l) { out.push(`unknown player ${s.id}`); continue; }
    if (s.team && s.price != null) {
      if (s.round !== "observed" && s.price < l.reserve) out.push(`player ${s.id} sold below reserve`);
      spend[s.team] = (spend[s.team] ?? 0) + s.price;
    }
  }
  for (const t of start) {
    const e = st[t.team];
    if (e.purse < 0) out.push(`${t.team} overspent`);
    if (Math.abs(t.purse - (spend[t.team] ?? 0) - e.purse) > 1e-6) out.push(`${t.team} purse does not reconcile`);
    if (e.squad > cfg.maxSquad) out.push(`${t.team} squad over ${cfg.maxSquad}`);
    if (e.overseas > cfg.maxOverseas) out.push(`${t.team} overseas over ${cfg.maxOverseas}`);
  }
  return out;
}

/** Presentation odds per player from presentation-mode runs. The three outcomes (sold, presented unsold, not presented)
 *  add to 1; recalled = presented in the nomination rounds; nominationIntent = share of runs each franchise nominated him.
 *  Model frequencies from simulated events, not calibrated probabilities. */
export interface PresentationOdds {
  srNo: number; accelerated: boolean; presented: number; notPresented: number; sold: number;
  presentedUnsold: number; soldIfPresented: number | null; recalled: number;
  nominationIntent: Partial<Record<TeamCode, number>>;
  nominationRoundOdds?: { round: number; freshCalled: number; recallCalled: number;
    soldInRound: number; soldIfCalled: number | null }[];
}
export function presentationOdds(lots: Lot[], start: TeamStart[], cfg: Config, observed: Observed[] = []): { valid: number; players: PresentationOdds[] } {
  if (cfg.regularThrough == null) throw new Error("presentationOdds needs presentation mode (regularThrough)");
  const r = rng(cfg.seed);
  const acc = new Map(lots.map((l) => [l.id, { sold: 0, unsold: 0, unpresented: 0, recalled: 0,
    intent: {} as Partial<Record<TeamCode, number>>,
    rounds: cfg.nominationRounds?.map(() => ({ fresh: 0, recall: 0, sold: 0 })) }]));
  let valid = 0;
  for (let i = 0; i < cfg.runs; i++) {
    const res = runOnce(lots, start, cfg, r, observed);
    if (res.violations.length) continue;
    valid++;
    for (const x of res.sales) {
      const a = acc.get(x.id); if (!a) continue;
      if (x.round === "unpresented") a.unpresented++; else if (x.team) a.sold++; else a.unsold++;
      if (!res.nominationRounds && x.round === "accelerated") a.recalled++;
    }
    const recalled = new Set<number>();
    res.nominationRounds?.forEach((round, i) => {
      for (const call of round.calls) {
        const count = acc.get(call.id)?.rounds?.[i];
        if (!count) continue;
        count[call.callType]++;
        if (call.team) count.sold++;
        if (call.callType === "recall") recalled.add(call.id);
      }
    });
    for (const id of recalled) acc.get(id)!.recalled++;
    for (const [t, ids] of Object.entries(res.nominated ?? {})) for (const id of ids ?? []) { const a = acc.get(id); if (a) a.intent[t as TeamCode] = (a.intent[t as TeamCode] ?? 0) + 1; }
  }
  const q = (n: number) => Math.round((n / Math.max(1, valid)) * 1000) / 1000;
  const players = lots.map((l) => {
    const a = acc.get(l.id)!, presented = valid - a.unpresented;
    return { srNo: l.id, accelerated: l.id > cfg.regularThrough!, presented: q(presented), notPresented: q(a.unpresented), sold: q(a.sold), presentedUnsold: q(a.unsold),
      soldIfPresented: presented ? Math.round((a.sold / presented) * 1000) / 1000 : null, recalled: q(a.recalled),
      nominationIntent: Object.fromEntries(Object.entries(a.intent).map(([t, n]) => [t, q(n ?? 0)])) as Partial<Record<TeamCode, number>>,
      nominationRoundOdds: a.rounds?.map(({ fresh, recall, sold }, i) => ({
        round: i + 1, freshCalled: q(fresh), recallCalled: q(recall), soldInRound: q(sold),
        soldIfCalled: fresh + recall > 0 ? sold / (fresh + recall) : null,
      })) };
  });
  for (const p of players) if (valid && Math.abs(p.sold + p.presentedUnsold + p.notPresented - 1) > 0.002) throw new Error(`presentation outcomes do not add up for #${p.srNo}`);
  return { valid, players };
}

