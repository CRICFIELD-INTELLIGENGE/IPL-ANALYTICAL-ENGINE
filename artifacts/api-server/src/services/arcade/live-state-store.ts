import { platform } from "../platform/store";
import { DatabaseSync } from "node:sqlite";
import { tmpdir } from "node:os";
import path from "node:path";

let serverlessDb: DatabaseSync | undefined;
let sqliteUnavailable = false;
const memoryFallback = new Map<string, { state: string; expiresAt: number }>();

function memKey(kind: string, code: string) {
  return `${kind}:${code}`;
}

// Separate from the read-only cricket warehouse. Persist private room state in
// the existing platform database (or /tmp SQLite on Vercel, with in-memory fallback).
function db(): DatabaseSync | null {
  if (sqliteUnavailable) return null;
  try {
    const d = process.env.VERCEL
      ? (serverlessDb ??= new DatabaseSync(path.join(tmpdir(), "cricfield-arcade-rooms.sqlite")))
      : platform().db;
    d.exec(`CREATE TABLE IF NOT EXISTS arcade_live_states (
      kind TEXT NOT NULL, code TEXT NOT NULL, state TEXT NOT NULL,
      expires_at INTEGER NOT NULL, PRIMARY KEY(kind, code)
    )`);
    return d;
  } catch {
    sqliteUnavailable = true;
    return null;
  }
}

export function loadLiveState<T>(kind: string, code: string): T | undefined {
  const d = db();
  if (!d) {
    const entry = memoryFallback.get(memKey(kind, code));
    if (!entry || entry.expiresAt <= Date.now()) {
      memoryFallback.delete(memKey(kind, code));
      return undefined;
    }
    return JSON.parse(entry.state) as T;
  }
  const row = d
    .prepare(
      "SELECT state FROM arcade_live_states WHERE kind=? AND code=? AND expires_at>?",
    )
    .get(kind, code, Date.now()) as { state: string } | undefined;
  return row ? (JSON.parse(row.state) as T) : undefined;
}

export function saveLiveState(
  kind: string,
  code: string,
  state: unknown,
  expiresAt: number,
) {
  const serialized = JSON.stringify(state);
  const d = db();
  if (!d) {
    memoryFallback.set(memKey(kind, code), { state: serialized, expiresAt });
    return;
  }
  d.prepare(
    `INSERT INTO arcade_live_states VALUES(?,?,?,?)
    ON CONFLICT(kind,code) DO UPDATE SET state=excluded.state, expires_at=excluded.expires_at`,
  ).run(kind, code, serialized, expiresAt);
}

export function pruneLiveStates() {
  const now = Date.now();
  const d = db();
  if (!d) {
    for (const [k, v] of memoryFallback) {
      if (v.expiresAt <= now) memoryFallback.delete(k);
    }
    return;
  }
  d.prepare("DELETE FROM arcade_live_states WHERE expires_at<=?").run(now);
}

export function deleteLiveState(kind: string, code: string) {
  const d = db();
  if (!d) {
    memoryFallback.delete(memKey(kind, code));
    return;
  }
  d.prepare("DELETE FROM arcade_live_states WHERE kind=? AND code=?").run(kind, code);
}
