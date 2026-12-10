// Copies a stored warehouse file to <name>.prev inside Supabase (no download), before upload-warehouse-file.ts replaces it.
// Usage (from artifacts/api-server): npx tsx --env-file=../../env/supabase.env scripts/backup-warehouse-file.ts sqlite.db
import { scoutPostgresClient } from "../src/services/scout/scout-postgres.js";
import { FILES_SCHEMA } from "../src/services/warehouse-files.js";

const name = process.argv[2];
if (!name) throw new Error("usage: backup-warehouse-file.ts <name>");
const client = scoutPostgresClient();
await client.connect();
try {
  await client.query("BEGIN");
  await client.query(`DELETE FROM ${FILES_SCHEMA}.chunks WHERE name = $1`, [`${name}.prev`]);
  const { rowCount } = await client.query(
    `INSERT INTO ${FILES_SCHEMA}.chunks (name, part, parts, sha256, data, uploaded_at)
     SELECT $1, part, parts, sha256, data, uploaded_at FROM ${FILES_SCHEMA}.chunks WHERE name = $2`, [`${name}.prev`, name]);
  if (!rowCount) throw new Error(`no stored file named ${name}`);
  await client.query("COMMIT");
  const { rows } = await client.query(
    `SELECT name, count(*)::int n, max(parts) parts, max(uploaded_at) uploaded FROM ${FILES_SCHEMA}.chunks WHERE name IN ($1, $2) GROUP BY name`, [name, `${name}.prev`]);
  console.log(rows);
} catch (e) {
  await client.query("ROLLBACK").catch(() => {});
  throw e;
} finally {
  await client.end();
}
