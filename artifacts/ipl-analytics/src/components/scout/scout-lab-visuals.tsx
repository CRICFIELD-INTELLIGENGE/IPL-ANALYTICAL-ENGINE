// Scout Lab 3.0 visuals. Each one draws only fields the API returned; a missing value is drawn as missing.
import React from "react";
import { Layers } from "lucide-react";
import { crore, GROUPS, type Heatmap, type Overview, type ScoutRow, type SetInfo, type Strategy, type Team, type Target } from "@/lib/scout-lab-3";

const heat = (s: number) => `rgba(34,211,238,${0.12 + (0.83 * s) / 100})`;
const box = "rounded-2xl border border-white/10 bg-[#081322] p-3";
const H = ({ children, note }: { children: React.ReactNode; note?: string }) => (
  <div className="mb-2 flex flex-wrap items-baseline justify-between gap-2"><h3 className="text-[11px] font-mono font-bold uppercase tracking-widest text-cyan-300">{children}</h3>{note && <span className="text-[10px] text-slate-400">{note}</span>}</div>
);

/** FFI for the selected team's top candidates against all ten franchises. Blank cell = insufficient evidence. */
export function FfiHeatmap({ data, team, ids, onPick }: { data: Heatmap; team: Team; ids: number[]; onPick: (sr: number) => void }) {
  const ti = data.teams.indexOf(team);
  const rows = ids.map((id) => data.rows.find((r) => r.listSrNo === id)).filter((r): r is Heatmap["rows"][number] => !!r && r.cells[ti] != null).slice(0, 12);
  return (
    <div className={box}>
      <H note="Darker = higher FFI · dashed = partial coverage · blank = insufficient evidence">FFI heatmap · top candidates × franchises</H>
      <div className="overflow-x-auto">
        <table className="text-[10px] font-mono">
          <thead><tr><th className="pr-2 text-left text-slate-400 font-normal">Player</th>{data.teams.map((t) => <th key={t} className={`w-9 font-bold ${t === team ? "text-white" : "text-slate-400"}`}>{t}</th>)}</tr></thead>
          <tbody>{rows.map((r) => (
            <tr key={r.listSrNo} className="cursor-pointer hover:bg-white/5" onClick={() => onPick(r.listSrNo)}>
              <td className="pr-2 py-0.5 whitespace-nowrap text-slate-200">{r.name} <span className="text-slate-500">{r.setCode}</span></td>
              {r.cells.map((c, i) => (
                <td key={i} className="p-0.5"><div title={c ? `${data.teams[i]}: FFI ${c[0]}${c[1] ? "" : " (partial)"}` : `${data.teams[i]}: insufficient evidence`}
                  className={`h-5 w-8 rounded text-center leading-5 ${c && !c[1] ? "border border-dashed border-cyan-200/60" : ""} ${i === ti ? "ring-1 ring-white/40" : ""}`}
                  style={{ background: c ? heat(c[0]) : "transparent" }}>{c ? c[0] : ""}</div></td>
              ))}
            </tr>))}</tbody>
        </table>
      </div>
    </div>
  );
}

/** Departures per role group for every franchise, with slots and verified purse. */
export function VacancyMap({ teams, team, onTeam }: { teams: Overview["teams"]; team: Team; onTeam: (t: Team) => void }) {
  return (
    <div className={box}>
      <H note="Cells = verified retention departures in the role group (remaining in brackets)">Squad vacancy map</H>
      <div className="overflow-x-auto">
        <table className="w-full text-[10px] font-mono">
          <thead><tr className="text-slate-400"><th className="text-left font-normal">Team</th><th>Slots</th><th>OS</th><th>Purse</th>{GROUPS.map((g) => <th key={g} className="font-normal">{g}</th>)}</tr></thead>
          <tbody>{teams.map((t) => (
            <tr key={t.team} onClick={() => onTeam(t.team)} className={`cursor-pointer hover:bg-white/5 ${t.team === team ? "bg-cyan-400/10" : ""}`}>
              <td className="py-0.5 font-bold text-white">{t.team}</td><td className="text-center">{t.slots}</td><td className="text-center">{t.overseasSlots}</td>
              <td className="text-center">{t.purseLakh == null ? "unverified" : crore(t.purseLakh)}</td>
              {GROUPS.map((g) => { const n = t.needs.find((x) => x.role === g); const share = n ? n.departures / (n.departures + n.remaining || 1) : 0;
                return <td key={g} className="p-0.5"><div className="rounded text-center" style={{ background: n?.departures ? `rgba(251,191,36,${0.15 + 0.7 * share})` : "transparent" }}>{n?.departures ? `${n.departures} (${n.remaining})` : "·"}</div></td>; })}
            </tr>))}</tbody>
        </table>
      </div>
    </div>
  );
}

const ROLE_COL = { BAT: "#22d3ee", WK: "#a78bfa", AR: "#34d399", BOWL: "#f59e0b" } as const;
const ROLES = ["BAT", "WK", "AR", "BOWL"] as const;
/** Capped = solid, Associate = striped, Uncapped = faded, so the official status reads alongside the role colour. */
const STATUS_FILL = {
  Capped: (c: string) => ({ background: c }),
  Associate: (c: string) => ({ background: `repeating-linear-gradient(45deg, ${c} 0 2px, ${c}55 2px 4px)` }),
  Uncapped: (c: string) => ({ background: `${c}66` }),
} as const;
const STATUSES = ["Capped", "Associate", "Uncapped"] as const;
/** The 39 official sets in auction order, stacked by official status then role; a gold tick marks sets holding this team's plan targets. */
export function SetRoadmap({ sets, players, marked, active, onSet }: { sets: SetInfo[]; players: number; marked: Set<string>; active?: string; onSet: (s: string) => void }) {
  const max = Math.max(...sets.map((s) => s.players));
  return (
    <div className="rounded-2xl border border-cyan-300/15 bg-gradient-to-b from-[#0b1a2e] to-[#07111f] p-4">
      <div className="mb-3 flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-center gap-3">
          <span className="rounded-lg border border-amber-300/40 bg-amber-300/10 p-1.5 text-amber-300"><Layers className="h-4 w-4" /></span>
          <div><h3 className="text-[15px] font-bold text-white">Set Roadmap / Auction Order</h3><div className="text-[11px] text-slate-400">{sets.length} sets · {players} players · bar height = players · colour = role · capped solid, uncapped faded</div></div>
        </div>
        <div className="flex flex-wrap items-center gap-3 text-[10px] text-slate-300"><b className="text-slate-400">Role:</b>
          {Object.entries(ROLE_COL).map(([r, c]) => <span key={r} className="flex items-center gap-1"><i className="h-2.5 w-2.5 rounded-full" style={{ background: c }} />{r}</span>)}
          <span className="flex items-center gap-2 border-l border-white/10 pl-3"><b className="text-slate-400">Status:</b>
            {STATUSES.map((st) => <span key={st} className="flex items-center gap-1"><i className="h-2.5 w-3.5 rounded-sm" style={STATUS_FILL[st]("#cbd5e1")} />{st} ({sets.reduce((n, s) => n + ROLES.reduce((m, r) => m + (s.byStatus?.[st]?.[r] ?? 0), 0), 0)})</span>)}</span>
          <span className="flex items-center gap-1 border-l border-white/10 pl-3"><i className="h-1.5 w-1.5 rounded-full bg-amber-300" />Holds a plan target</span>
        </div>
      </div>
      <div className="flex h-32 items-end gap-1 pb-5 pt-3">
        {sets.map((s) => (
          <button key={s.setCode} onClick={() => onSet(s.setCode)} title={`${s.setCode}: ${s.players} players (${s.roles.BAT} BAT, ${s.roles.WK} WK, ${s.roles.AR} AR, ${s.roles.BOWL} BOWL) · ${STATUSES.map((st) => `${ROLES.reduce((m, r) => m + (s.byStatus?.[st]?.[r] ?? 0), 0)} ${st.toLowerCase()}`).join(", ")} · ${s.overseas} overseas`}
            aria-label={`Set ${s.setNo} ${s.setCode}`} aria-pressed={active === s.setCode}
            className={`relative flex min-w-[6px] flex-1 flex-col-reverse transition-opacity ${active && active !== s.setCode ? "opacity-40" : ""} ${active === s.setCode ? "outline outline-1 outline-white" : ""}`} style={{ height: `${(100 * s.players) / max}%` }}>
            {s.byStatus ? STATUSES.flatMap((st) => ROLES.map((r) => <span key={st + r} style={{ flex: s.byStatus[st][r], ...STATUS_FILL[st](ROLE_COL[r]) }} />))
              : ROLES.map((r) => <span key={r} style={{ flex: s.roles[r], background: ROLE_COL[r] }} />)}
            {marked.has(s.setCode) && <span className="absolute -top-2.5 left-1/2 h-1.5 w-1.5 -translate-x-1/2 rounded-full bg-amber-300" />}
            <span className="absolute -bottom-4 left-1/2 -translate-x-1/2 text-[9px] text-slate-400">{s.setNo}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

/** Last 10 appearances, oldest left: bar = runs (cyan) or wickets (amber). Grey dot = played, did not bat/bowl. */
export function FormPulse({ series, bowler }: { series: ScoutRow["last10Series"]; bowler: boolean }) {
  if (!series?.length) return <span className="text-[10px] text-slate-500">no record</span>;
  const xs = [...series].reverse();
  return (
    <span className="inline-flex h-5 items-end gap-[2px]" aria-label="last 10 appearances">
      {xs.map((m, i) => { const v = bowler ? m.wickets : m.runs; return v == null
        ? <i key={i} className="h-1 w-1 rounded-full bg-slate-600" />
        : <i key={i} className="w-[4px] rounded-sm" style={{ height: `${Math.max(8, Math.min(100, bowler ? v * 25 : v))}%`, background: bowler ? "#f59e0b" : "#22d3ee" }} title={bowler ? `${v} wkts` : `${v} runs`} />; })}
    </span>
  );
}

/** FFI against price (log scale). Hollow = reserve price (no validated model price for this player). */
export function ValueFitScatter({ rows, onPick, selected }: { rows: ScoutRow[]; onPick: (sr: number) => void; selected?: number }) {
  const pts = rows.filter((r) => r.ffi.score != null);
  const price = (r: ScoutRow) => r.valuation?.priceLakh ?? r.price.marketLakh ?? r.price.reserveLakh;
  const lo = Math.log(20), hi = Math.log(Math.max(2500, ...pts.map(price)));
  const W = 520, Hh = 220, x = (r: ScoutRow) => 30 + ((Math.log(price(r)) - lo) / (hi - lo)) * (W - 40), y = (r: ScoutRow) => Hh - 20 - ((r.ffi.score ?? 0) / 100) * (Hh - 30);
  return (
    <div className={box}>
      <H note="Filled = model estimate (validated holdout) · hollow = reserve only · top-left = most fit per rupee">Value vs fit</H>
      <svg viewBox={`0 0 ${W} ${Hh}`} className="w-full h-auto" role="img" aria-label="FFI against price">
        {[30, 100, 200, 500, 1000, 2000].map((l) => { const X = 30 + ((Math.log(l) - lo) / (hi - lo)) * (W - 40); return <g key={l}><line x1={X} x2={X} y1={10} y2={Hh - 20} stroke="#1e293b" /><text x={X} y={Hh - 6} fontSize="9" fill="#64748b" textAnchor="middle">{crore(l)}</text></g>; })}
        {[0, 50, 100].map((v) => <text key={v} x={4} y={Hh - 20 - (v / 100) * (Hh - 30) + 3} fontSize="9" fill="#64748b">{v}</text>)}
        {pts.map((r) => (
          <circle key={r.listSrNo} cx={x(r)} cy={y(r)} r={r.listSrNo === selected ? 6 : 4} onClick={() => onPick(r.listSrNo)} className="cursor-pointer"
            fill={r.price.basis === "market" ? "#22d3ee" : "transparent"} stroke={r.ffi.status === "full" ? "#22d3ee" : "#94a3b8"} strokeWidth={1.5} strokeDasharray={r.ffi.status === "full" ? undefined : "2 2"}>
            <title>{`${r.name}: FFI ${r.ffi.score} (${r.ffi.status}), ${crore(price(r))} ${r.price.basis}`}</title>
          </circle>))}
      </svg>
    </div>
  );
}

type RungProps = { label: string; ts: Target[]; picked: Set<number>; onToggle: (t: Target) => void; onPick: (sr: number) => void };
const Rung = ({ label, ts, picked, onToggle, onPick }: RungProps) => (
  <div className="flex flex-wrap items-center gap-1.5"><span className="w-6 text-[10px] font-mono font-bold text-amber-300">{label}</span>
    {ts.length ? ts.map((t) => (
      <span key={t.listSrNo} className={`inline-flex items-center gap-1 rounded-lg border px-2 py-0.5 text-[11px] ${picked.has(t.listSrNo) ? "border-emerald-400/60 bg-emerald-400/10" : "border-white/15 bg-white/[0.03]"}`}>
        <input type="checkbox" checked={picked.has(t.listSrNo)} onChange={() => onToggle(t)} aria-label={`Add ${t.name} to scenario`} />
        <button className="font-semibold text-white hover:underline" onClick={() => onPick(t.listSrNo)} title={t.pathway ?? undefined}>{t.name}</button>
        <span className="text-slate-400">{t.pathway ? <span className="text-slate-300">{t.pathway} · </span> : null}{t.group === "conditional" ? <span className="text-amber-200">conditional · </span> : null}{t.setCode}{t.roleFit != null ? ` · fit ${t.roleFit}` : ""} · FFI {t.ffi ?? "–"}{t.ffiStatus === "partial" ? "ᵖ" : ""} · {t.priceBasis === "reserve" ? `base ${crore(t.priceLakh)}` : crore(t.priceLakh)}</span>
      </span>)) : <span className="text-[11px] text-slate-500">No candidate meets the rule</span>}
  </div>
);
/** Plan A → B → C per open auction priority (same players as Squad HQ), with the set each target is called in. */
export function TargetLadder({ plans, picked, onToggle, onPick }: { plans: Strategy["plans"]; picked: Set<number>; onToggle: (t: Target) => void; onPick: (sr: number) => void }) {
  return (
    <div className={box}>
      <H note="Ranked by role fit · ᵖ = partial FFI · base = official reserve, no market estimate">Target ladder</H>
      <div className="space-y-3">{plans.map((n) => (
        <div key={n.mandateId} className="space-y-1">
          <div className="text-[11px] font-bold text-white"><span className="font-mono text-amber-300">{n.priority}</span> {n.need} <span className="font-normal text-slate-400">· {n.deployment}</span></div>
          {([["A", n.planA], ["B", n.planB], ["C", n.planC]] as const).map(([l, ts]) => <Rung key={l} label={l} ts={ts} picked={picked} onToggle={onToggle} onPick={onPick} />)}
          {!!n.alternatives?.length && (
            <details className="pl-7 text-[11px] text-slate-400">
              <summary className="cursor-pointer">Other routes ({n.alternatives.length}): development, structural, thin evidence</summary>
              <ul className="mt-1 space-y-0.5">{n.alternatives.map((t) => (
                <li key={t.listSrNo}><span className="text-slate-300">{t.groupLabel}</span> · <button className="font-semibold text-white hover:underline" onClick={() => onPick(t.listSrNo)}>{t.name}</button> · {t.pathway}{t.roleFit != null ? ` · fit ${t.roleFit}` : ""} · {t.priceBasis === "reserve" ? `base ${crore(t.priceLakh)}` : crore(t.priceLakh)}</li>))}</ul>
            </details>
          )}
        </div>))}</div>
    </div>
  );
}
