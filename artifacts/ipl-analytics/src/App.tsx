import { SIGN_IN_OPEN } from "@/lib/sign-in";
import { legacyTeamHref } from "@/lib/legacy-team-links";
import { RouteMetadata } from './components/route-metadata';
import { CricfieldSplash } from "@/components/cricfield-splash";
import { CricketLoader } from "@/components/CricketLoader";
import {RouteHistoryTracker} from '@/lib/route-history';
import { CricFieldMascot } from "@/components/CricFieldMascot";
import { UsageTracker } from "@/components/public-metrics";
import TermsPage from "@/pages/terms";
import { lazy, Suspense, useEffect, useRef } from "react";
import { Switch, Route, Router as WouterRouter, Redirect, useSearch, useLocation } from "wouter";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { LiveAuctionSync } from "@/lib/live-auction-sync";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import NotFound from "@/pages/not-found";
import { Analytics } from "@vercel/analytics/react";

import { isTeamCode, TeamProvider, useTeamTheme } from "@/lib/team-context";
import { ThemeProvider } from "@/lib/theme";
import { ConsentBanner, AnalyticsRouteTracker } from "@/components/consent-banner";
import { CommercialZone } from "@/components/photo-policy";
import { AssistantLauncher } from "@/components/assistant-launcher";
import { useMobileGate } from "@/mobile/gate";

// CRICFIELD Mobile: a separate app shell below 1024px, loaded only on phones and small tablets.
const MobileApp = lazy(() => import("@/mobile/app"));

// Day 8: every page is its own chunk, loaded on first visit (the single bundle was 4.09 MB / 860 kB gzip).
const Home = lazy(() => import("@/pages/home"));
const FeedPage = lazy(() => import("./pages/feed"));
const Ipl2027Page = lazy(() => import("./pages/ipl-2027"));
const FeedCategoryPage = lazy(() => import("./pages/feed-category"));
const Ipl2027RetentionsPage = lazy(() => import("./pages/ipl-2027-retentions"));
const StatsPage = lazy(() => import("./pages/stats"));
const PulsePage = lazy(() => import("./pages/pulse"));
const ProductPage = lazy(() => import("@/pages/section-pages").then((mod) => ({ default: mod.ProductPage })));
const RevenuePage = lazy(() => import("@/pages/section-pages").then((mod) => ({ default: mod.RevenuePage })));
const GrowthPage = lazy(() => import("@/pages/section-pages").then((mod) => ({ default: mod.GrowthPage })));
const StrategyPage = lazy(() => import("@/pages/section-pages").then((mod) => ({ default: mod.StrategyPage })));
const ReportsPage = lazy(() => import("@/pages/section-pages").then((mod) => ({ default: mod.ReportsPage })));
const BlogsPage = lazy(() => import("@/pages/section-pages").then((mod) => ({ default: mod.BlogsPage })));
const AIAnalystPage = lazy(() => import("@/pages/section-pages").then((mod) => ({ default: mod.AIAnalystPage })));
const InsightsPage = lazy(() => import("@/pages/section-pages").then((mod) => ({ default: mod.InsightsPage })));
const MatchDetailPage = lazy(() => import("@/pages/match-detail"));
const IntelligencePage = lazy(() => import("@/pages/intelligence"));
const AuctionPage = lazy(() => import("@/pages/auction"));
const AuctionRoomGame = lazy(() => import("@/pages/arcade/auction-room-game"));
const PortalPage = lazy(() => import("@/pages/portal"));
const ScoresPage = lazy(() => import("@/pages/scores"));
const PlayerProfilePage = lazy(() => import("./pages/player"));
const PlayerIntelligencePage = lazy(() => import("./pages/ai-analyst-intelligence"));
const SquadHqPage = lazy(() => import("./pages/squad-hq").then((m) => ({ default: () => <m.default /> })));
/** /retention-room was the old name of Squad HQ; retention decisions now live on /retentions. */
function LegacyRetentionRoom({ params }: { params: { team?: string } }) {
  return <Redirect replace to={`/squad-hq${params.team ? `/${params.team.toUpperCase()}` : ""}${window.location.search}`} />;
}
/** The earlier room at /feed/squad merged into the Retention Room; old links keep their team. */
function LegacyPressureLink() {
  const [path] = useLocation();
  return <Redirect replace to={path.replace(/^\/scout/, "/pressurelab") + window.location.search + window.location.hash} />;
}
function SquadRedirect() {
  const team = new URLSearchParams(useSearch()).get("team")?.toUpperCase() ?? "";
  return <Redirect to={isTeamCode(team) ? `/squad-hq/${team}` : "/squad-hq"} replace />;
}
/** Old team-scoped pages hand over to the matching tab of /team/:code; other URLs keep the original page. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
function toTeamPage(Page: React.ComponentType<any>) {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return function TeamPageRedirect(props: any) {
    const to = legacyTeamHref(window.location.pathname, window.location.search);
    return to ? <Redirect replace to={to} /> : <Page {...props} />;
  };
}
/** Dugout, Squad HQ and Teams were folded into /team/:code. A team in the URL is kept; otherwise the last team opens. */
function TeamOrLast({ view }: { view?: string }) {
  const { selectedTeam } = useTeamTheme();
  const to = legacyTeamHref(window.location.pathname, window.location.search);
  return <Redirect replace to={to ?? `/team/${selectedTeam || "RCB"}${view ? `?view=${view}` : ""}`} />;
}
/** The feed pages were retired: venues has its own page, tactics lives on the team page, the rest is editorial. */
function FeedRedirect({ params }: { params: { category?: string } }) {
  if (params.category === "venues") return <Redirect replace to="/venues" />;
  if (params.category === "tactics") return <TeamOrLast view="tactics" />;
  return <Redirect replace to="/editorials" />;
}
const VenueProfilePage = lazy(() => import("./pages/venue"));
const AnalyzePage = lazy(() => import("./pages/analyze"));
const TeamHubPage = lazy(() => import("./pages/team-hub"));
const TeamProfilePage = lazy(() => import("./pages/team"));
const VisualizationsPage = lazy(() => import("./pages/visualizations"));
const AskPage = lazy(() => import("./pages/ai-analyst-ask"));
const WeaknessPage = lazy(() => import("./pages/ai-analyst-weakness"));
const PlayingXiPage = lazy(() => import("./pages/ai-analyst-playing-xi"));
const PressurePage = lazy(() => import("./pages/ai-analyst-pressure"));
const InsightFeedPage = lazy(() => import("./pages/ai-analyst-feed"));
const StrategySimPage = lazy(() => import("./pages/ai-analyst-strategy-sim"));
const AltUniversePage = lazy(() => import("./pages/ai-analyst-alt-universe"));
const OppositionMapPage = lazy(() => import("./pages/ai-analyst-opposition-map"));
const DecisionReplayPage = lazy(() => import("./pages/ai-analyst-decision-replay"));
const SquadDnaPage = lazy(() => import("./pages/ai-analyst-squad-dna"));
const AuctionWarRoomPage = lazy(() => import("./pages/ai-analyst-auction"));
const PlayerPoolPage = lazy(() => import("./pages/ai-analyst-player-pool"));
const AuctionNexusPage = lazy(() => import("./pages/ai-analyst-auction-nexus"));
const DugoutPage = lazy(() => import("./pages/dugout"));
const ArticleDetailPage = lazy(() => import("./pages/article-detail"));
const PhotoPipelineDashboard = lazy(() => import("./pages/photo-pipeline-dashboard"));
const AuctionOperatorPage = lazy(() => import("./pages/admin-auction-operator"));
const EditorialImageReviewPage = lazy(() => import("./pages/editorial-image-review"));
const AdminAnalytics = lazy(() => import("./pages/admin-analytics"));
const AccountPage = lazy(() => import("./pages/account"));
const AboutPage = lazy(() => import("./pages/about"));
const MethodologyPage = lazy(() => import("./pages/methodology"));
const DataSourcesPage = lazy(() => import("./pages/data-sources"));
const ContactPage = lazy(() => import("./pages/contact"));
const DisclaimerPage = lazy(() => import("./pages/disclaimer"));
const PrivacyPage = lazy(() => import("./pages/privacy"));
const ScoutResultsPage = lazy(() => import("./pages/scout-results"));
const ScoutLabPage = lazy(() => import("./pages/scout-lab"));
// Scout Lab 3.0: IPL 2027 recruitment workspace over the official registry. The old pool page stays at /scout-lab/historical.
const ScoutLabWorkspace = lazy(() => import("./pages/scout-lab-workspace"));
// Phase 1: /pressurelab shows Pressure Intelligence; Scout Lab (/scout, /scout-lab) shows IPL 2026 Auctioned & Unauctioned Pool.
const ScoutHomePage = lazy(() => import("@/pages/pressure-intelligence"));
const ScoutPlayerPage = lazy(() => import("@/pages/scout-player"));
const ScoutComparePage = lazy(() => import("@/pages/scout-compare"));
const ScoutRolesPage = lazy(() => import("@/pages/scout-roles"));

// Internal pages (photo pipeline) are hidden from production builds unless
// VITE_ENABLE_ADMIN_PAGES=true is set at build time.
const ADMIN_PAGES_ENABLED =
  import.meta.env.DEV || import.meta.env.VITE_ENABLE_ADMIN_PAGES === "true";

const queryClient = new QueryClient({
  defaultOptions: { queries: { refetchOnWindowFocus: false } },
});

/** Shown while a page's chunk loads: the app background and cricket intelligence loader. */
function RouteLoading() {
  return (
    <div role="status" aria-live="polite" className="min-h-screen w-full bg-[#070c16] flex flex-col items-center justify-center p-4">
      <CricketLoader label="LOADING INTELLIGENCE…" sublabel="Initializing telemetry & match feeds" />
    </div>
  );
}

function Router() {
  return (
    <Suspense fallback={<RouteLoading />}>
    <Switch>
      {/* Root renders Home directly without internal redirect */}
      <Route path="/" component={Home} />
      <Route path="/home" component={Home} />
      {/* Beyond XI: Franchise Headquarters & Fan Arena */}
      <Route path="/dugout/articles/:slug" component={ArticleDetailPage} />
      <Route path="/articles/:slug" component={ArticleDetailPage} />
      <Route path="/dugout"><TeamOrLast /></Route>
      <Route path="/dugout/:team"><TeamOrLast /></Route>
      {/* The operator console is always routed: it shows nothing without the admin token, and every write is checked server-side. */}
      <Route path="/admin/auction-operator" component={AuctionOperatorPage} />
      {/* Internal tooling: only routed in dev builds, or when explicitly enabled. */}
      {ADMIN_PAGES_ENABLED && <Route path="/admin/photo-pipeline" component={PhotoPipelineDashboard} />}
      {ADMIN_PAGES_ENABLED && <Route path="/photo-pipeline" component={PhotoPipelineDashboard} />}
      {ADMIN_PAGES_ENABLED && <Route path="/admin/editorial-images" component={EditorialImageReviewPage} />}
      <Route path="/arena"><Redirect to="/editorials" /></Route>
      <Route path="/beyond-xi"><Redirect to="/editorials" /></Route>
      <Route path="/fan-arena"><Redirect to="/editorials" /></Route>
      {/* Franchise Editorials & Intelligence Hub */}
      <Route path="/editorials" component={IntelligencePage} />
      <Route path="/intelligence" component={IntelligencePage} />
      {/* Top-level intelligence & coverage categories */}
      <Route path="/auction" component={PulsePage} />
      <Route path="/auction-strategy"><Redirect replace to="/pulse" /></Route>
      <Route path="/mock-auction"><Redirect to="/pulse" /></Route>
      <Route path="/auction-arena"><Redirect to="/pulse" /></Route>
      <Route path="/arcade/auction-room"><Redirect to="/pulse" /></Route>
      <Route path="/auction/live"><Redirect replace to="/pulse" /></Route>
      <Route path="/tactics"><TeamOrLast view="tactics" /></Route>
      <Route path="/venues" component={() => <FeedCategoryPage params={{ category: "venues" }} />} />
      <Route path="/storylines"><Redirect replace to="/editorials" /></Route>
      <Route path="/retentions"><Redirect replace to="/pulse" /></Route>
      <Route path="/squad"><TeamOrLast /></Route>
      <Route path="/feed/ipl-2027"><Redirect replace to="/pulse" /></Route>
      <Route path="/feed/ipl-2027/retentions"><Redirect replace to="/pulse" /></Route>
      <Route path="/feed/squad"><TeamOrLast /></Route>
      <Route path="/feed/stars" component={NotFound} />
      <Route path="/feed/:category" component={FeedRedirect} />
      <Route path="/feed"><Redirect replace to="/editorials" /></Route>
      <Route path="/stats"><StatsPage /></Route>
      <Route path="/pulse" component={PulsePage} />
      {/* Pressure Lab: Global T20 Talent Intelligence */}
      <Route path="/scout"><ScoutLabWorkspace /></Route>
      <Route path="/scout-lab"><ScoutLabWorkspace /></Route>
      <Route path="/scout-lab/historical" component={ScoutLabPage} />
      <Route path="/scout/*"><LegacyPressureLink /></Route>
      <Route path="/pressurelab/results" component={ScoutResultsPage} />
      <Route path="/pressurelab" component={ScoutHomePage} />
      <Route path="/pressurelab/player/:id" component={PlayerProfilePage} />
      <Route path="/pressurelab/compare" component={ScoutComparePage} />
      <Route path="/pressurelab/roles" component={ScoutRolesPage} />

            {/* Deprecated video routes redirect to Editorials */}
      <Route path="/watch">
        <Redirect to="/editorials" />
      </Route>
      <Route path="/watch-and-analyze">
        <Redirect to="/editorials" />
      </Route>
      {/* The former /on-field/* paths, kept as redirects so anything already
          bookmarked or shared keeps working rather than 404ing. */}
      <Route path="/on-field/feed">
        <Redirect to="/editorials" />
      </Route>
      <Route path="/on-field/stats">
        <Redirect to="/stats" />
      </Route>
      <Route path="/on-field/pulse">
        <Redirect to="/pulse" />
      </Route>
      <Route path="/on-field">
        <Redirect to="/editorials" />
      </Route>
      <Route path="/match/:id" component={MatchDetailPage} />
      <Route path="/product">
        <Redirect to="/editorials?role=product" />
      </Route>
      <Route path="/revenue">
        <Redirect to="/editorials?role=business" />
      </Route>
      <Route path="/growth">
        <Redirect to="/editorials?role=growth" />
      </Route>
      <Route path="/strategy">
        <Redirect to="/editorials" />
      </Route>
      <Route path="/reports" component={ReportsPage} />
      <Route path="/blogs" component={BlogsPage} />
      <Route path="/insights">
        <Redirect to="/editorials?tab=Insights" />
      </Route>
        <Route path="/scores" component={ScoresPage} />
        <Route path="/ai-analyst/ask"><Redirect to="/editorials" /></Route>
        <Route path="/ai-analyst/weakness" component={WeaknessPage} />
        <Route path="/ai-analyst/playing-xi" component={PlayingXiPage} />
        <Route path="/ai-analyst/pressure" component={PressurePage} />
        <Route path="/ai-analyst/feed" component={InsightFeedPage} />
        <Route path="/ai-analyst/strategy-sim" component={StrategySimPage} />
        <Route path="/ai-analyst/strategy">
          <Redirect to="/ai-analyst/strategy-sim" />
        </Route>
        <Route path="/ai-analyst/alt-universe" component={AltUniversePage} />
        <Route path="/ai-analyst/opposition-map" component={toTeamPage(OppositionMapPage)} />
        <Route path="/ai-analyst/exploit-map">
          <Redirect to="/ai-analyst/opposition-map" />
        </Route>
        <Route path="/ai-analyst/decision-replay" component={DecisionReplayPage} />
        <Route path="/ai-analyst/squad-dna" component={toTeamPage(SquadDnaPage)} />
        <Route path="/ai-analyst/auction-war-room" component={AuctionNexusPage} />
        <Route path="/ai-analyst/auction-nexus" component={AuctionNexusPage} />
        <Route path="/ai-analyst/auction-valuation" component={AuctionWarRoomPage} />
        <Route path="/ai-analyst/player-pool" component={PlayerPoolPage} />
        <Route path="/ai-analyst/squad-builder" component={PlayerIntelligencePage} />
        <Route path="/squad-hq/:team"><TeamOrLast /></Route>
        <Route path="/squad-hq"><TeamOrLast /></Route>
        <Route path="/retention-room/:team" component={LegacyRetentionRoom} />
        <Route path="/retention-room" component={LegacyRetentionRoom} />
        <Route path="/ai-analyst" component={AIAnalystPage} />
        <Route path="/analyze"><Redirect replace to="/stats" /></Route>
        <Route path="/team/:code" component={TeamHubPage} />
        <Route path="/players/:slug" component={PlayerProfilePage} />
        <Route path="/venues/:slug" component={VenueProfilePage} />
        <Route path="/teams/:slug"><TeamOrLast /></Route>
        <Route path="/teams">
          <TeamOrLast />
        </Route>
        <Route path="/visualizations">
          <Redirect to="/pulse" />
        </Route>
        {/* Shop & merchandise: a commercial zone, so editorial (Getty-sourced) photos never render here. */}
        
        {SIGN_IN_OPEN ? <Route path="/account" component={AccountPage} /> : <Route path="/account"><Redirect to="/home" /></Route>}
        <Route path="/admin/analytics" component={AdminAnalytics} />
        <Route path="/about" component={AboutPage} />
        <Route path="/methodology" component={MethodologyPage} />
        <Route path="/data-sources" component={DataSourcesPage} />
        <Route path="/contact" component={ContactPage} />
        <Route path="/disclaimer" component={DisclaimerPage} />
        <Route path="/terms" component={TermsPage} />
        <Route path="/privacy" component={PrivacyPage} />
        
        
        <Route component={NotFound} />
    </Switch>
    </Suspense>
  );
}

/**
 * Automatically scrolls window to top on every route change,
 * preventing new pages from loading scrolled to the bottom/middle.
 */
function ScrollToTop() {
  const [location] = useLocation();
  const prevPathRef = useRef<string>("");

  useEffect(() => {
    if (typeof window !== "undefined") {
      const currentPath = (location || "").split("?")[0].replace(/\/+$/, "") || "/";
      if (prevPathRef.current === currentPath) {
        // Same route, only internal tab or query string changed — preserve user scroll!
        return;
      }
      prevPathRef.current = currentPath;

      if (window.location.hash) {
        const id = window.location.hash.replace("#", "");
        const el = document.getElementById(id);
        if (el) {
          el.scrollIntoView({ behavior: "smooth" });
          return;
        }
      }
      window.scrollTo({ top: 0, left: 0, behavior: "instant" });
    }
  }, [location]);

  return null;
}

/** Desktop (≥1024px) renders exactly the original tree; below that the mobile shell wraps the same routes. */
function ViewportExperience() {
  const mobile = useMobileGate();
  if (!mobile) return <><Router /><AssistantLauncher /></>;
  return <Suspense fallback={<RouteLoading />}><MobileApp legacy={<Router />} /></Suspense>;
}

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <ThemeProvider>
        <TooltipProvider>
          <TeamProvider>
            <WouterRouter base={import.meta.env.BASE_URL.replace(/\/$/, "")}>
              {/* GA4 counts one page view on load and never sees a client-side
                  route change, so page views are sent per navigation instead. */}
              <RouteHistoryTracker /><AnalyticsRouteTracker /><UsageTracker />
              <RouteMetadata />
              <LiveAuctionSync />
              <ScrollToTop />
              <ViewportExperience />
              <CricfieldSplash />
            </WouterRouter>
            <ConsentBanner />
            <Analytics />
            <Toaster />
          </TeamProvider>
        </TooltipProvider>
      </ThemeProvider>
    </QueryClientProvider>
  );
}

export default App;

