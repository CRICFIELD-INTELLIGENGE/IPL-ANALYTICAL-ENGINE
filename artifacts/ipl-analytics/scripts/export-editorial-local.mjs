// Builds the static editorial copy (public/data/editorial) from the engine's working files in
// src/data/editorial, with no network. Use when the database is unreachable, and only while the working files
// match what is published (they did on 2026-12-10: all 1,002 articles published, none edited afterwards).
// Every article is written as "published", the state it has in the CMS.
//   node scripts/export-editorial-local.mjs
import { mkdir, readFile, readdir, writeFile, rm } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const src = path.join(root, "src", "data", "editorial");
const out = path.join(root, "public", "data", "editorial");
const readJson = async (file) => JSON.parse(await readFile(file, "utf8"));

const { articles: index } = await readJson(path.join(src, "index.json"));
const published = index.map((e) => ({ ...e, status: "published" }));

await rm(path.join(out, "articles"), { recursive: true, force: true });
await mkdir(path.join(out, "articles"), { recursive: true });

let written = 0;
const missing = [];
for (const e of published) {
  const dir = e.franchise.toLowerCase();
  const files = [path.join(src, "articles", dir, `${e.id}.json`), path.join(src, "evidence", dir, `${e.id}.json`)];
  let article, evidence;
  try {
    [article, evidence] = await Promise.all(files.map(readJson));
  } catch {
    missing.push(e.id);
    continue;
  }
  await writeFile(path.join(out, "articles", `${e.id}.json`), JSON.stringify({ article: { ...article, status: "published" }, evidence }));
  written++;
}
if (missing.length) throw new Error(`Missing article or evidence files for ${missing.length} ids, e.g. ${missing.slice(0, 3).join(", ")}`);
await writeFile(path.join(out, "index.json"), JSON.stringify(published));
const per = {};
for (const e of published) per[e.franchise] = (per[e.franchise] ?? 0) + 1;
console.log(`Wrote ${written} articles`, per);
