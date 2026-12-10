// Classifies fielding incidents from ball-by-ball commentary with an LLM (Groq, using the API's existing GROQ_API_KEY).
// Same codes as the hand-labelled gold set: N none, D dropped catch, R missed run-out, S missed stumping,
// M misfield/fumble, O overthrow, K keeper error. Results are appended to a JSONL cache keyed by delivery id,
// so a run stopped by rate limits resumes where it left off.
// Usage (from the repo root):
//   gold set:    node --env-file=<env/api.env> scripts/fielding-llm-classify.ts gold
//   all seasons: CRICFIELD_DB_PATH=... node --env-file=<env/api.env> scripts/fielding-llm-classify.ts all
// GROQ_MODEL picks the model (default openai/gpt-oss-20b).
import { DatabaseSync } from "node:sqlite";
import { appendFileSync, existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { groqCompletion, groqConfig } from "../artifacts/api-server/src/services/groq.ts";
import { HINT_RE, STRONG_RE } from "./fielding-hint-re.ts";

const CODES = "NDRSMOK";
const SYSTEM = `You label fielding mistakes in IPL ball-by-ball commentary. For each ball, give ONE code for the fielding side:
N = no fielding mistake (good fielding, a clean catch or run-out, a wicket, "no chance for the fielder", a bowler "dropping it short", a batter "dropping it" into the ground with soft hands, a wide or no-ball, a near-miss that was never a chance).
D = a catch was missed: dropped, spilled, shelled, grassed, put down, palmed or parried over the rope, burst through the hands, a half-chance the commentary calls a chance, a fielder failing to go for a catch he should have taken, a boundary catch with a foot on the rope. Includes the keeper dropping an edge.
R = a run-out chance missed: a wild or wide throw, a missed shy or a fumbled collection that let a stranded batter get home.
S = a stumping missed by the keeper.
M = a ground fielding mistake: misfield, fumble, the ball through the legs or hands, overrunning it, a dive or chase that should have stopped it but conceded runs.
O = overthrows conceded by a throw.
K = a keeper handling error that is not a dropped catch or missed stumping (fumbled take, byes the keeper should have stopped).
Careful: "drops it short/full/wide" means the BOWLER pitched it there, and a batter who "drops it" into the off or leg side played a soft shot; neither is a fielding mistake. D needs a FIELDER (or keeper) who had a catch to take. Most balls are N: when in doubt, answer N.
Judge only from the text. A comment about an EARLIER drop does not make this ball a drop.
Reply with JSON only: {"labels":[{"i":<index>,"c":"<code>"}, ...]} with one entry per ball.`;

type Ball = { id: number; text: string };
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const cfg = groqConfig();
if (!cfg) throw new Error("GROQ_API_KEY is not set (pass --env-file=.../env/api.env)");
const mode = process.argv[2];

let balls: Ball[];
let out: string;
const tag = cfg.model.replace(/[^a-z0-9.-]+/gi, "_");
if (mode === "gold") {
  balls = readFileSync(path.join(root, "data/fielding-gold/sample-v1.jsonl"), "utf8").trim().split("\n").map((l) => JSON.parse(l));
  out = path.join(root, `data/fielding-gold/llm-${tag}.jsonl`);
} else if (mode === "all") {
  const db = new DatabaseSync(process.env.CRICFIELD_DB_PATH ?? path.join(root, "sqlite.db"), { readOnly: true });
  balls = (db.prepare(`SELECT dc.delivery_id id, dc.commentary text FROM delivery_commentary dc
      JOIN deliveries d ON d.delivery_id = dc.delivery_id JOIN innings i ON i.innings_id = d.innings_id
      WHERE i.innings_number <= 2 ORDER BY dc.delivery_id`).all() as Ball[])
    .filter((b) => STRONG_RE.test(b.text) || HINT_RE.test(b.text)); // the gold set found no errors outside these words
  out = path.join(root, `data/fielding-llm-${tag}.jsonl`);
} else throw new Error("usage: fielding-llm-classify.ts gold|all");

const done = new Set<number>(existsSync(out) ? readFileSync(out, "utf8").trim().split("\n").filter(Boolean).map((l) => JSON.parse(l).id) : []);
const todo = balls.filter((b) => !done.has(b.id));
console.log(`${mode}: ${balls.length} balls, ${done.size} cached, ${todo.length} to classify with ${cfg.model}`);

export function parseLabels(content: string, n: number): string[] {
  const json = JSON.parse(content.slice(content.indexOf("{"), content.lastIndexOf("}") + 1)) as { labels: Array<{ i: number; c: string }> };
  const codes = new Array<string>(n);
  for (const { i, c } of json.labels ?? []) if (Number.isInteger(i) && i >= 0 && i < n && CODES.includes(c) && c.length === 1) codes[i] = c;
  if (codes.filter(Boolean).length !== n) throw new Error(`expected ${n} labels, got ${codes.filter(Boolean).length}`);
  return codes;
}

const BATCH = Number(process.env.FIELDING_LLM_BATCH ?? 40); // 40 balls per request kept gold-set accuracy and halves requests (Groq free tier: 1,000/day)
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
for (let k = 0; k < todo.length; k += BATCH) {
  const chunk = todo.slice(k, k + BATCH);
  const user = chunk.map((b, i) => `${i}: ${b.text.replace(/\s+/g, " ").slice(0, 600)}`).join("\n");
  for (let attempt = 1; ; attempt++) {
    try {
      const { message } = await groqCompletion({ key: cfg.key, model: cfg.model, signal: AbortSignal.timeout(90_000),
        messages: [{ role: "system", content: SYSTEM }, { role: "user", content: user }] });
      const codes = parseLabels(String((message as { content?: unknown }).content ?? ""), chunk.length);
      appendFileSync(out, chunk.map((b, i) => JSON.stringify({ id: b.id, c: codes[i] })).join("\n") + "\n");
      break;
    } catch (e) {
      const msg = (e as Error).message;
      if (attempt >= 6) { console.error(`batch at ${k} failed: ${msg}; stopping (re-run to resume)`); process.exit(1); }
      await sleep(msg === "provider_rate_limited" ? 30_000 * attempt : 3_000);
    }
  }
  if ((k / BATCH) % 10 === 0) console.log(`  ${Math.min(k + BATCH, todo.length)}/${todo.length}`);
}
console.log("done:", out);
