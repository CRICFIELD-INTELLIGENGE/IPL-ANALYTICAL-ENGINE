// Pitch map, wagon wheel, shot types and control for one player, cut by the shared filter bar.
// Source: the local IPL 2019-24 ball-detail file (/api/ganjoo-ipl). Other seasons have no line/length/shot data.
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useSearch } from "wouter";
import { apiGet } from "@/lib/discovery-api";
import { Bar, Head, cap, f1, tile } from "./ui";

interface Cell { len: string; line: string; balls: number; runs: number; outs: number; strikeRate: number | null; control: number }
interface Data {
  available: boolean; reason?: string; found?: boolean; years?: [number, number]; balls?: number; runs?: number; outs?: number;
  pitch?: Cell[]; shots?: { shot: string; balls: number; runs: number; outs: number; strikeRate: number | null; control: number }[];
  areas?: { area: string; balls: number; runs: number; fours: number; sixes: number }[]; control?: { label: string; n: number }[];
  wagon?: [number, number, number][]; wagonTotal?: number;
}
const LENGTHS = ["full toss", "yorker", "half volley", "length ball", "back of a length", "short", "bouncer"];
const LINES = ["wide outside off", "outside off", "off", "middle", "leg", "down leg"];
const CTL_TONE: Record<string, string> = { "well timed": "bg-emerald-400/70", "under control": "bg-sky-400/60", "mis-timed": "bg-amber-400/70", edge: "bg-rose-400/70", miss: "bg-rose-500/60", "hit pad": "bg-white/30" };
const TEXT: Record<string, string> = { "wide outside off": "wide off", "outside off": "outside off", "down leg": "down leg", "back of a length": "back of length", "length ball": "good length", "half volley": "half volley", "full toss": "full toss" };

export function ShotMaps({ name, fullName, role, only }: { name: string; fullName?: string; role: "bat" | "bowl"; only?: "pitch" | "shots" | "areas" }) {
  const show = (k: "pitch" | "shots" | "areas") => !only || only === k;
  const search = new URLSearchParams(useSearch());
  const [metric, setMetric] = useState<"balls" | "sr" | "outs">("balls");
  const p = new URLSearchParams({ name, role });
  if (fullName) p.set("alt", fullName);
  ["from", "to", "phase"].forEach((k) => search.get(k) && p.set(k, search.get(k)!));
  if (search.get("inn")) p.set("innings", search.get("inn")!);
  if (search.get("opp")) p.set("opponent", search.get("opp")!);
  const url = `/api/ganjoo-ipl?${p}`;
  const q = useQuery({ queryKey: ["ganjoo-ipl", url], queryFn: () => apiGet<Data>(url), staleTime: 300_000, placeholderData: (x) => x });
  const d = q.data;
  const bat = role === "bat";
  if (q.isLoading) return null;
  if (!d?.available) return <div className={tile}><p className="text-sm text-white/60">Ball-by-ball shot detail isn't installed on this server.</p></div>;
  if (!d.found) return <div className={tile}><p className="text-sm text-white/60">No line, length or shot detail for this player. The file covers IPL 2019 to {d.years?.[1]} only.</p></div>;
  if (!d.balls) return <div className={tile}><p className="text-sm text-white/60">No tracked balls fit these filters. Detail exists only for IPL 2019–24 and ignores the Ground filter.</p></div>;

  const cells = new Map((d.pitch ?? []).map((c) => [`${c.len}|${c.line}`, c]));
  const val = (c?: Cell) => (!c ? 0 : metric === "balls" ? c.balls : metric === "outs" ? c.outs : c.strikeRate ?? 0);
  const max = Math.max(1, ...(d.pitch ?? []).filter((c) => metric !== "sr" || c.balls >= 5).map(val));
  const R = 100, boundary = 205;
  const pts = (d.wagon ?? []).map(([a, m, r]) => { const rad = (a * Math.PI) / 180, k = Math.min(1, m / boundary) * R; return { x: -Math.cos(rad) * k, y: Math.sin(rad) * k, r }; });
  const maxShot = Math.max(1, ...(d.shots ?? []).map((s) => s.balls));
  const maxArea = Math.max(1, ...(d.areas ?? []).map((a) => a.runs));
  const totCtl = (d.control ?? []).reduce((s, c) => s + c.n, 0) || 1;
  const fours = pts.filter((x) => x.r === 4).length, sixes = pts.filter((x) => x.r === 6).length;
  return (
    <div className="space-y-4">
      <p className="text-[10px] text-white/35">IPL 2019–{d.years?.[1]} ball tracking · {d.balls} balls {bat ? "faced" : "bowled"} fit your filters. The Ground filter does not apply here.</p>
      <div className={`grid gap-3 ${only && only !== "areas" ? "" : "lg:grid-cols-2"}`}>
        <div className={`${tile} ${show("pitch") ? "" : "hidden"}`}>
          <div className="flex items-start justify-between gap-2">
            <Head title="Pitch map" sub={bat ? "Where the ball landed against him: length down, line across." : "Where he pitched it: length down, line across."} />
            <div className="flex shrink-0 gap-1">{([["balls", "Balls"], ["sr", bat ? "Strike rate" : "Runs/100"], ["outs", bat ? "Outs" : "Wickets"]] as const).map(([k, l]) => (
              <button key={k} type="button" onClick={() => setMetric(k)} className={`rounded-full border px-2 py-0.5 text-[10px] font-bold ${metric === k ? "border-primary bg-primary/15 text-white" : "border-white/10 text-white/45 hover:text-white"}`}>{l}</button>))}</div>
          </div>
          <div className="grid gap-1" style={{ gridTemplateColumns: `4.5rem repeat(${LINES.length}, 1fr)` }}>
            <span />{LINES.map((l) => <span key={l} className={`${cap} text-center`}>{TEXT[l] ?? l}</span>)}
            {LENGTHS.map((len) => (
              <div key={len} className="contents">
                <span className={`${cap} self-center`}>{TEXT[len] ?? len}</span>
                {LINES.map((line) => {
                  const c = cells.get(`${len}|${line}`), v = val(c), faded = !c || (metric === "sr" && c.balls < 5);
                  return (
                    <div key={line} title={c ? `${c.balls} balls · ${c.runs} runs · SR ${f1(c.strikeRate)} · ${c.outs} out · ${c.control}% in control` : "no balls"}
                      className="flex h-9 items-center justify-center rounded text-[10px] font-bold text-white" style={{ background: faded ? "rgba(255,255,255,0.03)" : `rgba(56,189,248,${0.12 + 0.7 * (v / max)})` }}>
                      {c && !faded ? (metric === "sr" ? Math.round(v) : v) : ""}
                    </div>);
                })}
              </div>))}
          </div>
          <p className="mt-2 text-[10px] text-white/30">Hover a square for runs, strike rate and control. Strike rate shows only squares with 5+ balls.</p>
        </div>

        <div className={`${tile} ${show("areas") ? "" : "hidden"}`}>
          <Head title="Wagon wheel" sub={`Every scoring shot ${bat ? "he hit" : "he conceded"}, from the middle. Bowler's end is at the top.${d.wagonTotal && d.wagonTotal > pts.length ? ` Showing ${pts.length} of ${d.wagonTotal}.` : ""}`} />
          <svg viewBox="-110 -110 220 220" className="mx-auto w-full max-w-[340px]" role="img" aria-label="Wagon wheel of scoring shots">
            <circle r={R} fill="rgba(16,185,129,0.06)" stroke="rgba(255,255,255,0.18)" />
            <circle r={R * 0.5} fill="none" stroke="rgba(255,255,255,0.08)" strokeDasharray="2 3" />
            <rect x="-3" y="-20" width="6" height="40" rx="2" fill="rgba(255,255,255,0.12)" />
            {pts.map((p, i) => <line key={i} x1="0" y1="0" x2={p.x} y2={p.y} strokeWidth={p.r >= 4 ? 0.9 : 0.5} stroke={p.r === 6 ? "#34d399" : p.r === 4 ? "#fbbf24" : "rgba(148,163,184,0.55)"} opacity={p.r >= 4 ? 0.85 : 0.5} />)}
          </svg>
          <div className="mt-2 flex flex-wrap justify-center gap-3 text-[10px] text-white/50">
            <span><i className="mr-1 inline-block h-1.5 w-3 rounded bg-emerald-400" />Sixes {sixes}</span><span><i className="mr-1 inline-block h-1.5 w-3 rounded bg-amber-400" />Fours {fours}</span><span><i className="mr-1 inline-block h-1.5 w-3 rounded bg-slate-400/60" />1–3 runs {pts.length - fours - sixes}</span>
          </div>
        </div>

        <div className={`${tile} ${show("shots") ? "" : "hidden"}`}>
          <Head title="Shot types" sub={bat ? "What he plays, how fast it scores, and how often he is in control." : "Shots played against him."} />
          <div className="space-y-2">{(d.shots ?? []).slice(0, 8).map((s) => (
            <div key={s.shot}>
              <div className="mb-1 flex justify-between text-[11px]"><span className="font-bold capitalize text-white/80">{s.shot}</span><span className="text-white/50"><b className="text-white">{f1(s.strikeRate)}</b> SR · {s.balls} balls · {s.outs} out · {Math.round(s.control)}% control</span></div>
              <Bar v={s.balls} max={maxShot} />
            </div>))}</div>
        </div>

        <div className={`${tile} ${show("areas") ? "" : "hidden"}`}>
          <Head title="Where the runs go" sub="Runs by area of the ground, with fours and sixes." />
          <div className="space-y-1.5">{(d.areas ?? []).slice(0, 9).map((a) => (
            <div key={a.area} className="grid grid-cols-[6rem_1fr_9rem] items-center gap-2 text-[11px]">
              <span className="truncate font-bold capitalize text-white/70">{a.area}</span><Bar v={a.runs} max={maxArea} tone="bg-emerald-400/55" />
              <span className="text-right text-white/50"><b className="text-white">{a.runs}</b> · {a.fours}×4 · {a.sixes}×6</span>
            </div>))}</div>
          <div className="mt-4"><div className={cap}>Quality of contact</div>
            <div className="mt-1.5 flex h-3 overflow-hidden rounded-full bg-white/5">{(d.control ?? []).map((c) => <div key={c.label} className={CTL_TONE[c.label] ?? "bg-white/20"} style={{ width: `${(c.n / totCtl) * 100}%` }} title={`${c.label}: ${Math.round((c.n / totCtl) * 100)}%`} />)}</div>
            <div className="mt-1.5 flex flex-wrap gap-x-3 gap-y-1 text-[10px] text-white/45">{(d.control ?? []).map((c) => <span key={c.label}><i className={`mr-1 inline-block h-1.5 w-2 rounded ${CTL_TONE[c.label] ?? "bg-white/20"}`} />{c.label} {Math.round((c.n / totCtl) * 100)}%</span>)}</div>
          </div>
        </div>
      </div>
    </div>
  );
}
