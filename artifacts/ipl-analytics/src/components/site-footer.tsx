import { Link } from "wouter";
import { SITE, hasLink } from "@/lib/site-profile";
import CricFieldLogo from "@/components/CricFieldLogo";
import { useTeamTheme } from "@/lib/team-context";
import { FRANCHISE_THEMES } from "@/lib/franchiseColors";
import "./site-footer.css";

const sections = [
  {
    title: "Information",
    links: [
      ["About Us", "/about"],
      ["Contact Us", "/contact"],
      ["Methodology", "/methodology"],
      ["Data Sources", "/data-sources"],
      ["Sitemap", "/sitemap.xml"],
    ],
  },
  {
    title: "Legal & Privacy",
    links: [
      ["Privacy Policy", "/privacy"],
      ["Terms of Use", "/terms"],
      ["Cookie Settings", "/privacy#cookie-settings"],
      ["Disclaimer", "/disclaimer"],
      ["Account & Data Deletion", "/privacy#data-deletion"],
    ],
  },
] as const;

function XIcon() {
  return (
    <svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor" aria-hidden="true">
      <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
    </svg>
  );
}

function InstagramIcon() {
  return (
    <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect width="20" height="20" x="2" y="2" rx="5" ry="5" />
      <path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z" />
      <line x1="17.5" x2="17.51" y1="6.5" y2="6.5" />
    </svg>
  );
}

function LinkedInIcon() {
  return (
    <svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor" aria-hidden="true">
      <path d="M19 3a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h14m-.5 15.5v-5.3a3.26 3.26 0 0 0-3.26-3.26c-.85 0-1.84.52-2.28 1.3v-1.11h-2.79v8.37h2.79v-4.93c0-.77.62-1.4 1.39-1.4a1.4 1.4 0 0 1 1.4 1.4v4.93h2.75M6.88 8.56a1.68 1.68 0 0 0 1.68-1.68c0-.93-.75-1.69-1.68-1.69a1.69 1.69 0 0 0-1.69 1.69c0 .93.76 1.68 1.69 1.68m1.39 9.94v-8.37H5.5v8.37h2.77z" />
    </svg>
  );
}

const socialProfiles = [
  { name: "X", url: SITE.x, icon: <XIcon /> },
  { name: "Instagram", url: SITE.instagram, icon: <InstagramIcon /> },
  { name: "LinkedIn", url: SITE.linkedin, icon: <LinkedInIcon /> },
];

export function SiteFooter() {
  const { selectedTeam } = useTeamTheme();
  const accentColor = (FRANCHISE_THEMES[selectedTeam?.toLowerCase() ?? "default"] ?? FRANCHISE_THEMES.default).primary;

  return (
    <footer className="cricfield-footer cf-footer-utility">
      <div className="cf-footer-container max-w-6xl mx-auto px-4 sm:px-6 pt-8">
        <div className="cf-footer-grid">
          {/* Brand Introduction */}
          <div className="cf-footer-brand">
            <div className="flex items-center gap-2.5">
              <CricFieldLogo variant="compact" accentColor={accentColor} />
            </div>
            <p className="cf-footer-tagline">{SITE.tagline}</p>
            {hasLink(SITE.email) && (
              <a href={`mailto:${SITE.email}`} className="cf-footer-email">
                {SITE.email}
              </a>
            )}
          </div>

          {/* Information & Legal Columns */}
          <div className="cf-footer-columns">
            {sections.map((section) => (
              <nav key={section.title} aria-label={section.title}>
                <h3>{section.title}</h3>
                <ul>
                  {section.links.map(([label, href]) => (
                    <li key={label}>
                      {href === "/sitemap.xml" ? (
                        <a href={`${import.meta.env.BASE_URL}sitemap.xml`}>{label}</a>
                      ) : (
                        <Link href={href}>{label}</Link>
                      )}
                    </li>
                  ))}
                </ul>
              </nav>
            ))}
          </div>

          {/* Follow CricField */}
          <nav aria-label="Follow CricField" className="cf-footer-social-col">
            <h3>Follow CricField</h3>
            <ul className="cf-social-icon-row">
              {socialProfiles.map((profile) => (
                <li key={profile.name}>
                  <a
                    href={profile.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="cf-social-pill"
                    aria-label={`${profile.name} (opens in new tab)`}
                    title={profile.name}
                  >
                    {profile.icon}
                    <span className="cf-social-label">{profile.name}</span>
                  </a>
                </li>
              ))}
            </ul>
          </nav>
        </div>

        {/* Disclaimer & Copyright */}
        <div className="cf-footer-bottom">
          <p className="cf-footer-disclaimer">
            CricField is an independent platform and is not affiliated with the IPL, BCCI, ICC or any cricket franchise. Third-party trademarks and intellectual property belong to their respective owners.
          </p>
          <p className="cf-footer-copyright">
            © {new Date().getFullYear()} CricField. All rights reserved.
          </p>
        </div>
      </div>
    </footer>
  );
}
