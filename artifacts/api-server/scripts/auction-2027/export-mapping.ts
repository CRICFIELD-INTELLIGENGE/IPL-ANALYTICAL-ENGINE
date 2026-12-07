// Writes the mapping/coverage reports for the 282-player registry.
// Reads only data/auction-2027/registry.json (built from Cricsheet via global.db).
//   node --import tsx scripts/auction-2027/export-mapping.ts
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const dir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..", "data", "auction-2027");
const reg = JSON.parse(fs.readFileSync(path.join(dir, "registry.json"), "utf8"));
const out = path.join(dir, "reports");
fs.mkdirSync(out, { recursive: true });

const esc = (v: unknown) => {
  const s = v == null ? "" : String(v);
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};
const csv = (rows: Record<string, unknown>[]) =>
  rows.length ? [Object.keys(rows[0]).join(","), ...rows.map((r) => Object.values(r).map(esc).join(","))].join("\n") + "\n" : "";

const P: any[] = reg.players;
const base = (p: any) => ({ list_sr_no: p.listSrNo, set: p.setCode, name: p.displayName, country: p.country, dob: p.dob, specialism: p.specialism, reserve_lakh: p.reservePriceLakh });
const evidence = (p: any) => (p.identity.evidence ?? []).map((e: any) => `${e.kind}:${e.supports === true ? "agrees" : e.supports === false ? "conflicts" : "n/a"}`).join("; ");

fs.writeFileSync(path.join(out, "auction_2027_player_mapping.csv"), csv(P.map((p) => ({
  ...base(p),
  identity_status: p.identity.status,
  method: p.identity.method,
  cricsheet_id: p.identity.cricsheetId,
  register_name: p.identity.registerName,
  evidence: evidence(p),
  coverage: p.coverage.status,
  last_match: p.form?.lastMatch?.date ?? "",
  last_competition: p.form?.lastMatch?.competition ?? "",
}))));

// Third-party hint for reviewers only (see import-hammer-xi.ts); never links anything.
const hxPath = path.join(dir, "external", "hammer-xi", "evidence.json");
const hx = new Map<number, any>(fs.existsSync(hxPath) ? JSON.parse(fs.readFileSync(hxPath, "utf8")).players.map((x: any) => [x.listSrNo, x]) : []);
fs.writeFileSync(path.join(out, "auction_2027_unmatched_players.csv"), csv(P.filter((p) => p.identity.status !== "matched").map((p) => {
  const h = hx.get(p.listSrNo)?.cricsheetId;
  return {
    ...base(p),
    identity_status: p.identity.status,
    candidates: (p.identity.candidates ?? []).map((c: any) => `${c.registerName} (${c.cricsheetId}; ${c.supports} agree, ${c.conflicts} conflict)`).join(" | "),
    hammer_xi_hint: h?.hammer ? `${h.hammerRegisterName ?? "?"} (${h.hammer})${(p.identity.candidates ?? []).some((c: any) => c.cricsheetId === h.hammer) ? " = one of our candidates" : ""}` : "",
    note: p.identity.note,
  };
})));

const W = ["last5", "last10", "last20", "days30", "days90", "days180"];
fs.writeFileSync(path.join(out, "auction_2027_recent_form.json"), JSON.stringify({
  registryVersion: reg.version, cutoff: reg.cutoff, source: reg.warehouse?.name,
  note: "Matched players only. Every window is computed from Cricsheet ball-by-ball matches on or before the cutoff.",
  players: P.filter((p) => p.identity.status === "matched").map((p) => ({
    listSrNo: p.listSrNo, name: p.displayName, cricsheetId: p.identity.cricsheetId,
    lastMatch: p.form?.lastMatch ?? null, totalMatches: p.form?.totalMatches ?? 0,
    windows: Object.fromEntries(W.map((w) => [w, p.form?.windows?.[w] ?? null])),
  })),
}, null, 1) + "\n");

const count = (f: (p: any) => string) => P.reduce((a: Record<string, number>, p) => ((a[f(p)] = (a[f(p)] ?? 0) + 1), a), {});
const comps180: Record<string, number> = {};
for (const p of P) for (const c of p.form?.windows?.days180?.competitions ?? []) comps180[c] = (comps180[c] ?? 0) + 1;
fs.writeFileSync(path.join(out, "auction_2027_data_coverage.json"), JSON.stringify({
  registryVersion: reg.version, cutoff: reg.cutoff, players: P.length,
  identity: count((p) => p.identity.status),
  coverage: count((p) => p.coverage.status),
  withMatchInLast180Days: P.filter((p) => (p.form?.windows?.days180?.matches ?? 0) > 0).length,
  playersByCompetitionLast180Days: comps180,
  warehouseLatestMatch: reg.warehouse?.latestMatchByCompetition,
  sources: {
    used: "Cricsheet ball-by-ball (ODC-BY 1.0) via global.db",
    thirdPartyEvidence: "Hammer XI public snapshot (hammer-xi.onrender.com/data/hub-2027.json; no published licence). Cross-check and reviewer hints only; never overrides Cricsheet or the official list. See external/hammer-xi/evidence.json.",
  },
  hammerXi: fs.existsSync(hxPath) ? JSON.parse(fs.readFileSync(hxPath, "utf8")).summary : null,
}, null, 1) + "\n");

console.log(`wrote 4 files to ${out}`);
