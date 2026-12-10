// Usage: CRICFIELD_SCOUT_DB_PATH=<global.db> node --import tsx scripts/auction-2027/build-franchise-dna.ts
// Writes data/auction-2027/franchise-dna.json: for every auction candidate, the franchise connections the records show
// (IPL teams by season, sister-franchise appearances in SA20 / ILT20 / MLC / CPL, auction purchases, bids at the last two
// auctions, home state, reported trials), and for every franchise its retained core with backup cover and recent load.
// Facts only: nothing here is a model estimate. The service (franchise-dna.ts) joins this with the auction plan.
import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";

const API = path.resolve(import.meta.dirname, "..", "..");
const ROOT = path.resolve(API, "..", "..");
const D = (...p: string[]) => JSON.parse(fs.readFileSync(path.join(API, "data", ...p), "utf8"));
const reg = D("auction-2027", "registry.json") as { version: string; cutoff: string; players: { listSrNo: number; displayName: string; firstName: string; surname: string; stateAssociation: string | null; team2026: string | null; overseas: boolean; identity: { cricsheetId: string | null } }[] };
const auctions = D("player-auctions.json") as { season: number; player: string; teamCanonical: string | null; soldLakh: number | null }[];
const bidsFile = D("auction-2027", "auction-bids.json") as { auctions: { season: number; source: string; lots: { player: string; winner: string; priceLakh: number; bidders: string[]; underbidder: string | null }[] }[] };
const linksFile = D("auction-2027", "reported-links.json") as { links: { listSrNo: number; team: string }[] };
const intel = D("retention", "franchise-intelligence-2027.json") as { teams: { team: string; preferredXI: { player: string; role: string; status: string; vacant: boolean; overseas: boolean }[]; mandates: { id: string; priority: string; role: string; gapType: string; replacing: string; deployment: string }[] }[] };
const official = D("retention", "official-2027.json") as { teams: { team: string; retained: string[] }[]; identities: Record<string, { canonicalId?: string; overseas?: boolean; role?: string; bowlingStyle?: string }> };
const roles = D("retention", "squad-roles-2027.json") as { players: Record<string, { role: string; bowlingStyle?: string }> };

const dbPath = process.env.CRICFIELD_SCOUT_DB_PATH ?? path.join(ROOT, "lib", "cricket-data", "global", "warehouse", "global.db");
if (!fs.existsSync(dbPath)) throw new Error(`warehouse not found at ${dbPath} (set CRICFIELD_SCOUT_DB_PATH)`);
const db = new DatabaseSync(dbPath, { readOnly: true });

const TEAMS = ["CSK", "DC", "GT", "KKR", "LSG", "MI", "PBKS", "RCB", "RR", "SRH"] as const;
const IPL: Record<string, string> = {
  "Chennai Super Kings": "CSK", "Delhi Capitals": "DC", "Delhi Daredevils": "DC", "Gujarat Titans": "GT", "Kolkata Knight Riders": "KKR",
  "Lucknow Super Giants": "LSG", "Mumbai Indians": "MI", "Punjab Kings": "PBKS", "Kings XI Punjab": "PBKS", "Royal Challengers Bangalore": "RCB",
  "Royal Challengers Bengaluru": "RCB", "Rajasthan Royals": "RR", "Sunrisers Hyderabad": "SRH",
};
// Sister franchises: same owner group as the IPL team (public ownership, not inferred). The Hundred is not in the warehouse.
const NETWORK: Record<string, string> = {
  "MI Cape Town": "MI", "MI Emirates": "MI", "MI New York": "MI", "Joburg Super Kings": "CSK", "Texas Super Kings": "CSK",
  "Abu Dhabi Knight Riders": "KKR", "Los Angeles Knight Riders": "KKR", "Trinbago Knight Riders": "KKR", "Pretoria Capitals": "DC",
  "Dubai Capitals": "DC", "Paarl Royals": "RR", "Barbados Royals": "RR", "Sunrisers Eastern Cape": "SRH", "Durban's Super Giants": "LSG", "St Lucia Kings": "PBKS",
};
// Franchise home state associations (where the team is based). Gujarat has three associations.
const HOME: Record<string, string[]> = { MI: ["MCA"], CSK: ["TNCA"], RCB: ["KSCA"], KKR: ["CAB"], DC: ["DDCA"], SRH: ["HYCA"], RR: ["RCA"], PBKS: ["PCA"], GT: ["GUCA", "BCA", "SCA"], LSG: ["UPCA"] };
const CANON: Record<string, string> = Object.fromEntries(Object.entries(IPL));

// Name key: first + last token, single letters dropped ("Manvanth Kumar L" -> "manvanth kumar", "Allah Mohammad Ghazanfar" -> "allah ghazanfar").
const key = (n: string) => { const t = n.toLowerCase().replace(/[^a-z ]/g, " ").split(/\s+/).filter((x) => x.length > 1); return t.length ? `${t[0]} ${t[t.length - 1]}` : ""; };

const pkOf = db.prepare("SELECT player_key FROM players WHERE cricsheet_id = ?");
const teamSeasons = db.prepare(`SELECT c.code comp, t.name team, m.season_label season, COUNT(DISTINCT m.match_id) n FROM match_players mp
  JOIN matches m ON m.match_id = mp.match_id JOIN teams t ON t.team_id = mp.team_id JOIN competitions c ON c.competition_id = m.competition_id
  WHERE mp.player_key = ? AND m.gender = 'male' AND c.code IN ('ipl','sa20','ilt20','mlc','cpl') GROUP BY c.code, t.name, m.season_label`);
const load = db.prepare(`SELECT MAX(m.start_date) last, SUM(CASE WHEN m.start_date > ? THEN 1 ELSE 0 END) n365 FROM match_players mp JOIN matches m ON m.match_id = mp.match_id
  WHERE mp.player_key = ? AND m.gender = 'male' AND m.start_date <= ?`);
const yearAgo = new Date(Date.parse(reg.cutoff) - 365 * 864e5).toISOString().slice(0, 10);
const pk = (cs: string | null | undefined) => (cs ? ((pkOf.get(cs) as { player_key: number } | undefined)?.player_key ?? null) : null);

const auctionsByKey = new Map<string, { season: number; team: string; lakh: number | null }[]>();
for (const a of auctions) {
  const team = a.teamCanonical ? CANON[a.teamCanonical] : undefined;
  if (!team) continue;
  const k = key(a.player);
  auctionsByKey.set(k, [...(auctionsByKey.get(k) ?? []), { season: a.season, team, lakh: a.soldLakh }]);
}
const bidsByKey = new Map<string, { season: number; winner: string; priceLakh: number; bidders: string[]; underbidder: string | null }[]>();
for (const au of bidsFile.auctions) for (const l of au.lots) {
  const k = key(l.player);
  bidsByKey.set(k, [...(bidsByKey.get(k) ?? []), { season: au.season, winner: l.winner, priceLakh: l.priceLakh, bidders: l.bidders, underbidder: l.underbidder }]);
}

const seasonsOf = (rows: { comp: string; team: string; season: string; n: number }[], pick: (r: { comp: string; team: string }) => string | undefined) => {
  const by = new Map<string, { team: string; comp: string; club: string; seasons: string[]; matches: number }>();
  for (const r of rows) {
    const t = pick(r);
    if (!t) continue;
    const id = `${t}|${r.team}`;
    const e = by.get(id) ?? { team: t, comp: r.comp, club: r.team, seasons: [], matches: 0 };
    e.seasons.push(r.season.slice(0, 4));
    e.matches += r.n;
    by.set(id, e);
  }
  return [...by.values()].map((e) => ({ ...e, seasons: [...new Set(e.seasons)].sort() })).sort((a, b) => b.matches - a.matches);
};

const players = reg.players.map((p) => {
  const k = key(p.displayName);
  const pkey = pk(p.identity.cricsheetId);
  const rows = pkey != null ? (teamSeasons.all(pkey) as { comp: string; team: string; season: string; n: number }[]) : [];
  return {
    listSrNo: p.listSrNo,
    linked: pkey != null,
    ipl: seasonsOf(rows.filter((r) => r.comp === "ipl"), (r) => IPL[r.team]).map(({ team, seasons, matches }) => ({ team, seasons, matches })),
    network: seasonsOf(rows.filter((r) => r.comp !== "ipl"), (r) => NETWORK[r.team]),
    auctions: (auctionsByKey.get(k) ?? []).sort((a, b) => a.season - b.season),
    bids: bidsByKey.get(k) ?? [],
    home: p.stateAssociation ? TEAMS.filter((t) => HOME[t].includes(p.stateAssociation!)) : [],
  };
});

// Core protection: the preferred XI's locked/core players, their like-for-like backups in the retained squad, open backup mandates, recent load.
const KEEP = /^(Locked|Core|Locked role|Strong starter|Fitness-managed)$/;
const family = (s?: string) => (!s ? null : /spin|break|orthodox|googly|chinaman|leg|off/i.test(s) ? "spin" : /fast|medium|seam|pace/i.test(s) ? "pace" : null);
const group = (name: string) => {
  const r = roles.players[name] ?? official.identities[name];
  if (!r?.role) return null;
  const role = r.role.toLowerCase().replace(/[^a-z]/g, "");
  if (role.startsWith("wicket")) return "wicketkeeper";
  if (role.startsWith("bat")) return "batter";
  const f = family(r.bowlingStyle ?? official.identities[name]?.bowlingStyle);
  return `${role.startsWith("all") ? "all-rounder" : "bowler"}${f ? `-${f}` : ""}`;
};
const core = intel.teams.map((t) => {
  const retained = official.teams.find((o) => o.team === t.team)?.retained ?? [];
  const xiNames = new Set(t.preferredXI.flatMap((x) => x.player.split(" / ").map((s) => s.trim())));
  const cores = t.preferredXI.filter((x) => !x.vacant && KEEP.test(x.status) && !x.player.includes("/") && retained.includes(x.player));
  return {
    team: t.team,
    players: cores.map((x) => {
      const g = group(x.player);
      const os = official.identities[x.player]?.overseas ?? x.overseas;
      const backups = retained.filter((r) => r !== x.player && !xiNames.has(r) && g != null && group(r) === g && (official.identities[r]?.overseas ?? false) === os);
      const sur = x.player.split(" ").slice(-1)[0];
      const mandates = t.mandates.filter((m) => /Backup|Availability|Succession/.test(m.gapType) && new RegExp(`\\b${sur}\\b`).test(`${m.replacing} ${m.deployment} ${m.role}`)).map((m) => m.id);
      const k2 = pk(official.identities[x.player]?.canonicalId?.replace(/^cs:/, ""));
      const l = k2 != null ? (load.get(yearAgo, k2, reg.cutoff) as { last: string | null; n365: number }) : null;
      return { player: x.player, xiRole: x.role, status: x.status, overseas: os, group: g, backups, mandates, lastT20: l?.last ?? null, t20Last365: l?.n365 ?? null };
    }),
  };
});

const out = {
  registryVersion: reg.version, cutoff: reg.cutoff, builtAt: new Date().toISOString(),
  sources: {
    teams: "Cricsheet men's T20 warehouse: IPL, SA20, ILT20, MLC, CPL appearances (The Hundred is not covered)",
    auctions: "player-auctions.json (IPL auction purchases since 2008)",
    bids: "auction-bids.json (ESPNcricinfo live commentary, 2025 and 2026 auctions)",
    links: "reported-links.json (read on the source page; partial coverage)",
    core: "retention/franchise-intelligence-2027.json preferred XI + official-2027 retained squads + squad-roles-2027 role groups",
  },
  network: NETWORK, home: HOME,
  players, core,
  linkCount: linksFile.links.length,
};
fs.writeFileSync(path.join(API, "data", "auction-2027", "franchise-dna.json"), JSON.stringify(out));
const n = (f: (p: (typeof players)[number]) => boolean) => players.filter(f).length;
console.log(`players ${players.length}: linked ${n((p) => p.linked)}, ipl history ${n((p) => p.ipl.length > 0)}, network ${n((p) => p.network.length > 0)}, auction history ${n((p) => p.auctions.length > 0)}, bids ${n((p) => p.bids.length > 0)}, home ${n((p) => p.home.length > 0)}`);
console.log(`core players ${core.reduce((s, t) => s + t.players.length, 0)}, no group ${core.flatMap((t) => t.players).filter((p) => !p.group).length}, exposed ${core.flatMap((t) => t.players).filter((p) => !p.backups.length && !p.mandates.length).length}`);
