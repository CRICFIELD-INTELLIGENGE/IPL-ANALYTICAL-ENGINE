// Batting Intelligence visuals: scoring mix as stacked bars, batters as phase-strike-rate bars, partnerships as run bars.
import { Link } from "wouter";
import { playerSlug } from "@/lib/aggregates";
import { panel, Title } from "../hq-shared";

type Mix = { rr: number; dotPct: number; singlesPct?: number | null; twosThreesPct?: number | null; foursPct?: number | null; sixesPct?: number | null; ballsPerBnd?: number | null };
type Batter = { name: string; innings: number; runs: number; sr: number; avgEntryOver: number; ppSR?: number | null; midSR?: number | null; deathSR?: number | null };
type Pship = { pair: string; runs: number; balls: number; rr: number; bndPct: number };

const SEGMENTS: { key: keyof Mix; label: string; color: string }[] = [
  { key: "dotPct", label: "Dots", color: "rgba(255,255,255,0.10)" },
  { key: "singlesPct", label: "Singles", color: "rgba(255,255,255,0.28)" },
  { key: "twosThreesPct", label: "2s & 3s", color: "rgba(255,255,255,0.48)" },
  { key: "foursPct", label: "Fours", color: "color-mix(in srgb, var(--team-accent) 65%, transparent)" },
  { key: "sixesPct", label: "Sixes", color: "var(--team-accent)" },
];

export function ScoringMix({ title, phases }: { title: string; phases: [string, Mix][] }) {
  return (
    <section className={panel} aria-label="Batting scoring composition by phase">
      <Title>{title}</Title>
      <div className="mt-3 grid gap-3 md:grid-cols-3">
        {phases.map(([name, m]) => (
          <div key={name} className="rounded-2xl border border-white/5 bg-white/[0.02] p-4">
            <div className="flex items-baseline justify-between">
              <span className="text-[9px] font-black uppercase tracking-widest text-white/30">{name}</span>
              <span className="text-[10px] font-bold text-white/40">{m.ballsPerBnd != null ? `a boundary every ${m.ballsPerBnd} balls` : ""}</span>
            </div>
            <div className="mt-1 text-3xl font-black tabular-nums text-white">{m.rr}<span className="ml-1 text-[11px] font-bold text-white/40">runs / over</span></div>
            <div className="mt-3 flex h-3 overflow-hidden rounded-full bg-white/5" role="img" aria-label={`${name} scoring mix`}>
              {SEGMENTS.map((s) => <div key={s.key} style={{ width: `${Number(m[s.key] ?? 0)}%`, background: s.color }} title={`${s.label} ${m[s.key] ?? "—"}%`} />)}
            </div>
            <div className="mt-2 grid grid-cols-5 gap-1 text-center">
              {SEGMENTS.map((s) => (
                <div key={s.key}>
                  <div className="text-[11px] font-black tabular-nums text-white/80">{m[s.key] ?? "—"}<span className="text-white/30">%</span></div>
                  <div className="text-[8px] font-bold uppercase tracking-wide text-white/30">{s.label}</div>
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
      <p className="mt-3 text-[10px] font-bold text-white/30">Share of legal balls by outcome. The brighter the bar, the more of the innings came from boundaries.</p>
    </section>
  );
}

const PHASE_MAX = 260;
function PhaseBar({ label, v }: { label: string; v?: number | null }) {
  return (
    <div className="min-w-0">
      <div className="flex items-baseline justify-between text-[9px] font-black uppercase tracking-widest text-white/30"><span>{label}</span><span className="text-[11px] tracking-normal text-white/80 tabular-nums">{v ?? "—"}</span></div>
      <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-white/5"><div className="h-full rounded-full bg-[var(--team-accent)]" style={{ width: `${v ? Math.min(100, (v / PHASE_MAX) * 100) : 0}%`, opacity: v ? 0.85 : 0 }} /></div>
    </div>
  );
}

export function BatterDeployment({ title, batters }: { title: string; batters: Batter[] }) {
  return (
    <section className={panel} aria-label="Batting deployment">
      <Title>{title}</Title>
      <div className="mt-3 grid gap-2 lg:grid-cols-2">
        {batters.map((b, i) => (
          <div key={b.name} className="rounded-2xl border border-white/5 bg-white/[0.02] p-3">
            <div className="flex items-center gap-3">
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-white/5 text-[11px] font-black text-white/50">{i + 1}</span>
              <div className="min-w-0 flex-1">
                <Link href={`/players/${playerSlug(b.name)}`} className="block truncate text-[13px] font-black text-white hover:text-[var(--team-accent)]">{b.name}</Link>
                <div className="text-[10px] font-bold text-white/40">{b.innings} inns · {b.runs} runs · enters around over {b.avgEntryOver}</div>
              </div>
              <div className="text-right"><div className="text-xl font-black tabular-nums text-white">{b.sr}</div><div className="text-[8px] font-black uppercase tracking-widest text-white/30">strike rate</div></div>
            </div>
            <div className="mt-3 grid grid-cols-3 gap-3">
              <PhaseBar label="Powerplay" v={b.ppSR} /><PhaseBar label="Middle" v={b.midSR} /><PhaseBar label="Death" v={b.deathSR} />
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}

export function PartnershipBars({ title, pairs }: { title: string; pairs: Pship[] }) {
  const max = Math.max(1, ...pairs.map((p) => p.runs));
  return (
    <section className={panel} aria-label="Partnership scoring intelligence">
      <Title>{title}</Title>
      <div className="mt-3 space-y-2.5">
        {pairs.map((p) => (
          <div key={p.pair} className="rounded-2xl border border-white/5 bg-white/[0.02] p-3">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <span className="text-[13px] font-black text-white">{p.pair}</span>
              <span className="text-[11px] font-bold text-white/50"><b className="text-white tabular-nums">{p.runs}</b> runs off {p.balls} · <b className="tabular-nums text-[var(--team-accent)]">{p.rr}</b> an over · {p.bndPct}% in boundaries</span>
            </div>
            <div className="mt-2 h-2 overflow-hidden rounded-full bg-white/5"><div className="h-full rounded-full bg-[var(--team-accent)]" style={{ width: `${(p.runs / max) * 100}%`, opacity: 0.85 }} /></div>
          </div>
        ))}
      </div>
    </section>
  );
}

type Bowler = { name: string; overs: number; wickets: number; econ: number; ppOvers: number; midOvers: number; deathOvers: number; overHeatmap: number[] };

export function BowlerRotation({ title, bowlers }: { title: string; bowlers: Bowler[] }) {
  return (
    <section className={panel} aria-label="Bowling rotation">
      <Title>{title}</Title>
      <div className="mt-3 grid gap-2 lg:grid-cols-2">
        {bowlers.map((b, i) => {
          const total = Math.max(1, b.ppOvers + b.midOvers + b.deathOvers);
          const maxOv = Math.max(1, ...b.overHeatmap);
          return (
            <div key={b.name} className="rounded-2xl border border-white/5 bg-white/[0.02] p-3">
              <div className="flex items-center gap-3">
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-white/5 text-[11px] font-black text-white/50">{i + 1}</span>
                <div className="min-w-0 flex-1">
                  <Link href={`/players/${playerSlug(b.name)}`} className="block truncate text-[13px] font-black text-white hover:text-[var(--team-accent)]">{b.name}</Link>
                  <div className="text-[10px] font-bold text-white/40">{b.overs} overs · {b.wickets} wickets</div>
                </div>
                <div className="text-right"><div className="text-xl font-black tabular-nums text-white">{b.econ}</div><div className="text-[8px] font-black uppercase tracking-widest text-white/30">economy</div></div>
              </div>
              <div className="mt-3 flex h-2 overflow-hidden rounded-full bg-white/5" role="img" aria-label="Powerplay, middle and death overs bowled">
                <div style={{ width: `${(b.ppOvers / total) * 100}%`, background: "rgba(255,255,255,0.28)" }} />
                <div style={{ width: `${(b.midOvers / total) * 100}%`, background: "rgba(255,255,255,0.12)" }} />
                <div style={{ width: `${(b.deathOvers / total) * 100}%`, background: "var(--team-accent)" }} />
              </div>
              <div className="mt-1 flex justify-between text-[9px] font-black uppercase tracking-widest text-white/30"><span>Powerplay {b.ppOvers}</span><span>Middle {b.midOvers}</span><span>Death {b.deathOvers}</span></div>
              <div className="mt-2 flex gap-0.5" aria-label="Overs 1 to 20">
                {b.overHeatmap.map((v, idx) => (
                  <span key={idx} className="h-4 flex-1 rounded-[2px]" title={`Over ${idx + 1}: ${v} overs`}
                    style={{ background: v === 0 ? "rgba(255,255,255,0.06)" : "var(--team-accent)", opacity: v === 0 ? 1 : 0.25 + (v / maxOv) * 0.75 }} />
                ))}
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
