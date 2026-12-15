// Official IPL auction page as a Tier-1 source. The public page (robots.txt allows it; /api/ is disallowed and never used)
// embeds the live auction state in its HTML: per-team purse / squad / overseas counts and a soldPlayers list.
// Verified on 16 Dec 2026 before the first hammer: `teams` is populated and matches our baseline to the lakh; `soldPlayers`
// was still empty, so its row layout is UNVERIFIED. The parser therefore trusts nothing it cannot cross-check:
//   a sold row becomes a ledger event only if the player maps to exactly one registry lot, the team is known, and the
//   price (read in whichever unit makes the numbers agree) equals the drop in that team's official purse.
// Anything else is reported as a discrepancy for the operator; nothing is guessed and nothing is silently dropped.
import { getRegistry } from "../auction-2027/registry";
import { aliasesOf } from "../auction-2027/late-additions";
import { normName } from "../intelligence/identity";
import { buildState, TEAMS, type Team } from "../auction-plan/plan";
import { RateLimited, registerProvider, providerIds, type FeedProvider } from "./hub";

export const OFFICIAL_URL = "https://www.iplt20.com/auction/2027";
export const OFFICIAL_ID = "ipl-official";

export interface OfficialTeamRow { team: Team; purseRemainingLakh: number; totalPlayers: number; playersBought: number; overseas: number }
export interface OfficialSnapshot { teams: OfficialTeamRow[]; soldPlayers: Record<string, unknown>[] }

export interface OfficialReconciliation {
  checkedAt: string | null;
  snapshot: { teams: number; soldRows: number } | null;
  /** Official purse (lakh) per team minus our ledger-derived purse. Zero everywhere means the two agree. */
  purseDeltaLakh: Partial<Record<Team, number>>;
  /** Sold rows we could not turn into an event, with the reason. Shown to the operator. */
  unresolved: { name: string; reason: string }[];
  schemaVerified: boolean;
}
const recon: OfficialReconciliation = { checkedAt: null, snapshot: null, purseDeltaLakh: {}, unresolved: [], schemaVerified: false };
export const officialReconciliation = (): OfficialReconciliation => ({ ...recon, purseDeltaLakh: { ...recon.purseDeltaLakh }, unresolved: [...recon.unresolved] });

/** Reads the JSON array that follows `"key":` in the page's embedded (escaped) state. */
function arrayAfter(text: string, key: string): unknown[] | null {
  const at = text.indexOf(`"${key}":[`);
  if (at < 0) return null;
  let i = at + key.length + 3, depth = 0, inStr = false;
  const start = i;
  for (; i < text.length; i++) {
    const c = text[i]!;
    if (inStr) { if (c === "\\") i++; else if (c === '"') inStr = false; continue; }
    if (c === '"') inStr = true;
    else if (c === "[") depth++;
    else if (c === "]" && --depth === 0) { try { return JSON.parse(text.slice(start, i + 1)) as unknown[]; } catch { return null; } }
  }
  return null;
}

export function parseOfficialPage(html: string): OfficialSnapshot | null {
  const text = html.replace(/\\"/g, '"').replace(/\\\\/g, "\\");
  const rawTeams = arrayAfter(text, "teams");
  if (!rawTeams) return null;
  const teams: OfficialTeamRow[] = [];
  for (const t of rawTeams as Record<string, unknown>[]) {
    const short = String(t["shortName"] ?? "");
    const purse = Number(t["purseRemaining"] ?? NaN); // Number(null) would read as an empty purse
    if (!(TEAMS as readonly string[]).includes(short) || !Number.isFinite(purse) || purse < 0 || teams.some((x) => x.team === short)) continue;
    teams.push({ team: short as Team, purseRemainingLakh: Math.round(purse * 100), totalPlayers: Number(t["totalPlayers"]) || 0, playersBought: Number(t["playersBought"]) || 0, overseas: Number(t["overseas"]) || 0 });
  }
  if (teams.length !== TEAMS.length) return null;
  const sold = (arrayAfter(text, "soldPlayers") ?? []).filter((x): x is Record<string, unknown> => !!x && typeof x === "object");
  return { teams, soldPlayers: sold };
}

const str = (v: unknown) => (typeof v === "string" ? v : "");
const pick = (r: Record<string, unknown>, ...keys: string[]) => { for (const k of keys) if (r[k] != null && r[k] !== "") return r[k]; return undefined; };

/** Price readings in lakh for one row: display strings are exact; a bare number is tried as crore, lakh and rupees. */
function priceCandidates(r: Record<string, unknown>): number[] {
  const disp = str(pick(r, "priceDisplay", "soldPriceDisplay", "amountDisplay", "price_display"));
  const m = /([\d.]+)\s*(cr|crore|l|lakh|lac)/i.exec(disp);
  if (m) { const n = Number(m[1]); return [Math.round(/^c/i.test(m[2]!) ? n * 100 : n)]; }
  const n = Number(pick(r, "price", "soldPrice", "amount", "bidAmount", "finalPrice"));
  if (!Number.isFinite(n) || n <= 0) return [];
  return [...new Set([Math.round(n * 100), Math.round(n), Math.round(n / 100000)])].filter((x) => x > 0);
}

function teamOf(r: Record<string, unknown>): Team | null {
  const t = pick(r, "teamShortName", "shortName", "team", "franchise", "teamName");
  const flat = typeof t === "object" && t ? str((t as Record<string, unknown>)["shortName"]) : str(t);
  const up = flat.toUpperCase();
  if ((TEAMS as readonly string[]).includes(up)) return up as Team;
  return null;
}

/**
 * Turns the snapshot into ledger events and updates the reconciliation view. Pure apart from reading the current state.
 * A team's new sold rows are accepted only when their prices sum to exactly that team's official purse drop.
 */
export function eventsFromSnapshot(snap: OfficialSnapshot, now = new Date()): unknown[] {
  const reg = getRegistry()?.players ?? [];
  const byName = new Map<string, number[]>();
  for (const p of reg) for (const n of [p.displayName, ...aliasesOf(p.listSrNo)]) { const k = normName(n); byName.set(k, [...new Set([...(byName.get(k) ?? []), p.listSrNo])]); }
  const st = buildState([]);

  recon.checkedAt = now.toISOString();
  recon.snapshot = { teams: snap.teams.length, soldRows: snap.soldPlayers.length };
  recon.unresolved = [];
  recon.purseDeltaLakh = {};
  for (const o of snap.teams) recon.purseDeltaLakh[o.team] = o.purseRemainingLakh - st.teams[o.team].purse;

  type Row = { srNo: number; name: string; team: Team; prices: number[] };
  const rows: Row[] = [];
  const overseasLot = new Map(reg.map((p) => [p.listSrNo, p.overseas]));
  for (const r of snap.soldPlayers) {
    const name = str(pick(r, "playerName", "name", "fullName")) || str((r["player"] as Record<string, unknown> | undefined)?.["name"]);
    const team = teamOf(r);
    const ids = byName.get(normName(name)) ?? [];
    if (!name || !team) { recon.unresolved.push({ name: name || "(unnamed row)", reason: "team_or_name_unreadable" }); continue; }
    if (ids.length !== 1) { recon.unresolved.push({ name, reason: ids.length ? "ambiguous_name" : "not_in_registry" }); continue; }
    const srNo = ids[0]!;
    rows.push({ srNo, name, team, prices: priceCandidates(r) });
  }

  // one row per lot: identical repeats collapse, contradicting repeats are held for the operator
  const fresh: Row[] = [];
  for (const srNo of new Set(rows.map((x) => x.srNo))) {
    const same = rows.filter((x) => x.srNo === srNo), first = same[0]!;
    if (same.some((x) => x.team !== first.team || x.prices.join() !== first.prices.join())) { recon.unresolved.push({ name: first.name, reason: "conflicting_duplicate_rows" }); continue; }
    if (st.status.get(srNo) !== "sold") { fresh.push(first); continue; }
    const held = TEAMS.flatMap((t) => st.teams[t].bought.map((b) => ({ ...b, team: t }))).find((b) => b.srNo === srNo);
    if (held && (held.team !== first.team || (first.prices.length > 0 && !first.prices.includes(held.priceLakh))))
      recon.unresolved.push({ name: first.name, reason: `conflicts_with_ledger(${held.team})` });
  }

  const out: unknown[] = [];
  for (const team of TEAMS) {
    const rows = fresh.filter((x) => x.team === team);
    if (!rows.length) continue;
    const drop = -(recon.purseDeltaLakh[team] ?? 0); // official purse lower than ours by this much
    // one unit for the whole team: every row must be readable in it, and the sum must equal the purse drop
    const units = rows.every((x) => x.prices.length) ? rows[0]!.prices.map((_, k) => k) : [];
    let chosen: number[] | null = null;
    for (const k of units) {
      const prices = rows.map((x) => x.prices[Math.min(k, x.prices.length - 1)]!);
      if (prices.reduce((a, b) => a + b, 0) === drop) { chosen = prices; break; }
    }
    if (!chosen) { for (const x of rows) recon.unresolved.push({ name: x.name, reason: `price_does_not_match_purse_drop(${team})` }); continue; }
    // squad and overseas counts must have grown by exactly these rows (25-man squad, 8 overseas)
    const official = snap.teams.find((o) => o.team === team)!;
    const addedSquad = official.totalPlayers - (25 - st.teams[team].slots);
    const addedOverseas = official.overseas - (8 - st.teams[team].overseasSlots);
    if (addedSquad !== rows.length || addedOverseas !== rows.filter((x) => overseasLot.get(x.srNo)).length) {
      for (const x of rows) recon.unresolved.push({ name: x.name, reason: `squad_count_does_not_match(${team})` });
      continue;
    }
    rows.forEach((x, i) => out.push({
      eventId: `sold:${x.srNo}:${team}:${chosen![i]}`, eventType: "PLAYER_SOLD", srNo: x.srNo, player: x.name, team, priceLakh: chosen![i]!,
      observedAt: now.toISOString(), note: "Official IPL auction page (price agrees with the team's official purse)",
    }));
  }
  recon.schemaVerified = out.length > 0 || recon.schemaVerified;
  return out;
}

export function officialProvider(opts: { intervalMs?: number; fetchImpl?: typeof fetch } = {}): FeedProvider {
  const f = opts.fetchImpl ?? fetch;
  return {
    id: OFFICIAL_ID,
    provenance: "verified",
    intervalMs: opts.intervalMs ?? 15_000,
    async fetch() {
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 4000);
      try {
        const res = await f(OFFICIAL_URL, { headers: { accept: "text/html", "user-agent": "CricField-auction-tracker/1.0 (+https://www.cricfield.in)" }, signal: ctrl.signal });
        if (res.status === 429 || res.status === 503) throw new RateLimited(Math.max(30, Number(res.headers.get("retry-after")) || 60) * 1000);
        if (!res.ok) throw new Error(`official_http_${res.status}`);
        const snap = parseOfficialPage(await res.text());
        if (!snap) throw new Error("official_payload_unreadable");
        return eventsFromSnapshot(snap);
      } finally { clearTimeout(timer); }
    },
  };
}

/** On by default; AUCTION_OFFICIAL_SOURCE=off switches it off without a deploy of code. */
export function registerOfficialProvider(): void {
  if (process.env["AUCTION_OFFICIAL_SOURCE"] === "off" || providerIds().includes(OFFICIAL_ID)) return;
  registerProvider(officialProvider());
}
