// Writes the Scout Lab 3.0 identity and form-coverage reports from the published registry.
//   node --import tsx scripts/auction-2027/scout-lab-report.ts
// Output: docs/scout-lab-3/identity-report.md, coverage-report.md, missing-form.csv
import fs from "node:fs";
import path from "node:path";
import { getProjectRoot } from "../../src/services/decision/db";
import { report, scoutCtx } from "../../src/services/scout-lab/service";

const r = report();
if (!r) throw new Error("registry.json missing: run auction2027:build first");
const c = scoutCtx()!;
const out = path.join(getProjectRoot(), "docs", "scout-lab-3");
fs.mkdirSync(out, { recursive: true });
const esc = (s: string) => s.replace(/\|/g, "/");

const id = [
  `# Identity report — registry ${r.version} (cutoff ${r.cutoff})`, "",
  "Classes come from the evidence the registry build stored; no link is ever made on name similarity alone.", "",
  "| Class | Rule | Players |", "|---|---|---|",
  `| Verified | Reviewer decision, a source-id link (Cricbuzz profile), or ≥3 independent fields agree and none contradict | ${r.identity.verified.length} |`,
  `| High confidence | Linked with corroboration (exact name + ≥1 field, or initials + ≥2 fields), fewer than 3 agreeing fields | ${r.identity.high_confidence.length} |`,
  `| Ambiguous | A same-name warehouse player exists but corroboration is missing or contradicted: in the review queue | ${r.identity.ambiguous.length} |`,
  `| Unmatched | No warehouse player with this name or initials form: no Cricsheet T20 record | ${r.identity.unmatched.length} |`, "",
  "Resolve ambiguous entries in `identity-review.csv` → `identity-decisions.json`, then rerun `auction2027:build`.", "",
  ...(["ambiguous", "unmatched"] as const).flatMap((k) => [`## ${k[0].toUpperCase()}${k.slice(1)} (${r.identity[k].length})`, "", "| # | Player | Country | Note |", "|---|---|---|---|",
    ...r.identity[k].map((p) => `| ${p.listSrNo} | ${esc(p.name)} | ${p.country} | ${esc(p.note)} |`), ""]),
].join("\n");
fs.writeFileSync(path.join(out, "identity-report.md"), id);

const cov = [
  `# Form coverage report — registry ${r.version} (cutoff ${r.cutoff})`, "",
  `Official list: ${c.reg.source.title} (${c.reg.source.pdfUrl}, sha256 ${c.reg.source.pdfSha256.slice(0, 12)}…).`,
  `Counts derived from it: ${r.counts.players} players, ${r.counts.sets} sets, ${r.counts.indian} Indian, ${r.counts.overseas} overseas; ${r.counts.slots} squad slots and ${r.counts.overseasSlots} overseas slots from the verified 2027 retentions.`, "",
  "## Coverage labels", "", "| Label | Players |", "|---|---|", ...Object.entries(r.coverage).map(([k, v]) => `| ${k} | ${v} |`), "",
  "## Form windows (precomputed per player)", "", ...Object.entries(r.windows).map(([k, v]) => `- \`${k}\`: ${v}`), "",
  `## Form score: ${r.formScored} of ${r.counts.players} players`, "",
  "Pool percentiles over the 12-month window (runs/innings and strike rate; economy and wickets per 24 balls), gated at 5 batting innings or 60 balls bowled.",
  "A player below the gate or without a record gets no form score. Missing data is never counted as poor form.", "",
  `Pressure Reliability qualified: ${r.pressure.batting} batting, ${r.pressure.bowling} bowling.`,
  `FFI coverage over all 2,820 player–franchise pairs: ${r.ffi.full} full, ${r.ffi.partial} partial, ${r.ffi.insufficient} insufficient (no score).`, "",
  "## Known source gaps", "", "- Syed Mushtaq Ali Trophy after 2024-25 is not on Cricsheet; bcci.tv's API is disallowed by robots.txt. Affects every Indian player.",
  "- Afghanistan T20Is are withheld by Cricsheet. US domestic T20s are not ingested.", "",
  `## Players with no form score (${r.missingForm.length}) — full list in missing-form.csv`, "",
  "| Reason | Players |", "|---|---|",
  ...Object.entries(r.missingForm.reduce<Record<string, number>>((m, p) => ((m[p.reason] = (m[p.reason] ?? 0) + 1), m), {})).map(([k, v]) => `| ${esc(k)} | ${v} |`), "",
].join("\n");
fs.writeFileSync(path.join(out, "coverage-report.md"), cov);

const q = (s: string | number | null) => `"${String(s ?? "").replace(/"/g, '""')}"`;
fs.writeFileSync(path.join(out, "missing-form.csv"), ["listSrNo,name,country,coverage,matches12m,reason,gaps", ...r.missingForm.map((p) => [p.listSrNo, p.name, p.country, p.coverage, p.matches12m, p.reason, p.gaps.join(" | ")].map(q).join(","))].join("\n") + "\n");
console.log(`wrote identity-report.md, coverage-report.md, missing-form.csv (${r.missingForm.length} rows) for ${r.version}`);
