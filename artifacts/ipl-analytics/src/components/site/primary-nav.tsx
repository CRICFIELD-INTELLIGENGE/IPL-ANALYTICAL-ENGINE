import { Link, useLocation } from "wouter";
import { ChevronDown } from "lucide-react";
import { NAV_GROUPS, activeGroup } from "@/lib/site-nav";
import { useTeamTheme } from "@/lib/team-context";

/** Desktop primary navigation: seven sections; those with sub-pages get a hover/focus menu. Labels remain real links. */
export function PrimaryNav() {
  const [location] = useLocation();
  const current = activeGroup(location);
  const { selectedTeam } = useTeamTheme();

  return (
    <nav aria-label="Primary navigation" className="hidden md:flex items-center p-1 rounded-full bg-slate-100/90 dark:bg-white/[0.05] border border-slate-200/80 dark:border-white/10 shadow-xs">
      {NAV_GROUPS.map((g) => {
        const active = current === g.id;
        return (
          <div key={g.id} className="relative group/nav">
            <Link
              href={g.id === "teams" && selectedTeam ? `/team/${selectedTeam}` : g.href}
              aria-current={active ? "page" : undefined}
              aria-haspopup={g.items.length ? "true" : undefined}
              className={`flex items-center gap-1 px-2 xl:px-3 py-1 rounded-full text-xs font-semibold select-none transition-colors ${
                active
                  ? "bg-white dark:bg-white/15 text-slate-900 dark:text-white font-bold shadow-xs border border-slate-200/70 dark:border-white/10"
                  : "text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-white/60 dark:hover:bg-white/5"
              }`}
            >
              {g.label}
              {g.items.length > 0 && <ChevronDown size={11} aria-hidden="true" className="hidden xl:block opacity-50 transition-transform group-hover/nav:rotate-180 group-focus-within/nav:rotate-180" />}
            </Link>
            {g.items.length > 0 && <div className="invisible opacity-0 group-hover/nav:visible group-hover/nav:opacity-100 group-focus-within/nav:visible group-focus-within/nav:opacity-100 transition-opacity duration-150 absolute left-0 top-full z-50 pt-2">
              <div className="max-h-[70vh] w-72 overflow-y-auto overflow-x-hidden break-words rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0B1020] p-2 shadow-xl">
                <p className="px-3 pt-1.5 pb-2 text-[11px] whitespace-normal text-slate-500 dark:text-white/50">{g.summary}</p>
                {g.items.map((it) => (
                  <Link key={it.href} href={it.href} className="block rounded-xl px-3 py-2 hover:bg-slate-100 dark:hover:bg-white/5 focus-visible:bg-slate-100 dark:focus-visible:bg-white/5">
                    <span className="block whitespace-normal text-[13px] font-semibold text-slate-900 dark:text-white">{it.label}</span>
                    <span className="block whitespace-normal text-[11px] text-slate-500 dark:text-white/55">{it.detail}</span>
                  </Link>
                ))}
              </div>
            </div>}
          </div>
        );
      })}
    </nav>
  );
}
