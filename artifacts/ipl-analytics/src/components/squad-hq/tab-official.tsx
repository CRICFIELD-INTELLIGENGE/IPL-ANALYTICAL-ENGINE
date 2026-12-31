import { useMemo, useState } from "react";
import { SegmentText } from "@/components/player/segment-tags";
import { Link } from "@/components/site-link";
import { ArrowDown, ArrowDownLeft, ArrowUp, ArrowUpDown, ArrowUpRight, ExternalLink, Globe2, Home, LayoutGrid, List, LogOut, UserCheck } from "lucide-react";
import { PlayerAvatar } from "@/components/player-avatar";
import { playerSlug } from "@/lib/aggregates";
import { decisionLabel, formatPurse, roleLabel, type OfficialPlayer } from "@/lib/retention-official-api";
import { handOf, isActive, projectedXi, styleLabel, styleOf, type DnaEntry } from "@/lib/squad-hq-model";
import type { TabProps } from "@/pages/squad-hq";
import { btn, COMPOSITION, panel, sel, StatTile, Title } from "./hq-shared";
import { TradeLedger } from "./trade-ledger";

const DECISION_TONE: Record<string, string> = {
  retained: "border-emerald-400/50 bg-emerald-500/15 text-emerald-300", traded_in: "border-sky-400/50 bg-sky-500/15 text-sky-300",
  released: "border-rose-400/40 bg-rose-500/10 text-rose-300", traded_out: "border-amber-400/40 bg-amber-500/10 text-amber-300", bought: "border-violet-400/50 bg-violet-500/15 text-violet-300",
};
type SortKey = "name" | "role" | "tactical" | "status" | "contract" | "form";
const BOWL_FILTER: Record<string, (d?: DnaEntry) => boolean> = {
  pace: (d) => !!styleOf(d?.bowlingStyle?.value)?.pace, spin: (d) => !!styleOf(d?.bowlingStyle?.value)?.spin,
  wrist: (d) => !!styleOf(d?.bowlingStyle?.value)?.wrist, "left-pace": (d) => { const k = styleOf(d?.bowlingStyle?.value); return !!(k?.pace && k.leftArm); },
  none: (d) => !d?.bowlingStyle,
};
const latest = (p: OfficialPlayer) => p.performance?.seasons.at(-1) ?? null;

export default function OfficialTab({ team, official, url, setUrl, dna }: TabProps) {
  const [view, setView] = useState<"current" | "departures">("current");
  const [displayMode, setDisplayMode] = useState<"cards" | "table">("cards");
  const [status, setStatus] = useState("all");
  const [origin, setOrigin] = useState("all");
  const [hand, setHand] = useState("all");
  const [bowl, setBowl] = useState("all");
  const [q, setQ] = useState("");
  const [sort, setSort] = useState<{ key: SortKey; dir: 1 | -1 }>({ key: "contract", dir: -1 });
  const role = url.role ?? "all";
  const d = (p: OfficialPlayer) => dna.data?.players[p.id];
  const players = official?.players ?? [];
  const s = official?.summary;

  const rows = useMemo(() => {
    const groups = COMPOSITION.find((c) => c.key === role)?.groups ?? [role];
    const val = (p: OfficialPlayer): string | number => {
      switch (sort.key) {
        case "name": return p.name;
        case "role": return roleLabel(p.group);
        case "tactical": return d(p)?.jobs?.main.join(",") ?? "";
        case "status": return p.decision;
        case "contract": return p.contractLakh ?? -1;
        case "form": return latest(p)?.matches ?? -1;
      }
    };
    return players
      .filter((p) => (view === "current" ? isActive(p) : !isActive(p)))
      .filter((p) => status === "all" || p.decision === status)
      .filter((p) => origin === "all" || (origin === "overseas" ? p.overseas === true : p.overseas === false))
      .filter((p) => role === "all" || groups.includes(p.group))
      .filter((p) => hand === "all" || handOf(d(p)?.battingHand?.value) === hand)
      .filter((p) => bowl === "all" || BOWL_FILTER[bowl](d(p)))
      .filter((p) => !q.trim() || p.name.toLowerCase().includes(q.trim().toLowerCase()))
      .sort((a, b) => { const x = val(a), y = val(b); return (typeof x === "number" && typeof y === "number" ? x - y : String(x).localeCompare(String(y))) * sort.dir || a.name.localeCompare(b.name); });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [players, view, status, origin, role, hand, bowl, q, sort, dna.data]);

  const xi = useMemo(() => projectedXi(players.filter(isActive), dna.data), [players, dna.data]);
  const active = players.filter(isActive);
  const committed = active.reduce((t, p) => t + (p.contractLakh ?? 0), 0);
  const counts = [
    { label: "Retained", value: s?.retained != null ? s.retained - (s.tradedIn ?? 0) : null, icon: UserCheck },
    { label: "New / Traded in", value: s?.tradedIn, icon: ArrowDownLeft },
    { label: "Released", value: s?.released, icon: LogOut },
    { label: "Traded out", value: s?.tradedOut, icon: ArrowUpRight },
    { label: "Indian", value: s?.indian, icon: Home },
    { label: "Overseas", value: s?.overseas, icon: Globe2 },
  ];
  const Th = ({ k, children, right }: { k: SortKey; children: string; right?: boolean }) => (
    <th scope="col" className={`py-2 pr-2 ${right ? "text-right" : ""}`} aria-sort={sort.key === k ? (sort.dir === 1 ? "ascending" : "descending") : "none"}>
      <button type="button" onClick={() => setSort((c) => ({ key: k, dir: c.key === k ? (c.dir === 1 ? -1 : 1) : k === "name" ? 1 : -1 }))} className="inline-flex items-center gap-1 uppercase hover:text-white">
        {children}{sort.key === k ? (sort.dir === 1 ? <ArrowUp className="h-3 w-3" /> : <ArrowDown className="h-3 w-3" />) : <ArrowUpDown className="h-3 w-3 opacity-40" />}
      </button>
    </th>
  );
  const tactical = (p: OfficialPlayer) => { const j = d(p)?.jobs; return j?.main.length ? j.main.join(", ") : j?.also.length ? `${j.also.join(", ")} (part-time)` : d(p)?.matched ? "No main job" : "No match record"; };
  const style = (p: OfficialPlayer) => styleLabel(styleOf(d(p)?.bowlingStyle?.value)) ?? (d(p)?.bowlingStyle ? d(p)!.bowlingStyle!.value : "—");
  const form = (p: OfficialPlayer) => { const l = latest(p); return l ? `IPL ${l.season}: ${l.matches} m` : "—"; };

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-3 gap-1.5 sm:gap-2 xl:grid-cols-6">{counts.map((c) => <StatTile key={c.label} icon={c.icon} label={c.label} value={c.value ?? "—"} />)}</div>

      <section className={panel} aria-label="Squad roster">
        <Title right={
          <div className="flex flex-wrap items-center gap-2">
            <div role="group" aria-label="Roster bucket" className="flex rounded-lg border border-white/15 p-0.5 text-[11px] font-bold">
              {[
                { id: "all-active", label: "Active", v: "current" as const, st: "all" },
                { id: "retained", label: "Retained", v: "current" as const, st: "retained" },
                { id: "traded_in", label: "New / Traded In", v: "current" as const, st: "traded_in" },
                { id: "bought", label: "Auction Buys", v: "current" as const, st: "bought" },
                { id: "released", label: "Released", v: "departures" as const, st: "released" },
                { id: "traded_out", label: "Traded Out", v: "departures" as const, st: "traded_out" },
              ].map((b) => {
                const activeBtn = view === b.v && status === b.st;
                return (
                  <button key={b.id} type="button" onClick={() => { setView(b.v); setStatus(b.st); }}
                    className={`rounded-md px-2.5 py-1 transition-colors ${activeBtn ? "bg-[var(--team-accent)] text-[var(--team-ink,#000)]" : "text-white/70 hover:text-white"}`}>
                    {b.label}
                  </button>
                );
              })}
            </div>
            <div role="group" aria-label="Display layout" className="hidden md:flex rounded-lg border border-white/15 p-0.5 text-[11px] font-bold">
              <button type="button" onClick={() => setDisplayMode("cards")} className={`inline-flex items-center gap-1 rounded-md px-2 py-1 ${displayMode === "cards" ? "bg-white/15 text-white" : "text-white/60"}`}>
                <LayoutGrid className="h-3.5 w-3.5" /> Cards
              </button>
              <button type="button" onClick={() => setDisplayMode("table")} className={`inline-flex items-center gap-1 rounded-md px-2 py-1 ${displayMode === "table" ? "bg-white/15 text-white" : "text-white/60"}`}>
                <List className="h-3.5 w-3.5" /> Table
              </button>
            </div>
          </div>}>Squad Roster <span className="font-bold not-italic text-white/50">({rows.length})</span></Title>

        <div className="mt-3 grid grid-cols-2 gap-1.5 sm:flex sm:flex-wrap [&>select]:w-full sm:[&>select]:w-auto">
          <input aria-label="Search players" placeholder="Search players" value={q} onChange={(e) => setQ(e.target.value)} className={`${sel} col-span-2 w-full sm:w-40`} />
          <select aria-label="Status" className={sel} value={status} onChange={(e) => setStatus(e.target.value)}>
            <option value="all">All statuses</option>
            {(view === "current" ? ["retained", "traded_in", "bought"] : ["released", "traded_out"]).map((v) => <option key={v} value={v}>{decisionLabel(v)}</option>)}
          </select>
          <select aria-label="Origin" className={sel} value={origin} onChange={(e) => setOrigin(e.target.value)}><option value="all">Indian and overseas</option><option value="indian">Indian</option><option value="overseas">Overseas</option></select>
          <select aria-label="Role" className={sel} value={role} onChange={(e) => setUrl({ role: e.target.value === "all" ? undefined : e.target.value })}>
            <option value="all">All roles</option>{COMPOSITION.map((c) => <option key={c.key} value={c.key}>{c.label}</option>)}
          </select>
          <select aria-label="Batting hand" className={sel} value={hand} onChange={(e) => setHand(e.target.value)}><option value="all">Any batting hand</option><option value="Left">Left-hand bat</option><option value="Right">Right-hand bat</option></select>
          <select aria-label="Bowling type" className={sel} value={bowl} onChange={(e) => setBowl(e.target.value)}>
            <option value="all">Any bowling</option><option value="pace">Pace</option><option value="left-pace">Left-arm pace</option><option value="spin">Spin</option><option value="wrist">Wrist spin</option><option value="none">No bowling style published</option>
          </select>
          {(role !== "all" || status !== "all" || origin !== "all" || hand !== "all" || bowl !== "all" || q) && <button type="button" className={btn} onClick={() => { setUrl({ role: undefined }); setStatus("all"); setOrigin("all"); setHand("all"); setBowl("all"); setQ(""); }}>Clear</button>}
        </div>

        {displayMode === "cards" && (
          <div className="mt-4 hidden grid-cols-1 gap-3 md:grid md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {rows.map((p) => (
              <Link
                key={p.id}
                href={`/players/${playerSlug(p.name)}`}
                className="group flex flex-col justify-between rounded-xl border border-[#1d3456] bg-[#071222]/85 p-3.5 transition-all hover:border-[var(--team-accent)]/70 hover:bg-[#0b1b33]"
              >
                <div>
                  <div className="flex items-start gap-3">
                    <PlayerAvatar name={p.name} teamId={team} className="h-12 w-12 shrink-0 rounded-full border border-white/15" disableHover />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-1.5">
                        <strong className="truncate text-[14px] font-extrabold text-white group-hover:text-[var(--team-accent)]">{p.name}</strong>
                        <span className={`shrink-0 rounded border px-1.5 py-0.5 text-[9px] font-bold uppercase ${DECISION_TONE[p.decision] ?? ""}`}>
                          {decisionLabel(p.decision)}
                        </span>
                      </div>
                      <p className="mt-0.5 text-[11px] text-white/65">
                        <SegmentText names={[p.name]} fallback={roleLabel(p.group)} /> · {p.country ?? "IND"}{p.overseas ? " (OS)" : ""}
                      </p>
                      <p className="mt-1 text-[11px] text-[#93a9c6]">{tactical(p)}</p>
                    </div>
                  </div>
                  <div className="mt-3 grid grid-cols-2 gap-1.5 border-t border-white/10 pt-2.5 text-[11px]">
                    <div><span className="text-white/45">Bat:</span> <span className="text-white/85">{handOf(d(p)?.battingHand?.value) ?? "—"}</span></div>
                    <div><span className="text-white/45">Bowl:</span> <span className="text-white/85">{style(p)}</span></div>
                  </div>
                </div>
                <div className="mt-2.5 flex items-center justify-between border-t border-white/10 pt-2 text-[12px]">
                  <span className="font-mono font-black text-white tabular-nums">{p.contractLakh == null ? "—" : formatPurse(p.contractLakh)}</span>
                  <span className="text-[11px] font-bold text-[var(--team-accent)] group-hover:underline">Player Profile →</span>
                </div>
              </Link>
            ))}
          </div>
        )}
        <div className={`mt-3 overflow-x-auto ${displayMode === "cards" ? "hidden" : "hidden md:block"}`}>
          <table className="w-full min-w-[920px] text-[12px]">
            <thead><tr className="border-b border-white/10 text-left text-[10px] tracking-wider text-white/50">
              <Th k="name">Player</Th><Th k="role">Role</Th><Th k="tactical">Tactical role</Th><th scope="col" className="py-2 pr-2 uppercase">Bat</th><th scope="col" className="py-2 pr-2 uppercase">Bowling</th>
              <Th k="status">Status</Th><Th k="contract" right>Contract</Th><Th k="form">Latest</Th><th className="w-14"><span className="sr-only">Profile</span></th>
            </tr></thead>
            <tbody>
              {rows.map((p) => (
                <tr key={p.id} className="border-b border-white/[0.05] hover:bg-white/[0.03]">
                  <td className="py-1.5 pr-2"><span className="flex items-center gap-2.5"><PlayerAvatar name={p.name} teamId={team} className="h-8 w-8 shrink-0 rounded-full" disableHover /><span><strong className="block">{p.name}</strong><span className="text-[10px] text-white/50">{p.country ?? "Nationality pending"}{p.overseas ? " · Overseas" : ""}</span></span></span></td>
                  <td className="py-1.5 pr-2 text-white/80"><SegmentText names={[p.name]} fallback={roleLabel(p.group)} /></td>
                  <td className="py-1.5 pr-2 text-white/75">{tactical(p)}</td>
                  <td className="py-1.5 pr-2 text-white/75">{handOf(d(p)?.battingHand?.value) ?? "—"}</td>
                  <td className="py-1.5 pr-2 text-white/75">{style(p)}</td>
                  <td className="py-1.5 pr-2"><span className={`rounded border px-1.5 py-0.5 text-[9px] font-bold uppercase ${DECISION_TONE[p.decision] ?? ""}`}>{decisionLabel(p.decision)}</span>{p.verification !== "verified" && <span className="ml-1 text-[10px] text-amber-300">{p.verification}</span>}</td>
                  <td className="py-1.5 pr-2 text-right tabular-nums">{p.contractLakh == null ? "—" : formatPurse(p.contractLakh)}</td>
                  <td className="py-1.5 pr-2 text-white/75">{form(p)}</td>
                  <td className="py-1.5 text-right"><Link href={`/players/${playerSlug(p.name)}`} className="text-[11px] font-bold text-white/60 hover:text-white">Profile →</Link></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <ul className="mt-2 space-y-1.5 md:hidden">
          {rows.map((p) => (
            <li key={p.id} className="rounded-xl border border-white/10 bg-black/20 px-2.5 py-2">
              <div className="flex items-center gap-2.5">
                <PlayerAvatar name={p.name} teamId={team} className="h-9 w-9 shrink-0 rounded-full" disableHover />
                <div className="min-w-0 flex-1"><strong className="block truncate text-[13px]">{p.name}</strong><span className="text-[11px] text-white/55"><SegmentText names={[p.name]} fallback={roleLabel(p.group)} /> · {p.country ?? "—"}</span></div>
                <span className={`rounded border px-1.5 py-0.5 text-[9px] font-bold uppercase ${DECISION_TONE[p.decision] ?? ""}`}>{decisionLabel(p.decision)}</span>
              </div>
              <div className="mt-1 flex items-center justify-between gap-2 text-[11px] text-white/65">
                <span className="min-w-0 truncate">{tactical(p)} · Bat {handOf(d(p)?.battingHand?.value) ?? "—"} · {style(p)}</span>
                <span className="shrink-0 tabular-nums text-white">{p.contractLakh == null ? "—" : formatPurse(p.contractLakh)}</span>
                <Link href={`/players/${playerSlug(p.name)}`} className="shrink-0 font-bold text-[var(--team-accent)]">Profile →</Link>
              </div>
            </li>
          ))}
        </ul>
        {!rows.length && <p className="mt-3 text-[12px] text-white/55">No player matches these filters.</p>}
      </section>

      <section className={panel} aria-label="Financial ledger and transactions">
        <Title>Financial ledger</Title>
        <dl className="mt-3 grid grid-cols-2 gap-2 text-[12px]">
          <div className="rounded-lg border border-white/10 bg-black/20 p-2.5"><dt className="text-white/55">Committed to {active.length} players</dt><dd className="text-lg font-black tabular-nums">{formatPurse(committed)}</dd></div>
          <div className="rounded-lg border border-white/10 bg-black/20 p-2.5"><dt className="text-white/55">Purse remaining ({official?.purse.status ?? "—"})</dt><dd className="text-lg font-black tabular-nums">{formatPurse(official?.purse.valueLakh ?? null)}</dd></div>
        </dl>
        {official?.purse.hasDisagreement && <p className="mt-1 text-[11px] text-amber-300">Sources disagree on the purse.</p>}
        <div className="mt-4 border-t border-[#1d3456] pt-3">
          <Title right={<Link href="/retentions" className={btn}>Retention board <ExternalLink className="h-3 w-3" /></Link>}>Transactions</Title>
          <div className="mt-2"><TradeLedger team={team} /></div>
        </div>
      </section>
    </div>
  );
}
