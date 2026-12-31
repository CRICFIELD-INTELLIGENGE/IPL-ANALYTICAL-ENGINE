// Phone version of the desktop "Advanced Telemetry Diagnostics" tiles under Season DNA. Same rows, same formulas
// (the phone page's bat/bowl are the same leaderboard rows the desktop reads), shown two to a row.
import type { MobilePlayerData } from "./use-mobile-player";

type Row = Record<string, number | undefined>;

export function DiagnosticsTiles({ data }: { data: MobilePlayerData }) {
  const bat = data.bat as unknown as Row | undefined, bowl = data.bowl as unknown as Row | undefined;
  const tiles: [string, string, string, string?][] = [];
  if (bat && (!data.isBowler || !bowl)) tiles.push(["Boundary % (fours/sixes)", `${bat.boundaryPct ?? "—"}%`, `${bat.fours ?? 0} fours · ${bat.sixes ?? 0} sixes`]);
  if (bowl) {
    const te = bowl.trueEconomy;
    tiles.push(
      ["Dot ball %", `${bowl.dotPct ?? "—"}%`, `${bowl.dots ?? 0} dots bowled`],
      ["Boundary % conceded", bowl.boundaryPct == null ? "—" : `${bowl.boundaryPct.toFixed(1)}%`, `${bowl.boundaries ?? (bowl.fours ?? 0) + (bowl.sixes ?? 0)} boundaries conceded`],
      ["Balls per boundary", bowl.ballsPerBoundary?.toFixed(1) ?? "—", "Legal balls between boundaries"],
      ["True economy", te == null ? "—" : `${te > 0 ? "+" : ""}${te.toFixed(2)}`, "Delta from match average"],
    );
  }
  if (!tiles.length) return null;
  return (
    <div className="mpd-sec">
      <div className="mpd-sec-head"><div><span className="mpd-kicker">Diagnostics</span><h2 className="mpd-title">Advanced telemetry</h2></div></div>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
        {tiles.map(([k, v, sub]) => (
          <div key={k} style={{ borderRadius: 14, border: "1px solid var(--m-line)", background: "rgba(9, 20, 24, 0.88)", padding: "10px 10px" }}>
            <div style={{ font: "700 10px/1.2 var(--m-display)", color: "var(--m-muted)", textTransform: "uppercase", letterSpacing: "0.06em" }}>{k}</div>
            <div className="cfm-num" style={{ marginTop: 4, font: "800 20px/1.1 var(--m-mono)", color: "var(--m-text)" }}>{v}</div>
            <div style={{ marginTop: 3, font: "500 10px/1.3 var(--m-ui)", color: "var(--m-muted)" }}>{sub}</div>
          </div>
        ))}
      </div>
    </div>
  );
}
