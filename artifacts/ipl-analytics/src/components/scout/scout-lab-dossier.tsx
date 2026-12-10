// Reusable Scout Lab 3.0 player dossier. Every figure comes from /api/auction-2027/scout/player/:n.
import React, { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { AlertTriangle, BarChart3, Check, Star, X } from "lucide-react";
import { FranchiseConnections } from "@/components/auction/franchise-connections";
import { crore, fetchScoutDossier, ID_LABEL, TEAMS, type ScoutDossier, type Team } from "@/lib/scout-lab-3";

const TABS = ["Overview", "Form", "Role DNA", "Pressure", "Matchups", "Franchise Fit", "Connections", "Value", "Alternatives"] as const;
const WIN_ORDER = ["last5", "last10", "last20", "days30", "days90", "days180", "season1", "season3", "career"] as const;
const WIN_SHORT: Record<string, string> = { last5: "Last 5", last10: "Last 10", last20: "Last 20", days30: "30 days", days90: "90 days", days180: "180 days", season1: "12 months", season3: "36 months", career: "Career" };
const LABEL_TONE: Record<string, string> = { "Priority target": "bg-emerald-400/15 text-emerald-300 border-emerald-400/40", Shortlist: "bg-cyan-400/15 text-cyan-300 border-cyan-400/40", "Depth option": "bg-slate-400/10 text-slate-200 border-white/20", "Low fit": "bg-slate-500/10 text-slate-400 border-white/10", "Not feasible": "bg-rose-400/10 text-rose-300 border-rose-400/40", "Insufficient evidence": "bg-amber-400/10 text-amber-300 border-amber-400/40" };
const td = "px-1.5 py-1 text-right font-mono";

export function ScoutLabDossier({ sr, team, onClose, onPick, shortlisted, onShortlist, accent = "#facc15", wide = false }: { sr: number; team: Team; onClose?: () => void; onPick: (sr: number) => void; shortlisted: boolean; onShortlist: () => void; accent?: string; wide?: boolean }) {
  const [tab, setTab] = useState<(typeof TABS)[number]>("Overview");
  const q = useQuery({ queryKey: ["scout3-player", sr, team], queryFn: () => fetchScoutDossier(sr, team), staleTime: 60_000 });
  if (q.isLoading) return <div className="p-4 text-xs text-slate-400">Loading dossier…</div>;
  if (q.isError || !q.data) return <div className="p-4 text-xs text-rose-300">Dossier unavailable: {(q.error as Error)?.message ?? "no data"}</div>;
  const d = q.data, p = d.player, f = d.ffi[team];
  const job = p.role?.jobs.main[0];
  return (
    <div className="flex flex-col gap-3 text-xs text-slate-200">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="text-[10px] font-mono uppercase tracking-[0.18em] text-slate-300"><span className="mr-2 rounded border border-white/20 px-1.5 py-0.5">#{p.listSrNo}</span>Set {p.setCode} · {p.cappedStatus} · Reserve {crore(p.reservePriceLakh)}</div>
          <h2 className="mt-1.5 text-2xl font-black leading-tight text-white">{p.displayName}</h2>
          <div className="text-[12px] text-slate-300">{p.specialism} · {p.country}{p.age != null ? ` · ${p.age}` : ""}{p.battingHand ? ` · ${p.battingHand}` : ""}{p.bowlingStyle ? ` · ${p.bowlingStyle}` : ""}</div>
        </div>
        <div className="flex shrink-0 gap-1">
          <button onClick={onShortlist} aria-pressed={shortlisted} className="flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-[12px] font-bold" style={{ borderColor: accent, color: accent, background: shortlisted ? `${accent}22` : undefined }}>
            <Star className="h-3.5 w-3.5" style={shortlisted ? { fill: accent } : undefined} />{shortlisted ? "Shortlisted" : "Shortlist"}</button>
          {onClose && <button onClick={onClose} aria-label="Close dossier" className="rounded-lg border border-white/15 p-1"><X className="h-3.5 w-3.5" /></button>}
        </div>
      </div>
      <div className={`grid gap-2 ${wide ? "grid-cols-3 xl:grid-cols-[auto_1fr_1fr_1fr_1fr_1fr]" : "grid-cols-3"}`}>
        <div className={`rounded-xl border border-cyan-300/40 bg-cyan-400/5 px-3 py-2 ${wide ? "row-span-1 flex items-center gap-3" : ""}`} title={f.coverage}>
          {wide && <Ring v={f.score} accent={accent} partial={f.status === "partial"} />}
          <div>
            <div className="text-[11px] text-slate-300">FFI {team}</div>
            {!wide && <div className="font-mono text-white"><b className="text-2xl">{f.score ?? "—"}</b><span className="text-[12px] text-slate-300"> / 100</span></div>}
            <div className="text-[10px] capitalize text-slate-400">{f.status} coverage</div>
          </div>
        </div>
        <div className="rounded-xl border border-white/15 px-3 py-2">
          <div className="text-[11px] text-slate-300">Identity</div>
          <span className={`mt-1 inline-block rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${ID_TONE[d.identityClass]}`}>{ID_LABEL[d.identityClass]}</span>
        </div>
        <div className="rounded-xl border border-white/15 px-3 py-2">
          <div className="text-[11px] text-slate-300">Role</div>
          <div className="mt-1 text-[12px] font-semibold capitalize text-white">{job ?? p.specialism.toLowerCase()}</div>
          {!job && <div className="text-[10px] text-slate-400">listed role</div>}
        </div>
        {wide && <>
          <PriceBox k="Reserve (official)" v={crore(d.value.reserveLakh)} />
          <PriceBox k="Last paid" v={d.value.history.length ? crore(d.value.history.at(-1)!.paidLakh) : "none"} s={d.value.history.length ? `${d.value.history.at(-1)!.season} · ${d.value.history.at(-1)!.team}` : "no IPL sale"} />
          <PriceBox k="Model estimate" v={d.value.model ? crore(d.value.model.lakh) : "none"} s={d.value.model ? `80%: ${crore(d.value.model.low)}–${crore(d.value.model.high)}` : "no validated model"} />
        </>}
      </div>
      <div className="flex items-start gap-3 rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2">
        <BarChart3 className="mt-0.5 h-4 w-4 shrink-0" style={{ color: accent }} />
        <div className="text-[12px]"><span className={`mr-1.5 rounded-md border px-1.5 py-0.5 text-[11px] font-bold ${LABEL_TONE[d.verdict.label] ?? ""}`}>{d.verdict.label}</span>{f.coverage}.
          {d.auction.status !== "shortlisted" && <span className="ml-1 text-amber-300">Auction: {d.auction.status}{d.auction.team ? ` · ${d.auction.team}` : ""}.</span>}</div>
      </div>
      <div className={`flex gap-1 overflow-x-auto border-b border-white/10 pb-1.5 ${wide ? "sticky -top-5 z-10 -mx-6 bg-[#060e1c] px-6 pt-2" : ""}`} role="tablist">{TABS.map((t) => (
        <button key={t} role="tab" aria-selected={tab === t} onClick={() => setTab(t)} className={`shrink-0 rounded-md px-2.5 py-1 font-semibold ${wide ? "text-[12px]" : "text-[11px]"} ${tab === t ? "text-slate-900" : "text-slate-300 hover:text-white"}`} style={tab === t ? { background: accent } : undefined}>{t}</button>))}</div>
      <div className={`min-h-[200px] ${wide ? "text-[12px]" : ""}`}>{body(tab, d, team, onPick, accent, wide)}</div>
    </div>
  );
}
const ID_TONE: Record<string, string> = { verified: "border-emerald-400/60 bg-emerald-400/10 text-emerald-300", high_confidence: "border-cyan-400/60 bg-cyan-400/10 text-cyan-200", ambiguous: "border-amber-400/60 bg-amber-400/10 text-amber-300", unmatched: "border-white/20 text-slate-300" };

function body(tab: (typeof TABS)[number], d: ScoutDossier, team: Team, onPick: (sr: number) => void, accent: string, wide: boolean) {
  const p = d.player;
  switch (tab) {
    case "Connections":
      return <FranchiseConnections sr={p.listSrNo} highlight={team} dark />;
    case "Overview": {
      const profile: [string, string][] = [["Batting hand", p.battingHand ?? "not listed"], ["Bowling", p.bowlingStyle ?? "not listed"], ["Age", p.age != null ? String(p.age) : "not listed"], ["Nationality", p.country], ["Set", `${p.setCode} (set ${p.setNo})`], ["Reserve price", crore(p.reservePriceLakh)]];
      const ok = p.coverage.status === "current";
      return (
        <div className="space-y-3">
          <div className={`grid gap-3 ${wide ? "grid-cols-2 xl:grid-cols-[1.4fr_1fr_1fr]" : "xl:grid-cols-[3fr_2fr]"}`}>
            <div className="rounded-xl border border-white/10 p-3">
              <h4 className="mb-2 text-[13px] font-bold text-white">Key takeaways</h4>
              <ul className="space-y-1.5">{d.verdict.statements.map((s, i) => <li key={i} className="flex gap-2"><i className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full" style={{ background: accent }} /><span>{s.text}<span className="block text-[10px] text-slate-500">Source: {s.source}</span></span></li>)}</ul>
            </div>
            {wide && (
              <div className="rounded-xl border border-white/10 p-3">
                <h4 className="mb-2 text-[13px] font-bold text-white">FFI breakdown · {team}</h4>
                <ul className="space-y-2">{d.ffi[team].components.map((c) => (
                  <li key={c.key} title={`${c.detail} · Source: ${c.source}`}>
                    <div className="flex justify-between text-[11px]"><span className="capitalize text-slate-300">{c.key} <span className="text-slate-500">({c.weight}%)</span></span><span className="font-mono text-white">{c.score ?? "missing"}</span></div>
                    <div className="mt-0.5 h-1.5 rounded-full bg-white/10">{c.score != null && <div className="h-1.5 rounded-full bg-cyan-300" style={{ width: `${c.score}%` }} />}</div>
                    <div className="mt-0.5 line-clamp-2 text-[10px] text-slate-500">{c.detail}</div>
                  </li>))}</ul>
                <p className="mt-2 text-[10px] text-slate-500">Missing parts are dropped and the weights renormalised, never filled.</p>
              </div>)}
            <div className="rounded-xl border border-white/10 p-3">
              <h4 className="mb-2 text-[13px] font-bold text-white">Profile</h4>
              <dl className="space-y-1">{profile.map(([k, v]) => <div key={k} className="flex justify-between gap-2 border-b border-white/5 pb-1 text-[11px]"><dt className="text-slate-400">{k}</dt><dd className="text-right text-white">{v}</dd></div>)}</dl>
            </div>
          </div>
          <div className={`flex items-start gap-2 rounded-xl border px-3 py-2 text-[12px] ${ok ? "border-emerald-400/30 bg-emerald-400/5" : "border-amber-400/30 bg-amber-400/5"}`}>
            {ok ? <Check className="mt-0.5 h-4 w-4 shrink-0 text-emerald-300" /> : <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" />}
            <div><b>Coverage:</b> {p.coverage.status.replace("_", " ")}{p.coverage.daysSinceLastMatch != null ? `, last match ${p.coverage.daysSinceLastMatch} days before cutoff` : ""}.{p.coverage.gaps.map((g, i) => <div key={i} className="text-slate-400">{g}</div>)}</div>
          </div>
        </div>);
    }
    case "Form": {
      if (!p.form) return <Empty text={`No form shown: ${p.coverage.status === "unavailable" ? "no warehouse record for this name" : "identity not confirmed"}. Missing data is not poor form.`} />;
      return (
        <div className="space-y-3 overflow-x-auto">
          <FormWindowsChart windows={p.form.windows} accent={accent} />
          <table className="w-full"><thead><tr className="text-[10px] text-slate-400"><th className="text-left">Window</th><th className={td}>M</th><th className={td}>Runs</th><th className={td}>SR</th><th className={td}>Wkts</th><th className={td}>Econ</th></tr></thead>
            <tbody>{WIN_ORDER.map((k) => { const w = p.form!.windows[k]; return w ? <tr key={k} className="border-t border-white/5"><td>{WIN_SHORT[k]}</td><td className={td}>{w.matches}</td><td className={td}>{w.batting.innings ? w.batting.runs : "—"}</td><td className={td}>{w.batting.strikeRate ?? "—"}</td><td className={td}>{w.bowling.innings ? w.bowling.wickets : "—"}</td><td className={td}>{w.bowling.economy ?? "—"}</td></tr> : null; })}</tbody></table>
          <div className="text-[10px] text-slate-400">Form score: {d.scores.form ? `${d.scores.form.score}/100 (${d.scores.form.basis})` : d.scores.formReason}</div>
          <table className="w-full"><tbody>{p.form.log.map((m) => <tr key={m.matchId} className="border-t border-white/5"><td className="py-0.5">{m.date}</td><td>{m.competition}</td><td className="truncate max-w-[90px]">v {m.opponent}</td><td className={td}>{m.batting ? `${m.batting.runs}${m.batting.out ? "" : "*"} (${m.batting.balls})` : "—"}</td><td className={td}>{m.bowling ? `${m.bowling.wickets}/${m.bowling.runs}` : "—"}</td></tr>)}</tbody></table>
        </div>);
    }
    case "Role DNA": {
      const r = p.role;
      if (!r) return <Empty text="No role DNA: no linked ball-by-ball record in the 36-month window." />;
      return (
        <div className="space-y-2">
          <div>Main jobs: <b>{r.jobs.main.join(", ") || "none qualifies"}</b>{r.jobs.also.length ? ` · also ${r.jobs.also.join(", ")}` : ""}</div>
          <div className="text-[10px] text-slate-400">Batting positions ({r.battingPositions.innings} inns): top {r.battingPositions.top}, middle {r.battingPositions.middle}, finisher {r.battingPositions.finisher}. Window {r.window.from} to {r.window.to}.</div>
          <table className="w-full"><thead><tr className="text-[10px] text-slate-400"><th className="text-left">Phase</th><th className={td}>Bat SR (lg)</th><th className={td}>Balls</th><th className={td}>Econ (lg)</th><th className={td}>Balls</th></tr></thead>
            <tbody>{r.phases.map((ph) => <tr key={ph.phase} className="border-t border-white/5"><td>{ph.phase}</td><td className={td}>{ph.batting ? `${ph.batting.strikeRate} (${ph.batting.leagueStrikeRate})` : "—"}</td><td className={td}>{ph.batting?.balls ?? "—"}</td><td className={td}>{ph.bowling ? `${ph.bowling.economy} (${ph.bowling.leagueEconomy})` : "—"}</td><td className={td}>{ph.bowling?.balls ?? "—"}</td></tr>)}</tbody></table>
        </div>);
    }
    case "Pressure": {
      if (p.pressure.status !== "computed") return <Empty text={`Insufficient evidence: ${p.pressure.reason}`} />;
      const pr = p.pressure;
      return (
        <div className="space-y-2">{(["batting", "bowling"] as const).map((k) => { const x = pr[k]; return (
          <div key={k} className="rounded-lg border border-white/10 p-2"><b className="capitalize">{k}</b>: {x.status === "qualified"
            ? <>{x.adjustedPer100 > 0 ? "+" : ""}{x.adjustedPer100} runs per 100 pressure balls (90% interval {x.interval90[0]} to {x.interval90[1]}), {x.pressureBalls} balls in {x.pressureMatches} matches.</>
            : <span className="text-amber-300">insufficient evidence ({x.pressureBalls} pressure balls{x.pressureMatches != null ? `, ${x.pressureMatches} matches` : ""}); not ranked.</span>}</div>); })}
          <div className="text-[10px] text-slate-400">Pressure Reliability Index, career since 2016. Pool score: {d.scores.pressure ? `${d.scores.pressure.score}/100 (${d.scores.pressure.basis})` : d.scores.pressureReason}.</div>
        </div>);
    }
    case "Matchups": {
      if (!p.form?.log.length) return <Empty text="No match log to show opponents." />;
      const opp = new Map<string, { m: number; runs: number; wk: number }>();
      for (const m of p.form.log) { const o = opp.get(m.opponent) ?? { m: 0, runs: 0, wk: 0 }; o.m++; o.runs += m.batting?.runs ?? 0; o.wk += m.bowling?.wickets ?? 0; opp.set(m.opponent, o); }
      return (<div className="space-y-2"><div className="text-[10px] text-slate-400">Opponents in the last {p.form.log.length} appearances. Ball-level batter-vs-bowler matchups are not in the registry; use the Tactical Board for those.</div>
        <table className="w-full"><tbody>{[...opp].map(([o, v]) => <tr key={o} className="border-t border-white/5"><td>{o}</td><td className={td}>{v.m} m</td><td className={td}>{v.runs} runs</td><td className={td}>{v.wk} wkts</td></tr>)}</tbody></table></div>);
    }
    case "Franchise Fit": return (
      <div className="space-y-1.5">
        <div className="text-[10px] text-slate-400">{d.ffi[team].coverage}. Feasibility is shown separately and never changes the FFI.</div>
        {TEAMS.map((t) => { const f = d.ffi[t], fe = d.feasibility[t]; return (
          <details key={t} open={t === team} className="rounded-lg border border-white/10 px-2 py-1">
            <summary className="flex cursor-pointer items-center gap-2"><b className="w-10">{t}</b><span className="h-1.5 flex-1 rounded bg-white/5"><span className="block h-1.5 rounded bg-cyan-400" style={{ width: `${f.score ?? 0}%` }} /></span>
              <span className="w-16 text-right font-mono">{f.score ?? "—"} {f.status === "partial" ? "ᵖ" : ""}</span><span className={`w-16 text-right text-[10px] ${fe.status === "blocked" ? "text-rose-300" : fe.status === "feasible" ? "text-emerald-300" : "text-amber-300"}`}>{fe.status}</span></summary>
            <ul className="mt-1 space-y-0.5 text-[11px]">{f.components.map((c) => <li key={c.key}><b className="capitalize">{c.key}</b> ({c.weight}%): {c.score ?? "missing"} · {c.detail}</li>)}<li className="text-slate-400">{fe.reasons.join("; ")}</li></ul>
          </details>); })}
      </div>);
    case "Value": {
      const v = d.value;
      return (
        <div className="space-y-2">
          <div className="grid grid-cols-3 gap-2 text-center">
            <Stat k="Reserve (official)" v={crore(v.reserveLakh)} />
            <Stat k="Last paid" v={v.history.length ? `${crore(v.history.at(-1)!.paidLakh)} (${v.history.at(-1)!.season})` : "none"} />
            <Stat k="Model estimate" v={v.model ? crore(v.model.lakh) : "none"} />
          </div>
          {v.model ? <div>80% range {crore(v.model.low)} to {crore(v.model.high)}. {v.model.label}.{v.validation && <span className="block text-[10px] text-slate-400">Validated on {v.validation.holdoutSeasons.join(", ")} auctions: mean error ₹{v.validation.maeCr} Cr, median ₹{v.validation.medianAeCr} Cr; the 80% range held {Math.round(v.validation.interval.measured * 100)}% of sales.</span>}</div>
            : <Empty text={v.noModelReason ?? "No model price."} />}
          {v.history.length > 0 && <table className="w-full"><tbody>{v.history.map((h) => <tr key={h.season} className="border-t border-white/5"><td>{h.season}</td><td>{h.team}</td><td className={td}>paid {crore(h.paidLakh)}</td></tr>)}</tbody></table>}
        </div>);
    }
    case "Alternatives": return d.alternatives.length ? (
      <ul className="space-y-1">{d.alternatives.map((a) => <li key={a.listSrNo}><button onClick={() => onPick(a.listSrNo)} className="font-semibold text-white hover:underline">{a.name}</button> <span className="text-slate-400">· {a.setCode} · FFI {a.ffi}{a.ffiStatus === "partial" ? "ᵖ" : ""} · {crore(a.price.lakh)} {a.price.basis}{a.cheaper ? " · cheaper" : ""}</span></li>)}</ul>)
      : <Empty text="No feasible alternative with evidence covers this role." />;
  }
}
const Empty = ({ text }: { text: string }) => <div className="rounded-lg border border-dashed border-white/15 p-3 text-[11px] text-slate-400">{text}</div>;
const Stat = ({ k, v }: { k: string; v: string }) => <div className="rounded-lg border border-white/10 p-2"><div className="font-mono font-bold text-white">{v}</div><div className="text-[9px] uppercase text-slate-400">{k}</div></div>;

/** FFI score ring; partial coverage is drawn faded. */
function Ring({ v, accent, partial }: { v: number | null; accent: string; partial: boolean }) {
  const r = 22, c = 2 * Math.PI * r;
  return (
    <svg viewBox="0 0 56 56" className="h-14 w-14 shrink-0" role="img" aria-label={v == null ? "FFI not scored" : `FFI ${v} of 100`}>
      <circle cx="28" cy="28" r={r} fill="none" stroke="rgba(255,255,255,0.1)" strokeWidth="5" />
      {v != null && <circle cx="28" cy="28" r={r} fill="none" stroke={accent} strokeWidth="5" strokeLinecap="round" strokeDasharray={`${(c * v) / 100} ${c}`} strokeOpacity={partial ? 0.55 : 1} transform="rotate(-90 28 28)" />}
      <text x="28" y="33" textAnchor="middle" className="fill-white font-mono text-[15px] font-black">{v ?? "—"}</text>
    </svg>
  );
}
const PriceBox = ({ k, v, s }: { k: string; v: string; s?: string }) => (
  <div className="rounded-xl border border-white/15 px-3 py-2"><div className="text-[11px] text-slate-300">{k}</div><div className="font-mono text-[15px] font-bold text-white">{v}</div>{s && <div className="text-[10px] text-slate-400">{s}</div>}</div>
);
type FormWin = NonNullable<ScoutDossier["player"]["form"]>["windows"][string];
/** Strike rate and economy for every form window, side by side. Windows with no batting/bowling are drawn empty. */
function FormWindowsChart({ windows, accent }: { windows: Record<string, FormWin>; accent: string }) {
  const ws = WIN_ORDER.map((k) => [k, windows[k]] as const).filter(([, w]) => w);
  const maxSr = Math.max(1, ...ws.map(([, w]) => w!.batting.strikeRate ?? 0)), maxEco = Math.max(1, ...ws.map(([, w]) => w!.bowling.economy ?? 0));
  const col = (label: string, val: number | null, max: number, colour: string, fmt: (n: number) => string) => (
    <div className="flex h-28 flex-1 flex-col items-center justify-end gap-1">
      <span className="font-mono text-[10px] text-slate-200">{val != null ? fmt(val) : "—"}</span>
      <div className="w-full max-w-[22px] rounded-t" style={{ height: val != null ? `${Math.max(4, (70 * val) / max)}%` : 0, background: colour }} title={label} />
    </div>);
  return (
    <div className="rounded-xl border border-white/10 p-3">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2"><h4 className="text-[13px] font-bold text-white">Form across windows</h4>
        <span className="flex gap-3 text-[10px] text-slate-400"><span className="flex items-center gap-1"><i className="h-2 w-2 rounded-sm bg-cyan-300" />Batting SR</span><span className="flex items-center gap-1"><i className="h-2 w-2 rounded-sm" style={{ background: accent }} />Economy</span></span></div>
      <div className="flex gap-2">{ws.map(([k, w]) => (
        <div key={k} className="flex flex-1 flex-col items-center">
          <div className="flex w-full gap-0.5">{col(`${WIN_SHORT[k]} strike rate`, w!.batting.innings ? w!.batting.strikeRate : null, maxSr, "#67e8f9", (n) => String(Math.round(n)))}{col(`${WIN_SHORT[k]} economy`, w!.bowling.innings ? w!.bowling.economy : null, maxEco, accent, (n) => n.toFixed(1))}</div>
          <span className="mt-1 text-center text-[10px] text-slate-400">{WIN_SHORT[k]}<br /><span className="text-slate-500">{w!.matches}m</span></span>
        </div>))}</div>
    </div>
  );
}
