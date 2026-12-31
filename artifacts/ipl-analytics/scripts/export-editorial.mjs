// One-off, read-only export of the published editorial articles from Supabase into static files, so the
// site reads them without a database call: public/data/editorial/index.json and articles/<id>.json.
// Re-run after publishing in Supabase. Nothing is written back to Supabase.
//
//   Direct database (works even when the REST API is over quota; the URL never leaves your machine):
//     $env:EDITORIAL_DB_URL = "postgresql://..."; node scripts/export-editorial.mjs
//   Public REST API (no secrets, needs the project to be within its egress quota):
//     node scripts/export-editorial.mjs
import { mkdir, writeFile, rm } from "node:fs/promises";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import path from "node:path";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const out = path.join(root, "public", "data", "editorial");
const REST = "https://tyzmedbpwvndgtxmzbxm.supabase.co/rest/v1";
const KEY = "sb_publishable_FBBaSs1pk8IkSjCqle97Mw_r214JqvU";

async function viaDatabase(url) {
  const require = createRequire(path.join(root, "..", "api-server", "package.json"));
  const { Client } = require("pg");
  // Split by hand on the LAST "@" so a password containing "@", ":" or "/" still works unencoded.
  const m = /^postgres(?:ql)?:\/\/(.*)@([^@\/?:\s]+)(?::(\d+))?\/([^?\s]*)/.exec(url.trim());
  if (!m) throw new Error("EDITORIAL_DB_URL must look like postgresql://USER:PASSWORD@HOST:PORT/postgres");
  const colon = m[1].indexOf(":");
  const dec = (v) => { try { return decodeURIComponent(v); } catch { return v; } };
  const user = dec(colon < 0 ? m[1] : m[1].slice(0, colon));
  const password = colon < 0 ? undefined : dec(m[1].slice(colon + 1));
  console.log(`Connecting to ${m[2]}:${m[3] ?? 5432} as ${user}`);
  const db = new Client({ host: m[2], port: Number(m[3] ?? 5432), user, password, database: m[4] || "postgres", ssl: { rejectUnauthorized: false } });
  await db.connect();
  try {
    const index = (await db.query("select * from public.editorial_index")).rows;
    const articles = (await db.query("select id, article, evidence from public.editorial_article")).rows;
    return { index, articles };
  } finally {
    await db.end();
  }
}

async function page(query) {
  const rows = [];
  for (let offset = 0; ; offset += 200) {
    const res = await fetch(`${REST}/${query}&order=id&limit=200&offset=${offset}`, { headers: { apikey: KEY } });
    if (!res.ok) throw new Error(`REST ${res.status}: ${(await res.text()).slice(0, 200)}`);
    const chunk = await res.json();
    rows.push(...chunk);
    if (chunk.length < 200) return rows;
  }
}
async function viaRest() {
  return { index: await page("editorial_index?select=*"), articles: await page("editorial_article?select=id,article,evidence") };
}

const { index, articles } = process.env.EDITORIAL_DB_URL ? await viaDatabase(process.env.EDITORIAL_DB_URL) : await viaRest();
const published = index.filter((e) => e.status === "published");
const ids = new Set(published.map((e) => e.id));
const bodies = articles.filter((a) => ids.has(a.id));
if (published.length === 0 || bodies.length !== published.length) {
  throw new Error(`Refusing to write: ${published.length} published index rows but ${bodies.length} article bodies.`);
}

await rm(path.join(out, "articles"), { recursive: true, force: true });
await mkdir(path.join(out, "articles"), { recursive: true });
await writeFile(path.join(out, "index.json"), JSON.stringify(published));
for (const a of bodies) await writeFile(path.join(out, "articles", `${a.id}.json`), JSON.stringify({ article: a.article, evidence: a.evidence }));
const per = {};
for (const e of published) per[e.franchise] = (per[e.franchise] ?? 0) + 1;
console.log(`Wrote ${published.length} articles`, per);
