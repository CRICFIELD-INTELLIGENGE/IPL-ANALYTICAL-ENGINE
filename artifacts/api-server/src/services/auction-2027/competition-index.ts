// Recruitment Competition Index: demand for every tactical role, player and auction set across the ten franchises.
// Built only from the canonical engine (auction plan mandates, role matrix, Nexus purse/slots and simulated buyers),
// so it agrees with every other auction page. Levels are rules on those inputs, not new estimates.
import fs from "node:fs";
import path from "node:path";
import { getRegistry, registryPath } from "./registry";
import { classificationState } from "./classification";
import { buildState, ctx as planCtx, originalPlanA, teamPlans } from "../auction-plan/plan";
import type { Requirement } from "../auction-plan/requirement";
import { marketFor, MIN_BID } from "../auction-nexus/market";

export type Level = "primary" | "secondary" | "backup" | "opportunistic" | "covered" | "blocked" | "unknown" | "none";
export const LEVELS: Level[] = ["primary", "secondary", "backup", "opportunistic", "covered", "blocked", "unknown", "none"];
const WEIGHT: Record<Level, number> = { primary: 3, secondary: 2, backup: 1, opportunistic: 0.5, covered: 0, blocked: 0, unknown: 0, none: 0 };
export const DEFINITIONS: Record<Level, string> = {
  primary: "Plan A for an open P0 or P1 priority.",
  secondary: "Plan B or C for an open priority, or Plan A for a P2.",
  backup: "Suits an open priority (fit 50+) but is not in the team's Plan A–C.",
  opportunistic: "No open priority he suits, yet the team buys him in 10%+ of simulated auctions.",
  covered: "The team has no open need in his role group.",
  blocked: "The team cannot take him: no squad slot, no overseas slot, or his reserve would leave too little purse to fill the squad at base price.",
  unknown: "He has an open-need role but no linked match record, so his fit cannot be scored.",
  none: "Open need in his role group, but he does not suit it (fit under 50).",
};
const OPP_SHARE = 0.1;

type NexusTeam = { team: string; purseLakh: number; slots: number; overseasSlots: number; need: Record<string, number> };
type NexusFile = { version: string; teams: NexusTeam[]; players: { id: number; groups?: string[] }[] };

/** One readable tactical role per mandate, so different teams' mandates for the same job share a heatmap row. */
export function roleKey(r: Requirement): string {
  if (r.discipline === "wk") return "Wicketkeeper";
  if (r.discipline === "bat") return ({ opener: "Opener", top: "Top order", middle: "Middle order", finisher: "Finisher" } as const)[r.bat ?? "middle"] ?? "Middle order";
  if (r.discipline === "ar") return r.bowl === "spin" ? "Spin all-rounder" : r.bowl === "pace" ? "Pace all-rounder" : r.bat === "finisher" ? "Finishing all-rounder" : "All-rounder";
  if (r.bowl === "spin") return ({ leg: "Leg-spin", wrist: "Wrist spin", off: "Off-spin", left: "Left-arm spin" } as const)[r.spin ?? "off"] ?? "Spin";
  const ph = r.phase === "pp" ? "powerplay" : r.phase === "death" ? "death" : r.phase === "mid" ? "middle overs" : "all-phase";
  return `${r.leftArm ? "Left-arm pace" : "Pace"} · ${ph}`;
}

let memo: { key: string; snap: ReturnType<typeof build> } | null = null;
export function competitionSnapshot() {
  const reg = getRegistry(), cls = classificationState();
  const fp = path.join(path.dirname(registryPath()), "nexus.json");
  if (!reg || !cls || !fs.existsSync(fp)) return null;
  const nexus = JSON.parse(fs.readFileSync(fp, "utf8")) as NexusFile;
  const key = `${cls.key}|${nexus.version}`;
  if (memo?.key !== key) memo = { key, snap: build(cls, nexus) };
  return memo.snap;
}

function build(cls: NonNullable<ReturnType<typeof classificationState>>, nexus: NexusFile) {
  const reg = getRegistry()!, plans = teamPlans().byTeam;
  // Genuine first choices (P0/P1, before the clash fix) per team: a player five teams prefer keeps five primary bidders.
  const first = originalPlanA(buildState()), firstBy = new Map<string, Set<number>>();
  for (const [team, reqs] of planCtx().reqs) for (const q of reqs) { const sr = first.get(q.mandateId); if (sr != null && q.priority !== "P2" && q.priority !== "P3") (firstBy.get(team) ?? firstBy.set(team, new Set()).get(team)!).add(sr); }
  const TEAMS = (Object.keys(plans) as (keyof typeof plans)[]).sort();
  const nt = new Map(nexus.teams.map((t) => [t.team, t]));
  const groupsOf = new Map(nexus.players.map((p) => [p.id, p.groups ?? []]));
  const mandateRole = new Map<string, string>();
  for (const p of Object.values(plans)) for (const m of p.mandates) mandateRole.set(m.req.mandateId, roleKey(m.req));

  // ---- player × team
  const players = reg.players.map((p) => {
    const m = marketFor(p), cells = cls.matrix.get(p.listSrNo) ?? [], ev = cls.byId.get(p.listSrNo)!.evidence;
    const groups = groupsOf.get(p.listSrNo) ?? [];
    const byTeam = TEAMS.map((team) => {
      const t = nt.get(team)!, c = cells.find((x) => x.team === team);
      const share = m.buyers.find((b) => b.team === team)?.share ?? 0;
      let level: Level;
      if (t.slots < 1 || (p.overseas && t.overseasSlots < 1) || p.reservePriceLakh > t.purseLakh - MIN_BID * Math.max(0, t.slots - 1)) level = "blocked";
      else if ((c?.plan === "A" && c.priority !== "P2") || firstBy.get(team)?.has(p.listSrNo)) level = "primary";
      else if (c?.plan) level = "secondary";
      else if (c) level = "backup";
      else if (share >= OPP_SHARE) level = "opportunistic";
      else if (groups.length && groups.every((g) => !(t.need[g] > 0))) level = "covered";
      // Sourced (non-Cricsheet) evidence is display-only and cannot produce a fit, so interest stays unknown.
      else level = ev === "profile" || p.sourced ? "unknown" : "none";
      return { team, level, mandateId: c?.mandateId ?? null, priority: c?.priority ?? null, plan: c?.plan ?? null, fit: c?.score ?? null, simShare: Math.round(share * 100) / 100, firstChoice: !!firstBy.get(team)?.has(p.listSrNo) };
    });
    const live = byTeam.filter((x) => WEIGHT[x.level] > 0);
    return { listSrNo: p.listSrNo, name: p.displayName, set: p.setCode, setNo: p.setNo, overseas: p.overseas, reserveLakh: p.reservePriceLakh,
      p50: m.p50, sold: m.sold, pressure: live.reduce((s, x) => s + WEIGHT[x.level], 0), rivals: live.filter((x) => WEIGHT[x.level] >= 2).length, byTeam };
  });

  // ---- tactical role × team, with scarcity (pool players who suit the role vs teams that need it)
  const roles = [...new Set(mandateRole.values())].sort();
  const supply = new Map<string, Set<number>>();
  for (const p of players) for (const c of cls.matrix.get(p.listSrNo) ?? []) {
    const r = mandateRole.get(c.mandateId)!;
    (supply.get(r) ?? supply.set(r, new Set()).get(r)!).add(p.listSrNo);
  }
  const roleRows = roles.map((role) => {
    const byTeam = TEAMS.map((team) => {
      const t = nt.get(team)!, ms = plans[team].mandates.filter((m) => roleKey(m.req) === role);
      const open = ms.filter((m) => m.status === "open").sort((a, b) => a.req.priority.localeCompare(b.req.priority));
      const best = open[0];
      let level: Level;
      if (!ms.length) level = "none";
      else if (!best) level = "covered";
      else if (t.slots < 1 || (best.req.overseas && t.overseasSlots < 1)) level = "blocked";
      else if (/Backup|Availability/.test(best.req.gapType)) level = "backup";
      else level = best.req.priority === "P2" ? "secondary" : "primary";
      return { team, level, mandates: open.map((m) => `${m.req.mandateId} ${m.req.priority}`), budgetLakh: open.reduce((s, m) => s + (m.budget?.recommended ?? 0), 0) };
    });
    const demand = byTeam.filter((x) => ["primary", "secondary", "backup"].includes(x.level)).length;
    const n = supply.get(role)?.size ?? 0;
    return { role, demand, supply: n, scarcity: demand ? (n / demand < 2 ? "scarce" : n / demand < 5 ? "tight" : "deep") : "no demand", byTeam };
  });

  // ---- auction set × team
  const sets = [...new Map(players.map((p) => [p.setNo, p.set])).entries()].sort((a, b) => a[0] - b[0]).map(([setNo, code]) => {
    const inSet = players.filter((p) => p.setNo === setNo);
    const byTeam = TEAMS.map((team) => {
      const cells = inSet.map((p) => ({ p, c: p.byTeam.find((x) => x.team === team)! }));
      const count = (l: Level) => cells.filter((x) => x.c.level === l).length;
      const targets = cells.filter((x) => WEIGHT[x.c.level] >= 2).sort((a, b) => WEIGHT[b.c.level] - WEIGHT[a.c.level]).map((x) => x.p.name);
      return { team, heat: cells.reduce((s, x) => s + WEIGHT[x.c.level], 0), primary: count("primary"), secondary: count("secondary"), backup: count("backup"), opportunistic: count("opportunistic"), blocked: count("blocked"), targets };
    });
    return { setNo, code, players: inSet.length, byTeam };
  });

  return {
    meta: { registryVersion: reg.version, nexusVersion: nexus.version, builtAt: new Date().toISOString(), teams: TEAMS,
      purse: TEAMS.map((t) => ({ team: t, purseLakh: nt.get(t)!.purseLakh, slots: nt.get(t)!.slots, overseasSlots: nt.get(t)!.overseasSlots })),
      note: "Demand levels are rules applied to the auction plan, role matrix and Nexus simulation. Simulated buyer shares are not validated (2026 replay: likely-buyer hit rate 14% vs 17% baseline); they only drive the 'opportunistic' level." },
    definitions: DEFINITIONS, levels: LEVELS, roles: roleRows, players, sets,
  };
}
