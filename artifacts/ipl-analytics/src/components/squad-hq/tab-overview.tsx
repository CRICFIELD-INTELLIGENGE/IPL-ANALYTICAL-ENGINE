import { useEffect, useMemo, useState, type DragEvent } from "react";
import { Link } from "wouter";
import { AlertTriangle, ArrowRight, CheckCircle2, Compass, Crosshair, Gauge, Gavel, GripVertical, Plus, RotateCcw, Search, X } from "lucide-react";
import { PlayerAvatar } from "@/components/player-avatar";
import { formatPurse, roleLabel, type OfficialPlayer } from "@/lib/retention-official-api";
import { accurateProjectedXi, GAP_ORDER, isActive, NEED_TO_REGISTRY, needClass, playerSkillLabel, tacticalCoverage, XI_OVERSEAS_MAX, type RoleCoverage, type XiSlot } from "@/lib/squad-hq-model";
import type { TabProps } from "@/pages/squad-hq";
import { btn, COMPOSITION, Donut, GAP_HEX, GapBadge, h3, panel, Title } from "./hq-shared";

export default function OverviewTab({ team, official, setUrl, dna }: TabProps) {
  const active = useMemo(() => official?.players.filter(isActive) ?? [], [official]);
  const parts = COMPOSITION.map((c) => ({ ...c, count: active.filter((p) => c.groups.includes(p.group)).length })).filter((c) => c.count > 0 || c.key !== "bowler");
  const coverage = useMemo(() => tacticalCoverage(active, dna.data), [active, dna.data]);
  const baseXi = useMemo(() => accurateProjectedXi(active, dna.data), [active, dna.data]);
  const [customSlotIds, setCustomSlotIds] = useState<(string | null)[] | null>(() => readOverviewXi(team));
  const [xiNotice, setXiNotice] = useState<string | null>(null);
  const [dragHover, setDragHover] = useState<{ zone: "xi"; index: number } | { zone: "bench" } | null>(null);

  useEffect(() => {
    setCustomSlotIds(readOverviewXi(team));
    setXiNotice(null);
    setDragHover(null);
  }, [team]);

  const activeMap = useMemo(() => new Map(active.map((p) => [p.id, p])), [active]);
  const xi: XiSlot[] = useMemo(() => {
    if (!customSlotIds) return baseXi;
    return baseXi.map((slot, i) => {
      const id = customSlotIds[i] ?? null;
      const player = id ? activeMap.get(id) ?? null : null;
      return { label: player ? playerSkillLabel(player, dna.data) : slot.label, player };
    });
  }, [customSlotIds, baseXi, activeMap, dna.data]);

  const xiIds = useMemo(() => new Set(xi.map((s) => s.player?.id).filter((id): id is string => Boolean(id))), [xi]);
  const bench = useMemo(
    () => active.filter((p) => !xiIds.has(p.id)).sort((a, b) => (b.contractLakh ?? -1) - (a.contractLakh ?? -1)),
    [active, xiIds],
  );
  const xiOverseas = xi.filter((s) => s.player?.overseas).length;

  const commitXi = (next: (string | null)[] | null) => {
    setCustomSlotIds(next);
    writeOverviewXi(team, next);
  };
  const currentIds = () => xi.map((s) => s.player?.id ?? null);

  const onDragStartXi = (e: DragEvent, index: number, id: string) => {
    e.dataTransfer.setData("text/plain", JSON.stringify({ from: "xi", index, id }));
    e.dataTransfer.effectAllowed = "move";
  };
  const onDragStartBench = (e: DragEvent, id: string) => {
    e.dataTransfer.setData("text/plain", JSON.stringify({ from: "bench", id }));
    e.dataTransfer.effectAllowed = "move";
  };
  const readPayload = (e: DragEvent): { from: "xi" | "bench"; index?: number; id: string } | null => {
    try {
      const parsed = JSON.parse(e.dataTransfer.getData("text/plain"));
      if (!parsed || typeof parsed.id !== "string" || (parsed.from !== "xi" && parsed.from !== "bench")) return null;
      return parsed;
    } catch {
      return null;
    }
  };
  const dropOnSlot = (e: DragEvent, targetIndex: number) => {
    e.preventDefault();
    setDragHover(null);
    const payload = readPayload(e);
    if (!payload) return;
    const ids = currentIds();
    if (payload.from === "xi" && typeof payload.index === "number") {
      if (payload.index === targetIndex) return;
      const tmp = ids[targetIndex];
      ids[targetIndex] = ids[payload.index];
      ids[payload.index] = tmp;
      setXiNotice(null);
      commitXi(ids);
    } else if (payload.from === "bench") {
      swapBenchIntoSlot(payload.id, targetIndex);
    }
  };
  const swapBenchIntoSlot = (benchId: string, targetIndex?: number) => {
    const incoming = activeMap.get(benchId);
    if (!incoming) return;
    const ids = currentIds();
    const slotIdx = targetIndex ?? ids.findIndex((id) => id === null);
    const idx = slotIdx >= 0 ? slotIdx : ids.length - 1;
    const outgoing = ids[idx] ? activeMap.get(ids[idx]!) : undefined;
    const nextOs = xiOverseas + (incoming.overseas ? 1 : 0) - (outgoing?.overseas ? 1 : 0);
    if (nextOs > XI_OVERSEAS_MAX) {
      setXiNotice(`Overseas cap is ${XI_OVERSEAS_MAX} — swap with an overseas player or move one to the bench first.`);
      return;
    }
    ids[idx] = benchId;
    setXiNotice(null);
    commitXi(ids);
  };
  const moveSlotToBench = (index: number) => {
    const ids = currentIds();
    ids[index] = null;
    setXiNotice(null);
    commitXi(ids);
  };
  const dropOnBench = (e: DragEvent) => {
    e.preventDefault();
    setDragHover(null);
    const payload = readPayload(e);
    if (payload?.from === "xi" && typeof payload.index === "number") {
      moveSlotToBench(payload.index);
    }
  };
  const needs = useMemo(() => (official?.needs ?? []).map((n) => ({ ...n, cls: needClass(n) })).sort((a, b) => GAP_ORDER.indexOf(a.cls) - GAP_ORDER.indexOf(b.cls)), [official]);
  const openRole = (key: string) => setUrl({ tab: "official", role: key }, true);
  const openNeed = (role: string) => setUrl({ tab: "recruitment", need: role }, true);
  const unmatched = active.filter((p) => !dna.data?.players[p.id]?.matched);

  const strengths = coverage.filter((c) => c.cls === "Covered").sort((a, b) => (b.match.length + b.profile.length) / b.role.target - (a.match.length + a.profile.length) / a.role.target).slice(0, 3);
  const concerns = [
    ...coverage.filter((c) => c.cls === "Critical" || c.cls === "High").map((c) => ({ key: c.role.key, label: c.role.label, value: `${c.match.length + c.profile.length}/${c.role.target}` })),
    ...needs.filter((n) => n.cls === "Critical" || n.cls === "High").map((n) => ({ key: n.role, label: roleLabel(n.role), value: `−${n.departures}` })),
  ].slice(0, 4);
  const top = [...active].sort((a, b) => (b.contractLakh ?? -1) - (a.contractLakh ?? -1)).slice(0, 12);

  return (
    <div className="space-y-4">
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)]">
        <section className={panel} aria-label="Squad composition">
          <h3 className={h3}>Squad composition</h3>
          <div className="mt-3 flex flex-wrap items-center gap-5">
            <Donut parts={parts} total={active.length} onPick={openRole} />
            <ul className="min-w-[160px] flex-1 space-y-1.5 text-[13px]">
              {parts.map((g) => (
                <li key={g.key}>
                  <button type="button" onClick={() => openRole(g.key)} className="flex w-full items-center gap-2.5 rounded px-1 py-0.5 text-left hover:bg-white/[0.05]" aria-label={`Show ${g.count} ${g.label} in the official squad`}>
                    <span className="h-3 w-3 rounded-full" style={{ background: g.color }} />
                    <span className="flex-1 text-white/80">{g.label}</span>
                    <strong className="tabular-nums">{g.count}</strong>
                  </button>
                </li>
              ))}
            </ul>
          </div>
        </section>

        <section className={panel} aria-label="Tactical role coverage">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h3 className={h3}>Tactical role coverage</h3>
            <span className="flex gap-3 text-[10px] text-white/55">
              <span><i className="mr-1 inline-block h-2 w-2 rounded-sm bg-[var(--team-accent)]" />Match data</span>
              <span><i className="mr-1 inline-block h-2 w-2 rounded-sm bg-sky-400/80" />Profile</span>
              <span><i className="mr-1 inline-block h-2 w-2 rounded-sm border border-dashed border-white/60" />Part-time</span>
            </span>
          </div>
          {dna.isError && <p className="mt-2 text-[12px] text-amber-300">Role evidence could not be loaded, so tactical roles are not assessable.</p>}
          <ul className="mt-3 grid gap-x-5 gap-y-1.5 sm:grid-cols-2">{coverage.map((c) => <CoverageRow key={c.role.key} c={c} />)}</ul>
        </section>
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <section className={`${panel} space-y-3`} aria-label="Squad intelligence">
          <h3 className={h3}>Squad intelligence</h3>
          <div>
            <p className="flex items-center gap-1.5 text-[12px] font-bold text-emerald-300"><CheckCircle2 className="h-4 w-4" />Strengths</p>
            <ul className="mt-1.5 space-y-1.5">
              {strengths.map((c) => { const n = c.match.length + c.profile.length; return (
                <li key={c.role.key} title={[...c.match, ...c.profile].map((p) => p.name).join(", ")} className="flex items-center gap-2 rounded-lg bg-emerald-500/10 px-2.5 py-1.5 text-[12px]">
                  <span className="flex-1 font-bold">{c.role.label}</span>
                  <span className="flex gap-0.5">{Array.from({ length: n }, (_, i) => <i key={i} className="h-2.5 w-1.5 rounded-sm bg-emerald-400" />)}</span>
                </li>); })}
              {!strengths.length && <li className="text-[12px] text-white/50">None at target depth</li>}
            </ul>
          </div>
          <div>
            <p className="flex items-center gap-1.5 text-[12px] font-bold text-rose-300"><AlertTriangle className="h-4 w-4" />Concerns</p>
            <ul className="mt-1.5 space-y-1.5">
              {concerns.map((c) => <li key={c.key + c.label} className="flex items-center gap-2 rounded-lg bg-rose-500/10 px-2.5 py-1.5 text-[12px]"><span className="flex-1 font-bold">{c.label}</span><span className="tabular-nums text-rose-200">{c.value}</span></li>)}
              {!concerns.length && <li className="text-[12px] text-white/50">No critical gaps</li>}
            </ul>
          </div>
          <div>
            <p className="text-[12px] font-bold text-white/85">Next actions</p>
            <div className="mt-1.5 flex flex-wrap gap-1.5">
              {needs[0] && <button type="button" className={btn} onClick={() => openNeed(needs[0].role)}>Plan {roleLabel(needs[0].role).toLowerCase()} <ArrowRight className="h-3 w-3" /></button>}
              <button type="button" className={btn} onClick={() => setUrl({ tab: "builder" }, true)}>Build a squad <ArrowRight className="h-3 w-3" /></button>
            </div>
          </div>
        </section>

        <section className={`${panel} lg:col-span-2`} aria-label="Key gaps">
          <Title>Key gaps</Title>
          <div className="mt-3 grid gap-2.5 sm:grid-cols-2 xl:grid-cols-3">
            {needs.map((n) => (
              <article key={n.role} className="flex flex-col rounded-xl border border-white/10 bg-black/25 p-3" style={{ borderLeft: `4px solid ${GAP_HEX[n.cls]}`, background: `linear-gradient(120deg, ${GAP_HEX[n.cls]}33, rgba(0,0,0,0.25) 65%)` }}>
                <div className="flex items-start justify-between gap-2"><strong className="text-[12px] uppercase">{roleLabel(n.role)}</strong><GapBadge cls={n.cls} /></div>
                <div className="mt-2 flex items-end gap-4">
                  <span><b className="block text-2xl font-black leading-none tabular-nums">{n.remaining}</b><span className="text-[10px] text-white/55">kept</span></span>
                  <span><b className="block text-2xl font-black leading-none tabular-nums text-rose-300">{n.departures}</b><span className="text-[10px] text-white/55">left</span></span>
                  <span className="ml-auto flex -space-x-2" title={n.evidence.map((e) => e.name).join(", ")}>{n.evidence.slice(0, 4).map((e) => <PlayerAvatar key={e.name} name={e.name} className="h-8 w-8 overflow-hidden rounded-full bg-gradient-to-b from-white/25 to-white/5 ring-2 ring-[#0a1629]" disableHover />)}</span>
                </div>
                <div className="mt-3 flex flex-wrap gap-1.5">
                  <button type="button" className={btn} onClick={() => openNeed(n.role)}>Plan</button>
                  <Link href={`/scout?team=${team}&mode=fit&role=${NEED_TO_REGISTRY[n.role] ?? ""}`} className={btn}><Search className="h-3 w-3" />Find targets</Link>
                </div>
              </article>
            ))}
            {official && !needs.length && <p className="text-[12px] text-white/60">No departure-driven gaps are recorded.</p>}
          </div>
        </section>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <section className={`${panel} flex flex-col`} aria-label="Squad preview">
          <Title right={<button type="button" className={btn} onClick={() => setUrl({ tab: "official" }, true)}>View full squad <ArrowRight className="h-3 w-3" /></button>}>Squad preview</Title>
          <ul className="mt-3 grid gap-2 sm:grid-cols-2 flex-1 content-start">
            {top.map((p) => (
              <li key={p.id} className="flex items-center gap-2.5 rounded-lg border border-white/10 bg-black/20 px-2.5 py-2">
                <PlayerAvatar name={p.name} teamId={team} className="h-9 w-9 shrink-0 rounded-full" disableHover />
                <span className="min-w-0 flex-1"><strong className="block truncate text-[13px]">{p.name}</strong><span className="text-[11px] text-white/55">{roleLabel(p.group)}{p.overseas ? " · Overseas" : ""}</span></span>
                <span className="text-[12px] font-bold tabular-nums">{formatPurse(p.contractLakh)}</span>
              </li>
            ))}
          </ul>
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/10 bg-black/25 px-3 py-2 text-[11px] text-white/65">
            <span>Showing top {top.length} of <strong className="text-white">{active.length}</strong> retained</span>
            <span className="tabular-nums">
              {official?.summary.indian ?? 0} IND · {official?.summary.overseas ?? 0} OS · Purse <strong className="text-white">{formatPurse(official?.purse.valueLakh ?? null)}</strong>
            </span>
          </div>
        </section>

        <section className={panel} aria-label="Projected XI">
          <Title
            right={
              <div className="flex items-center gap-2 text-[11px]">
                <span className="text-white/55 tabular-nums">{xi.filter((s) => s.player).length}/11 · {xiOverseas}/4 OS</span>
                {customSlotIds && (
                  <button type="button" className={btn} onClick={() => { setXiNotice(null); commitXi(null); }}>
                    <RotateCcw className="h-3 w-3" />Reset
                  </button>
                )}
              </div>
            }
          >
            Projected XI
          </Title>
          <p className="mt-1 text-[11px] text-white/50">Drag slots to swap positions, or drag players in and out from the bench.</p>
          {xiNotice && (
            <p className="mt-2 rounded-lg border border-amber-400/40 bg-amber-500/10 px-2.5 py-1.5 text-[11px] text-amber-200">{xiNotice}</p>
          )}
          <ol className="mt-3 grid gap-1.5 sm:grid-cols-2">
            {xi.map((s, i) => {
              const hovered = dragHover?.zone === "xi" && dragHover.index === i;
              return (
                <li
                  key={i}
                  draggable={Boolean(s.player)}
                  onDragStart={(e) => s.player && onDragStartXi(e, i, s.player.id)}
                  onDragOver={(e) => { e.preventDefault(); setDragHover({ zone: "xi", index: i }); }}
                  onDragLeave={() => setDragHover((cur) => (cur?.zone === "xi" && cur.index === i ? null : cur))}
                  onDrop={(e) => dropOnSlot(e, i)}
                  className={`group flex items-center gap-1.5 rounded-lg border px-2 py-1.5 text-[12px] transition-colors ${
                    hovered
                      ? "border-[var(--team-accent)] bg-[var(--team-accent)]/20"
                      : s.player
                        ? "border-white/10 bg-black/20 hover:border-white/25 cursor-grab active:cursor-grabbing"
                        : "border-dashed border-white/25 text-white/50"
                  }`}
                >
                  <GripVertical className={`h-3.5 w-3.5 shrink-0 ${s.player ? "text-white/25 group-hover:text-white/60" : "opacity-0"}`} />
                  <span className="w-4 text-right font-mono text-white/40">{i + 1}</span>
                  <span className="min-w-0 flex-1 truncate font-bold">
                    {s.player ? s.player.name : "Vacant"}
                    {s.player?.overseas && <span className="ml-1 text-[9px] text-white/50">OS</span>}
                  </span>
                  <span className="shrink-0 rounded-full bg-[var(--team-accent)]/15 px-2 py-0.5 text-[10px] font-bold text-[var(--team-accent)]">{s.label}</span>
                  {s.player && (
                    <button
                      type="button"
                      aria-label={`Move ${s.player.name} to bench`}
                      title="Move to bench"
                      onClick={() => moveSlotToBench(i)}
                      className="rounded p-0.5 text-white/35 hover:bg-rose-500/20 hover:text-rose-300"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  )}
                </li>
              );
            })}
          </ol>

          <div
            onDragOver={(e) => { e.preventDefault(); setDragHover({ zone: "bench" }); }}
            onDragLeave={() => setDragHover((cur) => (cur?.zone === "bench" ? null : cur))}
            onDrop={dropOnBench}
            className={`mt-3 rounded-xl border p-2.5 transition-colors ${
              dragHover?.zone === "bench" ? "border-rose-400/60 bg-rose-500/10" : "border-white/10 bg-black/25"
            }`}
          >
            <div className="flex items-center justify-between text-[11px] font-bold text-white/70">
              <span>Bench ({bench.length})</span>
              <span className="text-[10px] font-normal text-white/45">Drag onto any slot to swap in</span>
            </div>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {bench.map((p: OfficialPlayer) => (
                <div
                  key={p.id}
                  draggable
                  onDragStart={(e) => onDragStartBench(e, p.id)}
                  className="inline-flex items-center gap-1 rounded-lg border border-white/10 bg-white/[0.04] px-2 py-1 text-[11px] cursor-grab active:cursor-grabbing hover:border-white/25"
                >
                  <GripVertical className="h-3 w-3 text-white/30" />
                  <span className="font-semibold text-white/90">{p.name}</span>
                  {p.overseas && <span className="text-[9px] text-sky-300">OS</span>}
                  <button
                    type="button"
                    aria-label={`Add ${p.name} to XI`}
                    title="Move into XI"
                    onClick={() => swapBenchIntoSlot(p.id)}
                    className="rounded p-0.5 text-white/45 hover:bg-emerald-500/20 hover:text-emerald-300"
                  >
                    <Plus className="h-3 w-3" />
                  </button>
                </div>
              ))}
              {!bench.length && <span className="text-[11px] text-white/45">All squad players are in the XI.</span>}
            </div>
          </div>
        </section>
      </div>

      <section className={panel} aria-label="Next steps">
        <h3 className={h3}>Continue in CricField</h3>
        <div className="mt-3 grid gap-2 sm:grid-cols-2 xl:grid-cols-5">
          {[
            { href: `/scout?team=${team}`, icon: Search, t: "Scout Lab", d: "Rank the 282 auction players for your gaps" },
            { href: `/auction?team=${team}`, icon: Compass, t: "Auction Intelligence", d: "Plan, lots and price model" },
            { href: `/auction-arena`, icon: Gavel, t: "Auction Arena", d: "Play the auction" },
            { href: `/tactics?team=${team}`, icon: Crosshair, t: "Tactical Board", d: "Match-ups and line-ups" },
            { href: `/pressurelab`, icon: Gauge, t: "Pressure Lab", d: "Who performs under pressure" },
          ].map(({ href, icon: Icon, t, d }) => (
            <Link key={t} href={href} className="group flex items-center gap-3 rounded-xl border border-white/10 bg-black/20 p-3 hover:border-white/30">
              <Icon className="h-5 w-5 shrink-0 text-[var(--team-accent)]" />
              <span className="min-w-0"><strong className="block text-[13px]">{t}</strong><span className="block text-[11px] text-white/55">{d}</span></span>
            </Link>
          ))}
        </div>
      </section>
    </div>
  );
}

function CoverageRow({ c }: { c: RoleCoverage }) {
  const strong = c.match.length + c.profile.length;
  const scale = Math.max(c.role.target, strong + c.secondary.length, 1);
  const names = (l: { name: string }[]) => l.map((p) => p.name).join(", ");
  const title = [c.match.length && `Match data: ${names(c.match)}`, c.profile.length && `Profile: ${names(c.profile)}`, c.secondary.length && `Part-time: ${names(c.secondary)}`].filter(Boolean).join("\n") || "No player";
  return (
    <li className="grid grid-cols-[minmax(0,1fr)_88px_auto] items-center gap-2 text-[12px]" title={title}>
      <span className="truncate text-white/85">{c.role.label}</span>
      <span className="relative flex h-2.5 overflow-hidden rounded-full bg-white/[0.06]" aria-label={`${strong} of target ${c.role.target}, ${c.secondary.length} part-time`}>
        <span className="h-full bg-[var(--team-accent)]" style={{ width: `${(c.match.length / scale) * 100}%` }} />
        <span className="h-full bg-sky-400/80" style={{ width: `${(c.profile.length / scale) * 100}%` }} />
        <span className="h-full border border-dashed border-white/50" style={{ width: `${(c.secondary.length / scale) * 100}%` }} />
        <span className="absolute inset-y-0 w-px bg-white/80" style={{ left: `${(c.role.target / scale) * 100}%` }} />
      </span>
      <span className="flex items-center gap-1.5"><span className="w-8 text-right tabular-nums text-white/75">{strong}/{c.role.target}</span><GapBadge cls={c.cls} /></span>
    </li>
  );
}

const overviewXiKey = (team: string) => `cf:squad-hq-overview-xi:v1:${team.toUpperCase()}`;

function readOverviewXi(team: string): (string | null)[] | null {
  try {
    const raw = localStorage.getItem(overviewXiKey(team));
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) && parsed.length === 11 ? parsed : null;
  } catch {
    return null;
  }
}

function writeOverviewXi(team: string, ids: (string | null)[] | null): void {
  try {
    if (!ids) localStorage.removeItem(overviewXiKey(team));
    else localStorage.setItem(overviewXiKey(team), JSON.stringify(ids));
  } catch {
    /* localStorage unavailable */
  }
}
