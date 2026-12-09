// Tactical Playbook — how a franchise builds its squad (Franchise Brain Map): overseas vs Indian balance, experience vs
// youth, auction behaviour and retention patterns, season by season against the league. From the season squads file
// (acquisition and price per player) and player birth dates. Seasons whose acquisition records are too patchy
// are skipped (see MIN_ACQUISITION_COVERAGE). Ages cover only players with a known birth date; the coverage is returned with each value.

import fs from "node:fs";
import path from "node:path";
import { getProjectRoot } from "./db";
import { normalizeName } from "../player-bio-lookup";
import { franchiseOrThrow, pct, r1 } from "./tactical-common";

// A season is used only when at least this share of its squad rows record how the player was acquired
// (2014 and 2018 onward today; 2008–13 and 2015–17 are too patchy and would skew the percentages).
export const MIN_ACQUISITION_COVERAGE = 0.8;
export const MEGA_AUCTIONS = [2014, 2018, 2022, 2025];
const coverage = (rows: SquadRow[][]) => { const all = rows.flat(); return all.length ? all.filter((p) => p.acquisition).length / all.length : 0; };
/** "2014, 2018–2026" */
export function seasonRanges(seasons: number[]) {
  const out: string[] = [];
  for (let i = 0; i < seasons.length; i++) { let j = i; while (seasons[j + 1] === seasons[j] + 1) j++; out.push(j > i ? `${seasons[i]}–${seasons[j]}` : String(seasons[i])); i = j; }
  return out.join(", ");
}

interface SquadRow { name: string; cricsheetName?: string | null; country: string | null; role: string | null; acquisition: string | null; priceLakh: number | null; played?: boolean }
type SquadFile = Record<string, Record<string, SquadRow[]>>;
interface BioRow { playerName?: string; fullName?: string; birthDate?: string }

let cache: { squads: SquadFile; birthYear: Map<string, number> } | null | undefined;
function load() {
  if (cache !== undefined) return cache;
  try { cache = read(); } catch { cache = null; } // data files missing on this server: no building section
  return cache;
}
function read() {
  const dir = path.join(getProjectRoot(), "artifacts", "api-server", "data");
  const read = <T,>(f: string): T => JSON.parse(fs.readFileSync(path.join(dir, f), "utf8")) as T;
  const squads = read<SquadFile>("squads-by-season.json");
  const bios = read<Record<string, BioRow>>("player-bio.json");
  const birthYear = new Map<string, number>(), clash = new Set<string>();
  for (const b of Object.values(bios)) {
    const y = Number(/(\d{4})\s*$/.exec(b.birthDate ?? "")?.[1]);
    if (!y) continue;
    for (const n of new Set([b.playerName, b.fullName].filter(Boolean).map((x) => normalizeName(x!)))) {
      if (birthYear.has(n) && birthYear.get(n) !== y) clash.add(n); else birthYear.set(n, y);
    }
  }
  for (const n of clash) birthYear.delete(n); // two different people share the name: leave the age unknown
  return { squads, birthYear };
}

const yearOf = (p: SquadRow, birth: Map<string, number>) => birth.get(normalizeName(p.name)) ?? (p.cricsheetName ? birth.get(normalizeName(p.cricsheetName)) : undefined);
const overseas = (p: SquadRow) => !!p.country && p.country !== "India";
const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);
const avg = (xs: number[]) => (xs.length ? r1(sum(xs) / xs.length) : null);

function seasonLine(rows: SquadRow[], season: number, birth: Map<string, number>) {
  const bought = rows.filter((p) => p.acquisition === "auction");
  const spend = bought.map((p) => p.priceLakh ?? 0);
  const total = sum(spend);
  const top3 = sum([...spend].sort((a, b) => b - a).slice(0, 3));
  const used = rows.filter((p) => p.played !== false);
  const ages = used.map((p) => yearOf(p, birth)).filter((y): y is number => !!y).map((y) => season - y);
  const roleSpend: Record<string, number> = {};
  for (const p of bought) { const k = p.role ?? "unknown"; roleSpend[k] = (roleSpend[k] ?? 0) + (p.priceLakh ?? 0); }
  return {
    season,
    squad: rows.length,
    overseasPct: pct(rows.filter(overseas).length, rows.length),
    retained: rows.filter((p) => p.acquisition === "retained").length,
    bought: bought.length,
    auctionSpendCr: r1(total / 100),
    overseasSpendPct: pct(sum(bought.filter(overseas).map((p) => p.priceLakh ?? 0)), total),
    top3SpendPct: pct(top3, total),
    averageAge: avg(ages),
    under25Pct: pct(ages.filter((a) => a < 25).length, ages.length),
    over32Pct: pct(ages.filter((a) => a > 32).length, ages.length),
    ageCoveragePct: pct(ages.length, used.length),
    spendByRolePct: Object.fromEntries(Object.entries(roleSpend).map(([k, v]) => [k, pct(v, total)])),
    topBuys: [...bought].sort((a, b) => (b.priceLakh ?? 0) - (a.priceLakh ?? 0)).slice(0, 3).map((p) => ({ name: p.name, priceCr: r1((p.priceLakh ?? 0) / 100), overseas: overseas(p), role: p.role })),
    retainedPlayers: rows.filter((p) => p.acquisition === "retained").map((p) => p.name),
  };
}
type Line = ReturnType<typeof seasonLine>;
type NumKey = "overseasPct" | "overseasSpendPct" | "top3SpendPct" | "averageAge" | "retained" | "under25Pct";

export function franchiseBuilding(team: string) {
  const f = franchiseOrThrow(team);
  const data = load();
  if (!data) return null;
  const { squads, birthYear } = data;
  const all = Object.keys(squads).map(Number).sort((a, b) => a - b);
  const seasons = all.filter((s) => coverage(Object.values(squads[String(s)])) >= MIN_ACQUISITION_COVERAGE);
  const skipped = all.filter((s) => !seasons.includes(s));
  const ours: Line[] = [], league = new Map<number, Line[]>();
  for (const s of seasons) {
    for (const [name, rows] of Object.entries(squads[String(s)])) {
      const line = seasonLine(rows, s, birthYear);
      if (name === f.name) ours.push(line);
      else (league.get(s) ?? league.set(s, []).get(s)!).push(line);
    }
  }
  const leagueMean = (s: number, k: NumKey) => avg((league.get(s) ?? []).map((l) => l[k]).filter((x): x is number => x !== null));
  const both = (k: NumKey, onlySeasons?: number[]) => {
    const use = ours.filter((l) => !onlySeasons || onlySeasons.includes(l.season));
    return { ours: avg(use.map((l) => l[k]).filter((x): x is number => x !== null)), league: avg(use.map((l) => leagueMean(l.season, k)).filter((x): x is number => x !== null)) };
  };
  // 2014 lists auction buys but leaves the retained players unlabelled, so only seasons that mark retentions count here.
  const marksRetained = (y: number) => Object.values(squads[String(y)]).flat().some((p) => p.acquisition === "retained");
  const megas = MEGA_AUCTIONS.filter((y) => seasons.includes(y) && marksRetained(y));
  const roleTotals: Record<string, number> = {};
  for (const l of ours) for (const [k, v] of Object.entries(l.spendByRolePct)) roleTotals[k] = (roleTotals[k] ?? 0) + (v ?? 0);
  const favouriteRole = Object.entries(roleTotals).sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;

  const ov = both("overseasSpendPct"), age = both("averageAge"), conc = both("top3SpendPct"), ret = both("retained", megas), young = both("under25Pct");
  const cmp = (a: number | null, b: number | null, more: string, less: string, same: string, tol: number) => (a === null || b === null ? null : a > b + tol ? more : a < b - tol ? less : same);
  const readings = [
    cmp(ov.ours, ov.league, `Puts more auction money into overseas players than most (${ov.ours}% vs league ${ov.league}%).`, `Leans on Indian players at the auction (${ov.ours}% of spend on overseas, league ${ov.league}%).`, `Splits auction money between Indian and overseas players like the league (${ov.ours}% overseas).`, 4),
    cmp(age.ours, age.league, `Picks an experienced side: average age ${age.ours} (league ${age.league}).`, `Picks a young side: average age ${age.ours} (league ${age.league}).`, `Squad age is around the league norm (${age.ours}).`, 0.8),
    cmp(conc.ours, conc.league, `Concentrates money in a few big buys: the top three take ${conc.ours}% of auction spend (league ${conc.league}%).`, `Spreads money across the squad: the top three take ${conc.ours}% of auction spend (league ${conc.league}%).`, `Auction money is spread like the league's (top three ${conc.ours}%).`, 5),
    megas.length ? cmp(ret.ours, ret.league, `Keeps a core between cycles: ${ret.ours} players retained per mega auction (league ${ret.league}).`, `Rebuilds at mega auctions: ${ret.ours} retained per mega auction (league ${ret.league}).`, `Retains about as many as the league at mega auctions (${ret.ours}).`, 0.7) : null,
    favouriteRole ? `Over the years the biggest share of auction money has gone on ${favouriteRole === "all-rounder" ? "all-rounders" : favouriteRole === "wicketkeeper" ? "wicketkeepers" : `${favouriteRole}s`}.` : null,
  ].filter((x): x is string => !!x);

  return {
    window: seasonRanges(seasons),
    skippedSeasons: skipped,
    readings,
    summary: { overseasSpendPct: ov, averageAge: age, top3SpendPct: conc, retainedAtMegaAuction: ret, under25Pct: young, favouriteRole },
    seasons: ours.map((l) => ({ ...l, retained: marksRetained(l.season) ? l.retained : null, league: { overseasPct: leagueMean(l.season, "overseasPct"), overseasSpendPct: leagueMean(l.season, "overseasSpendPct"), averageAge: leagueMean(l.season, "averageAge"), retained: leagueMean(l.season, "retained"), top3SpendPct: leagueMean(l.season, "top3SpendPct") } })),
    megaAuctions: megas.map((y) => { const l = ours.find((x) => x.season === y); return { season: y, retained: l?.retainedPlayers ?? [], bought: l?.bought ?? 0, spendCr: l?.auctionSpendCr ?? null, topBuys: l?.topBuys ?? [] }; }),
  };
}
