// Auction Nexus navigation for readers who do not follow cricket closely: tabs grouped by the job they do, each
// labelled with the question it answers, plus a short glossary of auction terms used across every tab.
import { BookOpen } from "lucide-react";

export const PRIORITY_LABEL: Record<string, string> = { P0: "Must-have", P1: "Important", P2: "Backup / flexibility", P3: "Development / opportunity" };

const GROUPS: { title: string; tabs: [string, string, string][] }[] = [
  { title: "Plan your auction", tabs: [
    ["strategy", "Auction Strategy", "What does the team need, and how much should each need cost?"],
    ["playbook", "Strategy playbook", "Which way to spend the money, and who to buy in each set?"],
    ["live", "Live room", "A player is up for sale now: bid, wait or skip?"],
  ] },
  { title: "Find players", tabs: [
    ["navigator", "Navigator", "Who can fill each role, from stars to cheap young options?"],
    ["roles", "Role matrix", "Where would each player fit, team by team?"],
    ["players", "Price lab", "What is one player likely to cost?"],
  ] },
  { title: "Read the market", tabs: [
    ["competition", "Competition", "Which teams are chasing the same players?"],
    ["market", "Market", "Who is likely to sell, and for how much?"],
    ["teams", "Franchises", "How much does each team have, and how much will it spend?"],
    ["sets", "Sets", "Who comes up in which group, and in what order?"],
    ["squads", "Projected squads", "What could each squad look like after the auction?"],
  ] },
  { title: "About", tabs: [["method", "Method", "How the numbers are made, and how far to trust them"]] },
];

export function AuctionTabs<T extends string>({ value, onChange }: { value: T; onChange: (t: T) => void }) {
  const active = GROUPS.flatMap((g) => g.tabs).find((t) => t[0] === value);
  return (
    <nav aria-label="Auction Nexus sections" className="nexus-navigation rounded-xl border border-slate-200 bg-white/60 p-2 dark:border-white/10 dark:bg-white/[0.03]">
      <label className="nexus-mobile-section">
        <span>Explore Nexus</span>
        <select value={value} onChange={(event) => onChange(event.target.value as T)}>
          {GROUPS.map((g) => <optgroup key={g.title} label={g.title}>
            {g.tabs.map(([id, label]) => <option key={id} value={id}>{label}</option>)}
          </optgroup>)}
        </select>
      </label>
      <div className="nexus-desktop-sections grid gap-2 md:grid-cols-[1.2fr_1.2fr_1.6fr_0.6fr]">
        {GROUPS.map((g) => (
          <div key={g.title} className="min-w-0">
            <div className="px-1 pb-1 text-[10px] font-bold uppercase tracking-wider text-slate-500">{g.title}</div>
            <div className="flex flex-wrap gap-1">
              {g.tabs.map(([id, label, q]) => (
                <button key={id} type="button" title={q} aria-pressed={id === value} onClick={() => onChange(id as T)}
                  className={`rounded-lg px-2.5 py-1.5 text-xs font-semibold transition ${id === value ? "bg-amber-400 text-slate-950 shadow-sm" : "text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-white/10"}`}>
                  {label}
                </button>
              ))}
            </div>
          </div>
        ))}
      </div>
      {active && <p className="mt-2 border-t border-slate-200 px-1 pt-2 text-sm text-slate-700 dark:border-white/10 dark:text-slate-200"><b className="text-slate-900 dark:text-white">{active[1]}:</b> {active[2]}</p>}
    </nav>
  );
}

const TERMS: [string, string][] = [
  ["Purse", "The money a team may spend at the auction. Amounts are in crore (₹1 Cr = ₹100 lakh)."],
  ["Slots", "Empty places in a squad of up to 25. Each team can hold at most 8 overseas (non-Indian) players."],
  ["Sets", "Players are sold in groups (batters, fast bowlers, spinners…) in a fixed order. Who comes up first inside a group is random."],
  ["Regular and accelerated rounds", "The first sets are called in full. After that, a player comes up only if a team asks for him, so a later target may never appear."],
  ["Priorities", "P0 critical structure; P1 high priority; P2 backup/tactical flexibility; P3 development/opportunity. Priority describes the department, not the player."],
  ["Plan A, B, C, D", "Player preference within a department: first choice, strong alternative, acceptable compromise, emergency/development fallback. This is separate from P0–P3 department priority."],
  ["Expected price", "What the player is likely to sell for, from our model and 10,000 simulated auctions. An estimate, not a promise."],
  ["Stop bidding at", "The most a team should pay for that player before switching to the next option."],
  ["Uncapped", "A player who has not played international cricket. Usually cheaper, often young."],
];

export function AuctionGlossary() {
  return (
    <details className="group rounded-xl border border-slate-200 bg-white/60 px-3 py-2 text-xs dark:border-white/10 dark:bg-white/[0.03]">
      <summary className="flex cursor-pointer items-center gap-2 font-semibold text-slate-800 dark:text-slate-100">
        <BookOpen className="h-4 w-4 text-amber-500" /> New to IPL auctions? The key terms in one minute
      </summary>
      <dl className="mt-2 grid gap-x-6 gap-y-2 sm:grid-cols-2 lg:grid-cols-3">
        {TERMS.map(([k, v]) => <div key={k}><dt className="font-bold text-slate-900 dark:text-white">{k}</dt><dd className="text-slate-600 dark:text-slate-300">{v}</dd></div>)}
      </dl>
    </details>
  );
}
