// Phase 1 audit of the IPL 2027 auction prices as the site shows them today (nexus.json via market.ts).
//   node --import tsx scripts/auction-2027/valuation-audit.ts [nexusFile]
// Writes docs/auction-valuation/audit-<version>.csv and prints a JSON summary. Changes no price.
import fs from "node:fs";
import path from "node:path";
import { getProjectRoot } from "../../src/services/decision/db";
import { formOf, getRegistry, modelValuation, registryPath, type RegistryPlayer } from "../../src/services/auction-2027/registry";
import { functionalRole } from "../../src/services/auction-plan/requirement";
import { getSnapshot } from "../../src/services/intelligence/service";
import { normName } from "../../src/services/intelligence/identity";
import { editorialFor } from "../../src/services/auction-nexus/market";

const reg = getRegistry()!;
const nexusFile = process.argv[2] ?? path.join(path.dirname(registryPath()), "nexus.json");
type NP = { id: number; sold: number; price: { p10: number; p50: number; p90: number } | null; priceRaw: { p50: number } | null; prior: { median: number; sigma: number }; valueSource: string; buyers: { team: string; share: number }[] };
const nexus = JSON.parse(fs.readFileSync(nexusFile, "utf8")) as { version: string; calibration: { capLakh: number }; players: NP[] };
const byId = new Map(nexus.players.map((p) => [p.id, p]));
const snap = getSnapshot()!;
const snapByName = new Map<string, number>();
for (const s of snap.players) snapByName.set(normName(s.name), (snapByName.get(normName(s.name)) ?? 0) + 1);

// ---- recent form: percentile within the official pool, last 20 appearances ------------------------
const MIN_BALLS = 60;
const w20 = (p: RegistryPlayer) => formOf(p)?.windows?.last20 ?? null;
const batRows = reg.players.map((p) => ({ p, w: w20(p) })).filter((x) => x.w && x.w.batting.balls >= MIN_BALLS);
const bowlRows = reg.players.map((p) => ({ p, w: w20(p) })).filter((x) => x.w && x.w.bowling.balls >= MIN_BALLS);
const pct = (vals: number[], v: number) => (vals.filter((x) => x < v).length + 0.5 * vals.filter((x) => x === v).length) / vals.length;
const srs = batRows.map((x) => x.w!.batting.strikeRate ?? 0), avgs = batRows.map((x) => x.w!.batting.runs / Math.max(1, x.w!.batting.outs));
const ecos = bowlRows.map((x) => -(x.w!.bowling.economy ?? 99)), bsr = bowlRows.map((x) => -(x.w!.bowling.balls / Math.max(1, x.w!.bowling.wickets)));
export function formPct(p: RegistryPlayer): { bat: number | null; bowl: number | null; matches: number; lastDate: string | null } {
  const w = w20(p);
  if (!w) return { bat: null, bowl: null, matches: 0, lastDate: null };
  const bat = w.batting.balls >= MIN_BALLS ? (pct(srs, w.batting.strikeRate ?? 0) + pct(avgs, w.batting.runs / Math.max(1, w.batting.outs))) / 2 : null;
  const bowl = w.bowling.balls >= MIN_BALLS ? (pct(ecos, -(w.bowling.economy ?? 99)) + pct(bsr, -(w.bowling.balls / Math.max(1, w.bowling.wickets)))) / 2 : null;
  return { bat, bowl, matches: w.matches, lastDate: w.to };
}
const skillPct = (p: RegistryPlayer, f: ReturnType<typeof formPct>) => {
  const s = p.specialism;
  if (s === "BOWLER") return f.bowl;
  if (s === "BATTER" || s === "WICKETKEEPER") return f.bat;
  return f.bat != null && f.bowl != null ? Math.max(f.bat, f.bowl) : f.bat ?? f.bowl;
};

const rows = reg.players.map((p) => {
  const n = byId.get(p.listSrNo)!;
  const f = formPct(p);
  const skill = skillPct(p, f);
  const shown = n.price ?? { p10: p.reservePriceLakh, p50: p.reservePriceLakh, p90: p.reservePriceLakh * 2 };
  const mv = modelValuation(p);
  const fr = functionalRole(p);
  const ed = editorialFor(p.displayName);
  return { p, n, f, skill, shown, mv, fr, ed, flags: [] as string[], causes: [] as string[] };
});
const capLakh = nexus.calibration.capLakh;
const proven = (p: RegistryPlayer) => (p.t20Caps ?? 0) >= 10 || (p.iplCaps ?? 0) >= 30;
for (const r of rows) {
  const { p, n, f, skill, shown, mv, fr } = r;
  const evidence = f.matches >= 8 && skill != null;
  if (shown.p50 >= 300 && evidence && skill! < 0.35) r.flags.push("high price, weak recent form");
  if (shown.p50 <= Math.max(60, p.reservePriceLakh * 1.2) && evidence && skill! >= 0.75) r.flags.push("low price, strong recent form");
  if (p.specialism === "ALL-ROUNDER" && (!fr || !/all-rounder/i.test(fr.type))) r.flags.push(fr ? `all-rounder label, plays as ${fr.type.toLowerCase()}` : "all-rounder label, dual skill unverified (<8 logged T20s)");
  if (shown.p90 > capLakh) r.flags.push("range above any franchise's spendable purse");
  if (n.sold < 0.2 && shown.p50 > p.reservePriceLakh) r.flags.push("price shown but rarely sold in simulation");
  if (!n.price) r.flags.push("reserve shown as the forecast (no simulated sale)");
  if (n.priceRaw && n.prior.median > 0 && n.priceRaw.p50 / n.prior.median >= 1.5) r.flags.push(`simulated price ${(n.priceRaw.p50 / n.prior.median).toFixed(1)}× its own value prior`);
  if (n.priceRaw && n.prior.median > 0 && n.priceRaw.p50 / n.prior.median <= 0.4) r.flags.push(`simulated price ${(n.priceRaw.p50 / n.prior.median).toFixed(2)}× its own value prior`);
  // causes, from the inputs the price was built on
  if (n.valueSource === "model" && mv) {
    const pp = mv.factors.find((x) => x.label === "Previous price");
    if (pp && pp.percent >= 50) r.causes.push(`model leans on previous price (+${pp.percent}%)`);
    const xp = mv.factors.find((x) => x.label === "IPL experience");
    if (xp && xp.percent >= 50) r.causes.push(`model leans on IPL experience (+${xp.percent}%)`);
  }
  if ((snapByName.get(normName(p.displayName)) ?? 0) > 1) r.causes.push("name appears under 2+ identities in the intelligence snapshot (sale history may be split)");
  if (n.valueSource === "editorial") r.causes.push("value prior = unverified editorial research");
  if (n.valueSource === "history") r.causes.push("value prior = reserve-band history (does not beat reserve)");
  if (p.coverage.daysSinceLastMatch != null && p.coverage.daysSinceLastMatch > 365) r.causes.push(`last T20 ${p.coverage.daysSinceLastMatch} days before cutoff`);
  if (n.sold < 0.5 && n.prior.median >= 4 * p.reservePriceLakh) r.causes.push("high value prior but few simulated bidders (demand gating)");
}
// Internationals ranked below less-proven players of the same broad role and nationality slot.
for (const r of rows) {
  if (!proven(r.p)) continue;
  const below = rows.filter((o) => !proven(o.p) && o.p.overseas === r.p.overseas && o.p.specialism === r.p.specialism && o.shown.p50 > r.shown.p50 && (o.skill ?? 0) <= (r.skill ?? 1));
  if (below.length >= 3) r.flags.push(`priced below ${below.length} less-proven ${r.p.specialism.toLowerCase()}s with no better form`);
}
// Similar players priced far apart: same role, nationality slot and capped status, form within 10 points.
for (const r of rows) {
  if (r.skill == null || r.f.matches < 8) continue;
  const twin = rows.find((o) => o !== r && o.skill != null && o.f.matches >= 8 && o.p.specialism === r.p.specialism && o.p.overseas === r.p.overseas && o.p.cappedStatus === r.p.cappedStatus && Math.abs(o.skill - r.skill!) <= 0.1 && r.shown.p50 >= 3 * o.shown.p50 && r.shown.p50 >= 100);
  if (twin) r.flags.push(`priced ${(r.shown.p50 / twin.shown.p50).toFixed(1)}× ${twin.p.displayName} (similar role, form)`);
}

const evidenceOf = (r: (typeof rows)[number]) => r.p.identity.status !== "matched" ? `identity ${r.p.identity.status}` : `${r.p.coverage.status}; ${r.f.matches} T20s in last-20 window${r.f.lastDate ? ` to ${r.f.lastDate}` : ""}`;
const csvEsc = (s: unknown) => { const t = String(s ?? ""); return /[",\n]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t; };
const out = path.join(getProjectRoot(), "docs", "auction-valuation");
fs.mkdirSync(out, { recursive: true });
const header = ["srNo", "player", "set", "role", "overseas", "capped", "reserveLakh", "shownP10", "shownP50", "shownP90", "simSold", "priorSource", "priorMedianLakh", "formPct", "evidence", "flags", "causes"];
const lines = [header.join(",")];
for (const r of rows) lines.push([r.p.listSrNo, r.p.displayName, r.p.setCode, r.p.specialism, r.p.overseas ? "Y" : "N", r.p.cappedStatus, r.p.reservePriceLakh, r.shown.p10, r.shown.p50, r.shown.p90, r.n.sold, r.n.valueSource, r.n.prior.median, r.skill == null ? "" : Math.round(r.skill * 100), evidenceOf(r), r.flags.join("; "), r.causes.join("; ")].map(csvEsc).join(","));
const file = path.join(out, `audit-${nexus.version}.csv`);
fs.writeFileSync(file, lines.join("\n") + "\n");

const count = (re: RegExp) => rows.filter((r) => r.flags.some((f) => re.test(f))).length;
console.log(JSON.stringify({
  nexus: nexus.version, file: path.relative(getProjectRoot(), file), players: rows.length, flagged: rows.filter((r) => r.flags.length).length,
  byFlag: {
    highPriceWeakForm: count(/high price, weak/), lowPriceStrongForm: count(/low price, strong/), internationalBelowLessProven: count(/less-proven/),
    arLabelUnverified: count(/all-rounder label/), aboveSpendablePurse: count(/spendable purse/), priceButRarelySold: count(/rarely sold/),
    reserveAsForecast: count(/reserve shown/), simAbovePrior: count(/× its own value prior/) , similarFarApart: count(/similar role/),
  },
  priorSource: Object.fromEntries(["model", "editorial", "history"].map((s) => [s, rows.filter((r) => r.n.valueSource === s).length])),
  focus: rows.filter((r) => /Shahrukh|Stokes|Hebbar|Manohar|Sanvir/.test(r.p.displayName)).map((r) => ({ name: r.p.displayName, shown: r.shown, sold: r.n.sold, prior: r.n.prior, src: r.n.valueSource, form: r.skill, evidence: evidenceOf(r), flags: r.flags, causes: r.causes, fr: r.fr?.text ?? null })),
}, null, 1));
