// Player Tactical Role Matrix: detailed classification of all 282 candidates and where each fits for the ten franchises.
import { NOT_RECOMMENDED } from "@/lib/not-recommended";
import { Fragment, useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ChevronDown, ChevronRight, Grid3x3, SlidersHorizontal } from "lucide-react";
import { Card, ErrorBanner, Loading, SectionTitle, Select } from "@/components/decision/module-shell";
import { PlayerAvatar } from "@/components/player-avatar";
import { TeamLogo } from "@/components/team-logo";
import { cr } from "@/lib/auction-nexus";
import { SLOTS, fetchClassification, type ClassifiedPlayer, type Tag } from "@/lib/auction-classification";
import { FranchiseConnections, useFranchiseDna } from "./franchise-connections";
import { useFranchiseRanks } from "@/lib/franchise-rank";
import { useShowcase } from "@/lib/showcase-query";
import { typeRanks } from "@/lib/showcase";

const TEAMS = ["CSK", "DC", "GT", "KKR", "LSG", "MI", "PBKS", "RCB", "RR", "SRH"];
const CATS = ["Indian capped", "Indian uncapped", "Overseas capped", "Overseas uncapped", "Associate"];
const BASIS_CLS: Record<string, string> = {
  record: "border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-200",
  list: "border-slate-300 dark:border-white/20 text-slate-600 dark:text-slate-300",
  adaptation: "border-dashed border-amber-500/60 italic text-amber-700 dark:text-amber-200",
};
const EVIDENCE_CLS: Record<string, string> = { record: "text-emerald-600 dark:text-emerald-300", owner: "text-cyan-600 dark:text-cyan-300", profile: "text-slate-400" };
const EVIDENCE_LABEL: Record<string, string> = { record: "has data", owner: "scouting / T20", profile: "profile only" };
const P_CLS: Record<string, string> = { P0: "text-rose-500", P1: "text-amber-500", P2: "text-sky-500" };
/** Primary vs Alternative Role from the approved classification label; an addition counts as alternative only when no label says Primary. */
const isAlternative = (e: { overrideLabel?: string | null; isUserAdded?: boolean }) =>
  e.overrideLabel === "Primary" ? false : e.overrideLabel === "Alternative" || !!e.isUserAdded;
type Sort = "list" | "name" | "wanted";

const Chip = ({ t }: { t: Tag }) => <span title={t.note} className={`inline-block whitespace-nowrap rounded border px-1.5 py-px text-[10px] ${BASIS_CLS[t.basis]}`}>{t.tag}</span>;

const POS_TO_V10: Record<string, { cat: "bat" | "pace" | "spin" | "p_ar" | "s_ar"; sub: string }> = {
  opener: { cat: "bat", sub: "open" },
  top: { cat: "bat", sub: "three" },
  middle: { cat: "bat", sub: "middle" },
  finisher: { cat: "bat", sub: "finish" },
  "pace-pp": { cat: "pace", sub: "pp" },
  "pace-mid": { cat: "pace", sub: "midpace" },
  "pace-death": { cat: "pace", sub: "death" },
  "left-pace": { cat: "pace", sub: "pp" },
  wrist: { cat: "spin", sub: "spin" },
  off: { cat: "spin", sub: "spin" },
  "left-spin": { cat: "spin", sub: "spin" },
  "pace-ar": { cat: "p_ar", sub: "pbat" },
  "spin-ar": { cat: "s_ar", sub: "sbat" },
};

export default function RoleMatrix({
  open,
  team,
  focus,
  onClearFocus,
}: {
  open: (id: number) => void;
  team: string;
  focus?: { id: string; pos?: string } | null;
  onClearFocus?: () => void;
}) {
  const q = useQuery({ queryKey: ["auction-classification"], queryFn: fetchClassification, staleTime: 5 * 60_000 });
  const [text, setText] = useState("");
  const [cat, setCat] = useState("");
  const [openOnly, setOpenOnly] = useState(false);
  const [slot, setSlot] = useState("");
  const [ev, setEv] = useState("");
  const [linked, setLinked] = useState("");
  const dna = useFranchiseDna();
  const linkedSet = useMemo(() => new Set((dna.data?.players ?? []).filter((p) => p.connections.some((c) => c.team === linked)).map((p) => p.listSrNo)), [dna.data, linked]);
  const [sort, setSort] = useState<Sort>("list");
  const [expanded, setExpanded] = useState<number | null>(null);
  const [viewMode, setViewMode] = useState<"matrix" | "v10">("v10");
  const [v10Nat, setV10Nat] = useState<"IND" | "OS" | "ALL">("IND");
  const [v10Cat, setV10Cat] = useState<"bat" | "pace" | "spin" | "p_ar" | "s_ar">("bat");
  const [v10Sub, setV10Sub] = useState<string>("open");
  const [v10MatchMode, setV10MatchMode] = useState<"all" | "any">("all");
  const [v10Hand, setV10Hand] = useState<"" | "LHB" | "RHB">("");
  const [v10Wk, setV10Wk] = useState<"" | "spec" | "any_wk" | "non_wk">("");
  const [v10Arm, setV10Arm] = useState<"" | "left" | "right">("");
  const [v10Phase, setV10Phase] = useState<string>("");
  const [v10SpinType, setV10SpinType] = useState<string>("");
  const [v10Member, setV10Member] = useState<"" | "primary" | "added">("");
  const [v10DualSkill, setV10DualSkill] = useState(false);
  const [v10Capped, setV10Capped] = useState<string>("");
  const [v10Age, setV10Age] = useState<string>("");
  const [v10Ev, setV10Ev] = useState<string>("");
  const [v10Win, setV10Win] = useState<string>("");
  const [v10MaxBase, setV10MaxBase] = useState<string>("");
  const [v10AvailOnly, setV10AvailOnly] = useState(true);
  const [v10MandateTeam, setV10MandateTeam] = useState<string>(team || "");
  const [v10ShowAdv, setV10ShowAdv] = useState(false);
  const [v10Expanded, setV10Expanded] = useState<number | null>(null);
  const [v10Search, setV10Search] = useState("");
  useEffect(() => {
    if (!focus?.pos) return;
    const mapped = POS_TO_V10[focus.pos];
    if (mapped) {
      setViewMode("v10");
      setV10Cat(mapped.cat);
      setV10Sub(mapped.sub);
    }
    if (team) setV10MandateTeam(team);
  }, [focus?.pos, focus?.id, team]);
  const franchise = useFranchiseRanks(), sc = useShowcase();
  // Every player's place within his role type for this team, even where the team has no open role for that type.
  const byType = useMemo(() => {
    const r = team ? franchise?.get(team) : undefined;
    return r && sc.data ? typeRanks(sc.data.players, (sr) => r.get(sr)?.rank) : null;
  }, [franchise, sc.data, team]);

  const rows = useMemo(() => {
    const s = text.trim().toLowerCase();
    const out = (q.data?.players ?? []).filter((p) =>
      (!s || p.name.toLowerCase().includes(s) || p.set.toLowerCase().includes(s)) && (!cat || p.recruitment === cat) && (!ev || p.evidence === ev)
      && (!slot || p.batting.slots.some((x) => x.slot === slot && x.basis !== "adaptation")) && (!team || !openOnly || p.matrix.some((m) => m.team === team)) && (!linked || linkedSet.has(p.listSrNo)));
    const by = { list: (a: ClassifiedPlayer, b: ClassifiedPlayer) => a.listSrNo - b.listSrNo, name: (a: ClassifiedPlayer, b: ClassifiedPlayer) => a.name.localeCompare(b.name), wanted: (a: ClassifiedPlayer, b: ClassifiedPlayer) => b.matrix.length - a.matrix.length || a.listSrNo - b.listSrNo };
    const order = team && sort === "wanted" ? (a: ClassifiedPlayer, b: ClassifiedPlayer) => (b.matrix.find((m) => m.team === team)?.score ?? 0) - (a.matrix.find((m) => m.team === team)?.score ?? 0) : by[sort];
    // Withdrawn and limited-availability players never sit at the top of a ranking.
    return out.sort((a, b) => Number(NOT_RECOMMENDED.has(a.listSrNo)) - Number(NOT_RECOMMENDED.has(b.listSrNo)) || order(a, b));
  }, [q.data, text, team, cat, slot, ev, sort, linked, linkedSet, openOnly]);

  if (q.isError) return <ErrorBanner error={q.error} />;
  if (!q.data) return <Loading label="Loading player classification…" />;
  const th = (label: string, key?: Sort) => (
    <th className="sticky top-0 z-10 bg-white dark:bg-[#0b1220] px-2 py-2 text-left font-semibold whitespace-nowrap">
      {key ? <button onClick={() => setSort(key)} className={sort === key ? "text-amber-500" : ""}>{label}{sort === key ? " ↓" : ""}</button> : label}
    </th>
  );
  return (
    <Card>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <SectionTitle
          icon={<Grid3x3 className="w-4 h-4 text-amber-400" />}
          title="Player tactical role matrix"
          sub={
            q.data.meta.v10
              ? `${q.data.players.length} candidates · ${q.data.meta.v10.boardsCount} Tactical Role Rankings (${q.data.meta.v10.entriesCount} ranked entries)`
              : `${q.data.players.length} candidates · record window ${q.data.meta.window.from} to ${q.data.meta.window.to}`
          }
        />
        {q.data.v10Boards && q.data.v10Boards.length > 0 && (
          <div className="inline-flex rounded-lg border border-slate-200 dark:border-white/10 p-0.5 text-xs">
            <button type="button" onClick={() => setViewMode("matrix")} className={`px-2.5 py-1 rounded-md font-semibold ${viewMode === "matrix" ? "bg-amber-400/20 text-amber-700 dark:text-amber-300" : "text-slate-500"}`}>
              {q.data.players.length} Matrix
            </button>
            <button type="button" onClick={() => setViewMode("v10")} className={`px-2.5 py-1 rounded-md font-semibold ${viewMode === "v10" ? "bg-amber-400/20 text-amber-700 dark:text-amber-300" : "text-slate-500"}`}>
              Tactical Role Rankings
            </button>
          </div>
        )}
      </div>
      {viewMode === "v10" && q.data.v10Boards ? (() => {
        const CAT_SUBS: Record<typeof v10Cat, { id: string; label: string }[]> = {
          bat: [
            { id: "open", label: "Opener" },
            { id: "three", label: "No. 3" },
            { id: "middle", label: "Middle order" },
            { id: "finish", label: "Finisher" },
          ],
          pace: [
            { id: "pp", label: "Powerplay" },
            { id: "midpace", label: "Middle overs" },
            { id: "death", label: "Death" },
          ],
          spin: [{ id: "spin", label: "Specialist spin" }],
          p_ar: [
            { id: "pbat", label: "Batting-first" },
            { id: "pbowl", label: "Bowling-first" },
          ],
          s_ar: [
            { id: "sbat", label: "Batting-first" },
            { id: "sbowl", label: "Bowling-first" },
          ],
        };
        const subs = CAT_SUBS[v10Cat];
        const activeSub = subs.some((s) => s.id === v10Sub) ? v10Sub : subs[0].id;
        const targetKeys = v10Nat === "ALL" ? [`${activeSub}-IND`, `${activeSub}-OS`] : [`${activeSub}-${v10Nat}`];
        const boards = q.data.v10Boards.filter((b) => targetKeys.includes(b.key));
        const rawEntries = boards.flatMap((b) => b.entries.map((e) => ({ ...e, boardNat: b.nationality, boardRole: b.role })));

        const qText = v10Search.trim().toLowerCase();
        const filtered = rawEntries.filter((e) => {
          if (qText && !e.name.toLowerCase().includes(qText) && !e.set.toLowerCase().includes(qText)) return false;
          if (v10AvailOnly && (NOT_RECOMMENDED.has(e.lot) || e.availability === "withdrawn" || e.availability === "unavailable")) return false;
          if (v10Capped && e.cappedStatus !== v10Capped) return false;
          if (v10Ev && e.evidence !== v10Ev) return false;
          if (v10Win && e.window !== v10Win) return false;
          if (v10MaxBase && e.reservePriceLakh > Number(v10MaxBase)) return false;
          if (v10Age === "u23" && (e.age == null || e.age > 23)) return false;
          if (v10Age === "24-29" && (e.age == null || e.age < 24 || e.age > 29)) return false;
          if (v10Age === "30+" && (e.age == null || e.age < 30)) return false;

          const checks: boolean[] = [];
          if (v10Hand) checks.push((e.battingHand ?? "").toUpperCase().startsWith(v10Hand === "LHB" ? "L" : "R"));
          if (v10Wk) {
            const isSpec = e.registeredRole === "WICKETKEEPER" || /specialist/i.test(e.wkCapability ?? "");
            const isAnyWk = isSpec || /wk|keeper|secondary|backup/i.test(e.wkCapability ?? "");
            checks.push(v10Wk === "spec" ? isSpec : v10Wk === "any_wk" ? isAnyWk : !isAnyWk);
          }
          if (v10Arm) {
            const bs = (e.bowlingStyle ?? "").toLowerCase();
            checks.push(v10Arm === "left" ? /left/.test(bs) : !!bs && !/left/.test(bs));
          }
          if (v10Phase) {
            const ph = (e.bowlingPhases ?? []).join(" ").toLowerCase();
            if (v10Phase === "pp_mid") checks.push(/powerplay|pp/.test(ph) && /middle/.test(ph));
            else if (v10Phase === "pp_death") checks.push(/powerplay|pp/.test(ph) && /death/.test(ph));
            else if (v10Phase === "mid_death") checks.push(/middle/.test(ph) && /death/.test(ph));
            else if (v10Phase === "all_phase") checks.push(/powerplay|pp/.test(ph) && /middle/.test(ph) && /death/.test(ph));
            else checks.push(ph.includes(v10Phase));
          }
          if (v10SpinType) {
            const bs = (e.bowlingStyle ?? "").toLowerCase();
            if (v10SpinType === "leg") checks.push(/leg/.test(bs));
            else if (v10SpinType === "off") checks.push(/off/.test(bs));
            else if (v10SpinType === "la_ortho") checks.push(/orthodox|left arm orthodox/.test(bs));
            else if (v10SpinType === "la_wrist") checks.push(/chinaman|wrist/.test(bs));
          }
          if (v10Member === "primary") checks.push(!isAlternative(e));
          if (v10Member === "added") checks.push(isAlternative(e));
          if (v10DualSkill) checks.push(/dual/i.test(e.allRounderOrientation ?? "") || /dual/i.test(e.primaryTacticalRole ?? ""));

          if (!checks.length) return true;
          return v10MatchMode === "all" ? checks.every(Boolean) : checks.some(Boolean);
        }).sort((a, b) => Number(NOT_RECOMMENDED.has(a.lot)) - Number(NOT_RECOMMENDED.has(b.lot)));

        const hasSub = Boolean(qText || v10Hand || v10Wk || v10Arm || v10Phase || v10SpinType || v10Member || v10DualSkill || v10Capped || v10Age || v10Ev || v10Win || v10MaxBase);
        return (
          <div className="mt-3 space-y-3">
            {/* Nationality + 5 Main Tactical Categories */}
            <div className="flex flex-wrap items-center gap-2">
              <div className="grid grid-cols-3 w-full sm:w-auto sm:inline-flex rounded-lg border border-slate-200 dark:border-white/10 p-0.5 text-xs">
                {(["IND", "OS", "ALL"] as const).map((nat) => (
                  <button key={nat} type="button" onClick={() => setV10Nat(nat)}
                    className={`min-h-[38px] px-2.5 py-1 rounded-md font-semibold whitespace-nowrap ${v10Nat === nat ? "bg-amber-400 text-black" : "text-slate-600 dark:text-slate-300"}`}>
                    {nat === "IND" ? "Indian" : nat === "OS" ? "Overseas" : "All (IND+OS)"}
                  </button>
                ))}
              </div>
              <div className="flex overflow-x-auto no-scrollbar w-full sm:w-auto sm:inline-flex rounded-lg border border-slate-200 dark:border-white/10 p-0.5 text-xs gap-0.5">
                {([
                  { id: "bat", label: "Batting" },
                  { id: "pace", label: "Pace" },
                  { id: "spin", label: "Spin" },
                  { id: "p_ar", label: "Pace AR" },
                  { id: "s_ar", label: "Spin AR" },
                ] as const).map((catItem) => (
                  <button key={catItem.id} type="button" onClick={() => { setV10Cat(catItem.id); setV10Sub(CAT_SUBS[catItem.id][0].id); }}
                    className={`shrink-0 whitespace-nowrap min-h-[38px] px-3 py-1 rounded-md font-semibold ${v10Cat === catItem.id ? "bg-cyan-500/20 text-cyan-700 dark:text-cyan-300" : "text-slate-600 dark:text-slate-300"}`}>
                    {catItem.label}
                  </button>
                ))}
              </div>
              {subs.length > 1 && (
                <div className="flex overflow-x-auto no-scrollbar w-full sm:w-auto sm:inline-flex rounded-lg border border-slate-200 dark:border-white/10 p-0.5 text-xs gap-0.5">
                  {subs.map((s) => (
                    <button key={s.id} type="button" onClick={() => setV10Sub(s.id)}
                      className={`shrink-0 whitespace-nowrap min-h-[38px] px-3 py-1 rounded-md font-semibold ${activeSub === s.id ? "bg-amber-400/20 text-amber-700 dark:text-amber-300" : "text-slate-500"}`}>
                      {s.label}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Contextual Subfilters + Match All/Any + Franchise Context */}
            <div className="flex flex-wrap items-end gap-2">
              <label className="flex flex-col gap-1 text-[10px] uppercase tracking-wider text-slate-500 dark:text-muted-foreground">Search
                <input value={v10Search} onChange={(e) => setV10Search(e.target.value)} placeholder="Name or set…" className="rounded-lg border border-slate-200 dark:border-white/10 bg-transparent px-2 py-1.5 text-xs normal-case text-slate-900 dark:text-white w-36" />
              </label>
              {(v10Cat === "bat" || v10Cat === "p_ar" || v10Cat === "s_ar") && (
                <Select label="Hand" value={v10Hand} onChange={(v) => setV10Hand(v as "" | "LHB" | "RHB")} options={[{ value: "", label: "All" }, { value: "LHB", label: "Left-handed" }, { value: "RHB", label: "Right-handed" }]} />
              )}
              {v10Cat === "bat" && (
                <Select label="Wicketkeeping" value={v10Wk} onChange={(v) => setV10Wk(v as "" | "spec" | "any_wk" | "non_wk")} options={[{ value: "", label: "All" }, { value: "spec", label: "Specialist WK" }, { value: "any_wk", label: "WK capable" }, { value: "non_wk", label: "Non-WK" }]} />
              )}
              {(v10Cat === "pace" || v10Cat === "p_ar") && (
                <Select label="Bowling Arm" value={v10Arm} onChange={(v) => setV10Arm(v as "" | "left" | "right")} options={[{ value: "", label: "All" }, { value: "left", label: "Left-arm" }, { value: "right", label: "Right-arm" }]} />
              )}
              {(v10Cat === "pace" || v10Cat === "spin" || v10Cat === "p_ar" || v10Cat === "s_ar") && (
                <Select label="Phase" value={v10Phase} onChange={setV10Phase} options={[
                  { value: "", label: "All phases" }, { value: "powerplay", label: "Powerplay" }, { value: "middle", label: "Middle overs" }, { value: "death", label: "Death" },
                  { value: "pp_mid", label: "PP + Middle" }, { value: "pp_death", label: "PP + Death" }, { value: "mid_death", label: "Middle + Death" }, { value: "all_phase", label: "All-phase" },
                ]} />
              )}
              {(v10Cat === "spin" || v10Cat === "s_ar") && (
                <Select label="Spin Type" value={v10SpinType} onChange={setV10SpinType} options={[
                  { value: "", label: "All spin" }, { value: "leg", label: "Leg-spin" }, { value: "off", label: "Off-spin" }, { value: "la_ortho", label: "Left-arm orthodox" }, { value: "la_wrist", label: "Left-arm wrist-spin" },
                ]} />
              )}
              <Select label="Membership" value={v10Member} onChange={(v) => setV10Member(v as "" | "primary" | "added")} options={[{ value: "", label: "All roles" }, { value: "primary", label: "Primary Role" }, { value: "added", label: "Alternative Role" }]} />
              <Select label="Multi-filter" value={v10MatchMode} onChange={(v) => setV10MatchMode(v as "all" | "any")} options={[{ value: "all", label: "Match All" }, { value: "any", label: "Match Any" }]} />
              <Select label="Franchise" value={v10MandateTeam} onChange={setV10MandateTeam} options={[{ value: "", label: "All teams" }, ...TEAMS.map((t) => ({ value: t, label: t }))]} />
              {(v10Cat === "p_ar" || v10Cat === "s_ar") && (
                <label className="inline-flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-300 pb-1.5 cursor-pointer">
                  <input type="checkbox" checked={v10DualSkill} onChange={(e) => setV10DualSkill(e.target.checked)} className="accent-amber-400" />
                  Dual-skill AR
                </label>
              )}
              <button type="button" onClick={() => setV10ShowAdv((x) => !x)} className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-white/10 px-2.5 py-1.5 text-xs text-slate-600 dark:text-slate-300 hover:border-amber-400">
                <SlidersHorizontal className="w-3.5 h-3.5" /> {v10ShowAdv ? "Hide advanced" : "Advanced"}
              </button>
              <span className="text-[11px] text-slate-500 ml-auto">{filtered.length} of {rawEntries.length} shown</span>
            </div>

            {v10ShowAdv && (
              <div className="flex flex-wrap items-end gap-2 rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50/70 dark:bg-white/[0.02] p-2.5">
                <Select label="Status" value={v10Capped} onChange={setV10Capped} options={[{ value: "", label: "All" }, { value: "Capped", label: "Capped" }, { value: "Uncapped", label: "Uncapped" }, { value: "Associate", label: "Associate" }]} />
                <Select label="Age" value={v10Age} onChange={setV10Age} options={[{ value: "", label: "Any age" }, { value: "u23", label: "≤23 yrs" }, { value: "24-29", label: "24–29 yrs" }, { value: "30+", label: "30+ yrs" }]} />
                <Select label="Evidence" value={v10Ev} onChange={setV10Ev} options={[{ value: "", label: "All" }, { value: "record", label: "Has match data" }, { value: "owner", label: "Scouting / T20" }, { value: "profile", label: "Profile only" }]} />
                <Select label="Window" value={v10Win} onChange={setV10Win} options={[{ value: "", label: "All sets" }, { value: "Regular", label: "Regular Window — Sets 1–12" }, { value: "Accelerated", label: "Accelerated Window — Subsequent Eligible Sets & Recalls" }]} />
                <Select label="Max Base" value={v10MaxBase} onChange={setV10MaxBase} options={[{ value: "", label: "Any base" }, { value: "50", label: "≤ ₹50 L" }, { value: "100", label: "≤ ₹1 Cr" }, { value: "200", label: "≤ ₹2 Cr" }]} />
                <label className="inline-flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-300 pb-1.5 cursor-pointer">
                  <input type="checkbox" checked={v10AvailOnly} onChange={(e) => setV10AvailOnly(e.target.checked)} className="accent-amber-400" />
                  Available only
                </label>
              </div>
            )}

            {/* Mobile compact ranked list (< 768px) */}
            <div className="space-y-2 md:hidden">
              {filtered.map((e, i) => {
                const isOpen = v10Expanded === e.lot;
                const mTeam = v10MandateTeam ? e.matrix?.find((m) => m.team === v10MandateTeam) : null;
                return (
                  <div key={`m-${e.boardNat}-${e.lot}`} className="rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50/70 dark:bg-white/[0.02] p-2.5 text-xs">
                    <button
                      type="button"
                      onClick={() => setV10Expanded(isOpen ? null : e.lot)}
                      aria-expanded={isOpen}
                      className="w-full flex items-start gap-2.5 text-left"
                    >
                      <div className="w-8 text-center shrink-0 pt-0.5">
                        <div className="text-sm font-black text-cyan-600 dark:text-cyan-300">#{e.rank}</div>
                        {hasSub && <div className="text-[9px] text-slate-500">F#{i + 1}</div>}
                      </div>
                      <PlayerAvatar pool="auction-2027" name={e.name} auctionLot={e.lot} className="w-9 h-9 rounded-lg shrink-0 overflow-hidden bg-slate-200 dark:bg-white/10" imgClassName="w-full h-full object-cover object-top" disableHover />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-1.5">
                          <span className="font-bold text-slate-900 dark:text-white truncate">{e.name}</span>
                          <span className="font-bold tabular-nums shrink-0">{cr(e.reservePriceLakh)}</span>
                        </div>
                        <div className="text-[10.5px] text-slate-500 dark:text-slate-400 truncate">
                          {e.primaryTacticalRole || e.registeredRole || "—"} · {e.set} · {e.country || e.boardNat}
                        </div>
                        <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[10px]">
                          <span className={`font-semibold ${EVIDENCE_CLS[e.evidence ?? "profile"]}`}>{EVIDENCE_LABEL[e.evidence ?? "profile"]}</span>
                          {e.availability && e.availability !== "available" && <span className="text-rose-500 font-semibold">{e.availability}</span>}
                          {mTeam && <span className="text-amber-500 font-semibold">{mTeam.priority} fit {mTeam.score}</span>}
                        </div>
                      </div>
                    </button>
                    {isOpen && (
                      <div className="mt-2 pt-2 border-t border-slate-200 dark:border-white/10 space-y-1.5 text-[11px] text-slate-600 dark:text-slate-300">
                        <div><b>Skills:</b> {[e.battingHand, e.wkCapability, e.bowlingStyle].filter(Boolean).join(" · ") || "—"}</div>
                        {e.bowlingPhases && e.bowlingPhases.length > 0 && <div><b>Phases:</b> {e.bowlingPhases.join(" · ")}</div>}
                        {e.tacticalSkills && e.tacticalSkills.length > 0 && <div><b>Strengths:</b> {e.tacticalSkills.join(" · ")}</div>}
                        <button type="button" onClick={() => open(e.lot)} className="min-h-[36px] inline-flex items-center font-semibold text-amber-500 hover:underline">
                          Open full scouting dossier &amp; Price Lab →
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            <div className="hidden md:block overflow-x-auto rounded-lg border border-slate-200 dark:border-white/10">
              <table className="w-full min-w-[980px] text-xs tabular-nums">
                <thead className="text-[10px] uppercase tracking-wider text-slate-500 dark:text-muted-foreground">
                  <tr>
                    <th className="px-2 py-2 text-left">Tactical Rank</th>
                    {hasSub && <th className="px-2 py-2 text-left">Filtered Rank</th>}
                    <th className="px-2 py-2 text-left">Player</th>
                    <th className="px-2 py-2 text-left">Role &amp; Tactical</th>
                    <th className="px-2 py-2 text-left">Hand / WK / Bowling</th>
                    <th className="px-2 py-2 text-left">Base → Est.</th>
                    <th className="px-2 py-2 text-left">{v10MandateTeam ? `${v10MandateTeam} Fit` : "Demand"}</th>
                    <th className="px-2 py-2 text-left">Evidence</th>
                    <th className="px-2 py-2 text-left">Recruitment Classification</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-white/5">
                  {filtered.map((e, i) => {
                    const isOpen = v10Expanded === e.lot;
                    const mTeam = v10MandateTeam ? e.matrix?.find((m) => m.team === v10MandateTeam) : null;
                    return (
                      <Fragment key={`${e.boardNat}-${e.lot}`}>
                        <tr onClick={() => setV10Expanded(isOpen ? null : e.lot)} className="cursor-pointer align-top hover:bg-amber-400/5">
                          <td className="px-2 py-1.5 whitespace-nowrap">
                            <span className="font-bold text-cyan-600 dark:text-cyan-300">{e.rank}</span>
                            {v10Nat === "ALL" && <span className="ml-1 text-[9px] font-semibold uppercase text-slate-400">{e.boardNat}</span>}
                          </td>
                          {hasSub && <td className="px-2 py-1.5 text-slate-500">#{i + 1}</td>}
                          <td className="px-2 py-1.5 whitespace-nowrap">
                            <div className="flex items-center gap-2">
                              <PlayerAvatar pool="auction-2027" name={e.name} auctionLot={e.lot} className="w-6 h-6 rounded-full shrink-0 overflow-hidden" imgClassName="w-full h-full object-cover object-top" disableHover />
                              <div>
                                <button type="button" aria-expanded={isOpen} onClick={(event) => { event.stopPropagation(); setV10Expanded(isOpen ? null : e.lot); }} className="min-h-6 font-semibold text-slate-900 dark:text-white inline-flex items-center gap-1 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2">
                                  {isOpen ? <ChevronDown className="w-3 h-3" /> : <ChevronRight className="w-3 h-3" />}
                                  {e.name}
                                </button>
                                <div className="text-[10px] text-slate-500">#{e.lot} · {e.set} · {e.country || e.boardNat}{e.age != null ? ` · ${e.age}y` : ""}</div>
                              </div>
                            </div>
                          </td>
                          <td className="px-2 py-1.5">
                            <div className="font-medium text-slate-800 dark:text-slate-200">{e.primaryTacticalRole || e.registeredRole || "—"}</div>
                            {e.altTacticalRoles && e.altTacticalRoles.length > 0 && <div className="text-[10px] text-slate-500">{e.altTacticalRoles.join(", ")}</div>}
                          </td>
                          <td className="px-2 py-1.5 text-slate-600 dark:text-slate-300">
                            <div>{[e.battingHand, e.wkCapability, e.bowlingStyle].filter(Boolean).join(" · ") || "—"}</div>
                            {e.bowlingPhases && e.bowlingPhases.length > 0 && <div className="text-[10px] text-slate-500">{e.bowlingPhases.join(" · ")}</div>}
                          </td>
                          <td className="px-2 py-1.5 whitespace-nowrap">
                            <div>{cr(e.reservePriceLakh)} → <b>{cr(e.expectedPriceLakh ?? e.reservePriceLakh)}</b></div>
                            <div className="text-[10px] text-slate-500">{e.window ?? "Regular"}</div>
                          </td>
                          <td className="px-2 py-1.5">
                            {v10MandateTeam ? (
                              mTeam ? <span><b className={P_CLS[mTeam.priority]}>{mTeam.priority}</b> {mTeam.role} · fit {mTeam.score}</span> : <span className="text-slate-400">No open fit</span>
                            ) : (
                              <div className="flex flex-wrap gap-1">
                                {(e.matrix ?? []).slice(0, 4).map((m) => (
                                  <span key={m.team} className="inline-flex items-center gap-0.5 text-[10px]"><TeamLogo team={m.team} size="w-3.5 h-3.5" /><b className={P_CLS[m.priority]}>{m.priority}</b></span>
                                ))}
                                {!(e.matrix?.length) && <span className="text-slate-400">—</span>}
                              </div>
                            )}
                          </td>
                          <td className={`px-2 py-1.5 font-semibold ${EVIDENCE_CLS[e.evidence ?? "profile"]}`}>{EVIDENCE_LABEL[e.evidence ?? "profile"]}</td>
                          <td className="px-2 py-1.5">
                            <span className={`rounded border px-1.5 py-px text-[10px] ${isAlternative(e) ? "border-dashed border-amber-400/60 text-amber-600 dark:text-amber-300" : "border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-200"}`}>
                              {isAlternative(e) ? "Alternative Role" : "Primary Role"}
                            </span>
                          </td>
                        </tr>
                        {isOpen && (
                          <tr>
                            <td colSpan={hasSub ? 9 : 8} className="bg-slate-50 dark:bg-white/[0.03] px-3 py-3 text-[11px] space-y-2">
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <div className="flex flex-wrap gap-1.5">
                                  <span className="font-semibold text-slate-900 dark:text-white">All Tactical Ranks:</span>
                                  {(e.otherBoards ?? []).map((ob) => (
                                    <span key={ob.key} className="rounded border border-cyan-500/30 bg-cyan-500/10 px-1.5 py-0.5 text-[10px] font-semibold text-cyan-700 dark:text-cyan-300">
                                      {ob.role} ({ob.nationality}) #{ob.rank}
                                    </span>
                                  ))}
                                </div>
                                <button type="button" onClick={(ev) => { ev.stopPropagation(); open(e.lot); }} className="text-amber-500 font-semibold hover:underline">
                                  Open full scouting dossier &amp; Price Lab →
                                </button>
                              </div>
                              {e.tacticalSkills && e.tacticalSkills.length > 0 && (
                                <p className="text-slate-600 dark:text-slate-300"><b>Tactical strengths:</b> {e.tacticalSkills.join(" · ")}</p>
                              )}
                              <FranchiseConnections sr={e.lot} highlight={v10MandateTeam || undefined} />
                            </td>
                          </tr>
                        )}
                      </Fragment>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        );
      })() : (
      <>
      <div className="mt-3 flex flex-wrap items-end gap-3">
        <label className="flex flex-col gap-1 text-[10px] uppercase tracking-wider text-slate-500 dark:text-muted-foreground">Search
          <input value={text} onChange={(e) => setText(e.target.value)} placeholder="Player or set" className="rounded-lg border border-slate-200 dark:border-white/10 bg-transparent px-2 py-1.5 text-xs normal-case tracking-normal text-slate-900 dark:text-white" />
        </label>
        {team && <label className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-300"><input type="checkbox" checked={openOnly} onChange={(e) => setOpenOnly(e.target.checked)} /> Open mandate matches only</label>}
        <Select label="Category" value={cat} onChange={setCat} options={[{ value: "", label: "All" }, ...CATS.map((c) => ({ value: c, label: c }))]} />
        <Select label="Batting slot" value={slot} onChange={setSlot} options={[{ value: "", label: "Any" }, ...SLOTS.map((s) => ({ value: s, label: s }))]} />
        <Select label="Evidence" value={ev} onChange={setEv} options={[{ value: "", label: "All" }, { value: "record", label: "Has data" }, { value: "owner", label: "Scouting / T20" }, { value: "profile", label: "Profile only" }]} />
        <Select label="Connected to" value={linked} onChange={setLinked} options={[{ value: "", label: "Any" }, ...TEAMS.map((t) => ({ value: t, label: t }))]} />
        <span className="text-[11px] text-slate-500 dark:text-muted-foreground">{rows.length} shown</span>
      </div>
      <div className="mt-2 flex flex-wrap gap-2 text-[10px] text-slate-500 dark:text-muted-foreground">
        <span className={`rounded border px-1.5 ${BASIS_CLS.record}`}>from his record</span>
        <span className={`rounded border px-1.5 ${BASIS_CLS.list}`}>official list</span>
        <span className={`rounded border px-1.5 ${BASIS_CLS.adaptation}`}>adaptation, not demonstrated</span>
        <span>Hover a tag for the numbers. Click a row for all ten franchises.</span>
      </div>
      <div className="mt-3 overflow-x-auto rounded-lg border border-slate-200 dark:border-white/10">
        <table className="w-full min-w-[1080px] text-xs tabular-nums">
          <thead className="text-[10px] uppercase tracking-wider text-slate-500 dark:text-muted-foreground">
            <tr>{th("Player", "list")}{th("Category")}{th("Batting slots")}{th("Batting type")}{th("Bowling")}{th("Experience")}{th("Evidence")}{th(team ? `${team} deployment` : "Wanted by", "wanted")}</tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-white/5">
            {rows.map((p) => {
              const cell = team ? p.matrix.find((m) => m.team === team) : null, isOpen = expanded === p.listSrNo;
              return (
                <Fragment key={p.listSrNo}>
                  <tr className="cursor-pointer align-top hover:bg-amber-400/5" onClick={() => setExpanded(isOpen ? null : p.listSrNo)} aria-expanded={isOpen}>
                    <td className="px-2 py-1.5 whitespace-nowrap">
                      <span className="inline-flex items-center gap-1 font-semibold text-slate-900 dark:text-white">{isOpen ? <ChevronDown className="w-3 h-3" /> : <ChevronRight className="w-3 h-3" />}{p.name}</span>
                      <div className="pl-4 text-[10px] text-slate-500 dark:text-muted-foreground">#{p.listSrNo} · {p.set}</div>
                    </td>
                    <td className="px-2 py-1.5 whitespace-nowrap text-slate-600 dark:text-slate-300">{p.recruitment}</td>
                    <td className="px-2 py-1.5">
                      <div className="flex flex-wrap gap-1">{p.batting.slots.map((s) => (
                        <span key={s.slot} title={s.basis === "adaptation" ? p.adaptations[s.slot] : `${Math.round(s.share * 100)}% of ${p.batting.innings} innings${p.batting.period === "career" ? " (career)" : ""}`}
                          className={`whitespace-nowrap rounded border px-1.5 py-px text-[10px] ${BASIS_CLS[s.basis]} ${s.level === "primary" ? "font-bold" : s.level === "occasional" ? "opacity-70" : ""}`}>{s.slot}</span>
                      ))}{!p.batting.slots.length && <span className="text-slate-400">—</span>}</div>
                      {p.batting.period === "career" && <div className="text-[10px] text-amber-600 dark:text-amber-300">career, not recent</div>}
                    </td>
                    <td className="px-2 py-1.5"><div className="flex flex-wrap gap-1">{[...p.batting.tactical, ...(p.allRounder ? [p.allRounder] : [])].map((t) => <Chip key={t.tag} t={t} />)}</div></td>
                    <td className="px-2 py-1.5"><div className="flex flex-wrap gap-1">{[...p.bowling.jobs, ...p.bowling.style].map((t) => <Chip key={t.tag} t={t} />)}</div></td>
                    <td className="px-2 py-1.5"><div className="flex flex-wrap gap-1">{p.experience.map((t) => <Chip key={t.tag} t={t} />)}</div></td>
                    <td className={`px-2 py-1.5 font-semibold ${EVIDENCE_CLS[p.evidence]}`}>{EVIDENCE_LABEL[p.evidence]}</td>
                    <td className="px-2 py-1.5">
                      {team ? (cell ? <span><b className={P_CLS[cell.priority]}>{cell.priority}</b> {cell.role}<span className="text-slate-500"> · fit {cell.score}{cell.plan ? ` · Plan ${cell.plan}` : ""}{cell.ceilingLakh != null ? ` · ≤ ${cr(cell.ceilingLakh)}` : ""}</span></span> : <NearCell near={p.near?.find((m) => m.team === team)} team={team} place={byType?.get(p.listSrNo)} />)
                        : <div className="flex flex-wrap gap-1">{p.matrix.map((m) => <span key={m.team} title={`${m.priority} ${m.role} · fit ${m.score}`} className="inline-flex items-center gap-0.5 whitespace-nowrap text-[10px]"><TeamLogo team={m.team} size="w-3.5 h-3.5" /><b className={P_CLS[m.priority]}>{m.plan ?? m.priority}</b></span>)}{!p.matrix.length && <span className="text-slate-400">{p.evidence === "profile" ? "Profile only" : "No qualifying open mandate"}</span>}</div>}
                    </td>
                  </tr>
                  {isOpen && <tr><td colSpan={8} className="bg-slate-50 dark:bg-white/[0.03] px-3 py-3"><Detail p={p} open={open} highlight={team || linked} /></td></tr>}
                </Fragment>
              );
            })}
          </tbody>
        </table>
      </div>
      <details className="mt-3 text-[11px] text-slate-600 dark:text-slate-300">
        <summary className="cursor-pointer font-semibold">How players are classified</summary>
        <dl className="mt-2 grid gap-1.5">{Object.entries(q.data.definitions).map(([k, v]) => <div key={k}><dt className="inline font-semibold capitalize">{k}: </dt><dd className="inline">{v}</dd></div>)}</dl>
      </details>
      </>
      )}
    </Card>
  );
}

/** No open role reaches 50: his closest one, marked under the line, or why there is none. */
function NearCell({ near, team, place }: { near?: { role: string; priority: string; score: number }; team: string; place?: { type: string; k: number; n: number } }) {
  const at = place && <div className="text-[10px] text-slate-500" title={`His place among the ${place.n} ${place.type.toLowerCase()}s in ${team}'s own 1-282 order`}>{place.type} #{place.k} of {place.n} for {team}</div>;
  if (!near) return <span className="text-slate-400">{at ?? null}<span className="text-[10px]">No open {team} role for this type</span></span>;
  return <span className="text-slate-500" title="Not a deployment: no open role reaches the credible line (50)"><b className={P_CLS[near.priority]}>{near.priority}</b> {near.role}<span> · fit {near.score}, under 50</span>{at}</span>;
}

function Detail({ p, open, highlight }: { p: ClassifiedPlayer; open: (id: number) => void; highlight?: string }) {
  const fmt = (o: Record<string, number>) => Object.entries(o).sort((a, b) => b[1] - a[1]).map(([k, n]) => `${k.toUpperCase()} ${n}`).join(" · ") || "none";
  const notes = [...p.batting.tactical, ...p.bowling.jobs, ...(p.allRounder ? [p.allRounder] : []), ...p.experience].filter((t) => t.note);
  return (
    <div className="grid gap-4 lg:grid-cols-3 text-[11px]">
      <div className="lg:col-span-2">
        <div className="mb-1.5 font-semibold text-slate-900 dark:text-white">Deployment across franchises <span className="font-normal text-slate-500">(best open role counts; others are alternatives)</span></div>
        {p.matrix.length ? (
          <table className="w-full tabular-nums">
            <thead className="text-[10px] uppercase tracking-wider text-slate-500"><tr className="text-left"><th className="py-1">Team</th><th>Priority role</th><th>Fit</th><th>Plan</th><th>Ceiling</th><th>XI (IPL record)</th><th>Alternatives</th></tr></thead>
            <tbody className="divide-y divide-slate-200/60 dark:divide-white/5">
              {p.matrix.map((m) => (
                <tr key={m.team} className="align-top">
                  <td className="py-1 pr-2"><span className="inline-flex items-center gap-1 font-bold"><TeamLogo team={m.team} size="w-4 h-4" />{m.team}</span></td>
                  <td className="pr-2"><b className={P_CLS[m.priority]}>{m.priority}</b> {m.role}</td>
                  <td className="pr-2 whitespace-nowrap">{m.score}<span className="text-slate-500"> {m.evidence === "profile" ? "profile" : m.evidence === "owner" ? "owner evidence" : m.slotFit === "flex" ? "slot flex" : m.slotFit === "recent" ? "recent slot" : ""}</span></td>
                  <td className="pr-2">{m.plan ? `Plan ${m.plan}` : "—"}</td>
                  <td className="pr-2 whitespace-nowrap">{m.ceilingLakh != null ? cr(m.ceilingLakh) : "—"}</td>
                  <td className="pr-2">{m.xi ? (m.xi.enters ? `In, for ${m.xi.replaces.join(", ") || "an open slot"}` : "Not in best XI") : "—"}</td>
                  <td className="text-slate-500">{m.alternatives.map((a) => `${a.priority} ${a.role}`).join("; ") || "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : <p className="text-slate-500">No open P0–P2 mandate passed the current fit threshold (≥50). This does not rule out backup, developmental or structural alternatives. {p.evidence === "profile" ? "Linked match evidence is insufficient; review the player dossier." : "Review the role evidence and alternative squad combinations before making a recommendation."}</p>}
        <button onClick={() => open(p.listSrNo)} className="mt-2 text-amber-500 hover:underline">Price range and likely buyers →</button>
        <div className="mt-3 mb-1.5 font-semibold text-slate-900 dark:text-white">Franchise connections</div>
        <FranchiseConnections sr={p.listSrNo} highlight={highlight || undefined} />
      </div>
      <div className="space-y-2 text-slate-600 dark:text-slate-300">
        {p.batting.periodNote && <p className="text-amber-600 dark:text-amber-300">{p.batting.periodNote}</p>}
        {p.batting.recentShift && <p><b>Recent shift:</b> {p.batting.recentShift}</p>}
        {Object.entries(p.adaptations).map(([s, n]) => <p key={s}><b>{s} (adaptation):</b> {n}</p>)}
        {notes.length > 0 && <ul className="space-y-0.5">{notes.map((t) => <li key={t.tag}><b>{t.tag}:</b> {t.note}</li>)}</ul>}
        <p><b>T20s in the window:</b> {fmt(p.formats.window)}</p>
        <p><b>Career T20s:</b> {fmt(p.formats.career)}</p>
        <p><b>Availability:</b> {p.availability.note}</p>
      </div>
    </div>
  );
}
