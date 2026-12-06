/**
 * Squad HQ 2.0: /squad-hq/:team?tab=overview|official|recruitment|builder
 * One franchise context shared by four tabs. Official facts come from the published retention release;
 * recruitment from Scout Lab 3 (official 282-player registry); My Squad Builder is a local simulation.
 * Retention decisions, predictions and the retention board live on /retentions.
 */
import { lazy, Suspense, useCallback, useEffect, useMemo, useState } from "react";
import { useLocation, useRoute } from "wouter";
import { useQuery } from "@tanstack/react-query";
import { ClipboardList, LayoutGrid, Plane, Search, ShieldCheck, Users, Wallet, Wrench, Layers } from "lucide-react";
import { Layout } from "@/components/layout";
import { HUB_EVENTS, HUB_TEAMS } from "@/lib/ipl-2027";
import { usePulseAuction } from "@/lib/pulse-auction";
import { isTeamCode, TEAM_REGISTRY, useTeamTheme, type TeamCode } from "@/lib/team-context";
import { fetchOfficialRoom, formatPurse, type OfficialRoom } from "@/lib/retention-official-api";
import { publishedOfficialRoom } from "@/lib/retention-published";
import { errorText } from "@/lib/discovery-api";
import { isActive, loadScenarios, newScenario, officialSquadSnapshot, saveScenarios, type ScenarioV2 } from "@/lib/squad-hq-model";
import { useRoleDna } from "@/components/squad-hq/hq-shared";

const OverviewTab = lazy(() => import("@/components/squad-hq/tab-overview"));
const OfficialTab = lazy(() => import("@/components/squad-hq/tab-official"));
const RecruitmentTab = lazy(() => import("@/components/squad-hq/tab-recruitment"));
const BuilderTab = lazy(() => import("@/components/squad-hq/tab-builder"));

export const TABS = [
  { id: "overview", label: "Overview", icon: LayoutGrid },
  { id: "official", label: "Official Squad", icon: ShieldCheck },
  { id: "recruitment", label: "Recruitment Needs", icon: Search },
  { id: "builder", label: "My Squad Builder", icon: Wrench },
] as const;
export type TabId = (typeof TABS)[number]["id"];
const isTab = (v: string | null): v is TabId => TABS.some((t) => t.id === v);

/** URL state: tab is a history entry (Back returns to the previous tab); filters replace in place. */
export type HqUrl = { tab: TabId; role?: string; need?: string };
function useHqUrl(): [HqUrl, (patch: Partial<HqUrl>, push?: boolean) => void] {
  const read = (): HqUrl => {
    const q = new URLSearchParams(window.location.search);
    const tab = q.get("tab");
    return { tab: isTab(tab) ? tab : "overview", role: q.get("role") ?? undefined, need: q.get("need") ?? undefined };
  };
  const [s, setS] = useState(read);
  useEffect(() => { const on = () => setS(read()); window.addEventListener("popstate", on); return () => window.removeEventListener("popstate", on); }, []);
  const set = useCallback((patch: Partial<HqUrl>, push = false) => setS((cur) => {
    const next = { ...cur, ...patch };
    const q = new URLSearchParams();
    q.set("tab", next.tab);
    if (next.role) q.set("role", next.role);
    if (next.need) q.set("need", next.need);
    window.history[push ? "pushState" : "replaceState"](null, "", `${window.location.pathname}?${q}`);
    return next;
  }), []);
  return [s, set];
}

export interface ScenarioStore {
  list: ScenarioV2[]; active: ScenarioV2; dirty: boolean; snapshot: string | null;
  update: (fn: (s: ScenarioV2) => ScenarioV2) => void;
  select: (id: string) => void; save: () => boolean; create: () => void; duplicate: () => void; reset: () => void; remove: () => void;
}
function useScenarioStore(team: string, snapshot: string | null): ScenarioStore {
  const [list, setList] = useState<ScenarioV2[]>([]);
  const [active, setActive] = useState<ScenarioV2>(() => newScenario(team, snapshot));
  const [dirty, setDirty] = useState(false);
  useEffect(() => {
    const saved = loadScenarios(team, snapshot);
    setList(saved);
    setActive(saved[0] ?? newScenario(team, snapshot));
    setDirty(false);
    // snapshot is only stamped on new scenarios; a changed snapshot must not reload the user's work.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [team]);
  const persist = (next: ScenarioV2[]) => { setList(next); return saveScenarios(team, next); };
  return {
    list, active, dirty, snapshot,
    update: (fn) => { setActive((s) => ({ ...fn(s), updatedAt: new Date().toISOString() })); setDirty(true); },
    select: (id) => { const s = list.find((x) => x.id === id); if (s) { setActive(s); setDirty(false); } },
    save: () => { const ok = persist([active, ...list.filter((x) => x.id !== active.id)]); if (ok) setDirty(false); return ok; },
    create: () => { setActive(newScenario(team, snapshot, `${team} plan ${list.length + 1}`)); setDirty(true); },
    duplicate: () => { const now = new Date().toISOString(); setActive({ ...newScenario(team, active.snapshotVersion), ...structuredClone(active), id: newScenario(team, null).id, name: `${active.name} (copy)`, createdAt: now, updatedAt: now }); setDirty(true); },
    reset: () => { setActive({ ...newScenario(team, snapshot, active.name), id: active.id, createdAt: active.createdAt }); setDirty(true); },
    remove: () => { const rest = list.filter((x) => x.id !== active.id); persist(rest); setActive(rest[0] ?? newScenario(team, snapshot)); setDirty(false); },
  };
}

export interface TabProps {
  team: TeamCode; official?: OfficialRoom; url: HqUrl; setUrl: (patch: Partial<HqUrl>, push?: boolean) => void;
  dna: ReturnType<typeof useRoleDna>; scenarios: ScenarioStore; mobile: boolean;
}

export default function SquadHqPage({ mobile = false }: { mobile?: boolean }) {
  const [, squadParams] = useRoute("/squad-hq/:team");
  const [, legacyParams] = useRoute("/retention-room/:team");
  const [, go] = useLocation();
  const [url, setUrl] = useHqUrl();
  const requested = (squadParams?.team ?? legacyParams?.team ?? "").toUpperCase();
  const { selectedTeam, setSelectedTeam } = useTeamTheme();
  const team: TeamCode = isTeamCode(requested) ? requested : selectedTeam ?? "RCB";
  useEffect(() => { if (selectedTeam !== team) setSelectedTeam(team); }, [team, selectedTeam, setSelectedTeam]);

  const official = useQuery({ queryKey: ["retention-official", 2027, team], queryFn: () => fetchOfficialRoom(2027, team), staleTime: 300_000, initialData: () => publishedOfficialRoom(team), initialDataUpdatedAt: 0, retry: false });
  const dna = useRoleDna();
  const pulse = usePulseAuction(2027);
  const scenarios = useScenarioStore(team, officialSquadSnapshot(official.data));
  const theme = TEAM_REGISTRY[team];
  const auctionBuys = pulse.model?.teams.find((t) => t.code === team)?.purchases.length ?? 0;
  const auctionHeld = (pulse.model?.teams ?? []).some((t) => t.purchases.length > 0);

  const switchTeam = (t: TeamCode) => go(`/squad-hq/${t}?tab=${url.tab}`);
  const props: TabProps = { team, official: official.data, url, setUrl, dna, scenarios, mobile };

  const content = (
    <div className="squad-hq space-y-5 bg-[#040814] min-h-screen p-4 sm:p-6 text-white" style={{ "--team-accent": theme.accent } as React.CSSProperties}>
      <Header official={official.data} auctionHeld={auctionHeld} squadSize={(official.data?.players.filter(isActive).length ?? 0) + auctionBuys} />

      <nav aria-label="Franchise" className="-mx-4 overflow-x-auto px-4 py-1 no-scrollbar">
        <div className="flex w-max items-center gap-2">
          {HUB_TEAMS.map((t) => (
            <button key={t} type="button" aria-pressed={team === t} onClick={() => switchTeam(t)}
              className={`flex items-center gap-2 rounded-xl border px-3.5 py-1.5 text-xs font-black transition-all ${team === t ? "border-[var(--team-accent)] bg-[#0B1226] ring-2 ring-[var(--team-accent)]/30" : "border-white/10 bg-white/[0.03] text-white/70 hover:border-white/30 hover:text-white"}`}>
              <img src={TEAM_REGISTRY[t].logoImg} alt="" className="h-5 w-5 object-contain" /><span>{t}</span>
            </button>
          ))}
        </div>
      </nav>

      <Banner team={team} official={official.data} auctionBuys={auctionBuys} />
      {official.isError && <p role="alert" className="text-[12px] text-amber-300">Live enrichment unavailable ({errorText(official.error)}); showing the published release.</p>}

      <nav aria-label="Squad HQ sections" className={`sticky z-30 -mx-1 px-1 py-1 ${mobile ? "top-[calc(var(--m-top,56px)+env(safe-area-inset-top,0px))]" : "top-[64px]"}`}>
        <div role="tablist" className="flex overflow-x-auto no-scrollbar rounded-2xl border border-white/10 bg-[#0B1226]/95 p-1 backdrop-blur-xl shadow-xl">
          {TABS.map(({ id, label, icon: Icon }) => {
            const on = url.tab === id;
            return (
              <button key={id} id={`hq-tab-${id}`} type="button" role="tab" aria-selected={on} aria-controls="hq-panel" onClick={() => setUrl({ tab: id, role: undefined, need: id === "recruitment" ? url.need : undefined }, true)}
                className={`flex flex-1 items-center justify-center gap-2 whitespace-nowrap rounded-xl border-b-2 px-3 py-2.5 text-[13px] font-bold transition-all ${on ? "border-[var(--team-accent)] bg-white/[0.08] text-white" : "border-transparent text-white/65 hover:bg-white/[0.05] hover:text-white"}`}>
                <Icon className={`h-4 w-4 ${on ? "text-[var(--team-accent)]" : ""}`} />{label}
                {id === "builder" && scenarios.dirty && <span className="h-1.5 w-1.5 rounded-full bg-amber-300" aria-label="unsaved changes" />}
              </button>
            );
          })}
        </div>
      </nav>

      <div id="hq-panel" role="tabpanel" aria-labelledby={`hq-tab-${url.tab}`}>
        <Suspense fallback={<p className="text-[12px] text-white/60">Loading…</p>}>
          {url.tab === "overview" && <OverviewTab {...props} />}
          {url.tab === "official" && <OfficialTab {...props} />}
          {url.tab === "recruitment" && <RecruitmentTab {...props} />}
          {url.tab === "builder" && <BuilderTab {...props} />}
        </Suspense>
      </div>
    </div>
  );
  return mobile ? content : <Layout hideRightPanel>{content}</Layout>;
}

const day = (iso: string | null | undefined) => (iso ? new Date(iso.length === 10 ? `${iso}T00:00:00` : iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }) : "—");

function Header({ official, auctionHeld, squadSize }: { official?: OfficialRoom; auctionHeld: boolean; squadSize: number }) {
  const auction = HUB_EVENTS.find((e) => e.id === "auction");
  // Each stage turns on only from a published fact: the retention release, recorded auction sales, a legal squad.
  const steps = [
    { label: "Retentions Announced", when: day(official?.announcedOn), done: Boolean(official?.announcedOn) },
    { label: "Auction Preparation", when: auction?.date ? `Auction ${day(auction.date)}${auction.status === "reported" ? " (reported)" : ""}` : "Date pending", done: auctionHeld },
    { label: "Auction Completed", when: auctionHeld ? "Sales recorded" : "Not yet", done: auctionHeld },
    { label: "Squad Ready", when: auctionHeld && squadSize >= 18 ? `${squadSize} players` : "After the auction", done: auctionHeld && squadSize >= 18 },
  ];
  const current = steps.findIndex((s) => !s.done);
  return (
    <div className="grid items-start gap-5 lg:grid-cols-[1fr_1.1fr]">
      <div className="space-y-2">
        <div className="flex items-center gap-4">
          <span className="flex gap-1" aria-hidden="true"><i className="h-12 w-2 -skew-x-12 bg-[var(--team-accent)] sm:h-16" /><i className="h-12 w-2 -skew-x-12 bg-[var(--team-accent)] opacity-60 sm:h-16" /></span>
          <h1 className="text-4xl font-black italic uppercase leading-none tracking-tight sm:text-6xl">The Squad <span className="text-[var(--team-accent)]">HQ</span></h1>
        </div>
        <p className="text-sm italic text-white/80 sm:text-base">Official squads. Strategic recruitment. Smarter team building.</p>
      </div>
      <ol aria-label="IPL 2027 journey" className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {steps.map((s, i) => (
          <li key={s.label} aria-current={i === current ? "step" : undefined}
            className={`rounded-xl border px-3 py-2 ${s.done ? "border-[var(--team-accent)]/60 bg-[var(--team-accent)]/10" : i === current ? "border-white/40 bg-white/[0.06]" : "border-white/10 bg-white/[0.02]"}`}>
            <span className={`block text-[10px] font-mono ${s.done ? "text-[var(--team-accent)]" : "text-white/45"}`}>{s.done ? "✓ Done" : i === current ? "● Now" : `Step ${i + 1}`}</span>
            <strong className="block text-[12px] leading-tight">{s.label}</strong>
            <span className="block text-[10px] text-white/55">{s.when}</span>
          </li>
        ))}
      </ol>
    </div>
  );
}

function Banner({ team, official, auctionBuys }: { team: TeamCode; official?: OfficialRoom; auctionBuys: number }) {
  const theme = TEAM_REGISTRY[team];
  const active = official?.players.filter(isActive) ?? [];
  const size = active.length + auctionBuys;
  const overseas = active.filter((p) => p.overseas).length;
  const stats = [
    { icon: Wallet, k: "Purse remaining", v: official ? formatPurse(official.purse.valueLakh) : "—", note: official && official.purse.status !== "verified" ? official.purse.status : undefined },
    { icon: Users, k: "Squad size", v: official ? `${size} / 25` : "—" },
    { icon: Layers, k: "Slots open", v: official ? `${Math.max(0, 25 - size)}` : "—" },
    { icon: Plane, k: "Overseas slots", v: official ? `${official.summary.overseasSlots ?? Math.max(0, 8 - overseas)}` : "—" },
  ];
  return (
    <section aria-label={`${theme.name} summary`} className="relative overflow-hidden rounded-2xl border p-4 sm:p-5"
      style={{ borderColor: `${theme.accent}55`, background: `radial-gradient(120% 140% at 0% 0%, ${theme.accent}30, transparent 55%), linear-gradient(100deg, #0B1530 0%, #081022 60%, #0B1530 100%)` }}>
      <div className="flex flex-col gap-4 xl:flex-row xl:items-center">
        <div className="flex items-center gap-4">
          <img src={theme.logoImg} alt="" className="h-16 w-16 shrink-0 object-contain sm:h-24 sm:w-24" />
          <div className="min-w-0">
            <h2 className="text-2xl font-black italic uppercase leading-none tracking-tight sm:text-4xl">{theme.name}</h2>
            <p className="mt-1.5 flex flex-wrap items-center gap-x-2 text-[11px] text-white/60">
              <span className="rounded border border-emerald-400/50 px-1.5 py-0.5 font-bold text-emerald-300"><ClipboardList className="mr-1 inline h-3 w-3" />Official release</span>
              <span>Last verified {day(official?.reviewedAt)}</span>
            </p>
          </div>
        </div>
        <dl className="grid flex-1 grid-cols-2 gap-2.5 sm:grid-cols-4">
          {stats.map(({ icon: Icon, k, v, note }) => (
            <div key={k} className="flex items-center gap-3 rounded-xl border border-white/15 bg-black/30 px-3 py-2.5">
              <Icon className="h-5 w-5 shrink-0 text-white/80" />
              <div className="min-w-0">
                <dt className="text-[11px] text-white/60">{k}{note && <span className="ml-1 text-amber-300">· {note}</span>}</dt>
                <dd className="text-lg font-black leading-tight tabular-nums sm:text-xl">{v}</dd>
              </div>
            </div>
          ))}
        </dl>
      </div>
    </section>
  );
}
