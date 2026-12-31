// Franchise Brain Map: recurring tactical identity across seasons (Squad DNA dimensions), what shifted,
// and what that means for the 2027 retained squad. Reused by Squad HQ and Dugout.
import { Tabbed } from "./sub-tabs";
import { panel, Title } from "../hq-shared";
import { useBrainMap, type FranchiseBuilding } from "@/lib/tactical-api";
import { box, cell, Chip, Failed, fmt, Loading, Table } from "./evidence";

export default function BrainMapSection({ team, show2027 = true }: { team: string; show2027?: boolean }) {
  const q = useBrainMap(team);
  if (q.isError) return <Failed error={q.error} />;
  if (!q.data) return <section className={panel}><Loading what="franchise brain map" /></section>;
  const d = q.data;
  const keys = d.identity.map((i) => i.key);
  return (
    <div className="space-y-4">
      <Tabbed label="Brain map views" tabs={[["identity", "Identity & build"], ["seasons", "Season by season"], ["change", "What changed & 2027"]]} panes={[
        <>
      <section className={panel} aria-label="Franchise identity">
        <Title>Identity vs the league · recent three seasons and all-time</Title>
        <div className="mt-3 grid gap-2 md:grid-cols-2">
          {d.traits.map((t) => <p key={t.key} className={`${box} p-2.5 text-[12px] text-white/85`}>{t.reading}</p>)}
          {!d.traits.length && <p className="text-xs text-white/55">No dimension sits clearly above or below the league in recent seasons.</p>}
        </div>
        <Table className="mt-3" head={["Dimension", "All-time pct", "Recent pct", "All-time", "Recent"]}>
          {d.identity.map((i) => (
            <tr key={i.key}>
              <td className={`${cell} text-white`}>{i.label}</td>
              <td className={`${cell} font-mono`}>{fmt(i.allTimePercentile)}</td>
              <td className={`${cell} font-mono ${(i.recentPercentile ?? 50) >= 70 ? "text-sky-300" : (i.recentPercentile ?? 50) <= 30 ? "text-amber-300" : ""}`}>{fmt(i.recentPercentile)}</td>
              <td className={`${cell} font-mono text-white/70`}>{fmt(i.allTimeValue)}</td>
              <td className={`${cell} font-mono text-white/70`}>{fmt(i.recentValue)}</td>
            </tr>
          ))}
        </Table>
      </section>

      {d.building && <Building b={d.building} />}
        </>,
        <>
      <section className={panel} aria-label="Season by season">
        <Title>Season by season</Title>
        <Table className="mt-3" head={["Season", "M", "Continuity", ...d.identity.map((i) => i.label)]}>
          {[...d.seasons].reverse().map((s) => (
            <tr key={s.season}>
              <td className={`${cell} font-bold text-white`}>{s.season}</td>
              <td className={`${cell} font-mono`}>{s.matches}</td>
              <td className={`${cell} font-mono`}>{fmt(s.continuityPct, "%")}</td>
              {keys.map((k) => {
                const v = s.dims[k];
                return <td key={k} className={`${cell} font-mono`} title={v?.score != null ? `League percentile ${v.score}` : undefined} style={v?.score != null ? { background: `color-mix(in srgb, var(--team-accent) ${Math.round(v.score * 0.45)}%, transparent)` } : undefined}>{fmt(v?.value)}</td>;
              })}
            </tr>
          ))}
        </Table>
      </section>
        </>,
        <>
      {d.shifts.length > 0 && (
        <section className={panel} aria-label="Shifts">
          <Title>What changed · questions to investigate</Title>
          <ul className="mt-2 space-y-1.5">
            {d.shifts.map((s) => <li key={s.key} className="text-[12px] text-white/80"><span className="font-bold text-white">{s.label}</span> {fmt(s.early)} → {fmt(s.recent)}. {s.question}</li>)}
          </ul>
        </section>
      )}

      {show2027 && (
        <section className={panel} aria-label="2027 implications">
          <Title>Can the 2027 retained squad keep this identity?</Title>
          <p className="mt-1 text-[11px] text-white/55">{d.implications2027.note}</p>
          <Table className="mt-3" head={["Trait", "Recent", "Retained players who carry it", "Check"]}>
            {d.implications2027.rows.map((r) => (
              <tr key={r.trait}>
                <td className={`${cell} text-white`}>{r.trait}</td>
                <td className={`${cell} font-mono`}>{fmt(r.recent.value)} <span className="text-[10px] text-white/45">{r.recent.unit}</span></td>
                <td className={`${cell} text-[11px]`}>{r.retained.join(", ") || "—"}</td>
                <td className={cell}><Chip tone={r.retained.length ? "good" : "warn"}>{r.check}</Chip></td>
              </tr>
            ))}
          </Table>
        </section>
      )}
        </>,
      ]} />
    </div>
  );
}

function Building({ b }: { b: FranchiseBuilding }) {
  const s = b.summary;
  const tiles: [string, { ours: number | null; league: number | null }, string][] = [
    ["Auction money on overseas players", s.overseasSpendPct, "%"],
    ["Average squad age", s.averageAge, ""],
    ["Players under 25", s.under25Pct, "%"],
    ["Top three buys' share of spend", s.top3SpendPct, "%"],
    ["Retained at a mega auction", s.retainedAtMegaAuction, ""],
  ];
  return (
    <section className={panel} aria-label="How the squad is built">
      <Title>How the squad is built · {b.window}</Title>
      {!!b.skippedSeasons?.length && <p className="mt-1 text-[10px] text-white/45">Left out: {b.skippedSeasons.join(", ")}. Too few squad records say how players were signed in those seasons, so their percentages would mislead.</p>}
      <ul className="mt-2 space-y-1 text-[12px] text-white/85">{b.readings.map((r) => <li key={r}>• {r}</li>)}</ul>
      <div className="mt-3 grid grid-cols-2 gap-2 md:grid-cols-5">
        {tiles.map(([label, v, unit]) => (
          <div key={label} className={`${box} p-3`}>
            <div className="text-[10px] font-bold uppercase tracking-wide text-white/50">{label}</div>
            <div className="mt-1 font-mono text-lg font-black text-white">{fmt(v.ours, unit)}</div>
            <div className="text-[10px] text-white/45">League {fmt(v.league, unit)}</div>
          </div>
        ))}
      </div>
      <h4 className="mt-4 text-[11px] font-black uppercase tracking-wide text-[var(--team-accent)]">Auctions and retentions by season</h4>
      <Table className="mt-2" head={["Season", "Retained", "Bought", "Spend", "Overseas spend", "Avg age", "Biggest buys"]}>
        {[...b.seasons].reverse().map((x) => (
          <tr key={x.season}>
            <td className={`${cell} font-bold text-white`}>{x.season}</td>
            <td className={`${cell} font-mono`} title={x.retained == null ? "Not recorded for this season" : undefined}>{fmt(x.retained)}</td>
            <td className={`${cell} font-mono`}>{x.bought}</td>
            <td className={`${cell} font-mono`}>₹{x.auctionSpendCr} Cr</td>
            <td className={`${cell} font-mono`}>{fmt(x.overseasSpendPct, "%")}</td>
            <td className={`${cell} font-mono`}>{fmt(x.averageAge)}</td>
            <td className={`${cell} text-[11px]`}>{x.topBuys.map((t) => `${t.name} ₹${t.priceCr} Cr`).join(" · ") || "—"}</td>
          </tr>
        ))}
      </Table>
      {b.megaAuctions.length > 0 && (
        <div className="mt-3 grid gap-2 md:grid-cols-3">
          {b.megaAuctions.map((m) => (
            <div key={m.season} className={`${box} p-3 text-[12px]`}>
              <div className="font-black text-white">{m.season} mega auction</div>
              <div className="mt-1 text-white/70">Kept: {m.retained.join(", ") || "none"}</div>
              <div className="text-white/70">Bought {m.bought} for ₹{m.spendCr ?? "—"} Cr</div>
            </div>
          ))}
        </div>
      )}
      <p className="mt-2 text-[10px] text-white/40">Ages use players with a known date of birth.</p>
    </section>
  );
}
