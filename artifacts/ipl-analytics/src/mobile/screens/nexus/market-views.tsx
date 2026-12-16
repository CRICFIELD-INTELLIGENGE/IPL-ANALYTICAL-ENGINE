import { useMemo, useState } from "react";
import { ChevronDown, ChevronRight, Search, Shield, Users } from "lucide-react";
import { PlayerAvatar } from "@/components/player-avatar";
import { TeamLogo } from "@/components/team-logo";
import { cr, pct, type Nexus, type NexusPlayer } from "@/lib/auction-nexus";
import { useTeamAuctionPlan, useWarRoomState } from "@/lib/auction-plan-api";
import { fetchOfficialRoom } from "@/lib/retention-official-api";
import { isTeamCode } from "@/lib/team-context";
import { isActive, projectedXi } from "@/lib/squad-hq-model";
import { CODE_NAMES } from "@/lib/team-palette";
import { useQuery } from "@tanstack/react-query";
import type { PulseHookResult } from "@/lib/pulse-helpers";

/* ─── Mobile Franchises (2-column grid + detail breakdown) ────────────────── */
export function MobileNexusFranchises({
  n,
  team,
  pulse,
  onPickTeam,
  onOpenStrategy,
}: {
  n: Nexus;
  team: string;
  pulse: PulseHookResult;
  onPickTeam: (t: string) => void;
  onOpenStrategy: (t: string) => void;
}) {
  const fIntel = new Map((pulse.intel?.franchiseIntel ?? []).map((f) => [f.team, f]));
  const selected = n.teams.find((x) => x.team === team) ?? n.teams[0];
  const selIntel = fIntel.get(selected.team);

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-2">
        {n.teams.map((t) => {
          const fi = fIntel.get(t.team);
          const on = t.team === selected.team;
          const purse = fi?.remainingPurseLakh ?? t.purseLakh;
          const slots = fi?.remainingSlots ?? t.slots;
          const os = fi?.remainingOverseasSlots ?? t.overseasSlots;
          const bought = fi?.acquiredCount ?? 0;
          return (
            <button
              key={t.team}
              type="button"
              onClick={() => onPickTeam(t.team)}
              className={`rounded-2xl border p-3 text-left transition ${
                on ? "border-amber-400 bg-amber-400/10" : "border-white/10 bg-[#081322]"
              }`}
            >
              <div className="flex items-center justify-between gap-1.5">
                <span className="inline-flex items-center gap-1.5 font-black text-xs text-white">
                  <TeamLogo team={t.team} size="w-5 h-5 shrink-0" />
                  {t.team}
                </span>
                <span className="font-mono text-xs font-bold text-emerald-400">{cr(purse)}</span>
              </div>
              <div className="mt-1.5 text-[10.5px] text-slate-400 tabular-nums">
                {slots} slots · {os} OS · {bought} bought
              </div>
              {fi && (
                <div className="mt-1 text-[10px] text-amber-300 truncate">
                  {fi.unresolvedRoles.length ? `${fi.unresolvedRoles.length} open needs` : "Core complete"}
                </div>
              )}
            </button>
          );
        })}
      </div>

      {/* Selected Franchise Recruitment Breakdown */}
      <section className="rounded-2xl border border-white/10 bg-[#081322] p-3.5 space-y-2.5 text-xs">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <TeamLogo team={selected.team} size="w-7 h-7 shrink-0" />
            <div>
              <div className="font-black text-white">{CODE_NAMES[selected.team] ?? selected.team}</div>
              <div className="text-[10.5px] text-slate-400">
                {selIntel?.activeRouteLabel ?? `Est. spend ${cr(selected.sim.spend.p50)}`}
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onOpenStrategy(selected.team)}
            className="min-h-[36px] rounded-lg bg-amber-400 px-3 py-1.5 text-[11px] font-black text-slate-950"
          >
            Open Strategy →
          </button>
        </div>
        {selIntel && selIntel.unresolvedRoles.length > 0 && (
          <div className="text-[11px] text-slate-300">
            <b className="text-white">Unresolved:</b> {selIntel.unresolvedRoles.join(" · ")}
          </div>
        )}
        {selIntel && selIntel.fulfilledRoles.length > 0 && (
          <div className="text-[11px] text-emerald-300">
            <b>Fulfilled:</b> {selIntel.fulfilledRoles.join(" · ")}
          </div>
        )}
      </section>
    </div>
  );
}

/* ─── Mobile Sets (Collapsible Set Cards with live status counts) ─────────── */
export function MobileNexusSets({
  n,
  pulse,
  byId,
  onOpenPlayer,
}: {
  n: Nexus;
  pulse: PulseHookResult;
  byId: Map<number, NexusPlayer>;
  onOpenPlayer: (id: number) => void;
}) {
  const [openSet, setOpenSet] = useState<number | null>(n.sets[0]?.setNo ?? null);
  const pulseByLot = useMemo(() => new Map(pulse.model.rows.map((r) => [r.lot, r])), [pulse.model.rows]);

  return (
    <div className="space-y-2">
      {n.sets.map((s) => {
        const isOpen = openSet === s.setNo;
        let sold = 0, unsold = 0, deferred = 0, withdrawn = 0, avail = 0;
        for (const id of s.players) {
          const st = pulseByLot.get(id)?.status ?? "shortlisted";
          if (st === "sold") sold++;
          else if (st === "unsold") unsold++;
          else if (st === "deferred") deferred++;
          else if (st === "withdrawn") withdrawn++;
          else avail++;
        }
        return (
          <div key={s.setNo} className="rounded-2xl border border-white/10 bg-[#081322] p-3 text-xs">
            <button
              type="button"
              onClick={() => setOpenSet(isOpen ? null : s.setNo)}
              aria-expanded={isOpen}
              className="w-full flex items-center justify-between gap-2 text-left"
            >
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 font-black text-white">
                  {isOpen ? <ChevronDown className="w-3.5 h-3.5 text-slate-400" /> : <ChevronRight className="w-3.5 h-3.5 text-slate-400" />}
                  <span>Set {s.setNo} · {s.code}</span>
                  <span className="text-[10px] font-normal text-slate-400">
                    ({s.setNo <= 12 ? "Regular" : "Accelerated"})
                  </span>
                </div>
                <div className="pl-5 text-[10.5px] text-slate-400 tabular-nums mt-0.5">
                  {s.players.length} reg · <b className="text-emerald-400">{avail} avail</b> · {sold} sold · {unsold} unsold
                  {deferred > 0 ? ` · ${deferred} def` : ""}
                  {withdrawn > 0 ? ` · ${withdrawn} w/d` : ""}
                </div>
              </div>
              <span className="font-mono text-[11px] font-bold text-amber-300 shrink-0">
                {cr(s.expectedSpendLakh)}
              </span>
            </button>

            {isOpen && (
              <div className="mt-2.5 pt-2.5 border-t border-white/10 space-y-1.5">
                {s.players.map((id) => {
                  const x = byId.get(id);
                  if (!x) return null;
                  const row = pulseByLot.get(id);
                  return (
                    <button
                      key={id}
                      type="button"
                      onClick={() => onOpenPlayer(id)}
                      className="w-full flex items-center justify-between gap-2 rounded-xl bg-white/[0.03] px-2.5 py-2 text-left"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <PlayerAvatar pool="auction-2027" name={x.name} auctionLot={x.id} className="w-8 h-8 rounded-lg overflow-hidden shrink-0 bg-white/10" imgClassName="w-full h-full object-cover object-top" disableHover />
                        <div className="min-w-0">
                          <div className="font-bold text-white truncate">#{x.id} {x.name}</div>
                          <div className="text-[10px] text-slate-400 truncate">
                            {x.role.toLowerCase()} · {x.overseas ? x.country : "IND"} · {row?.status ?? "shortlisted"}
                          </div>
                        </div>
                      </div>
                      <div className="text-right shrink-0 font-mono">
                        <div className="font-bold text-white">{x.price ? cr(x.price.p50) : cr(x.reserve)}</div>
                        <div className="text-[9.5px] text-slate-400">Base {cr(x.reserve)}</div>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

/* ─── Mobile Price Lab (Player-Centric Valuation Screen) ─────────────────── */
export function MobileNexusPriceLab({
  n,
  team,
  id,
  setId,
}: {
  n: Nexus;
  team: string;
  id: number | null;
  setId: (id: number | null) => void;
}) {
  const [q, setQ] = useState("");
  const plan = useTeamAuctionPlan(team, "balanced");
  const picks = (plan.data?.plan.mandates ?? [])
    .filter((m) => m.status === "open" && m.plans[0])
    .map((m) => n.players.find((y) => y.id === m.plans[0].srNo))
    .filter((y): y is NexusPlayer => !!y);

  const list = useMemo(() => {
    const s = q.trim().toLowerCase();
    return n.players
      .filter((x) => !s || x.name.toLowerCase().includes(s) || x.set.toLowerCase().includes(s))
      .sort((a, b) => b.heat - a.heat)
      .slice(0, s ? 40 : 12);
  }, [n.players, q]);

  const x = n.players.find((y) => y.id === (id ?? picks[0]?.id ?? list[0]?.id)) ?? null;
  const max = x?.price ? Math.max(1, x.price.p90 * 1.1) : 1;

  return (
    <div className="space-y-3">
      <label className="flex items-center gap-2 rounded-xl border border-white/10 bg-[#081322] px-3 min-h-[44px]">
        <Search className="w-4 h-4 text-slate-400 shrink-0" />
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Search player for price forecast…"
          className="w-full bg-transparent outline-none text-xs text-white"
        />
      </label>

      {x && (
        <section className="rounded-2xl border border-white/10 bg-[#081322] p-3.5 space-y-3">
          <div className="flex items-center gap-3">
            <PlayerAvatar pool="auction-2027" name={x.name} auctionLot={x.id} className="w-14 h-14 rounded-xl overflow-hidden shrink-0 bg-white/10" imgClassName="w-full h-full object-cover object-top" disableHover />
            <div className="min-w-0 flex-1">
              <div className="text-base font-black text-white truncate">{x.name}</div>
              <div className="text-[11px] text-slate-400">
                {x.role.toLowerCase()} · {x.overseas ? x.country : "India"} · Set {x.set} (#{x.id})
              </div>
              <div className="mt-1 text-[10.5px] font-semibold text-amber-300">
                {x.tier} · Sold in {pct(x.sold)} of simulations
              </div>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2 text-center text-xs tabular-nums">
            <div className="rounded-xl border border-white/10 bg-white/[0.03] p-2">
              <div className="text-[9.5px] uppercase text-slate-400">Base</div>
              <div className="font-black text-white">{cr(x.reserve)}</div>
            </div>
            <div className="rounded-xl border border-white/10 bg-white/[0.03] p-2">
              <div className="text-[9.5px] uppercase text-slate-400">Forecast Med</div>
              <div className="font-black text-amber-300">{x.price ? cr(x.price.p50) : cr(x.reserve)}</div>
            </div>
            <div className="rounded-xl border border-white/10 bg-white/[0.03] p-2">
              <div className="text-[9.5px] uppercase text-slate-400">Bidding Wars</div>
              <div className="font-black text-white">{pct(x.war)}</div>
            </div>
          </div>

          {x.price && (
            <div>
              <div className="text-[10px] uppercase tracking-wider text-slate-400 mb-1.5">Forecast Hammer Range (80% CI)</div>
              <div className="relative h-6 rounded-lg bg-white/5">
                <div className="absolute inset-y-1 rounded bg-amber-400/40" style={{ left: `${(100 * x.price.p10) / max}%`, width: `${Math.max(4, (100 * (x.price.p90 - x.price.p10)) / max)}%` }} />
                <div className="absolute inset-y-0 w-0.5 bg-amber-400" style={{ left: `${(100 * x.price.p50) / max}%` }} />
              </div>
              <div className="flex justify-between text-[10.5px] font-mono text-slate-400 mt-1">
                <span>{cr(x.price.p10)}</span>
                <span className="text-amber-300 font-bold">{cr(x.price.p50)}</span>
                <span>{cr(x.price.p90)}</span>
              </div>
            </div>
          )}

          {x.buyers.length > 0 && (
            <div className="space-y-1.5">
              <div className="text-[10px] uppercase tracking-wider text-slate-400">Likely Bidding Franchises</div>
              {x.buyers.slice(0, 5).map((b) => (
                <div key={b.team} className="flex items-center gap-2 text-xs">
                  <TeamLogo team={b.team} size="w-4 h-4 shrink-0" />
                  <span className="w-10 font-bold text-white">{b.team}</span>
                  <div className="flex-1 h-2 rounded bg-white/10 overflow-hidden">
                    <div className="h-full bg-amber-400" style={{ width: `${Math.round(b.share * 100)}%` }} />
                  </div>
                  <span className="w-10 text-right font-mono text-slate-300">{pct(b.share)}</span>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      <div className="space-y-1.5">
        <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400 px-1">
          {q ? `Matches (${list.length})` : "Top Contested Players"}
        </div>
        {list.map((p) => (
          <button
            key={p.id}
            type="button"
            onClick={() => setId(p.id)}
            className={`w-full flex items-center justify-between gap-2 rounded-xl border px-3 py-2 text-left text-xs ${
              x?.id === p.id ? "border-amber-400 bg-amber-400/10" : "border-white/10 bg-[#081322]"
            }`}
          >
            <div className="flex items-center gap-2 min-w-0">
              <PlayerAvatar pool="auction-2027" name={p.name} auctionLot={p.id} className="w-8 h-8 rounded-lg overflow-hidden shrink-0 bg-white/10" imgClassName="w-full h-full object-cover object-top" disableHover />
              <div className="min-w-0">
                <div className="font-bold text-white truncate">{p.name}</div>
                <div className="text-[10px] text-slate-400">{p.set} · {p.role.toLowerCase()}</div>
              </div>
            </div>
            <span className="font-mono font-bold text-amber-300 shrink-0">{p.price ? cr(p.price.p50) : cr(p.reserve)}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

/* ─── Mobile Projected Squads (Playing XI | Impact | Bench) ──────────────── */
export function MobileNexusProjectedSquads({
  team,
  pulse,
}: {
  team: string;
  pulse: PulseHookResult;
}) {
  const [view, setView] = useState<"xi" | "impact" | "bench">("xi");
  const wrQ = useWarRoomState(team);
  const officialQ = useQuery({
    queryKey: ["official-room", team],
    queryFn: () => fetchOfficialRoom(2027, team),
    enabled: isTeamCode(team),
    staleTime: 5 * 60_000,
  });

  const retained = useMemo(() => (officialQ.data?.players ?? []).filter(isActive), [officialQ.data]);
  const xi = useMemo(() => projectedXi(retained, undefined), [retained]);
  const confirmedBuys = useMemo(
    () => pulse.model.teams.find((t) => t.code === team)?.purchases ?? [],
    [pulse.model.teams, team],
  );
  const portfolio = wrQ.data?.assuranceReport.feasiblePortfolios?.[0] ?? null;

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-3 gap-1.5 rounded-xl border border-white/10 bg-white/[0.03] p-1">
        {([
          { id: "xi", label: "Playing XI" },
          { id: "impact", label: "Impact" },
          { id: "bench", label: "Bench & Needs" },
        ] as const).map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setView(t.id)}
            className={`min-h-[40px] rounded-lg px-2 py-1.5 text-xs font-bold ${
              view === t.id ? "bg-amber-400 text-slate-950" : "text-slate-300"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {view === "xi" && (
        <section className="rounded-2xl border border-white/10 bg-[#081322] p-3.5 space-y-2">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-black uppercase tracking-wider text-white flex items-center gap-1.5">
              <Shield className="w-3.5 h-3.5 text-amber-400" /> {team} Projected XI
            </h3>
            <span className="text-[10px] text-slate-400">Retained + Confirmed + Forecast</span>
          </div>
          <div className="space-y-1.5">
            {(portfolio?.playingXII ?? xi.map((s, idx) => ({
              pos: idx + 1,
              player: s.player?.name ?? `Open Slot (${s.label})`,
              role: s.label,
              overseas: s.player?.overseas ?? false,
              source: s.player ? "Retained" : "Unresolved",
            }))).map((slot) => {
              const isConfirmed = slot.source === "Retained" || slot.source === "Confirmed";
              return (
                <div key={slot.pos} className="flex items-center justify-between gap-2 rounded-xl border border-white/10 bg-white/[0.02] px-2.5 py-2 text-xs">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="w-5 text-center font-mono font-bold text-slate-400">{slot.pos}</span>
                    <div className="min-w-0">
                      <div className="font-bold text-white truncate">{slot.player}</div>
                      <div className="text-[10px] text-slate-400">{slot.role}{slot.overseas ? " · OS" : ""}</div>
                    </div>
                  </div>
                  <span className={`rounded px-1.5 py-0.5 text-[10px] font-bold shrink-0 ${
                    isConfirmed ? "bg-emerald-500/15 text-emerald-300" : "bg-purple-500/15 text-purple-300"
                  }`}>
                    {slot.source}
                  </span>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {view === "impact" && (
        <section className="rounded-2xl border border-white/10 bg-[#081322] p-3.5 space-y-2">
          <h3 className="text-xs font-black uppercase tracking-wider text-white">Impact Player Options</h3>
          {(wrQ.data?.strategy.impactOptions ?? []).length > 0 ? (
            <div className="space-y-1.5">
              {wrQ.data!.strategy.impactOptions.map((imp) => (
                <div key={imp.player} className="rounded-xl border border-white/10 bg-white/[0.03] p-2.5 text-xs">
                  <div className="font-bold text-white">{imp.player}</div>
                  <div className="text-[11px] text-slate-400 mt-0.5">{imp.purpose}</div>
                </div>
              ))}
            </div>
          ) : (
            <div className="text-xs text-slate-400">Impact options populate from tactical squad balance.</div>
          )}
        </section>
      )}

      {view === "bench" && (
        <section className="rounded-2xl border border-white/10 bg-[#081322] p-3.5 space-y-2.5 text-xs">
          <h3 className="text-xs font-black uppercase tracking-wider text-white flex items-center gap-1.5">
            <Users className="w-3.5 h-3.5 text-emerald-400" /> Confirmed Buys ({confirmedBuys.length}) &amp; Retained ({retained.length})
          </h3>
          {confirmedBuys.length > 0 && (
            <div className="space-y-1">
              {confirmedBuys.map((b) => (
                <div key={b.id} className="flex justify-between rounded-lg bg-emerald-500/10 border border-emerald-500/20 px-2.5 py-1.5">
                  <span className="font-bold text-white">{b.player}</span>
                  <span className="font-mono text-emerald-300">{cr(b.price ?? 0)}</span>
                </div>
              ))}
            </div>
          )}
          <div className="space-y-1">
            {retained.slice(0, 12).map((p) => (
              <div key={p.id} className="flex justify-between rounded-lg bg-white/[0.03] px-2.5 py-1.5">
                <span className="text-white truncate">{p.name} <span className="text-slate-400">({p.group})</span></span>
                <span className="text-[10px] text-emerald-400 shrink-0">Retained</span>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
