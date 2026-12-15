// Franchise Recruitment DNA and Core Protection: joins the facts in franchise-dna.json (built by
// scripts/auction-2027/build-franchise-dna.ts) and reported-links.json with the live auction plan.
// Connections are evidence shown beside a player, not inputs to price: the 2026 backtest below found
// no reliable lift from them, so the valuation engine does not use them.
import fs from "node:fs";
import path from "node:path";
import { getRegistry, registryPath } from "./registry";
import { teamPlans } from "../auction-plan/plan";

type Kind = "former-ipl" | "sister-league" | "auction-buyer" | "bid" | "underbidder" | "home-state" | "trial";
export interface Connection { team: string; kind: Kind; detail: string; basis: "record" | "commentary" | "reported"; url?: string; when?: string }
interface DnaPlayer {
  listSrNo: number; linked: boolean;
  ipl: { team: string; seasons: string[]; matches: number }[];
  network: { team: string; comp: string; club: string; seasons: string[]; matches: number }[];
  auctions: { season: number; team: string; lakh: number | null }[];
  bids: { season: number; winner: string; priceLakh: number; bidders: string[]; underbidder: string | null }[];
  home: string[];
}
interface CorePlayer { player: string; xiRole: string; status: string; overseas: boolean; group: string | null; backups: string[]; mandates: string[]; lastT20: string | null; t20Last365: number | null }
interface DnaFile { registryVersion: string; cutoff: string; builtAt: string; sources: Record<string, string>; players: DnaPlayer[]; core: { team: string; players: CorePlayer[] }[] }
interface Link { listSrNo: number; team: string; kind: string; status: string; when: string; detail: string; source: string; url: string; published: string }
interface BidsFile { auctions: { season: number; source: string; lots: { player: string; winner: string; priceLakh: number; bidders: string[]; underbidder: string | null }[] }[] }

// Mandate gap type -> recruitment category. "Franchise continuity" is not a gap type: it is flagged per target from connections.
export const CATEGORY: Record<string, string> = {
  "Starting XI hole": "First-XI improvement", "Performance gap": "First-XI improvement", "Replacement gap": "First-XI improvement",
  "Backup gap": "Core protection", "Availability gap": "Core protection",
  "Matchup gap": "Tactical flexibility", "Combination gap": "Tactical flexibility",
  "Succession gap": "Succession planning", "Development gap": "Developmental investment",
};
const CATEGORIES = ["First-XI improvement", "Core protection", "Tactical flexibility", "Succession planning", "Developmental investment"];
const NETWORK_COMP: Record<string, string> = { sa20: "SA20", ilt20: "ILT20", mlc: "MLC", cpl: "CPL" };
const cr = (l: number | null) => (l == null ? "?" : l >= 100 ? `₹${(l / 100).toFixed(2).replace(/\.?0+$/, "")} Cr` : `₹${l} L`);

const read = <T>(f: string): T | null => { const fp = path.join(path.dirname(registryPath()), f); return fs.existsSync(fp) ? (JSON.parse(fs.readFileSync(fp, "utf8")) as T) : null; };

export function connectionsOf(p: DnaPlayer, links: Link[]): Connection[] {
  const c: Connection[] = [];
  for (const i of p.ipl) c.push({ team: i.team, kind: "former-ipl", basis: "record", detail: `${i.matches} IPL match${i.matches === 1 ? "" : "es"} (${i.seasons.join(", ")})` });
  for (const n of p.network) c.push({ team: n.team, kind: "sister-league", basis: "record", detail: `${n.club}, ${NETWORK_COMP[n.comp] ?? n.comp} ${n.seasons.join(", ")} (${n.matches} matches)` });
  for (const a of p.auctions) c.push({ team: a.team, kind: "auction-buyer", basis: "record", detail: `Bought at the ${a.season} auction for ${cr(a.lakh)}` });
  for (const b of p.bids) for (const t of b.bidders) if (t !== b.winner) c.push({ team: t, kind: t === b.underbidder ? "underbidder" : "bid", basis: "commentary", when: String(b.season),
    detail: t === b.underbidder ? `Last rival bidder in ${b.season}; ${b.winner} won at ${cr(b.priceLakh)}` : `Bid in ${b.season}; ${b.winner} won at ${cr(b.priceLakh)}` });
  for (const h of p.home) c.push({ team: h, kind: "home-state", basis: "record", detail: "Plays for the franchise's home state association" });
  for (const l of links.filter((x) => x.listSrNo === p.listSrNo)) c.push({ team: l.team, kind: "trial", basis: "reported", url: l.url, when: l.when, detail: `${l.detail} (${l.source}, ${l.published})` });
  return c;
}

let memo: { key: string; snap: ReturnType<typeof build> } | null = null;
export function franchiseDnaSnapshot() {
  const reg = getRegistry(), dna = read<DnaFile>("franchise-dna.json");
  if (!reg || !dna) return null;
  const plans = teamPlans();
  const key = `${reg.version}|${dna.builtAt}|${plans.key}`;
  if (memo?.key !== key) memo = { key, snap: build(dna, plans) };
  return memo.snap;
}

function build(dna: DnaFile, plans: ReturnType<typeof teamPlans>) {
  const links = read<{ links: Link[]; coverage: string; reviewedAt: string }>("reported-links.json");
  const bids = read<BidsFile>("auction-bids.json");
  const reg = getRegistry()!;
  const name = new Map(reg.players.map((p) => [p.listSrNo, p.displayName]));
  // Players added after the DNA file was built have no recorded connections yet; they still get an entry.
  const known = new Set(dna.players.map((p) => p.listSrNo));
  const players = [...dna.players.map((p) => ({ listSrNo: p.listSrNo, linked: p.linked, connections: connectionsOf(p, links?.links ?? []) })),
    ...reg.players.filter((p) => !known.has(p.listSrNo)).map((p) => ({ listSrNo: p.listSrNo, linked: false, connections: [] as ReturnType<typeof connectionsOf> }))];
  const conBy = new Map(players.map((p) => [p.listSrNo, p.connections]));

  const teams = Object.entries(plans.byTeam).map(([team, plan]) => {
    // Recruitment DNA from the last two auctions' bidding (commentary-parsed, see auction-bids.json).
    const lots = (bids?.auctions ?? []).flatMap((a) => a.lots.map((l) => ({ ...l, season: a.season })));
    const bidOn = lots.filter((l) => l.bidders.includes(team));
    const won = lots.filter((l) => l.winner === team);
    const lost = lots.filter((l) => l.underbidder === team);
    const spend = won.reduce((s, l) => s + l.priceLakh, 0);
    const big = [...won].sort((a, b) => b.priceLakh - a.priceLakh).slice(0, 3).map((l) => `${l.player} ${cr(l.priceLakh)} (${l.season})`);
    const missed = [...lost].sort((a, b) => b.priceLakh - a.priceLakh).slice(0, 3).map((l) => `${l.player} to ${l.winner} ${cr(l.priceLakh)} (${l.season})`);

    const categories = CATEGORIES.map((category) => {
      const ms = plan.mandates.filter((m) => m.status === "open" && (CATEGORY[m.req.gapType] ?? "First-XI improvement") === category);
      return { category, mandates: ms.map((m) => m.req.mandateId), budgetLakh: ms.reduce((s, m) => s + (m.budget?.recommended ?? 0), 0) };
    });
    const totalBudget = categories.reduce((s, c) => s + c.budgetLakh, 0);
    const continuity = plan.mandates.filter((m) => m.status === "open").flatMap((m) => m.plans.slice(0, 3).map((c, i) => ({ mandateId: m.req.mandateId, plan: "ABC"[i], srNo: c.srNo, name: c.name,
      links: (conBy.get(c.srNo) ?? []).filter((x) => x.team === team).map((x) => x.kind) }))).filter((x) => x.links.length);

    const core = (dna.core.find((c) => c.team === team)?.players ?? []).map((p) => ({ ...p,
      cover: p.backups.length ? "backup in squad" : p.mandates.length ? "auction mandate" : "exposed" as const }));
    return {
      team,
      dna: { lotsBidOn: bidOn.length, bought: won.length, spendLakh: spend, lostAsLastRival: lost.length, biggestBuys: big, biggestMisses: missed },
      categories: categories.map((c) => ({ ...c, share: totalBudget ? c.budgetLakh / totalBudget : 0 })),
      continuity, core,
    };
  });

  return {
    meta: {
      registryVersion: dna.registryVersion, builtAt: dna.builtAt, sources: dna.sources,
      linksCoverage: links?.coverage ?? "none", linksReviewedAt: links?.reviewedAt ?? null,
      backtest: "2026 auction, 77 sold lots: a team that had bought the player at an earlier auction won him again in 7 of 37 cases (19%; chance 21%). A 2025 bidder won him in 5 of 13 (38%; chance 24%, sample too small). Connections are shown as evidence and do not change prices.",
    },
    categories: CATEGORIES, players, teams,
    names: Object.fromEntries(players.filter((p) => p.connections.length).map((p) => [p.listSrNo, name.get(p.listSrNo)])),
  };
}
