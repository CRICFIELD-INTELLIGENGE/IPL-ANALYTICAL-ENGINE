// Shared pieces for the Tactical Intelligence sections: tables, status chips, sub-navigation and URL state.
import { type ReactNode } from "react";

export const cell = "px-2.5 py-1.5";
export const th = "px-2.5 py-1.5 text-[10px] font-bold uppercase tracking-wide text-white/55";
export const box = "rounded-lg border border-white/10 bg-black/20";
export const fmt = (v: number | null | undefined, unit = "") => (v === null || v === undefined ? "—" : `${v}${unit}`);

export function Table({ head, children, className = "" }: { head: ReactNode[]; children: ReactNode; className?: string }) {
  return (
    <div className={`overflow-x-auto ${box} ${className}`}>
      <table className="w-full text-left text-xs">
        <thead className="border-b border-white/10"><tr>{head.map((h, i) => <th key={i} className={th}>{h}</th>)}</tr></thead>
        <tbody className="divide-y divide-white/5">{children}</tbody>
      </table>
    </div>
  );
}

export function Chip({ tone = "neutral", children }: { tone?: "good" | "bad" | "warn" | "neutral" | "accent"; children: ReactNode }) {
  const c = { good: "border-emerald-400/40 bg-emerald-500/10 text-emerald-200", bad: "border-rose-400/40 bg-rose-500/10 text-rose-200", warn: "border-amber-400/40 bg-amber-500/10 text-amber-200", neutral: "border-white/15 bg-white/5 text-white/75", accent: "border-[var(--team-accent)]/50 bg-[var(--team-accent)]/10 text-white" }[tone];
  return <span className={`inline-flex items-center rounded border px-1.5 py-0.5 text-[10px] font-bold ${c}`}>{children}</span>;
}

/** Sample-size marker: small samples are shown, never hidden, but marked. */

export function SubNav<T extends string>({ items, value, onChange, label }: { items: readonly (readonly [NoInfer<T>, string])[]; value: T; onChange: (v: T) => void; label: string }) {
  return (
    <div className="flex flex-nowrap gap-1 overflow-x-auto [scrollbar-width:none] sm:flex-wrap sm:gap-1.5 sm:overflow-visible" role="tablist" aria-label={label}>
      {items.map(([id, text]) => (
        <button key={id} type="button" role="tab" aria-selected={value === id} onClick={() => onChange(id)}
          className={`shrink-0 whitespace-nowrap rounded-md border px-2 py-0.5 sm:px-2.5 sm:py-1 text-[10.5px] sm:text-[11px] font-bold transition-colors ${value === id ? "border-[var(--team-accent)] bg-[var(--team-accent)]/15 text-white" : "border-[#2a4468] bg-[#081325]/60 text-[#8fa2bc] hover:text-white"}`}>
          {text}
        </button>
      ))}
    </div>
  );
}




/** Query-string state for a section (keeps Squad HQ's own tab param). */
export function readParam(k: string) { return new URLSearchParams(window.location.search).get(k); }
export function writeParams(patch: Record<string, string | number | null | undefined>) {
  const q = new URLSearchParams(window.location.search);
  for (const [k, v] of Object.entries(patch)) { if (v === null || v === undefined || v === "") q.delete(k); else q.set(k, String(v)); }
  window.history.replaceState(null, "", `${window.location.pathname}?${q}`);
}

export function Loading({ what }: { what: string }) { return <p className="py-6 text-center text-xs text-white/55">Loading {what}…</p>; }
export function Failed({ error }: { error: unknown }) {
  const msg = error instanceof Error ? error.message : String(error);
  return <p role="alert" className="rounded-lg border border-amber-400/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-200">Tactical data unavailable: {msg}.</p>;
}

/** Diverging bar for a value against a benchmark (positive = good for us). */
export function EdgeBar({ edge, max = 4 }: { edge: number; max?: number }) {
  const w = Math.min(50, (Math.abs(edge) / max) * 50);
  return (
    <div className="relative h-2 w-24 rounded bg-white/10" title={`${edge > 0 ? "+" : ""}${edge} vs league`}>
      <div className="absolute left-1/2 top-0 h-full w-px bg-white/30" />
      <div className={`absolute top-0 h-full rounded ${edge >= 0 ? "bg-emerald-400" : "bg-rose-400"}`} style={edge >= 0 ? { left: "50%", width: `${w}%` } : { right: "50%", width: `${w}%` }} />
    </div>
  );
}

const RETURN_OK = /^\/(squad-hq|dugout|players)(\/|\?|$)/;
/** "Back to …" link for AI Analyst pages opened from a tactical deep link (reads ?from=). */
export function ReturnLink() {
  const from = readParam("from");
  if (!from || !RETURN_OK.test(from) || from.startsWith("//")) return null;
  const label = from.startsWith("/squad-hq") ? "Squad HQ" : from.startsWith("/dugout") ? "Dugout" : "player profile";
  return <a href={from} className="inline-flex items-center gap-1 text-xs font-bold text-sky-300 hover:underline">← Back to {label}</a>;
}
