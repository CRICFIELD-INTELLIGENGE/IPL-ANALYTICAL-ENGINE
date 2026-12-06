// Scout Lab 3.0 engine: pure functions over the official auction registry and the verified 2027 squads.
// No I/O here (service.ts loads and caches), so every number can be unit-tested and traced.
//
// Franchise Fit Index (FFI) = weighted mean of the components that have evidence:
//   need 30 (official retention departures), impact 30 (squad optimizer increment),
//   form 20 (12-month percentiles in the pool), pressure 20 (Pressure Reliability percentile).
// Missing components are dropped and the weights renormalised. They are never filled with a neutral value.
// No evidence component at all (need only) = "insufficient": no score.
// Feasibility (slots, overseas, purse, sold) is separate and never changes the FFI.

import { percentileRanks } from "../scout/scout-service";
import { needGroups, ROLE_OF, type RegistryPlayer } from "../auction-2027/registry";

export const TEAMS = ["CSK", "DC", "GT", "KKR", "LSG", "MI", "PBKS", "RCB", "RR", "SRH"] as const;
export type Team = (typeof TEAMS)[number];
export type IdentityClass = "verified" | "high_confidence" | "ambiguous" | "unmatched";
export type ComponentKey = "need" | "impact" | "form" | "pressure";
export const WEIGHTS: Record<ComponentKey, number> = { need: 30, impact: 30, form: 20, pressure: 20 };
export const FORM_GATE = { battingInnings: 5, bowlingBalls: 60 }; // 12-month window
/** Role groups a candidate is recruited for (the retention room also has "bowler" = style pending, and "unknown"). */
export const ROLE_GROUPS = ["batter", "wicketkeeper", "all-rounder", "pace", "spin"];

export interface TeamState {
  team: Team; slots: number; overseasSlots: number; retained: number;
  purseLakh: number | null; purseStatus: string; purseSource: string | null;
  needs: { role: string; remaining: number; departures: number; priority: string }[];
}
export interface Component { key: ComponentKey; weight: number; score: number | null; detail: string; source: string }
export interface Ffi { score: number | null; status: "full" | "partial" | "insufficient"; components: Component[]; coverage: string }
export interface Feasibility { status: "feasible" | "blocked" | "unverified"; reasons: string[] }
export interface PlayerScores { form: { score: number; basis: string } | null; pressure: { score: number; basis: string } | null; formReason: string; pressureReason: string }

/** Identity class from the evidence the registry build stored. Never from name similarity. */
export function identityClass(p: RegistryPlayer): IdentityClass {
  const id = p.identity;
  if (id.status === "unmatched") return "unmatched";
  if (id.status !== "matched") return "ambiguous";
  if (id.method.startsWith("reviewed:")) return "verified";
  const supports = id.evidence.filter((e) => e.supports === true).length;
  const conflicts = id.evidence.filter((e) => e.supports === false).length;
  // A source-id link (Cricbuzz profile id) or three independent agreeing fields with no contradiction.
  return conflicts === 0 && (/cricbuzz_profile/.test(id.method) || supports >= 3) ? "verified" : "high_confidence";
}

const roleOf = (p: RegistryPlayer) => ROLE_OF[p.specialism];
const usesBat = (p: RegistryPlayer) => roleOf(p) !== "BOWL";
const usesBowl = (p: RegistryPlayer) => roleOf(p) === "BOWL" || roleOf(p) === "AR";
const r1 = (v: number) => Math.round(v * 10) / 10;

/** Pool-relative form and pressure scores (0-100 percentiles). Players below a gate get no score. */
export function playerScores(players: RegistryPlayer[]): Map<number, PlayerScores> {
  const w = (p: RegistryPlayer) => p.form?.windows.season1;
  const batOk = (p: RegistryPlayer) => usesBat(p) && (w(p)?.batting.innings ?? 0) >= FORM_GATE.battingInnings;
  const bowlOk = (p: RegistryPlayer) => usesBowl(p) && (w(p)?.bowling.balls ?? 0) >= FORM_GATE.bowlingBalls;
  const rpi = percentileRanks(players.map((p) => (batOk(p) ? w(p)!.batting.runs / w(p)!.batting.innings : null)), "higher");
  const sr = percentileRanks(players.map((p) => (batOk(p) ? w(p)!.batting.strikeRate : null)), "higher");
  const eco = percentileRanks(players.map((p) => (bowlOk(p) ? w(p)!.bowling.economy : null)), "lower");
  const wk = percentileRanks(players.map((p) => (bowlOk(p) ? (24 * w(p)!.bowling.wickets) / w(p)!.bowling.balls : null)), "higher");
  const pri = (role: "batting" | "bowling") => players.map((p) => {
    const x = p.pressure.status === "computed" ? p.pressure[role] : null;
    return x?.status === "qualified" && (role === "batting" ? usesBat(p) : usesBowl(p)) ? x.adjustedPer100 : null;
  });
  const priBat = percentileRanks(pri("batting"), "higher"), priBowl = percentileRanks(pri("bowling"), "higher");
  const out = new Map<number, PlayerScores>();
  players.forEach((p, i) => {
    const parts: [string, number][] = [];
    if (rpi[i] != null) parts.push([`runs/inns P${rpi[i]}`, rpi[i]!], [`SR P${sr[i]}`, sr[i]!]);
    if (eco[i] != null) parts.push([`economy P${eco[i]}`, eco[i]!], [`wkts/24 balls P${wk[i]}`, wk[i]!]);
    const pparts: [string, number][] = [];
    if (priBat[i] != null) pparts.push([`batting PRI P${priBat[i]}`, priBat[i]!]);
    if (priBowl[i] != null) pparts.push([`bowling PRI P${priBowl[i]}`, priBowl[i]!]);
    const mean = (xs: [string, number][]) => r1(xs.reduce((s, x) => s + x[1], 0) / xs.length);
    const formReason = !p.form ? "No linked T20 record" : `Below the 12-month sample gate (${FORM_GATE.battingInnings} innings batting / ${FORM_GATE.bowlingBalls} balls bowling)`;
    const pressureReason = p.pressure.status !== "computed" ? p.pressure.reason : "Below the Pressure Reliability gate (120 pressure balls, 10 matches) in this role";
    out.set(p.listSrNo, {
      form: parts.length ? { score: mean(parts), basis: parts.map((x) => x[0]).join(", ") } : null,
      pressure: pparts.length ? { score: mean(pparts), basis: pparts.map((x) => x[0]).join(", ") } : null,
      formReason, pressureReason,
    });
  });
  return out;
}

/** Need score for one team: 100 if the role group was emptied, else the share of the group that departed. */
export function needScore(p: RegistryPlayer, t: TeamState): { score: number; detail: string } {
  let best = { score: 0, detail: `${t.team} lost nobody in ${needGroups(p).filter((x) => x !== "bowler").join("/") || "this role"} at retention` };
  // "bowler" is the retention room's bowling-style-pending placeholder, not a role a candidate is bought for.
  for (const g of needGroups(p).filter((x) => x !== "bowler")) {
    const n = t.needs.find((x) => x.role === g);
    if (!n || n.departures === 0) continue;
    const score = n.priority === "high" ? 100 : Math.round((100 * n.departures) / (n.departures + n.remaining));
    if (score > best.score) best = { score, detail: `${g}: ${n.departures} departed, ${n.remaining} remain${n.priority === "high" ? " (group empty)" : ""}` };
  }
  return best;
}

const fitRow = (p: RegistryPlayer, team: string) => p.fit?.teams.find((x) => x.team === team) ?? null;
/** Reference for the impact scale: 95th percentile of positive increments over all player-team pairs. */
export function impactReference(players: RegistryPlayer[]): number {
  const xs = players.flatMap((p) => p.fit?.teams.map((t) => t.rawRunsPerMatch ?? t.runsPerMatch) ?? []).filter((x) => x > 0).sort((a, b) => a - b);
  return xs.length ? xs[Math.min(xs.length - 1, Math.floor(0.95 * xs.length))] : 1;
}

export function ffiFor(p: RegistryPlayer, t: TeamState, s: PlayerScores, impactRef: number): Ffi {
  const need = needScore(p, t);
  const fr = fitRow(p, t.team);
  const inc = fr ? (fr.rawRunsPerMatch ?? fr.runsPerMatch) : null;
  const components: Component[] = [
    { key: "need", weight: WEIGHTS.need, score: need.score, detail: need.detail, source: "Official 2027 retentions (verified)" },
    { key: "impact", weight: WEIGHTS.impact, score: inc == null ? null : Math.round(Math.min(100, (100 * Math.max(0, inc)) / impactRef)),
      detail: inc == null ? "No IPL rating: squad impact not measured" : `${inc > 0 ? "+" : ""}${inc.toFixed(2)} runs/match to ${t.team}'s best XII${fr!.replaces.length ? `, replaces ${fr!.replaces.join(", ")}` : ""}`,
      source: "Squad optimizer on the 2027 retained squad" },
    { key: "form", weight: WEIGHTS.form, score: s.form?.score ?? null, detail: s.form?.basis ?? s.formReason, source: "Registry 12-month window, pool percentiles" },
    { key: "pressure", weight: WEIGHTS.pressure, score: s.pressure?.score ?? null, detail: s.pressure?.basis ?? s.pressureReason, source: "Pressure Reliability snapshot, pool percentiles" },
  ];
  const have = components.filter((c) => c.score != null);
  if (!have.some((c) => c.key !== "need")) return { score: null, status: "insufficient", components, coverage: "Only the role need is known: no performance evidence" };
  const wsum = have.reduce((s, c) => s + c.weight, 0);
  const score = Math.round(have.reduce((s, c) => s + c.weight * c.score!, 0) / wsum);
  return { score, status: have.length === 4 ? "full" : "partial", components, coverage: `${have.length}/4 components (${have.map((c) => c.key).join(", ")}); weights renormalised over these` };
}

export function feasibility(p: RegistryPlayer, t: TeamState, auction?: { status: string; team?: string | null }): Feasibility {
  const reasons: string[] = [];
  if (auction && ["sold", "withdrawn"].includes(auction.status)) reasons.push(auction.status === "sold" ? `Sold${auction.team ? ` to ${auction.team}` : ""}` : "Withdrawn");
  if (t.slots <= 0) reasons.push(`${t.team} has no squad slots left`);
  if (p.overseas && t.overseasSlots <= 0) reasons.push(`${t.team} has no overseas slot left`);
  if (t.purseLakh != null && p.reservePriceLakh > t.purseLakh) reasons.push(`Reserve ₹${p.reservePriceLakh} L exceeds ${t.team}'s purse ₹${t.purseLakh} L`);
  if (reasons.length) return { status: "blocked", reasons };
  if (t.purseLakh == null) return { status: "unverified", reasons: [`${t.team}'s auction purse is not verified`] };
  return { status: "feasible", reasons: [`${t.slots} slots, ${t.overseasSlots} overseas, purse ₹${t.purseLakh} L`] };
}

export type Verdict = { label: string; statements: { text: string; source: string }[] };
export function verdict(p: RegistryPlayer, t: TeamState, f: Ffi, fe: Feasibility, idc: IdentityClass): Verdict {
  const st: Verdict["statements"] = [];
  st.push({ text: `Identity ${idc.replace("_", "-")}${p.identity.registerName ? ` (${p.identity.registerName})` : ""}.`, source: `Registry identity: ${p.identity.method}` });
  for (const c of f.components) st.push({ text: `${c.key[0].toUpperCase()}${c.key.slice(1)}: ${c.score == null ? "no score" : `${c.score}/100`}. ${c.detail}.`, source: c.source });
  const l10 = p.form?.windows.last10;
  if (l10?.matches) st.push({ text: `Last ${l10.matches}: ${l10.batting.runs} runs${l10.batting.strikeRate != null ? ` at SR ${l10.batting.strikeRate}` : ""}, ${l10.bowling.wickets} wickets${l10.bowling.economy != null ? ` at ${l10.bowling.economy} an over` : ""}.`, source: `Cricsheet, ${l10.from} to ${l10.to}` });
  st.push({ text: `Feasibility: ${fe.status}. ${fe.reasons.join("; ")}.`, source: "Official retentions, purse claims, auction desk" });
  const label = f.status === "insufficient" ? "Insufficient evidence" : fe.status === "blocked" ? "Not feasible"
    : f.score! >= 70 ? "Priority target" : f.score! >= 55 ? "Shortlist" : f.score! >= 40 ? "Depth option" : "Low fit";
  return { label, statements: st };
}

/** Role scarcity: verified departures in a group per evidenced pool candidate who covers it. */
export function scarcity(players: RegistryPlayer[], teams: TeamState[], scores: Map<number, PlayerScores>) {
  return ROLE_GROUPS.map((g) => {
    const demandTeams = teams.filter((t) => t.needs.some((n) => n.role === g && n.departures > 0));
    const departures = demandTeams.reduce((s, t) => s + t.needs.find((n) => n.role === g)!.departures, 0);
    const supply = players.filter((p) => needGroups(p).includes(g));
    const evidenced = supply.filter((p) => { const s = scores.get(p.listSrNo); return !!(s?.form || s?.pressure || p.fit); });
    return { group: g, teamsNeeding: demandTeams.map((t) => t.team), departures, supply: supply.length, evidencedSupply: evidenced.length,
      index: evidenced.length ? Math.round((100 * departures) / evidenced.length) / 100 : null };
  }).sort((a, b) => (b.index ?? 99) - (a.index ?? 99));
}

export interface Target { listSrNo: number; name: string; overseas: boolean; setCode: string; setNo: number; ffi: number; ffiStatus: string; priceLakh: number; priceBasis: "model" | "reserve"; feasibility: string }
/** Plan A/B/C per need group: A = best FFI, B = next two, C = the two cheapest of the next ten with FFI ≥ 40. */
export function strategyPlans(t: TeamState, rows: { p: RegistryPlayer; ffi: Ffi; fe: Feasibility; priceLakh: number; priceBasis: "model" | "reserve" }[]) {
  const needs = [...t.needs].filter((n) => n.departures > 0 && ROLE_GROUPS.includes(n.role)).sort((a, b) => (b.priority === "high" ? 1 : 0) - (a.priority === "high" ? 1 : 0) || b.departures / (b.departures + b.remaining) - a.departures / (a.departures + a.remaining));
  const used = new Set<number>();
  return needs.map((n) => {
    const pool = rows.filter((r) => r.fe.status !== "blocked" && r.ffi.score != null && needGroups(r.p).includes(n.role) && !used.has(r.p.listSrNo))
      .sort((a, b) => b.ffi.score! - a.ffi.score! || a.p.listSrNo - b.p.listSrNo);
    const toT = (r: (typeof rows)[number]): Target => ({ listSrNo: r.p.listSrNo, name: r.p.displayName, overseas: r.p.overseas, setCode: r.p.setCode, setNo: r.p.setNo, ffi: r.ffi.score!, ffiStatus: r.ffi.status, priceLakh: r.priceLakh, priceBasis: r.priceBasis, feasibility: r.fe.status });
    const a = pool.slice(0, 1), b = pool.slice(1, 3);
    const c = pool.slice(3, 13).filter((r) => r.ffi.score! >= 40).sort((x, y) => x.priceLakh - y.priceLakh || y.ffi.score! - x.ffi.score!).slice(0, 2);
    [...a, ...b, ...c].forEach((r) => used.add(r.p.listSrNo));
    return { need: n.role, departures: n.departures, remaining: n.remaining, priority: n.priority, planA: a.map(toT), planB: b.map(toT), planC: c.map(toT) };
  });
}
