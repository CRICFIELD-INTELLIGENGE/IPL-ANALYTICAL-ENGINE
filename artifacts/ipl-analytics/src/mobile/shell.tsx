// CRICFIELD Mobile shell: contextual top bar, bottom tabs, bottom sheets and the global search sheet.
import {
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from "react";
import { Link, useLocation } from "wouter";
import {
  ArrowLeft,
  BookOpen,
  Check,
  ChevronDown,
  Compass,
  Gamepad2,
  House,
  Search,
  Sparkles,
  UserRound,
  X,
  ChevronRight,
  Menu,
  Bell,
  Grid2X2,
  LayoutGrid,
  Shield,
  Radio,
  Trophy,
  Zap,
} from "lucide-react";
import {
  useTeamTheme,
  TEAM_REGISTRY,
  TEAM_CODE_TO_SLUG,
  type TeamCode,
} from "@/lib/team-context";
import { searchPlayers, type PlayerSearchHit } from "@/lib/discovery-api";
import { playerSlug } from "@/lib/aggregates";
import { CricfieldLogo } from "@/components/cricfield-logo";
import { HUB_EVENTS } from "@/lib/ipl-2027";
import { ThemeToggle } from "@/components/theme-toggle";
import { readCampaignOverride } from "@/lib/auction-campaign";

export const CAMPAIGN_TABS: {
  href: string;
  label: string;
  icon: typeof House;
  match: (p: string) => boolean;
  color: string;
  cls?: string;
}[] = [
  {
    href: "/home",
    label: "Home",
    icon: House,
    color: "#ff8c00",
    match: (p: string) => p === "/" || p === "/home",
  },
  {
    href: "/editorials",
    label: "Stories",
    icon: BookOpen,
    color: "#38bdf8",
    match: (p: string) => /^\/(editorials|intelligence|storylines|dugout\/articles|articles)/.test(p),
  },
  {
    href: "/pulse",
    label: "Auction",
    icon: Radio,
    color: "#f59e0b",
    cls: "cfm-tab--featured",
    match: (p: string) => /^\/(pulse|auction)(?:\/|$)/.test(p) || p === "/visualizations",
  },
  {
    href: "/teams",
    label: "Teams",
    icon: Shield,
    color: "#10b981",
    match: (p: string) => /^\/(teams|dugout|squad-hq|retention-room)/.test(p),
  },
  {
    href: "/discover",
    label: "More",
    icon: LayoutGrid,
    color: "#f54888",
    match: (p: string) =>
      /^\/(discover|more|stats|players|scores|match|scout|auction-strategy|pressurelab|feed|venues|tactics|account|about|terms|privacy|contact|reports|blogs|ai-analyst)/.test(
        p,
      ),
  },
];

export const TABS: {
  href: string;
  label: string;
  icon: typeof House;
  match: (p: string) => boolean;
  color: string;
  cls?: string;
}[] = [
  {
    href: "/home",
    label: "Home",
    icon: House,
    color: "#ff8c00",
    match: (p: string) => p === "/" || p === "/home",
  },
  {
    href: "/stats",
    label: "Stats",
    icon: Grid2X2,
    color: "#e0b115",
    match: (p: string) => /^\/(stats|players)/.test(p),
  },
  {
    href: "/pulse",
    label: "Auction",
    icon: Radio,
    color: "#f59e0b",
    cls: "cfm-tab--featured",
    match: (p: string) => /^\/(pulse|auction)(?:\/|$)/.test(p) || p === "/visualizations",
  },
  {
    href: "/scores",
    label: "Scores",
    icon: Trophy,
    color: "#10b981",
    match: (p: string) => /^\/(scores|match)/.test(p),
  },
  {
    href: "/discover",
    label: "More",
    icon: LayoutGrid,
    color: "#f54888",
    match: (p: string) =>
      /^\/(discover|more|scout|auction-strategy|dugout|teams|pressurelab|editorials|intelligence|storylines|feed|venues|squad-hq|retention-room|tactics|account|about|terms|privacy|contact|reports|blogs|ai-analyst)/.test(
        p,
      ),
  },
];
const TITLES: [RegExp, string][] = [
  [/^\/auction-strategy/, "Auction Strategy"],
  [/^\/auction/, "Auction"],
  [/^\/scout(?:-lab)?(?:\/|$)/, "Scout Lab"],
  [/^\/discover/, "More"],
  [/^\/more/, "More"],
  [/^\/stats/, "Stats"],
  [/^\/pressurelab\/player/, "Scout Report"],
  [/^\/pressurelab\/compare/, "Compare"],
  [/^\/pressurelab/, "Pressure Lab"],
  [/^\/players\//, "Player"],
  [/^\/teams\/?$/, "Teams"],
  [/^\/teams\//, "Franchise"],
  [/^\/ai-analyst\/auction-war-room/, "Auction Valuation"],
  [/^\/ai-analyst\/squad-builder/, "Squad Builder"],
  [/^\/ai-analyst/, "Decision Intelligence"],
  [/^\/squad-hq/, "Squad HQ"],
  [/^\/retention-room/, "Squad HQ"],
  [/^\/reports/, "Journal"],
  [/^\/(dugout\/articles|articles)\//, "Story"],
  [/^\/dugout\/./, "Franchise Hub"],
  [/^\/dugout/, "Dugout"],
  [/^\/account/, "My Account"],
  [/^\/feed\/storylines/, "Editorials"],
  [/^\/feed/, "Feed"],
  [/^\/storylines/, "Editorials"],
  [/^\/editorials/, "Editorials"],
  [/^\/intelligence/, "Editorials"],
  [/^\/scores/, "Scores"],
  [/^\/match\//, "Match"],
  [/^\/venues\//, "Venue"],
  [/^\/tactics/, "Match Lab"],
  [/^\/pulse/, "Auction"],
  [/^\/blogs/, "Blogs"],
];
const ROOTS = new Set([
  "/",
  "/home",
  "/stats",
  "/auction",
  "/discover",
  "/more",
]);

export function MobileNavTeamPanel({ onClose }: { onClose: () => void }) {
  const { selectedTeam, allTeams, setSelectedTeam, clearTeam } = useTeamTheme();

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const clearFranchiseQuery = () => {
    const params = new URLSearchParams(window.location.search);
    if (params.has("franchise")) {
      params.delete("franchise");
      const q = params.toString();
      window.history.replaceState(null, "", q ? `${window.location.pathname}?${q}` : window.location.pathname);
      window.dispatchEvent(new PopStateEvent("popstate"));
    }
  };

  return (
    <>
      <div className="cfm-team-drop-backdrop" onClick={onClose} />
      <div
        className="cfm-team-drop"
        role="dialog"
        aria-label="Choose franchise theme"
      >
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", fontSize: 11, fontFamily: "var(--m-mono)", textTransform: "uppercase", letterSpacing: "0.08em", color: "var(--m-muted)" }}>
          <span>Select Franchise</span>
          <button
            type="button"
            aria-label="Close franchise selector"
            onClick={onClose}
            style={{ background: "transparent", border: 0, color: "var(--m-muted)", display: "grid", placeItems: "center", width: 24, height: 24 }}
          >
            <X size={15} />
          </button>
        </div>

        <button
          type="button"
          className="cfm-team-drop-all"
          aria-pressed={!selectedTeam}
          onClick={() => {
            clearTeam();
            clearFranchiseQuery();
            onClose();
          }}
        >
          <span style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
            <Shield size={14} style={{ color: "var(--m-accent)" }} />
            <span>ALL · Neutral IPL View</span>
          </span>
          {!selectedTeam && <Check size={14} style={{ color: "var(--m-accent)" }} />}
        </button>

        <div className="cfm-team-drop-grid" role="group" aria-label="IPL franchises">
          {allTeams.map((t) => {
            const active = selectedTeam === t.id;
            return (
              <button
                key={t.id}
                type="button"
                className="cfm-team-drop-item"
                aria-label={t.name}
                aria-pressed={active}
                onClick={() => {
                  setSelectedTeam(t.id);
                  clearFranchiseQuery();
                  onClose();
                }}
                style={
                  active
                    ? {
                        borderColor: t.accent,
                        backgroundColor: `${t.accent}24`,
                        boxShadow: `0 4px 12px -4px ${t.accent}66`,
                      }
                    : undefined
                }
              >
                <img src={t.logoImg} alt="" />
                <span>{t.shortName}</span>
              </button>
            );
          })}
        </div>
      </div>
    </>
  );
}

export function TopBar() {
  const [location] = useLocation();
  const path = location.split("?")[0];
  const { theme } = useTeamTheme();
  const [search, setSearch] = useState(false);
  const [teamMenu, setTeamMenu] = useState(false);
  const [alerts, setAlerts] = useState(false);
  const title = TITLES.find(([re]) => re.test(path))?.[1];
  const root = ROOTS.has(path);
  const onNotifications =
    path.startsWith("/account") &&
    typeof window !== "undefined" &&
    new URLSearchParams(window.location.search).get("tab")?.toLowerCase() === "notifications";
  return (
    <>
      <header className={`cfm-top ${root ? "cfm-top-root" : ""}`}>
        {!root ? (
          <button
            type="button"
            className="cfm-icon"
            aria-label="Back"
            onClick={() =>
              window.history.length > 1
                ? window.history.back()
                : (window.location.href = "/home")
            }
          >
            <ArrowLeft size={22} />
          </button>
        ) : null}
        <div
          className="cfm-top-title"
          style={root ? { minWidth: 0, paddingLeft: 4 } : undefined}
        >
          {root ? (
            <Link href="/home" aria-label="CRICFIELD home" className="cfm-logo">
              <CricfieldLogo
                variant="wordmark"
                asLink={false}
                accentColor={theme?.accent ?? "#ffda7c"}
                className="cfm-brand-art"
              />
            </Link>
          ) : (
            <strong>{title ?? "CRICFIELD"}</strong>
          )}
        </div>
        <div className="cfm-top-actions items-center">
          <ThemeToggle />
          <button
            type="button"
            className="cfm-icon"
            aria-label="Search players and teams"
            onClick={() => {
              setTeamMenu(false);
              setSearch(true);
            }}
          >
            <Search size={19} />
          </button>
          <button
            type="button"
            className="cfm-icon relative"
            aria-label="Notifications"
            aria-expanded={alerts}
            style={onNotifications || alerts ? { color: "var(--m-accent)" } : undefined}
            onClick={() => {
              setSearch(false);
              setTeamMenu(false);
              setAlerts(true);
            }}
          >
            <Bell size={19} />
            <span className="absolute top-2 right-2 w-2 h-2 rounded-full bg-amber-400 ring-2 ring-[#020617]" />
          </button>
          <button
            type="button"
            className="cfm-nav-team"
            aria-label={`Choose franchise. Current: ${theme?.name ?? "ALL"}`}
            aria-expanded={teamMenu}
            aria-haspopup="dialog"
            onClick={() => {
              setSearch(false);
              setTeamMenu((v) => !v);
            }}
            style={
              theme
                ? {
                    borderColor: `${theme.accent}70`,
                    backgroundColor: `${theme.accent}20`,
                  }
                : undefined
            }
          >
            {theme ? (
              <img src={theme.logoImg} alt="" className="cfm-nav-team-crest" />
            ) : (
              <Shield size={13} style={{ color: "var(--m-accent)" }} />
            )}
            <span>{theme ? theme.shortName : "ALL"}</span>
            <ChevronDown
              size={11}
              style={{
                transform: teamMenu ? "rotate(180deg)" : "rotate(0deg)",
                transition: "transform 0.18s ease",
                opacity: 0.75,
              }}
            />
          </button>
          <Link
            href="/account"
            className="cfm-icon"
            aria-label="Account"
          >
            <UserRound size={19} />
          </Link>
        </div>
      </header>
      {teamMenu && <MobileNavTeamPanel onClose={() => setTeamMenu(false)} />}
      {search && <SearchSheet onClose={() => setSearch(false)} />}
      {alerts && <AlertsSheet onClose={() => setAlerts(false)} />}
    </>
  );
}

/** Latest sourced IPL 2027 desk updates; alert settings stay on the account page. */
function AlertsSheet({ onClose }: { onClose: () => void }) {
  const items = HUB_EVENTS.filter((e) => e.date).slice().sort((a, b) => b.date!.localeCompare(a.date!));
  return (
    <Sheet title="Notifications" onClose={onClose}>
      <ul style={{ listStyle: "none", padding: 0, margin: "8px 0 0", display: "grid", gap: 8 }}>
        {items.map((e) => (
          <li key={e.id} style={{ border: "1px solid rgba(255,255,255,0.1)", borderRadius: 12, padding: "10px 12px" }}>
            <div style={{ display: "flex", justifyContent: "space-between", gap: 8, fontSize: 13, fontWeight: 800 }}>
              <span>{e.title}</span>
              <span style={{ fontSize: 11, opacity: 0.6, whiteSpace: "nowrap" }}>{e.date}</span>
            </div>
            <p style={{ margin: "4px 0 0", fontSize: 12, opacity: 0.75 }}>{e.note}</p>
          </li>
        ))}
      </ul>
      <Link href="/account?tab=notifications" onClick={onClose} style={{ display: "block", marginTop: 12, fontSize: 12, fontWeight: 700, color: "var(--m-accent)" }}>
        Manage alerts →
      </Link>
    </Sheet>
  );
}

export function BottomTabs() {
  const [location] = useLocation();
  const path = location.split("?")[0];
  const rawId = useId();
  const clipId = `cfm-menu-clip-${rawId.replace(/[^a-zA-Z0-9_-]/g, "")}`;
  const navRef = useRef<HTMLElement>(null);
  const borderRef = useRef<HTMLDivElement>(null);
  const itemRefs = useRef<(HTMLAnchorElement | null)[]>([]);
  const mountedRef = useRef(false);

  const activeTabs = TABS;
  const activeIndex = activeTabs.findIndex((t) => t.match(path));
  const [hintDismissed, setHintDismissed] = useState(() => {
    try { return sessionStorage.getItem("cf-auction-nav-hint") === "1"; } catch { return false; }
  });
  const showAuctionHint = !hintDismissed && (path === "/" || path === "/home");
  const dismissHint = () => {
    setHintDismissed(true);
    try { sessionStorage.setItem("cf-auction-nav-hint", "1"); } catch { /* ignore */ }
  };

  useLayoutEffect(() => {
    const nav = navRef.current;
    const border = borderRef.current;
    const activeEl = activeIndex >= 0 ? itemRefs.current[activeIndex] : null;
    if (!nav || !border || !activeEl) return;

    const positionBorder = (instant: boolean) => {
      if (instant) {
        nav.style.setProperty("--timeOut", "none");
      } else {
        nav.style.removeProperty("--timeOut");
      }
      const navRect = nav.getBoundingClientRect();
      const itemRect = activeEl.getBoundingClientRect();
      const left = Math.round(
        itemRect.left -
          navRect.left -
          (border.offsetWidth - itemRect.width) / 2,
      );
      border.style.transform = `translate3d(${left}px, 0, 0)`;
    };

    // Place synchronously without a slide-from-left flash on first mount; animate smoothly on tab switches.
    positionBorder(!mountedRef.current);
    mountedRef.current = true;

    const onResize = () => positionBorder(true);
    window.addEventListener("resize", onResize);
    window.visualViewport?.addEventListener("resize", onResize);
    const ro =
      typeof ResizeObserver !== "undefined"
        ? new ResizeObserver(onResize)
        : null;
    ro?.observe(nav);
    ro?.observe(border);
    return () => {
      window.removeEventListener("resize", onResize);
      window.visualViewport?.removeEventListener("resize", onResize);
      ro?.disconnect();
    };
  }, [activeIndex, path]);

  return (
    <nav
      ref={navRef}
      className={`cfm-tabs ${activeIndex < 0 ? "cfm-tabs--none" : ""}`}
      style={{ "--mobile-tab-count": activeTabs.length } as CSSProperties}
      aria-label="CRICFIELD sections"
    >
      <div className="cfm-tabs-notch-clip" aria-hidden="true">
        <div
          ref={borderRef}
          className="cfm-menu__border"
          style={{ clipPath: `url(#${clipId})` }}
        />
      </div>

      {showAuctionHint && (
        <div
          style={{
            position: "absolute",
            left: "50%",
            bottom: "calc(100% + 10px)",
            transform: "translateX(-50%)",
            zIndex: 50,
            pointerEvents: "auto",
          }}
        >
          <Link
            href="/pulse"
            onClick={dismissHint}
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: 6,
              padding: "6px 12px",
              borderRadius: 999,
              background: "linear-gradient(135deg, #7c3aed, #4f46e5)",
              border: "1px solid rgba(251, 191, 36, 0.7)",
              color: "#ffffff",
              fontSize: 11,
              fontWeight: 800,
              whiteSpace: "nowrap",
              boxShadow: "0 8px 24px rgba(79, 70, 229, 0.45)",
            }}
          >
            <span>Explore Live Auction</span>
            <span aria-hidden="true" style={{ color: "#fbbf24", fontSize: 13, lineHeight: 1 }}>↓</span>
          </Link>
        </div>
      )}

      {activeTabs.map((t, index) => {
        const on = index === activeIndex;
        return (
          <Link
            key={t.href}
            ref={(el: HTMLAnchorElement | null) => {
              itemRefs.current[index] = el;
            }}
            href={t.href}
            className={`cfm-tab ${on ? "active" : ""} ${t.cls ?? ""}`}
            style={{ "--bgColorItem": t.color } as CSSProperties}
            aria-current={on ? "page" : undefined}
          >
            <span className="cfm-tab-orb" aria-hidden="true">
              <t.icon className="cfm-tab-icon" />
            </span>
            <span className="cfm-tab-label">{t.label}</span>
          </Link>
        );
      })}

      <div className="cfm-svg-container" aria-hidden="true">
        <svg viewBox="0 0 202.9 45.5" focusable="false">
          <clipPath
            id={clipId}
            clipPathUnits="objectBoundingBox"
            transform="scale(0.0049285362247413 0.021978021978022)"
          >
            <path d="M6.7,45.5c5.7,0.1,14.1-0.4,23.3-4c5.7-2.3,9.9-5,18.1-10.5c10.7-7.1,11.8-9.2,20.6-14.3c5-2.9,9.2-5.2,15.2-7 c7.1-2.1,13.3-2.3,17.6-2.1c4.2-0.2,10.5,0.1,17.6,2.1c6.1,1.8,10.2,4.1,15.2,7c8.8,5,9.9,7.1,20.6,14.3c8.3,5.5,12.4,8.2,18.1,10.5 c9.2,3.6,17.6,4.2,23.3,4H6.7z" />
          </clipPath>
        </svg>
      </div>
    </nav>
  );
}

/** Accessible bottom sheet: focus moves in, Escape and the backdrop close it, focus returns to the opener. */
export function Sheet({
  title,
  onClose,
  children,
}: {
  title: string;
  onClose: () => void;
  children: ReactNode;
}) {
  const id = useId();
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    ref.current?.querySelector<HTMLElement>("input,button,a,select")?.focus();
    const k = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", k);
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", k);
      document.body.style.overflow = "";
      opener?.focus?.();
    };
  }, [onClose]);
  return (
    <>
      <div className="cfm-sheet-backdrop" onClick={onClose} />
      <div
        className="cfm-sheet"
        role="dialog"
        aria-modal="true"
        aria-labelledby={id}
        ref={ref}
      >
        <div className="cfm-sheet-grip" aria-hidden="true" />
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
          }}
        >
          <h2 id={id}>{title}</h2>
          <button
            type="button"
            className="cfm-icon"
            aria-label="Close"
            onClick={onClose}
          >
            <X size={20} />
          </button>
        </div>
        {children}
      </div>
    </>
  );
}

const FEATURES = [
  ["Stats", "/stats", "/feed"],
  ["Pressure Lab", "/pressurelab"],
  ["Retention Room", "/retention-room"],
  ["Auction Valuation", "/ai-analyst/auction-war-room"],
  ["Squad Builder", "/ai-analyst/squad-builder"],
  ["Journal", "/reports"],
  ["Editorials", "/editorials"],
  ["Scores", "/scores"],
] as const;

export function SearchSheet({ onClose }: { onClose: () => void }) {
  const [q, setQ] = useState("");
  const [hits, setHits] = useState<PlayerSearchHit[]>([]);
  const [state, setState] = useState<"idle" | "loading" | "error">("idle");
  const [, go] = useLocation();
  useEffect(() => {
    const term = q.trim();
    if (term.length < 2) {
      setHits([]);
      setState("idle");
      return;
    }
    let live = true;
    setState("loading");
    const t = setTimeout(() => {
      searchPlayers(term)
        .then((h) => {
          if (live) {
            setHits(h.slice(0, 12));
            setState("idle");
          }
        })
        .catch(() => live && setState("error"));
    }, 180);
    return () => {
      live = false;
      clearTimeout(t);
    };
  }, [q]);
  const term = q.trim().toLowerCase();
  const teams = term
    ? Object.values(TEAM_REGISTRY).filter((t) =>
        `${t.name} ${t.shortName} ${t.city}`.toLowerCase().includes(term),
      )
    : [];
  const features = term
    ? FEATURES.filter(([l]) => l.toLowerCase().includes(term))
    : [];
  const open = (href: string) => {
    onClose();
    go(href);
  };
  return (
    <Sheet title="Search" onClose={onClose}>
      <input
        className="md-search"
        style={{ margin: 0, width: "100%", color: "var(--m-ivory)" }}
        type="search"
        inputMode="search"
        autoComplete="off"
        placeholder="Players, franchises, features"
        aria-label="Search players, franchises and features"
        value={q}
        onChange={(e) => setQ(e.target.value)}
      />
      {state === "loading" && (
        <p className="cfm-small" role="status">
          Searching the player registry…
        </p>
      )}
      {state === "error" && (
        <p className="cfm-small" role="alert">
          Search is unavailable right now. Check your connection and try again.
        </p>
      )}
      <ul className="md-results" style={{ margin: "10px 0 0" }}>
        {teams.map((t) => (
          <li key={t.id}>
            <a
              href={`/teams/${TEAM_CODE_TO_SLUG[t.id as TeamCode]}`}
              onClick={(e) => {
                e.preventDefault();
                open(`/teams/${TEAM_CODE_TO_SLUG[t.id as TeamCode]}`);
              }}
            >
              <span>
                <strong>{t.name}</strong>
                <br />
                <small>Franchise · {t.city}</small>
              </span>
              <ChevronRight size={18} />
            </a>
          </li>
        ))}
        {features.map(([l, h]) => (
          <li key={h}>
            <a
              href={h}
              onClick={(e) => {
                e.preventDefault();
                open(h);
              }}
            >
              <span>
                <strong>{l}</strong>
                <br />
                <small>Feature</small>
              </span>
              <ChevronRight size={18} />
            </a>
          </li>
        ))}
        {hits.map((p) => {
          const href = `/players/${playerSlug(p.fullName ?? p.name)}`;
          return (
            <li key={p.playerId}>
              <a
                href={href}
                onClick={(e) => {
                  e.preventDefault();
                  open(href);
                }}
              >
                <span>
                  <strong>{p.fullName ?? p.name}</strong>
                  <br />
                  <small>
                    {[
                      p.country,
                      `${p.matches} matches`,
                      p.lastSeason ? `last season ${p.lastSeason}` : null,
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </small>
                </span>
                <ChevronRight size={18} />
              </a>
            </li>
          );
        })}
      </ul>
      {term.length >= 2 &&
        state === "idle" &&
        !hits.length &&
        !teams.length &&
        !features.length && <p className="cfm-small">No matches for “{q}”.</p>}
    </Sheet>
  );
}

export function Loading({ rows = 3, h = 64 }: { rows?: number; h?: number }) {
  return (
    <div
      className="cfm-pad"
      role="status"
      aria-label="Loading"
      style={{ display: "grid", gap: 10, paddingTop: 16 }}
    >
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="cfm-skel" style={{ height: h }} />
      ))}
    </div>
  );
}
export function ErrorBox({
  message,
  onRetry,
}: {
  message: string;
  onRetry?: () => void;
}) {
  return (
    <div className="cfm-error" role="alert">
      <span>{message}</span>
      {onRetry && (
        <button type="button" className="cfm-chip" onClick={onRetry}>
          Retry
        </button>
      )}
    </div>
  );
}
export function SectionHead({
  kicker,
  title,
  more,
}: {
  kicker?: string;
  title: string;
  more?: [string, string];
}) {
  return (
    <div className="cfm-section-head">
      <div>
        {kicker && <div className="cfm-kicker">{kicker}</div>}
        <h2 className="cfm-h2">{title}</h2>
      </div>
      {more && (
        <Link href={more[1]} className="cfm-more">
          {more[0]} →
        </Link>
      )}
    </div>
  );
}
