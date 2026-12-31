// Auction Nexus navigation for readers who do not follow cricket closely: tabs grouped by the job they do, each
// labelled with the question it answers, plus a short glossary of auction terms used across every tab.
import { useMemo, useState } from "react";
import { Link } from "@/components/site-link";
import { BookOpen } from "lucide-react";

export const PRIORITY_LABEL: Record<string, string> = { P0: "Must-have", P1: "Important", P2: "Backup / flexibility", P3: "Development / opportunity" };

const GROUPS: { title: string; tabs: [string, string, string][] }[] = [
  { title: "1 · Start here", tabs: [
    ["pool", "Player pool", "All 300 listed players: what they really do, recent form and likely price"],
    ["strategy", "Auction Strategy", "What does the team need, and how much should each need cost?"],
    ["playbook", "Playbook", "When does each target come up, and who is the backup if we lose him?"],
  ] },
  { title: "2 · Prices & timing", tabs: [
    ["market", "Market", "Who is likely to sell, and for how much?"],
    ["sets", "Sets", "Who comes up in which group, and in what order?"],
    ["players", "Price lab", "What is one player likely to cost?"],
  ] },
  { title: "3 · Rivals & roles", tabs: [
    ["competition", "Competition", "Which teams are chasing the same players?"],
    ["teams", "Franchises", "How much does each team have, and how much will it spend?"],
    ["roles", "Role Matrix", "Approved tactical role boards, franchise fit, filters & price intel"],
  ] },
  { title: "4 · Auction day", tabs: [
    ["live", "Live room", "A player is up for sale now: bid, wait or skip?"],
    ["actual", "Plan vs Actual", "Who did each team buy, and where was that player on our list?"],
  ] },
];

const MOBILE_CATEGORIES: {
  id: "plan" | "find" | "market" | "about";
  label: string;
  items: { id: string; label: string; href?: string }[];
}[] = [
  {
    id: "plan",
    label: "Plan your auction",
    items: [
      { id: "strategy", label: "Auction Strategy" },
      { id: "playbook", label: "Strategy Playbook" },
      { id: "live", label: "Live Room" },
      { id: "actual", label: "Plan vs Actual" },
    ],
  },
  {
    id: "find",
    label: "Find players",
    items: [
      { id: "roles", label: "Role Matrix" },
      { id: "players", label: "Price Lab" },
      { id: "pool", label: "Player Pool" },
    ],
  },
  {
    id: "market",
    label: "Read the market",
    items: [
      { id: "competition", label: "Competition" },
      { id: "market", label: "Market" },
      { id: "teams", label: "Franchises" },
      { id: "sets", label: "Sets" },
      { id: "projected", label: "Projected Squads", href: "/squad-hq" },
    ],
  },
  {
    id: "about",
    label: "About",
    items: [{ id: "methodology", label: "Methodology", href: "/methodology" }],
  },
];

/** The active section's label and the question it answers. */
export const auctionSection = (value: string) => GROUPS.flatMap((g) => g.tabs).find((t) => t[0] === value);

// Same section bar as commit 3f09a3e on desktop; compact category + sub-nav on mobile.
export function AuctionTabs<T extends string>({ value, onChange, team }: { value: T; onChange: (t: T) => void; team?: string }) {
  const active = auctionSection(value);
  const activeCatId = useMemo(
    () => MOBILE_CATEGORIES.find((c) => c.items.some((i) => i.id === value))?.id ?? "plan",
    [value],
  );
  const [selectedCat, setSelectedCat] = useState<"plan" | "find" | "market" | "about">(activeCatId);
  const currentCat = MOBILE_CATEGORIES.find((c) => c.id === selectedCat) ?? MOBILE_CATEGORIES[0];

  const handleCategoryPick = (catId: "plan" | "find" | "market" | "about") => {
    setSelectedCat(catId);
    const cat = MOBILE_CATEGORIES.find((c) => c.id === catId);
    const firstTab = cat?.items.find((i) => !i.href);
    if (firstTab && !cat?.items.some((i) => i.id === value)) {
      onChange(firstTab.id as T);
    }
  };

  return (
    <nav aria-label="Auction Nexus sections" className="rounded-xl border border-slate-200 bg-white/60 p-2 dark:border-white/10 dark:bg-white/[0.03]">
      {/* Mobile grouped navigation (< 768px) */}
      <div className="md:hidden space-y-2">
        <div className="grid grid-cols-2 gap-1.5" role="tablist" aria-label="Auction Nexus categories">
          {MOBILE_CATEGORIES.map((c) => {
            const on = c.id === selectedCat;
            return (
              <button
                key={c.id}
                type="button"
                role="tab"
                aria-selected={on}
                onClick={() => handleCategoryPick(c.id)}
                className={`min-h-[40px] rounded-lg px-2.5 py-1.5 text-xs font-bold text-left transition ${
                  on
                    ? "bg-slate-900 text-amber-400 border border-amber-400/50 dark:bg-white/10 dark:text-amber-300"
                    : "bg-slate-100/80 text-slate-600 dark:bg-white/[0.04] dark:text-slate-300"
                }`}
              >
                {c.label}
              </button>
            );
          })}
        </div>
        <div className="flex flex-wrap gap-1.5 pt-1 border-t border-slate-200 dark:border-white/10" role="tablist" aria-label={`${currentCat.label} modules`}>
          {currentCat.items.map((item) =>
            item.href ? (
              <Link
                key={item.id}
                href={item.id === "projected" && team ? `${item.href}/${team}` : item.href}
                className="min-h-[40px] inline-flex items-center rounded-lg border border-slate-200 dark:border-white/15 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:border-amber-400"
              >
                {item.label} ↗
              </Link>
            ) : (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={item.id === value}
                onClick={() => onChange(item.id as T)}
                className={`min-h-[40px] rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                  item.id === value
                    ? "bg-amber-400 text-slate-950 shadow-sm"
                    : "bg-slate-100/70 text-slate-700 dark:bg-white/[0.05] dark:text-slate-200"
                }`}
              >
                {item.label}
              </button>
            ),
          )}
        </div>
      </div>

      {/* Desktop 4-column navigation (>= 768px) */}
      <div className="hidden md:grid gap-2 md:grid-cols-[1.4fr_1.1fr_1.5fr_0.6fr]">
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
      {active && <p className="mt-2 border-t border-slate-200 px-1 pt-2 text-xs sm:text-sm text-slate-700 dark:border-white/10 dark:text-slate-200"><b className="text-slate-900 dark:text-white">{active[1]}:</b> {active[2]}</p>}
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
