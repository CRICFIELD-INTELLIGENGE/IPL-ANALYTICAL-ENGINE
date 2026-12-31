// Local prototype: IPL 2019-24 ball detail (line, length, shot, control, wagon wheel) from the Ganjoo dataset.
// The data file is git-excluded and its author's permission to publish is still pending, so this must stay off any public deploy.
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";

interface File { rows: number; years: [number, number]; tables: Record<string, string[]>; cols: Record<string, number[]> }
let cache: File | null | undefined;
const load = (): File | null => {
  if (cache !== undefined) return cache;
  const p = path.resolve(process.cwd(), "data/ganjoo/ipl.json");
  cache = existsSync(p) ? (JSON.parse(readFileSync(p, "utf8")) as File) : null;
  return cache;
};

export interface GanjooQuery { name: string; alt?: string; role: "bat" | "bowl"; from?: number; to?: number; innings?: 1 | 2; phase?: "powerplay" | "middle" | "death"; opponent?: string }
const r1 = (n: number) => Math.round(n * 10) / 10;
const norm = (s: string) => s.toLowerCase().replace(/[^a-z ]/g, "").trim();

// "V Kohli" and "Virat Kohli" are the same person: match full name first, then initial + surname.
function findIndex(table: string[], name: string, alt?: string): number {
  const want = [name, alt].filter(Boolean).map((x) => norm(x!));
  let i = table.findIndex((t) => want.includes(norm(t)));
  if (i >= 0) return i;
  const hit = want.map((w) => w.split(" ")).filter((p) => p.length > 1)[0];
  if (!hit) return -1;
  const [first, last] = [hit[0], hit[hit.length - 1]];
  const hits = table.map((t, k) => [norm(t).split(" "), k] as const).filter(([p, k]) => p[p.length - 1] === last && (p[0][0] === first[0]) && table[k] !== "");
  return hits.length === 1 ? hits[0][1] : -1;
}

export function ganjooIpl(q: GanjooQuery) {
  const f = load();
  if (!f) return { available: false as const, reason: "The ball-detail file is not installed on this server." };
  const t = f.tables, c = f.cols, who = q.role === "bat" ? "bat" : "bowl";
  const pid = findIndex(t[who], q.name, q.alt);
  if (pid < 0) return { available: true as const, found: false as const, years: f.years };
  const oppId = q.opponent ? t[q.role === "bat" ? "wteam" : "bteam"].indexOf(q.opponent.toUpperCase()) : -1;
  if (q.opponent && oppId < 0) return { available: true as const, found: true as const, years: f.years, balls: 0 };
  const oppCol = q.role === "bat" ? c.wteam : c.bteam;
  const LEN = new Map<string, { b: number; r: number; o: number; ok: number }>();
  const SHOT = new Map<string, { b: number; r: number; o: number; ok: number }>();
  const AREA = new Map<string, { r: number; b: number; fours: number; sixes: number }>();
  const CTL = new Map<string, number>();
  const wagon: [number, number, number][] = [];
  let balls = 0, runs = 0, outs = 0;
  const GOOD = new Set(["under control", "well timed"]);
  const bump = (m: Map<string, { b: number; r: number; o: number; ok: number }>, k: string, r: number, o: number, ok: boolean) => {
    const x = m.get(k) ?? m.set(k, { b: 0, r: 0, o: 0, ok: 0 }).get(k)!; x.b++; x.r += r; x.o += o; x.ok += ok ? 1 : 0;
  };
  for (let i = 0; i < f.rows; i++) {
    if (c[who][i] !== pid || c.f[i] !== 1) continue;
    if (q.from && c.y[i] < q.from) continue;
    if (q.to && c.y[i] > q.to) continue;
    if (q.innings && c.inn[i] !== q.innings) continue;
    if (oppId >= 0 && oppCol[i] !== oppId) continue;
    const ov = c.ov[i];
    if (q.phase && (q.phase === "powerplay" ? ov > 6 : q.phase === "middle" ? ov < 7 || ov > 15 : ov < 16 || ov > 20)) continue;
    const r = c.r[i], o = q.role === "bat" ? c.o[i] : c.k[i], ctl = t.ctl[c.ctl[i]], good = GOOD.has(ctl);
    balls++; runs += r; outs += o;
    bump(LEN, `${t.len[c.len[i]]}|${t.line[c.line[i]]}`, r, o, good);
    if (t.shot[c.shot[i]]) bump(SHOT, t.shot[c.shot[i]], r, o, good);
    CTL.set(ctl, (CTL.get(ctl) ?? 0) + 1);
    const ar = t.area[c.area[i]];
    if (ar && ar !== "miss") { const x = AREA.get(ar) ?? AREA.set(ar, { r: 0, b: 0, fours: 0, sixes: 0 }).get(ar)!; x.b++; x.r += r; if (r === 4) x.fours++; if (r === 6) x.sixes++; }
    if (c.a[i] >= 0 && c.m[i] > 0 && r > 0) wagon.push([c.a[i], c.m[i], r]);
  }
  const sr = (r: number, b: number) => (b ? r1((r * 100) / b) : null);
  const step = Math.max(1, Math.ceil(wagon.length / 700));
  return {
    available: true as const, found: true as const, years: f.years, balls, runs, outs,
    pitch: [...LEN].map(([k, x]) => { const [len, line] = k.split("|"); return { len, line, balls: x.b, runs: x.r, outs: x.o, strikeRate: sr(x.r, x.b), control: r1((x.ok * 100) / x.b) }; }),
    shots: [...SHOT].map(([shot, x]) => ({ shot, balls: x.b, runs: x.r, outs: x.o, strikeRate: sr(x.r, x.b), control: r1((x.ok * 100) / x.b) })).sort((a, b) => b.balls - a.balls).slice(0, 12),
    areas: [...AREA].map(([area, x]) => ({ area, balls: x.b, runs: x.r, fours: x.fours, sixes: x.sixes })).sort((a, b) => b.runs - a.runs),
    control: [...CTL].map(([label, n]) => ({ label, n })).sort((a, b) => b.n - a.n),
    wagon: wagon.filter((_, i) => i % step === 0),
    wagonTotal: wagon.length,
  };
}
