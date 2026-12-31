// Home page: an interactive win-chance card ("Play the model") and a daily "Verdict" strip. Both read the same ball-by-ball
// model that feeds the Team and Player pages (/api/wpa/*), so a number here matches the page it links to.
import { PlayerAvatar } from "@/components/player-avatar";
import { PlayerArt } from "@/components/player-art";
import { IPL_ACCENT_HEX, TONES } from "@/lib/league";
import { PosterBand } from "@/components/home-poster";
import { useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ArrowRight, Zap } from "lucide-react";
import { Link } from "@/components/site-link";
import { apiGet } from "@/lib/discovery-api";
import { displayPlayerName, playerSlug, usePlayerBios } from "@/lib/aggregates";

interface Chase {
  winProbability: number; runsNeeded: number; ballsLeft: number; requiredRunRate: number | null;
  next: { dot: number; four: number; six: number; wicket: number };
}
interface State { total: number; runs: number; wk: number; balls: number }

const PRESETS: { label: string; s: State }[] = [
  { label: "30 off 12", s: { total: 185, runs: 155, wk: 4, balls: 108 } },
  { label: "Collapse", s: { total: 170, runs: 28, wk: 4, balls: 36 } },
  { label: "Last over", s: { total: 160, runs: 148, wk: 5, balls: 114 } },
];
const overs = (b: number) => `${Math.floor(b / 6)}.${b % 6}`;
const pct = (p: number) => Math.round(p * 100);
const range = "w-full accent-[var(--home-accent,#00D2FF)] cursor-pointer";
const lab = "flex items-baseline justify-between text-xs font-medium text-slate-400";
const val = "text-sm font-semibold text-white tabular-nums";

export function WinChanceCard() {
  const [s, setS] = useState<State>({ total: 185, runs: 0, wk: 0, balls: 0 });
  const [q, setQ] = useState(s);
  useEffect(() => { const t = setTimeout(() => setQ(s), 150); return () => clearTimeout(t); }, [s]);
  const set = (p: Partial<State>) => setS((c) => { const n = { ...c, ...p }; return { ...n, runs: Math.min(n.runs, n.total) }; });

  const url = `/api/wpa/chase?target=${q.total + 1}&runs=${q.runs}&wickets=${q.wk}&balls=${q.balls}`;
  const res = useQuery({ queryKey: ["home-chase", url], queryFn: () => apiGet<Chase>(url), staleTime: 600_000, placeholderData: (p) => p });
  const d = res.data;
  const wp = d?.winProbability ?? null;

  const play = (dr: number, dw: number) => set({ runs: s.runs + dr, wk: s.wk + dw, balls: s.balls + 1 });
  const moves: { k: keyof Chase["next"]; label: string; dr: number; dw: number }[] = [
    { k: "dot", label: "Dot", dr: 0, dw: 0 }, { k: "four", label: "Four", dr: 4, dw: 0 },
    { k: "six", label: "Six", dr: 6, dw: 0 }, { k: "wicket", label: "Wicket", dr: 0, dw: 1 },
  ];

  return (
    <aside
      className="lg:col-span-4 xl:col-span-3 rounded-[24px] border border-white/10 bg-gradient-to-b from-[#0C1428] to-[#0a1120] p-3.5 shadow-2xl shadow-black/30 flex flex-col gap-2"
      aria-label="Play the model"
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <div className="w-7 h-7 rounded-lg bg-[var(--home-accent,#00D2FF)]/15 flex items-center justify-center text-[var(--home-accent,#00D2FF)] shrink-0"><Zap size={15} /></div>
          <h2 className="text-sm font-black text-white leading-tight">Play the model</h2>
        </div>
        <span className="text-[11px] text-slate-400 whitespace-nowrap">Chase win chance</span>
      </div>

      <div className="rounded-2xl bg-white/[0.04] border border-white/10 p-3">
        <div className="flex items-end justify-between gap-3">
          <div className="text-4xl font-black tabular-nums leading-none text-[var(--home-accent,#00D2FF)]">
            {wp == null ? "—" : `${pct(wp)}%`}
          </div>
          <div className="text-right text-xs text-slate-300 leading-snug">
            {d ? <>Need <b className="text-white font-semibold">{d.runsNeeded}</b> off <b className="text-white font-semibold">{d.ballsLeft}</b><br />
              <span className="text-slate-400">Required rate</span> <b className="text-white font-semibold">{d.requiredRunRate?.toFixed(1) ?? "—"}</b></> : "Loading…"}
          </div>
        </div>
        <div className="mt-2 h-2 rounded-full bg-white/10 overflow-hidden" role="img" aria-label={wp == null ? "" : `Chasing side ${pct(wp)} percent, defending side ${100 - pct(wp)} percent`}>
          <div className="h-full rounded-full bg-gradient-to-r from-[var(--home-accent,#00D2FF)]/60 to-[var(--home-accent,#00D2FF)] transition-all duration-300" style={{ width: `${wp == null ? 0 : pct(wp)}%` }} />
        </div>
        <div className="mt-1 flex justify-between text-[11px] text-slate-400"><span>Chasing side</span><span>Defending side {wp == null ? "" : `${100 - pct(wp)}%`}</span></div>
      </div>

      <div className="grid grid-cols-2 gap-x-4 gap-y-1.5">
        <label className="block"><span className={lab}>Total<b className={val}>{s.total}</b></span>
          <input type="range" min={100} max={260} value={s.total} onChange={(e) => set({ total: +e.target.value })} className={range} aria-label="First-innings total" /></label>
        <label className="block"><span className={lab}>Chase score<b className={val}>{s.runs}</b></span>
          <input type="range" min={0} max={s.total} value={s.runs} onChange={(e) => set({ runs: +e.target.value })} className={range} aria-label="Runs scored in the chase" /></label>
        <label className="block"><span className={lab}>Wickets<b className={val}>{s.wk}</b></span>
          <input type="range" min={0} max={9} value={s.wk} onChange={(e) => set({ wk: +e.target.value })} className={range} aria-label="Wickets lost" /></label>
        <label className="block"><span className={lab}>Overs<b className={val}>{overs(s.balls)}</b></span>
          <input type="range" min={0} max={119} value={s.balls} onChange={(e) => set({ balls: +e.target.value })} className={range} aria-label="Balls bowled" /></label>
      </div>

      <div>
        <div className="text-xs font-medium text-slate-400 mb-1.5">Next ball: tap one to play it</div>
        <div className="grid grid-cols-4 gap-1.5">
          {moves.map((m) => {
            const v = d?.next[m.k];
            const off = s.balls >= 119 || (m.dw > 0 && s.wk >= 9) || s.runs + m.dr > s.total;
            const delta = v != null && wp != null ? pct(v) - pct(wp) : null;
            return (
              <button key={m.k} type="button" disabled={off || v == null} onClick={() => play(m.dr, m.dw)}
                className="rounded-xl border border-white/10 bg-white/[0.05] py-1 text-center hover:bg-[var(--home-accent,#00D2FF)]/10 hover:border-[var(--home-accent,#00D2FF)]/50 disabled:opacity-40 disabled:hover:bg-white/[0.05] disabled:hover:border-white/10 transition-colors cursor-pointer disabled:cursor-not-allowed">
                <div className="text-xs font-semibold text-white">{m.label}</div>
                <div className="text-xs tabular-nums text-slate-200">{v == null ? "—" : `${pct(v)}%`}</div>
                <div className={`text-[11px] font-semibold tabular-nums ${delta == null ? "text-slate-500" : delta > 0 ? "text-emerald-400" : delta < 0 ? "text-rose-400" : "text-slate-500"}`}>{delta == null ? "" : delta === 0 ? "±0" : `${delta > 0 ? "+" : ""}${delta}`}</div>
              </button>
            );
          })}
        </div>
      </div>

      <div className="grid grid-cols-3 gap-1.5">
        {PRESETS.map((p) => (
          <button key={p.label} type="button" onClick={() => setS(p.s)}
            className="rounded-full border border-white/15 bg-white/[0.05] px-2 py-0.5 text-xs font-medium text-slate-200 hover:border-[var(--home-accent,#00D2FF)]/60 hover:text-white transition-colors cursor-pointer">{p.label}</button>
        ))}
      </div>

      <div className="mt-auto pt-2.5 border-t border-white/10 flex items-center justify-between gap-2 text-xs">
        <Link href="/pressurelab" className="font-semibold text-slate-200 hover:text-white">Pressure Lab</Link>
        <Link href="/methodology#wpa" className="inline-flex items-center gap-1 font-semibold text-cyan-300 hover:text-cyan-200 shrink-0">How it works <ArrowRight size={12} /></Link>
      </div>
    </aside>
  );
}

// ── Daily Verdict ────────────────────────────────────────────────────────────
interface WpaRow { player: string; balls: number; matches: number; wpa: number; per100: number }
interface WpaResp { qualified: number; minBalls: number; top: WpaRow[] }
interface Tpl { id: string; title: string; scope: string; when: string; role: "bat" | "bowl"; qs: string; page: string }
const LATEST = 2026;
const TEMPLATES: Tpl[] = [
  { id: "death-bowl", title: "Death-overs bowler", scope: "IPL 2022–26 · overs 16–20", when: "bowling in the death overs since 2022", role: "bowl", qs: `role=bowl&phase=death&from=2022&to=${LATEST}`, page: `phase=death&from=2022&to=${LATEST}` },
  { id: "bat-season", title: `Batter of IPL ${LATEST}`, scope: `IPL ${LATEST} · all innings`, when: `batting in IPL ${LATEST}`, role: "bat", qs: `role=bat&from=${LATEST}&to=${LATEST}`, page: `from=${LATEST}&to=${LATEST}` },
  { id: "chasers", title: "Chaser", scope: "IPL 2022–26 · second innings", when: "batting second since 2022", role: "bat", qs: `role=bat&innings=2&from=2022&to=${LATEST}`, page: `inn=2&from=2022&to=${LATEST}` },
  { id: "pp-bowl", title: "Powerplay bowler", scope: "IPL 2022–26 · overs 1–6", when: "bowling in the powerplay since 2022", role: "bowl", qs: `role=bowl&phase=powerplay&from=2022&to=${LATEST}`, page: `phase=powerplay&from=2022&to=${LATEST}` },
  { id: "finisher", title: "Finisher", scope: "IPL 2022–26 · overs 16–20", when: "batting in the death overs since 2022", role: "bat", qs: `role=bat&phase=death&from=2022&to=${LATEST}`, page: `phase=death&from=2022&to=${LATEST}` },
  { id: "bowl-season", title: `Bowler of IPL ${LATEST}`, scope: `IPL ${LATEST} · all innings`, when: `bowling in IPL ${LATEST}`, role: "bowl", qs: `role=bowl&from=${LATEST}&to=${LATEST}`, page: `from=${LATEST}&to=${LATEST}` },
];

function VerdictCard({ t, names, tone }: { t: Tpl; names: Map<string, string>; tone: string }) {
  const url = `/api/wpa/leaderboard?${t.qs}&limit=3`;
  const q = useQuery({ queryKey: ["home-verdict", url], queryFn: () => apiGet<WpaResp>(url), staleTime: 3_600_000 });
  const rows = q.data?.top ?? [];
  const lead = rows[0];
  const max = Math.max(0.1, ...rows.map((r) => Math.abs(r.wpa)));
  // Same filters on the player page, opened on its Win probability view, so the number there matches this card.
  const href = (name: string) => `/players/${playerSlug(name)}?tab=performance&sec=wpa&${t.page}`;
  const nm = (n: string) => displayPlayerName(n, names);
  return (
    <article style={{ "--tone": tone } as React.CSSProperties} className="group w-[88%] shrink-0 snap-center md:w-auto md:min-w-0 rounded-2xl border border-white/10 bg-[#0C1428] md:bg-black/30 md:backdrop-blur-sm p-3.5 flex flex-col gap-2.5 hover:border-[var(--tone)]/40 transition-colors">
      <div className="min-w-0">
        <span className="inline-block font-mono text-[10px] font-bold uppercase tracking-wider text-[var(--tone)] bg-[var(--tone)]/10 border border-[var(--tone)]/25 rounded-full px-2.5 py-0.5">{t.title}</span>
        <div className="mt-1 text-xs text-slate-400">{t.scope}</div>
      </div>
      {!lead ? <div className="text-sm text-slate-500">{q.isLoading ? "Loading…" : "Not available."}</div> : (
        <>
          <div className="flex items-stretch gap-4">
            <Link href={href(lead.player)} aria-label={nm(lead.player)} className="relative h-[100px] w-[80px] sm:h-[100px] sm:w-[82px] shrink-0 overflow-hidden rounded-xl border border-white/10 transition-colors group-hover:border-[var(--tone)]/40" style={{ background: "radial-gradient(circle at 50% 100%, color-mix(in srgb, var(--tone) 22%, transparent), rgba(12,20,40,0.95) 70%)" }}>
              <PlayerAvatar name={lead.player} framing="chest" disableHover className="h-full w-full" imgClassName="" fallback={<PlayerArt role={t.role} color={IPL_ACCENT_HEX} className="h-[92%]" />} />
            </Link>
            <div className="flex min-w-0 flex-col justify-center">
              <div className="flex items-baseline gap-1.5"><span className="text-3xl sm:text-4xl font-black tabular-nums leading-none text-[var(--tone)]">+{lead.wpa.toFixed(2)}</span><span className="font-mono text-[10px] font-bold uppercase tracking-wider text-slate-400">wins added</span></div>
              <p className="mt-2 text-sm leading-snug text-slate-300">
                <Link href={href(lead.player)} className="font-semibold text-white hover:text-cyan-200 transition-colors">{nm(lead.player)}</Link> {t.when}.
              </p>
            </div>
          </div>
          <div className="space-y-1.5">
            {rows.map((r, i) => (
              <div key={r.player} className="grid grid-cols-[0.75rem_minmax(6.5rem,1.3fr)_minmax(0,1fr)_2.5rem] items-center gap-2 text-[13px]">
                <span className="text-xs text-slate-500 tabular-nums">{i + 1}</span>
                <Link href={href(r.player)} className={`truncate hover:text-white ${i === 0 ? "font-semibold text-white" : "text-slate-300"}`}>{nm(r.player)}</Link>
                <div className="h-1.5 rounded-full bg-white/10 overflow-hidden"><div className={`h-full rounded-full ${i === 0 ? "bg-[var(--tone)]" : "bg-[var(--tone)]/40"}`} style={{ width: `${Math.max(4, (r.wpa / max) * 100)}%` }} /></div>
                <span className={`text-right text-xs font-semibold tabular-nums ${i === 0 ? "text-[var(--tone)]" : "text-[var(--tone)]/70"}`}>+{r.wpa.toFixed(2)}</span>
              </div>
            ))}
          </div>
          <div className="mt-auto flex items-center justify-between gap-2 border-t border-white/10 pt-2.5 text-xs">
            <span className="text-slate-400 truncate" title={`${lead.per100 >= 0 ? "+" : ""}${lead.per100.toFixed(2)} wins per 100 balls`}>{lead.balls} balls · {lead.matches} matches · min {q.data?.minBalls}</span>
            <Link href={href(lead.player)} className="inline-flex items-center gap-1 font-semibold text-cyan-300 group-hover:text-cyan-200 shrink-0">Evidence <ArrowRight size={12} /></Link>
          </div>
        </>
      )}
    </article>
  );
}

export function VerdictStrip() {
  const bios = usePlayerBios();
  const names = useMemo(() => new Map(Object.values(bios.data ?? {}).filter((b) => b.playerName && b.fullName).map((b) => [b.playerName, b.fullName] as [string, string])), [bios.data]);
  const now = new Date();
  const day = Math.floor(now.getTime() / 86_400_000);
  const cards = [0, 1, 2].map((i) => TEMPLATES[(day + i) % TEMPLATES.length]);
  return (
    <section aria-label="Verdict of the day"><PosterBand side="left" className="space-y-3">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
        <div className="max-w-2xl">
          <h2 className="text-xl sm:text-2xl font-black tracking-tight text-white">The Verdict <span className="ml-1.5 align-middle font-mono text-[10px] font-bold uppercase tracking-wider text-[var(--home-accent,#00D2FF)] bg-[var(--home-accent,#00D2FF)]/10 border border-[var(--home-accent,#00D2FF)]/25 rounded-full px-2.5 py-0.5">{now.toLocaleDateString("en-IN", { day: "numeric", month: "short" })} · refreshed daily</span></h2>
          <p className="text-sm text-slate-400"><b className="font-medium text-slate-300">Wins added</b> credits each ball&apos;s change in win chance to the batter or bowler.</p>
        </div>
        <Link href="/methodology#wpa" className="inline-flex items-center gap-1 text-sm font-semibold text-cyan-300 hover:text-cyan-200 shrink-0">How it is calculated <ArrowRight size={14} /></Link>
      </div>
      <div className="flex gap-3 overflow-x-auto snap-x snap-mandatory pb-1 [scrollbar-width:none] md:grid md:grid-cols-3 md:gap-3.5 md:overflow-visible">{cards.map((t, i) => <VerdictCard key={t.id} t={t} names={names} tone={[TONES[0], TONES[1], TONES[2]][i]} />)}</div>
    </PosterBand></section>
  );
}
