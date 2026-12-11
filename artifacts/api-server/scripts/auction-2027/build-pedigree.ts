// IPL pedigree for the 282: IPL matches, past auction purchases, and whether he was called at the 2026 auction (sold or unsold).
// Writes data/auction-2027/ipl-pedigree.json so the API reads it at runtime (the 2026 lots file lives in the site, outside the API bundle).
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const data = path.join(here, "..", "..", "data", "auction-2027");
const read = <T>(p: string): T => JSON.parse(fs.readFileSync(p, "utf8"));
const norm = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z]/g, "");

const reg = read<{ players: { listSrNo: number; displayName: string; iplCaps: number | null }[] }>(path.join(data, "registry.json")).players;
const dna = read<{ players: { listSrNo: number; auctions: { season: number; team: string; lakh: number }[] }[] }>(path.join(data, "franchise-dna.json")).players;
const lots = read<{ lots: { player: string; status: string; team: string | null; soldLakh: number | null }[] }>(path.join(here, "..", "..", "..", "ipl-analytics", "src", "data", "auction-2026-lots.json")).lots;

const bought = new Map(dna.map((p) => [p.listSrNo, p.auctions]));
const called = new Map(lots.map((l) => [norm(l.player), l.status === "sold" ? "sold" : "unsold"]));
const players: Record<number, { iplMatches: number; bought: { season: number; team: string; lakh: number }[]; called2026: string | null }> = {};
for (const p of reg) {
  const row = { iplMatches: p.iplCaps ?? 0, bought: bought.get(p.listSrNo) ?? [], called2026: called.get(norm(p.displayName)) ?? null };
  if (row.iplMatches || row.bought.length || row.called2026) players[p.listSrNo] = row;
}
const out = {
  builtAt: new Date().toISOString(),
  sources: { iplMatches: "registry.json iplCaps", bought: "franchise-dna.json auctions (IPL auction purchases since 2008)", called2026: "ipl-analytics/src/data/auction-2026-lots.json (players called at the 2026 auction, sold or unsold)" },
  players,
};
fs.writeFileSync(path.join(data, "ipl-pedigree.json"), JSON.stringify(out, null, 1));
const n = Object.values(players);
console.log(`wrote ipl-pedigree.json: ${n.length} of ${reg.length} with IPL pedigree (${n.filter((x) => x.iplMatches).length} played, ${n.filter((x) => x.bought.length).length} bought, ${n.filter((x) => x.called2026).length} called in 2026)`);
