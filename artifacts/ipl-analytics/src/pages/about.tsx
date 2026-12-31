/**
 * About CricField — independent cricket intelligence, statistics, scouting,
 * franchise recruitment strategy, and analytical tools.
 */
import { Bullets, ExtLink, InLink, InfoPage, Section } from "@/components/site/info-page";
import { useOverview } from "@/lib/aggregates";
import { SITE, hasLink } from "@/lib/site-profile";

const CAPABILITIES = [
  {
    phase: "Historical cricket statistics",
    items: [
      { href: "/stats", name: "Stats Centre", what: "Explore historical player, team and match records with phase, venue and season filters." },
      { href: "/venues", name: "Venue Intelligence", what: "Compare innings scoring patterns, pace-versus-spin trends and ground-level match history." },
      { href: "/scores", name: "Scores", what: "Follow fixtures, match scorecards and ball-by-ball recaps." },
    ],
  },
  {
    phase: "Tactical player analysis & scouting",
    items: [
      { href: "/pressurelab", name: "Pressure Lab", what: "Evaluate batter and bowler performance under specific match-state and scoreboard pressure." },
      { href: "/scout", name: "Scout Lab", what: "Screen players across tactical roles, phase outputs and historical benchmarks." },
      { href: "/dugout", name: "Dugout & Tactics", what: "Read independent tactical essays, player profiles and franchise breakdowns." },
    ],
  },
  {
    phase: "Franchise recruitment & auction predictions",
    items: [
      { href: "/pulse", name: "Auction Pulse", what: "Track confirmed auction results, franchise purses, remaining slots and live tactical recommendations." },
      { href: "/ai-analyst/auction-nexus", name: "Auction Nexus", what: "Explore franchise recruitment strategies, role rankings, set timelines and expected hammer-price ranges." },
      { href: "/squad-hq", name: "Squad HQ", what: "Review retained cores, auction acquisitions and tactical playing XI balance." },
    ],
  },
  {
    phase: "Interactive tools & cricket simulations",
    items: [
      { href: "/ai-analyst", name: "Decision Intelligence", what: "Run database queries, matchup analysis, scenario projections and valuation models." },
      { href: "/data-sources", name: "Data Sources & Methodology", what: "Inspect dataset provenance, attribution terms and statistical definitions." },
    ],
  },
];

const number = (value?: number) => (value == null ? "—" : value.toLocaleString("en-IN"));

export default function AboutPage() {
  const overview = useOverview();
  const data = overview.data;
  const stats = [
    { label: "Historical matches", value: number(data?.totalMatches) },
    { label: "Seasons covered", value: data ? `${data.firstSeason}–${data.lastSeason}` : "—" },
    { label: "Runs recorded", value: number(data?.totalRuns) },
    { label: "Wickets recorded", value: number(data?.totalWickets) },
  ];

  return (
    <InfoPage
      eyebrow="About Us"
      title="Independent Cricket Intelligence"
      intro={<>CricField is an independent cricket statistics, tactical analytics and franchise intelligence platform. We combine ball-by-ball historical data, player scouting, auction valuation models and interactive simulations to make cricket decisions clear.</>}
      updated="16 December 2026"
    >
      <dl className="grid grid-cols-2 sm:grid-cols-4 gap-3" aria-label="Historical data coverage">
        {stats.map((s) => (
          <div key={s.label} className="rounded-xl border border-white/10 bg-white/[0.03] px-4 py-3">
            <dd className="font-display font-black text-xl text-white tabular-nums">{s.value}</dd>
            <dt className="text-[11px] text-slate-400 mt-0.5">{s.label}</dt>
          </div>
        ))}
      </dl>
      {overview.isLoading && <p role="status">Loading historical coverage…</p>}
      {overview.isError && (
        <p role="alert">
          Historical coverage could not load.{" "}
          <button type="button" onClick={() => overview.refetch()} className="text-cyan-300 underline">
            Try again
          </button>
        </p>
      )}

      <Section title="What CricField builds">
        <p>A raw scorecard rarely explains why a player fits a role or what a franchise needs at an auction table. CricField connects ball-by-ball history, tactical role classification, price forecasting and interactive tools in one place.</p>
        <div className="grid sm:grid-cols-2 gap-3 pt-1">
          {CAPABILITIES.map((group) => (
            <div key={group.phase} className="rounded-xl border border-white/10 bg-white/[0.02] p-4 space-y-2">
              <h3 className="text-[10px] font-bold uppercase tracking-widest text-cyan-300">{group.phase}</h3>
              <ul className="space-y-3">
                {group.items.map((item) => (
                  <li key={item.href} className="text-sm">
                    <InLink href={item.href}>{item.name}</InLink>
                    <p className="text-slate-400 text-[13px] leading-snug">{item.what}</p>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </Section>

      <Section title="What makes CricField special">
        <p><b className="text-white">Every number has a story. Every decision has a reason.</b> CricField is built for the fan, analyst and franchise mind that keeps asking &ldquo;but why?&rdquo;. A scorecard says who scored; we show what that innings was worth, ball by ball, against the situation and against an average player.</p>
        <p>One connected system runs from the scorecard to the war room: a player&rsquo;s impact, win probability added and pressure record; a venue&rsquo;s real character; a franchise&rsquo;s squad gaps, price and auction strategy. Follow any number to the evidence behind it, and any decision to its reason.</p>
      </Section>

      <Section title="Independence &amp; methodology">
        <Bullets items={[
          <>CricField is an independent platform. It is not affiliated with, endorsed by or partnered with the IPL, BCCI, ICC or any cricket franchise.</>,
          <>Historical analysis starts with attributed ball-by-ball records in the CricField warehouse. See <InLink href="/data-sources">Data Sources</InLink> for dataset licences and attribution.</>,
          <>Confirmed auction events and retention lists are kept strictly separate from CricField&apos;s analytical projections, role rankings and price estimates.</>,
          <>Simulations, win probabilities and mock auctions explore statistical scenarios rather than guaranteed outcomes. Read more on <InLink href="/methodology">Methodology</InLink>.</>,
        ]} />
      </Section>

      <Section title="Follow CricField">
        <p>Connect with CricField on our official channels or reach out via <InLink href="/contact">Contact Us</InLink>:</p>
        <p className="flex flex-wrap gap-x-5 gap-y-2">
          {hasLink(SITE.x) && <ExtLink href={SITE.x}>X (@Cricfield_in)</ExtLink>}
          {hasLink(SITE.instagram) && <ExtLink href={SITE.instagram}>Instagram (@cricfield.in)</ExtLink>}
          {hasLink(SITE.linkedin) && <ExtLink href={SITE.linkedin}>LinkedIn</ExtLink>}
          <InLink href="/contact">Contact Us</InLink>
        </p>
      </Section>
    </InfoPage>
  );
}
