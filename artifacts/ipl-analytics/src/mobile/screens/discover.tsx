// CRICFIELD Mobile More (/discover & /more) — structured directory aligned with the approved mobile reference.
import type { CSSProperties } from "react";
import { Link } from "@/components/site-link";
import { whatsappHref } from "@/components/assistant-launcher";
import { SIGN_IN_OPEN } from "@/lib/sign-in";
import {
  Bell,
  Bookmark,
  BookOpen,
  Cpu,
  Gauge,
  Layers,
  MessageCircle,
  UserRound,
} from "lucide-react";
import { useTeamTheme } from "@/lib/team-context";
import "./discover.css";

export default function MobileDiscover() {
  const { theme } = useTeamTheme();

  return (
    <div
      className="mm-page"
      data-testid="mobile-more-page"
      style={{ "--mm-accent": theme?.accent ?? "#ffda7c" } as CSSProperties}
    >
      <header className="mm-hero">
        <img
          src="/venues-stadium.jpg"
          alt=""
          className="mm-hero-bg"
          loading="lazy"
        />
        <div className="mm-hero-body">
          <h1>More</h1>
          <p>Your complete cricket intelligence hub</p>
        </div>
      </header>

      {/* 2. Analysis & Tools */}
      <section className="mm-card-group" aria-labelledby="mm-tools-heading">
        <div className="mm-group-head">
          <span className="mm-bar" aria-hidden="true" />
          <div className="mm-group-titles">
            <h2 id="mm-tools-heading">Analysis &amp; Tools</h2>
          </div>
        </div>
        <div className="mm-tools-grid">
          <Link href="/scout" className="mm-tool-card" data-testid="more-tool-scout-lab"><span className="mm-tool-ico" aria-hidden="true"><Layers size={17} /></span><div className="mm-tool-copy"><strong>Scout Lab</strong><small>Player discovery, role comparison &amp; shortlists</small></div></Link>
          <Link href="/pressurelab" className="mm-tool-card" data-testid="more-tool-pressure-lab"><span className="mm-tool-ico" aria-hidden="true"><Gauge size={17} /></span><div className="mm-tool-copy"><strong>Pressure Lab</strong><small>Clutch, phase &amp; pressure intelligence</small></div></Link>
          <Link href="/ai-analyst" className="mm-tool-card" data-testid="more-tool-decision-engine">
            <span className="mm-tool-ico" aria-hidden="true">
              <Cpu size={17} />
            </span>
            <div className="mm-tool-copy">
              <strong>Decision Intelligence</strong>
              <small>Ball-by-ball queries &amp; simulators</small>
            </div>
          </Link>
          <Link href="/editorials" className="mm-tool-card" data-testid="more-tool-editorials">
            <span className="mm-tool-ico" aria-hidden="true">
              <BookOpen size={17} />
            </span>
            <div className="mm-tool-copy">
              <strong>Editorials</strong>
              <small>In-depth stories &amp; analysis</small>
            </div>
          </Link>
        </div>
      </section>

      {/* 3. Account, support and the CricField promise */}
      <section className="mm-card-group" aria-labelledby="mm-support-heading">
        <div className="mm-group-head">
          <span className="mm-bar" aria-hidden="true" />
          <div className="mm-group-titles">
            <h2 id="mm-support-heading">You &amp; CricField</h2>
          </div>
        </div>
        <div className="mm-tools-grid">
          {SIGN_IN_OPEN && <Link href="/account" className="mm-tool-card" data-testid="more-account"><span className="mm-tool-ico" aria-hidden="true"><UserRound size={17} /></span><div className="mm-tool-copy"><strong>Sign in</strong><small>Google or email</small></div></Link>}
          <a href={whatsappHref} target="_blank" rel="noopener noreferrer" className="mm-tool-card" data-testid="more-whatsapp"><span className="mm-tool-ico" aria-hidden="true"><MessageCircle size={17} /></span><div className="mm-tool-copy"><strong>Reply on WhatsApp</strong><small>Message us directly</small></div></a>
        </div>
        <div className="mm-special">
          <span className="mm-special-kicker">THE CRICFIELD PROMISE</span>
          <h3>Every number has a story.<br /><em>Every decision has a reason.</em></h3>
          <p>For the fan who asks &ldquo;but why?&rdquo;. We show what an innings was really worth, ball by ball, against the situation and against an average player.</p>
          <p>From a batter&rsquo;s impact and pressure to a franchise&rsquo;s squad gaps and the auction table, it is one connected view, from the scorecard to the war room.</p>
          <div className="mm-special-tags" aria-hidden="true"><span>Ball by ball</span><span>Pressure</span><span>Auction room</span><span>Independent</span></div>
        </div>
      </section>
    </div>
  );
}
