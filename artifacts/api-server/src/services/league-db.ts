// Read-only handle on data/ipl-league.sqlite3 (IPL incl. ball by ball), built by scripts/build-league-db.mjs.
// It ships inside the deployment, so league routes and the analyst's sql_query tool don't depend on the hosted warehouse.
import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";

export function getLeagueDbPath(): string {
  const candidates = [
    process.env.CRICFIELD_LEAGUE_DB_PATH?.trim(),
    path.join(process.cwd(), "artifacts", "api-server", "data", "ipl-league.sqlite3"), // Vercel / repo root
    path.join(process.cwd(), "data", "ipl-league.sqlite3"),                              // run from artifacts/api-server
  ].filter((p): p is string => !!p);
  return path.resolve(candidates.find((p) => fs.existsSync(p)) ?? candidates[candidates.length - 1]);
}

let db: DatabaseSync | null = null;
function conn(): DatabaseSync | null {
  if (db) return db;
  const p = getLeagueDbPath();
  if (!fs.existsSync(p)) return null;
  db = new DatabaseSync(p, { readOnly: true });
  db.exec("PRAGMA query_only = ON; PRAGMA temp_store = MEMORY;");
  return db;
}

export const isGlobalDbReady = () => conn() !== null;
export function queryAll<T>(sql: string, ...params: (string | number | null)[]): T[] {
  return (conn()?.prepare(sql).all(...params) ?? []) as unknown as T[];
}
export function queryOne<T>(sql: string, ...params: (string | number | null)[]): T | undefined {
  return conn()?.prepare(sql).get(...params) as unknown as T | undefined;
}
