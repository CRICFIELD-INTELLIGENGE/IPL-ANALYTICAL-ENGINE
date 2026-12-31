// Phone version of the desktop "Scouting & Value" tab: the same six links, to pages that already exist.
import { Link } from "wouter";
import type { MobilePlayerData } from "./use-mobile-player";

export function ScoutingValueMobile({ data, onOpenCareer }: { data: MobilePlayerData; onOpenCareer: () => void }) {
  const nm = data.bio?.playerName || data.displayName;
  if (!nm) return null;
  const q = encodeURIComponent(nm);
  const items: [string, string, string | null][] = [
    ["Player graph & auction pool", "Similar players and where this player sits in the 2027 auction list.", `/ai-analyst/player-pool?player=${q}`],
    ["Pressure intelligence", "Clutch and situational record, career or recent.", `/ai-analyst/pressure?player=${q}`],
    ["Scout Lab", "Recruitment workspace and shortlists.", "/scout-lab"],
    ["Compare with another player", "Side by side on the same metrics.", "/pressurelab/compare"],
    ["Auction history", "Price paid by season is in the Career tab.", null],
    ["Auction Nexus", "Strategy, bid caps and price forecasts.", "/ai-analyst/auction-nexus"],
  ];
  return (
    <div className="mpd-sec">
      <div className="mpd-sec-head"><div><span className="mpd-kicker">Scouting &amp; Value</span><h2 className="mpd-title">Where to go next</h2></div></div>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
        {items.map(([t, d, href]) => {
          const body = <><div style={{ font: "700 12.5px/1.2 var(--m-display)", color: "var(--m-text)" }}>{t} →</div><div style={{ marginTop: 4, font: "500 10.5px/1.35 var(--m-ui)", color: "var(--m-muted)" }}>{d}</div></>;
          const st = { display: "block", textAlign: "left" as const, borderRadius: 14, border: "1px solid var(--m-line)", background: "rgba(9, 20, 24, 0.88)", padding: "10px 10px" };
          return href ? <Link key={t} href={href} style={st}>{body}</Link> : <button key={t} type="button" onClick={onOpenCareer} style={st}>{body}</button>;
        })}
      </div>
    </div>
  );
}
