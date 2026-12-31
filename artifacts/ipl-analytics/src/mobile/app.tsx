// CRICFIELD Mobile 2.0 — the mobile app (loaded only below 1024px). Redesigned screens get their own mobile
// compositions; every other route renders the existing page inside the mobile shell, with the desktop chrome off.
// The floating AI launcher is not rendered on mobile: the AI tab replaces it.
import { lazy, Suspense, useEffect, type ReactNode } from "react";
import { Redirect, Route, Switch, useLocation, useSearch } from "wouter";
import { useTeamTheme } from "@/lib/team-context";
import { legacyTeamHref } from "@/lib/legacy-team-links";
import { AnimatePresence, MotionConfig, motion } from "framer-motion";
import { MobileChromeContext } from "./gate";
import { BottomTabs, Loading, TopBar } from "./shell";
import { SiteFooter } from "@/components/site-footer";
import { UsageTracker } from "./usage";
import "./mobile.css";

const MHome = lazy(() => import("./screens/home"));
const MDiscover = lazy(() => import("./screens/discover"));
const MNews = lazy(() => import("./screens/news"));
const MPulse = lazy(() => import("./screens/pulse"));
const MAuctionNexus = lazy(() => import("./screens/auction-nexus"));
const MDugout = lazy(() => import("./screens/franchise-dugout"));
const MStats = lazy(() => import("./screens/stats"));
const MPlayer = lazy(() => import("./screens/player"));
const MTeams = lazy(() => import("./screens/teams"));
// Phase 1: /scout shows Pressure Intelligence; the notebook screen (./screens/scout) is kept, unmounted.
// Scout Lab 3.0 has its own mobile layout (stacked, bottom-sheet filters and dossier).
const MScoutLab = lazy(() => import("@/pages/scout-lab-workspace").then(m => ({ default: () => <m.default mobile /> })));
const MScout = lazy(() => import("@/components/pressure-intel/pressure-intelligence").then(m => ({ default: () => <m.PressureIntelligence mobile /> })));
const MAi = lazy(() => import("./screens/ai"));
const MJournal = lazy(() => import("./screens/journal"));
const MSquadHq = lazy(() => import("@/pages/squad-hq").then(m => ({ default: () => <m.default mobile /> })));

function ScrollToTop() {
  const [location] = useLocation();
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [location]);
  return null;
}

export default function MobileApp({ legacy }: { legacy: ReactNode }) {
  const [location] = useLocation();
  const routeKey = location.split("?")[0];
  return (
    <MotionConfig reducedMotion="user">
    <div className="cfm">
      <a
        href="#cfm-main"
        className="cfm-skip"
        style={{ position: "absolute", left: -9999 }}
        onFocus={(e) => (e.currentTarget.style.left = "8px")}
        onBlur={(e) => (e.currentTarget.style.left = "-9999px")}
      >
        Skip to content
      </a>
      <TopBar />
      <ScrollToTop />
      <UsageTracker />
      <main id="cfm-main" className="cfm-main">
        <Suspense fallback={<Loading rows={4} h={90} />}>
          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={routeKey}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
              style={{ minWidth: 0 }}
            >
              <Switch>
            <Route path="/" component={MHome} />
            <Route path="/home">
              <MHome />
            </Route>
            <Route path="/discover" component={MDiscover} />
            <Route path="/more" component={MDiscover} />
            <Route path="/editorials">
              <MNews />
            </Route>
            <Route path="/intelligence">
              <MNews />
            </Route>
            <Route path="/storylines">
              <MNews initialSection="storylines" />
            </Route>
            <Route path="/feed/storylines">
              <MNews initialSection="storylines" />
            </Route>
            <Route path="/feed">
              <Legacy legacy={legacy} />
            </Route>
            <Route path="/dugout">
              <DugoutEntry />
            </Route>
            <Route path="/dugout/articles/:slug">
              <Legacy legacy={legacy} />
            </Route>
            <Route path="/dugout/:team">
              <DugoutEntry />
            </Route>
            <Route path="/stats">
              <MStats />
            </Route>
            <Route path="/players/:slug">
              <MPlayer />
            </Route>
            <Route path="/teams" component={MTeams} />
            <Route path="/teams/:slug">
              <Legacy legacy={legacy} />
            </Route>
            <Route path="/pressurelab">
              <MScout />
            </Route>
            <Route path="/scout">
              <MScoutLab />
            </Route>
            <Route path="/scout-lab">
              <MScoutLab />
            </Route>
            <Route path="/auction">
              <MPulse />
            </Route>
            <Route path="/pulse">
              <MPulse />
            </Route>
            <Route path="/visualizations">
              <MPulse />
            </Route>
            <Route path="/ai-analyst/auction-nexus">
              <MAuctionNexus />
            </Route>
            <Route path="/ai-analyst/auction-war-room">
              <MAuctionNexus />
            </Route>
            <Route path="/ai-analyst">
              <MAi />
            </Route>
            <Route path="/reports">
              <MJournal />
            </Route>
            <Route path="/retention-room" component={MSquadHq} />
            <Route path="/retention-room/:team" component={MSquadHq} />
            <Route path="/squad-hq" component={MSquadHq} />
            <Route path="/squad-hq/:team" component={MSquadHq} />
            <Route>
              <Legacy legacy={legacy} />
            </Route>
          </Switch>
            </motion.div>
          </AnimatePresence>
        </Suspense>
        <SiteFooter />
      </main>
      <BottomTabs />
    </div>
    </MotionConfig>
  );
}

/** Team links open the team page on Overview, as on desktop; the old Dugout screen stays for an explicit Articles, Memories or History tab. */
function DugoutEntry() {
  const { selectedTeam } = useTeamTheme();
  const tab = (new URLSearchParams(useSearch()).get("tab") ?? "").toLowerCase();
  if (["articles", "memories", "history"].includes(tab)) return <MDugout />;
  return <Redirect replace to={legacyTeamHref(window.location.pathname, window.location.search) ?? `/team/${selectedTeam || "RCB"}?view=overview`} />;
}

/** The original page, rendered inside the mobile shell with the desktop chrome switched off. */
function Legacy({ legacy }: { legacy: ReactNode }) {
  return (
    <MobileChromeContext.Provider value={true}>
      <div className="cfm-legacy-wrap">{legacy}</div>
    </MobileChromeContext.Provider>
  );
}
