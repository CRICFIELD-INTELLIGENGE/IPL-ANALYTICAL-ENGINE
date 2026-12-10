// Scores the warehouse's rule-based fielding incidents against the hand labels in data/fielding-gold.
// Labels: N none, D dropped catch, R missed run-out, S missed stumping, M misfield/fumble, O overthrow, K keeper error.
// Estimates are re-weighted by stratum size, so they describe whole seasons, not just the sample.
// Usage: CRICFIELD_DB_PATH=... node scripts/fielding-gold-score.ts   (or PRED=data/fielding-gold/llm-<model>.jsonl to score a classifier)
import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const dir = path.join(root, "data/fielding-gold");
const sample = readFileSync(path.join(dir, "sample-v1.jsonl"), "utf8").trim().split("\n").map((l) => JSON.parse(l));
const labels: string[] = [];
for (const line of readFileSync(path.join(dir, "labels-draft.txt"), "utf8").trim().split("\n")) {
  const [start, s] = line.split(":");
  [...s].forEach((c, i) => (labels[Number(start) + i] = c));
}
if (labels.length !== sample.length || labels.some((l) => !"NDRSMOK".includes(l))) throw new Error("labels do not cover the sample");

const RULE_CLASS: Record<string, string> = {
  dropped_catch: "D", drop_resulting_in_six: "D", clear_missed_chance: "D", possible_missed_chance: "D",
  clear_missed_run_out: "R", possible_missed_run_out: "R", missed_stumping: "S",
  misfield: "M", fumble: "M", boundary_error: "M", ground_misfield: "M",
  overthrow: "O", throw_relay_error: "O", handling_error: "K", keeper_error: "K", byes_conceded: "K",
};
const db = new DatabaseSync(process.env.CRICFIELD_DB_PATH ?? path.join(root, "sqlite.db"), { readOnly: true });
const ruleStmt = db.prepare("SELECT sub_classification sub FROM fielding_events WHERE delivery_id = ? AND is_error = 1 AND verification_status = 'commentary_derived'");
const unmapped = new Set<string>();
// PRED=<jsonl of {id,c}> scores an LLM output file instead of the warehouse rules.
const pred = process.env.PRED ? new Map(readFileSync(process.env.PRED, "utf8").trim().split("\n").map((l) => { const o = JSON.parse(l); return [o.id, o.c] as [number, string]; })) : null;
if (pred && sample.some((r) => !pred.has(r.id))) throw new Error("PRED file does not cover the sample");
const rule = sample.map((r) => {
  if (pred) return pred.get(r.id)!;
  const subs = (ruleStmt.all(r.id) as Array<{ sub: string }>).map((x) => x.sub);
  for (const s of subs) if (!RULE_CLASS[s]) unmapped.add(s);
  return subs.length ? (RULE_CLASS[subs[0]] ?? "M") : "N";
});

const ERA = (s: string) => (s < "2013" ? "2008-12" : s < "2018" ? "2013-17" : s < "2022" ? "2018-21" : "2022-26");
type Acc = { truth: number; found: number; ruleErr: number; ruleTrue: number; n: number };
const acc = new Map<string, Acc>();
const add = (k: string, w: number, t: boolean, r: boolean) => {
  const a = acc.get(k) ?? { truth: 0, found: 0, ruleErr: 0, ruleTrue: 0, n: 0 };
  a.n++; if (t) { a.truth += w; if (r) a.found += w; } if (r) { a.ruleErr += w; if (t) a.ruleTrue += w; }
  acc.set(k, a);
};
const perStratum = new Map<string, number>();
for (const r of sample) { const k = r.stratum === "other" ? "other" : `${r.season}|${r.stratum}`; perStratum.set(k, (perStratum.get(k) ?? 0) + 1); }
sample.forEach((r, i) => {
  const w = r.stratumSize / perStratum.get(r.stratum === "other" ? "other" : `${r.season}|${r.stratum}`)!;
  const t = labels[i] !== "N", f = rule[i] !== "N";
  for (const k of ["ALL", ERA(r.season)]) add(k, w, t, f);
  if (labels[i] === "D" || rule[i] === "D") add("ALL drops", w, labels[i] === "D", rule[i] === "D");
});
const pct = (a: number, b: number) => (b ? `${Math.round((100 * a) / b)}%` : "n/a");
console.log("group      sample  est. errors  rules flagged  recall  precision");
for (const [k, a] of [...acc].sort()) console.log(k.padEnd(10), String(a.n).padStart(6), String(Math.round(a.truth)).padStart(12), String(Math.round(a.ruleErr)).padStart(14), pct(a.found, a.truth).padStart(7), pct(a.ruleTrue, a.ruleErr).padStart(10));
const conf: Record<string, number> = {};
sample.forEach((_, i) => { if (labels[i] !== "N" || rule[i] !== "N") conf[`${labels[i]}>${rule[i]}`] = (conf[`${labels[i]}>${rule[i]}`] ?? 0) + 1; });
console.log("hand>rule counts (unweighted):", JSON.stringify(conf));
if (unmapped.size) console.log("unmapped rule classes:", [...unmapped].join(", "));
