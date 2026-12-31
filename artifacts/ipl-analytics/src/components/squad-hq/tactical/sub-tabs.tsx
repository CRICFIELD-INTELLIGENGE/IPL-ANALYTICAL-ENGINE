// Underline sub-tabs for the long Tactics sections: same look as the Performance tabs, one pane visible at a time.
import { useState, type ReactNode } from "react";

export function SubTabBar({ tabs, value, onChange, label }: { tabs: readonly (readonly [string, string])[]; value: string; onChange: (id: string) => void; label: string }) {
  return (
    <div role="tablist" aria-label={label} className="flex flex-wrap gap-1 border-b border-white/10">
      {tabs.map(([id, text]) => (
        <button key={id} type="button" role="tab" aria-selected={value === id} onClick={() => onChange(id)}
          className={`-mb-px border-b-2 px-3.5 py-2 text-[12px] font-bold transition-colors ${value === id ? "border-[var(--team-accent)] text-white" : "border-transparent text-white/40 hover:text-white/70"}`}>
          {text}
        </button>
      ))}
    </div>
  );
}

/** Uncontrolled: tabs[i] labels panes[i]. Hidden panes stay mounted, so data is fetched once. */
export function Tabbed({ tabs, panes, label }: { tabs: readonly (readonly [string, string])[]; panes: ReactNode[]; label: string }) {
  const [cur, setCur] = useState(tabs[0][0]);
  const active = tabs.some(([id]) => id === cur) ? cur : tabs[0][0];
  return (
    <div className="space-y-4">
      <SubTabBar tabs={tabs} value={active} onChange={setCur} label={label} />
      {panes.map((p, i) => <div key={tabs[i][0]} hidden={tabs[i][0] !== active} className="space-y-4">{p}</div>)}
    </div>
  );
}
