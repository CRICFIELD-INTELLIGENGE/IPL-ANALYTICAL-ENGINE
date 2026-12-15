// The web's compact copy of the served auction list. Run: node --import tsx scripts/auction-2027/write-web-list.ts
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { getRegistry } from "../../src/services/auction-2027/registry";

export function writeWebList() {
  const r = getRegistry()!;
  const file = path.resolve(import.meta.dirname, "..", "..", "..", "ipl-analytics", "src", "data", "auction-2027-official-list.json");
  fs.writeFileSync(file, JSON.stringify({
    version: r.version, source: { title: r.source.title, pdfUrl: r.source.pdfUrl, articleUrl: r.source.articleUrl },
    players: r.players.map((p) => ({ listSrNo: p.listSrNo, setNo: p.setNo, setCode: p.setCode, name: p.displayName, country: p.country, age: p.age, specialism: p.specialism, cappedStatus: p.cappedStatus, reservePriceLakh: p.reservePriceLakh, team2026: p.team2026 })),
  }, null, 1) + "\n");
  return r.players.length;
}
if (import.meta.url === pathToFileURL(process.argv[1]).href) console.log(writeWebList());
