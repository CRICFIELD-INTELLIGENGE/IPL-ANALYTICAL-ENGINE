// One season control for all of Tactical Intelligence: a single season, a range, or every season.
import { readParam, writeParams } from "./evidence";
import type { DnaWindow } from "@/lib/franchise-intelligence-api";

export const FIRST = 2008, LATEST = 2026;
export type Scope = { from: number; to: number };
const YEARS = Array.from({ length: LATEST - FIRST + 1 }, (_, i) => LATEST - i);
const PRESETS: [string, Scope][] = [
  ["2026", { from: 2026, to: 2026 }],
  ["2025", { from: 2025, to: 2025 }],
  ["2024", { from: 2024, to: 2024 }],
  ["Last 3", { from: 2024, to: 2026 }],
  ["Last 5", { from: 2022, to: 2026 }],
  ["All seasons", { from: FIRST, to: LATEST }],
];
const clampYear = (v: number, d: number) => (v >= FIRST && v <= LATEST ? v : d);

export function readScope(): Scope {
  const to = clampYear(Number(readParam("sto")), LATEST);
  const from = Math.min(clampYear(Number(readParam("sfrom")), to), to);
  return { from, to };
}
export const writeScope = (s: Scope) => writeParams({ sfrom: s.from, sto: s.to });
export const scopeLabel = (s: Scope) => (s.from === s.to ? `${s.to}` : s.from === FIRST && s.to === LATEST ? `All seasons (${FIRST}–${LATEST})` : `${s.from}–${s.to}`);

const DNA_WINDOWS: [DnaWindow, number, number][] = [["2026", 2026, 2026], ["2025", 2025, 2025], ["2024", 2024, 2024], ["2025_2026", 2025, 2026], ["2024_2026", 2024, 2026], ["2022_2026", 2022, 2026], ["2008_2026", FIRST, LATEST]];
/** The precomputed tactical-dna window for this scope: the exact one when it exists, else the shortest window that covers the whole range. */
export function dnaWindow(s: Scope): DnaWindow {
  const hit = DNA_WINDOWS.find(([, f, t]) => f === s.from && t === s.to) ?? DNA_WINDOWS.filter(([, f, t]) => f <= s.from && t >= s.to).sort((a, b) => a[2] - a[1] - (b[2] - b[1]))[0];
  return hit[0];
}
export const dnaWindowLabel = (w: DnaWindow) => { const [, f, t] = DNA_WINDOWS.find(([k]) => k === w)!; return f === t ? `${t}` : `${f}–${t}`; };
export const dnaWindowExact = (s: Scope) => DNA_WINDOWS.some(([, f, t]) => f === s.from && t === s.to);

export function SeasonScopePicker({ scope, onChange }: { scope: Scope; onChange: (s: Scope) => void }) {
  const chip = (on: boolean) => `rounded-md border px-2.5 py-1 text-[11px] font-bold ${on ? "border-[var(--team-accent)] bg-[var(--team-accent)]/15 text-white" : "border-[#2a4468] bg-[#081325]/60 text-[#8fa2bc] hover:text-white"}`;
  const preset = PRESETS.find(([, p]) => p.from === scope.from && p.to === scope.to)?.[0];
  const year = "rounded-md border border-[#2a4468] bg-[#081325] px-1.5 py-1 text-[11px] font-bold text-white";
  return (
    <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Seasons">
      {PRESETS.map(([label, p]) => (
        <button key={label} type="button" aria-pressed={preset === label} onClick={() => onChange(p)} className={chip(preset === label)}>{label}</button>
      ))}
      <span className={`ml-1 flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-[11px] ${preset ? "border-[#2a4468] text-white/55" : "border-[var(--team-accent)] text-white"}`}>
        From
        <select className={year} value={scope.from} aria-label="From season" onChange={(e) => { const f = Number(e.target.value); onChange({ from: f, to: Math.max(f, scope.to) }); }}>
          {YEARS.map((y) => <option key={y} value={y}>{y}</option>)}
        </select>
        to
        <select className={year} value={scope.to} aria-label="To season" onChange={(e) => { const t = Number(e.target.value); onChange({ from: Math.min(scope.from, t), to: t }); }}>
          {YEARS.map((y) => <option key={y} value={y}>{y}</option>)}
        </select>
      </span>
    </div>
  );
}
