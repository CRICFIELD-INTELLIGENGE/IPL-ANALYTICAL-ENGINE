// Pitch map, shot types and scoring areas from CricField's own commentary-derived labels (every season 2008-26).
// Counterpart of shot-maps.tsx, which uses the tracked 2019-24 file. Labels are read from match commentary, so only
// part of the balls carry them; the coverage is shown with every chart. Season range and phase come from the filter rail.
import { useState } from "react";
import { useSearch } from "wouter";
import { useLensPlayer } from "@/lib/batter-lens-data";
import { Bar, Head, cap, f1, tile } from "./ui";

// Lens label order: lengths 0 Bouncer .. 7 Full toss. Shown top to bottom from full toss to bouncer, like the tracked pitch map.
const LEN_ORDER = [7, 6, 5, 4, 3, 2, 1, 0];
type Cell = { balls: number; runs: number; outs: number };
const add = (m: Map<string, Cell>, k: string, r: number, w: number) => { const c = m.get(k) ?? { balls: 0, runs: 0, outs: 0 }; c.balls++; c.runs += r; c.outs += w; m.set(k, c); };

export function LensDetail({ names, only }: { names: (string | null | undefined)[]; only: "pitch" | "shots" | "areas" }) {
  const sp = new URLSearchParams(useSearch());
  const { index, player, missing } = useLensPlayer(names);
  const [metric, setMetric] = useState<"balls" | "sr" | "outs">("balls");
  const b = player.data?.balls, meta = index.data;
  if (missing) return <div className={tile}><p className="text-sm text-white/60">No commentary-labelled balls for this player.</p></div>;
  if (!b || !meta) return <p className="text-sm text-white/40">Loading…</p>;

  const from = Number(sp.get("from")) || -Infinity, to = Number(sp.get("to")) || Infinity, ph = sp.get("phase");
  const inPhase = (o: number) => !ph || (ph === "powerplay" ? o < 6 : ph === "middle" ? o >= 6 && o < 15 : o >= 15);
  const picked: number[] = [];
  for (let i = 0; i < b.s.length; i++) if (b.s[i] >= from && b.s[i] <= to && inPhase(b.o[i])) picked.push(i);
  const has = (i: number) => (only === "pitch" ? b.l[i] >= 0 && b.n[i] >= 0 : only === "shots" ? b.h[i] >= 0 : b.z[i] >= 0);
  const used = picked.filter(has);
  const years = used.map((i) => b.s[i]);
  const lo = years.length ? Math.min(...years) : null, hi = years.length ? Math.max(...years) : null;
  const pct = picked.length ? Math.round((used.length / picked.length) * 100) : 0;
  const unsupported = ["inn", "opp", "venue"].filter((k) => sp.get(k));

  const note = (
    <p className="text-[10px] text-white/35">
      Source: CricField commentary labels · {used.length} of {picked.length} balls faced carry this label ({pct}%){lo != null ? ` · IPL ${lo === hi ? lo : `${lo}–${hi}`}` : ""}. Read from match commentary, not ball tracking, so early seasons are thinner.
      {unsupported.length > 0 && <span className="text-amber-300/80"> Innings, opposition and ground are not in this file, so they are not applied.</span>}
    </p>
  );
  if (!used.length) return <div className="space-y-3">{note}<div className={tile}><p className="text-sm text-white/60">No labelled balls fit these filters. Widen the season range or clear the phase.</p></div></div>;

  if (only === "pitch") {
    const cells = new Map<string, Cell>();
    used.forEach((i) => add(cells, `${b.l[i]}|${b.n[i]}`, b.r[i], b.w[i]));
    const val = (c?: Cell) => (!c ? 0 : metric === "balls" ? c.balls : metric === "outs" ? c.outs : c.balls ? (c.runs / c.balls) * 100 : 0);
    const max = Math.max(1, ...[...cells.values()].filter((c) => metric !== "sr" || c.balls >= 5).map(val));
    return (
      <div className="space-y-3">
        {note}
        <div className={tile}>
          <div className="flex items-start justify-between gap-2">
            <Head title="Pitch map" sub="Where the ball landed against him: length down, line across." />
            <div className="flex shrink-0 gap-1">{([["balls", "Balls"], ["sr", "Strike rate"], ["outs", "Outs"]] as const).map(([k, l]) => (
              <button key={k} type="button" aria-pressed={metric === k} onClick={() => setMetric(k)} className={`rounded-full border px-2 py-0.5 text-[10px] font-bold ${metric === k ? "border-primary bg-primary/15 text-white" : "border-white/10 text-white/50 hover:text-white"}`}>{l}</button>))}</div>
          </div>
          <div className="grid gap-1" style={{ gridTemplateColumns: `6.5rem repeat(${meta.lines.length}, 1fr)` }}>
            <span />{meta.lines.map((l) => <span key={l} className={`${cap} text-center`}>{l}</span>)}
            {LEN_ORDER.map((li) => (
              <div key={li} className="contents">
                <span className={`${cap} self-center`}>{meta.lengths[li]}</span>
                {meta.lines.map((_, ni) => {
                  const c = cells.get(`${li}|${ni}`), v = val(c), faded = !c || (metric === "sr" && c.balls < 5);
                  return (
                    <div key={ni} title={c ? `${c.balls} balls · ${c.runs} runs · SR ${f1(c.balls ? (c.runs / c.balls) * 100 : null)} · ${c.outs} out` : "no balls"}
                      className="flex h-9 items-center justify-center rounded text-[10px] font-bold text-white" style={{ background: faded ? "rgba(255,255,255,0.03)" : `rgba(56,189,248,${0.12 + 0.75 * (v / max)})` }}>
                      {c && !faded ? (metric === "sr" ? Math.round(v) : v) : ""}
                    </div>);
                })}
              </div>))}
          </div>
          <p className="mt-2 text-[10px] text-white/30">Hover a square for runs and strike rate. Strike rate shows only squares with 5 or more balls.</p>
        </div>
      </div>
    );
  }

  if (only === "shots") {
    const shots = new Map<string, Cell>();
    used.forEach((i) => add(shots, String(b.h[i]), b.r[i], b.w[i]));
    const rows = [...shots.entries()].map(([k, c]) => ({ name: meta.shots[Number(k)], ...c })).sort((x, y) => y.balls - x.balls).slice(0, 10);
    const max = Math.max(1, ...rows.map((r) => r.balls));
    return (
      <div className="space-y-3">
        {note}
        <div className={tile}>
          <Head title="Shot types" sub="What he plays, how fast it scores and how often it gets him out." />
          <div className="space-y-2">{rows.map((r) => (
            <div key={r.name}>
              <div className="mb-1 flex justify-between text-[11px]"><span className="font-bold text-white/80">{r.name}</span><span className="text-white/50"><b className="text-white">{r.balls}</b> balls · SR {f1(r.balls ? (r.runs / r.balls) * 100 : null)} · {r.outs} out</span></div>
              <Bar v={r.balls} max={max} />
            </div>))}</div>
        </div>
      </div>
    );
  }

  const areas = new Map<string, Cell & { fours: number; sixes: number }>();
  used.forEach((i) => { const k = String(b.z[i]); const c = areas.get(k) ?? { balls: 0, runs: 0, outs: 0, fours: 0, sixes: 0 }; c.balls++; c.runs += b.r[i]; c.outs += b.w[i]; if (b.r[i] === 4) c.fours++; if (b.r[i] === 6) c.sixes++; areas.set(k, c); });
  const rows = [...areas.entries()].map(([k, c]) => ({ name: meta.sectors[Number(k)], ...c })).sort((x, y) => y.runs - x.runs);
  const max = Math.max(1, ...rows.map((r) => r.runs));
  return (
    <div className="space-y-3">
      {note}
      <div className={tile}>
        <Head title="Where the runs go" sub="Runs by area of the ground, with fours and sixes. Coarse sectors from commentary; there is no shot angle for these seasons." />
        <div className="space-y-1.5">{rows.map((r) => (
          <div key={r.name} className="grid grid-cols-[7.5rem_1fr_9rem] items-center gap-2 text-[11px]">
            <span className="truncate font-bold text-white/70">{r.name}</span><Bar v={r.runs} max={max} />
            <span className="text-right text-white/50"><b className="text-white">{r.runs}</b> · {r.fours}×4 · {r.sixes}×6</span>
          </div>))}</div>
      </div>
    </div>
  );
}
