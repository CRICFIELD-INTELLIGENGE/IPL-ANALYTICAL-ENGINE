/**
 * Privacy Policy — reflects actual CricField data processing, consent-gated
 * Google Analytics / AdSense, Getty Images embeds, optional Supabase accounts,
 * browser-local storage, Cookie Settings (#cookie-settings) and Data Deletion
 * (#data-deletion).
 */
import { useState, useSyncExternalStore } from "react";
import { Check, Trash2 } from "lucide-react";
import { Bullets, ExtLink, InLink, InfoPage, Section } from "@/components/site/info-page";
import {
  denyConsent,
  grantConsent,
  hasAds,
  hasAnalytics,
  readConsent,
} from "@/lib/analytics";
import {
  denyEmbedConsent,
  grantEmbedConsent,
  resetEmbedConsent,
  useEmbedConsent,
} from "@/lib/embed-consent";
import { supabaseConfigured } from "@/lib/supabase";

function useGoogleConsentState() {
  return useSyncExternalStore(
    (cb) => {
      window.addEventListener("cf:ads-consent", cb);
      window.addEventListener("storage", cb);
      return () => {
        window.removeEventListener("cf:ads-consent", cb);
        window.removeEventListener("storage", cb);
      };
    },
    () => readConsent(),
    () => null,
  );
}

function CookieControls() {
  const googleConsent = useGoogleConsentState();
  const embedConsent = useEmbedConsent();
  const [cmpMessage, setCmpMessage] = useState<string | null>(null);

  const btn =
    "rounded-lg border border-white/15 bg-white/[0.04] px-3.5 py-2 text-xs font-semibold text-slate-200 transition hover:bg-white/10 min-h-[40px]";

  const openCmp = () => {
    if (typeof window !== "undefined" && typeof window.__tcfapi === "function") {
      window.__tcfapi("displayConsentUi", 2, () => {});
      setCmpMessage(null);
    } else {
      setCmpMessage("No external Consent Management Platform (CMP) dialog is currently loaded on this deployment.");
    }
  };

  return (
    <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-4 space-y-4">
      <div className="space-y-2">
        <div className="text-xs font-bold uppercase tracking-wider text-cyan-300">
          Analytics &amp; Advertising (Google Consent Mode)
        </div>
        <p className="text-sm text-slate-300">
          Current status:{" "}
          <b className="text-white">
            {googleConsent === "granted"
              ? "Allowed"
              : googleConsent === "denied"
                ? "Blocked"
                : "Not yet set (defaults to denied)"}
          </b>
          {!hasAnalytics && !hasAds && " · Google Analytics and AdSense are not active on this build."}
        </p>
        <div className="flex flex-wrap gap-2">
          <button type="button" className={btn} onClick={() => void grantConsent()}>
            Accept optional analytics &amp; ads
          </button>
          <button type="button" className={btn} onClick={denyConsent}>
            Reject optional analytics &amp; ads
          </button>
          {hasAds && (
            <button type="button" className={btn} onClick={openCmp}>
              Manage ad privacy (CMP)
            </button>
          )}
        </div>
        {cmpMessage && <p className="text-xs text-slate-400">{cmpMessage}</p>}
      </div>

      <div className="border-t border-white/10 pt-4 space-y-2">
        <div className="text-xs font-bold uppercase tracking-wider text-cyan-300">
          Third-Party Editorial Embeds (Getty Images)
        </div>
        <p className="text-sm text-slate-300">
          Embedded photos are currently{" "}
          <b className="text-white">
            {embedConsent === "granted"
              ? "allowed"
              : embedConsent === "denied"
                ? "blocked"
                : "not yet decided"}
          </b>
          .
        </p>
        <div className="flex flex-wrap gap-2">
          {embedConsent !== "granted" && (
            <button type="button" className={btn} onClick={grantEmbedConsent}>
              Allow Getty embeds
            </button>
          )}
          {embedConsent !== "denied" && (
            <button type="button" className={btn} onClick={denyEmbedConsent}>
              Block Getty embeds
            </button>
          )}
          {embedConsent !== null && (
            <button type="button" className={btn} onClick={resetEmbedConsent}>
              Reset embed choice
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

function LocalDataControls() {
  const [cleared, setCleared] = useState(false);

  const clearLocalBrowserData = () => {
    try {
      const localKeys: string[] = [];
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (k) localKeys.push(k);
      }
      for (const k of localKeys) {
        if (
          k.startsWith("cf:") ||
          k.startsWith("cf-") ||
          k.startsWith("cricfield") ||
          k.startsWith("iae:") ||
          k.startsWith("mock-auction") ||
          k.startsWith("sb-")
        ) {
          localStorage.removeItem(k);
        }
      }
      sessionStorage.clear();
      window.dispatchEvent(new Event("cf:ads-consent"));
      window.dispatchEvent(new Event("cf:embed-consent"));
      setCleared(true);
    } catch {
      setCleared(false);
    }
  };

  return (
    <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-4 space-y-3">
      <div className="text-sm text-slate-300">
        {supabaseConfigured ? (
          <p>
            Optional accounts are enabled on this deployment via Supabase. To request deletion of a server-side account profile or notification subscription, submit a request through <InLink href="/contact">Contact Us</InLink>. You can also clear all CricField browser-local preferences, consent choices and mock auction saves below.
          </p>
        ) : (
          <p>
            Public user accounts are <b className="text-white">not active</b> on this deployment, so CricField does not maintain public user account profiles on its servers. Preferences, consent choices and mock auction saves are stored locally in your browser.
          </p>
        )}
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={clearLocalBrowserData}
          className="inline-flex items-center gap-2 rounded-lg border border-rose-400/40 bg-rose-500/15 px-4 py-2 text-xs font-bold text-rose-200 hover:bg-rose-500/25 transition-colors min-h-[40px]"
        >
          {cleared ? <Check className="w-3.5 h-3.5" /> : <Trash2 className="w-3.5 h-3.5" />}
          {cleared ? "Browser-local CricField data cleared" : "Clear browser-local CricField data"}
        </button>
      </div>
    </div>
  );
}

export default function PrivacyPage() {
  return (
    <InfoPage
      eyebrow="Legal & Privacy"
      title="Privacy Policy"
      intro="This Privacy Policy explains what information CricField processes, why it is processed, which infrastructure and third-party providers may receive it, and how you can manage your choices or clear stored data."
      updated="16 December 2026"
    >
      <Section title="What CricField processes &amp; why">
        <Bullets items={[
          <><b>Hosting &amp; infrastructure logs:</b> CricField is hosted on Vercel. Standard HTTP request metadata (such as IP address, user agent, requested path and response status) may be processed in server and CDN security/access logs to deliver pages, prevent abuse and maintain reliability.</>,
          <><b>API &amp; live auction state:</b> Public analytical queries and live auction state endpoints run through CricField&apos;s API and Upstash Redis cache to serve match, player and auction data.</>,
          <><b>Article clicks &amp; usage measurements:</b> When first-party usage measurement is enabled by the user, CricField records broad feature interactions and a daily hashed browser-session token (retained up to 30 days) without search queries or account IDs.</>,
          <><b>Ask &amp; AI features:</b> Questions submitted to analytical search/AI tools are sent to the server to generate responses and are not linked to a public profile.</>,
          <><b>Browser-local storage:</b> Your selected franchise theme, colour mode, cookie/embed consent choices (<code>iae:consent:v1</code>, <code>cf:consent:embeds:v1</code>) and mock auction simulation state are saved in your browser&apos;s <code>localStorage</code> / <code>sessionStorage</code>.</>,
          <><b>Third-party image &amp; media providers:</b> Player avatars and team assets are served from configured static/CDN paths or attributed third-party embeds when permitted.</>,
        ]} />
      </Section>

      <Section id="cookie-settings" title="Cookie Settings, Analytics &amp; Google Advertising">
        <p>
          CricField supports consent-gated Google Analytics 4 and Google AdSense. By default, Google Consent Mode initialises with <code>analytics_storage</code>, <code>ad_storage</code>, <code>ad_user_data</code> and <code>ad_personalization</code> set to <code>denied</code>. Optional Google tags load only when configured and after you grant consent (and for AdSense, when a certified TCF Consent Management Platform confirms consent where required).
        </p>
        <p>
          When Google advertising or analytics is active, Google and its partners may use cookies or device identifiers. Learn more about{" "}
          <ExtLink href="https://policies.google.com/technologies/partner-sites">
            how Google uses information from sites or apps that use its services
          </ExtLink>{" "}
          and manage personalised ad settings via{" "}
          <ExtLink href="https://myadcenter.google.com/">Google My Ad Center</ExtLink>.
        </p>
        <CookieControls />
      </Section>

      <Section title="Optional accounts &amp; alerts">
        <p>
          When optional account sign-in is configured via Supabase, Supabase processes your email address and stores an authentication session in your browser. Notification preferences (when enabled) store your chosen alerts in the operations database until you unsubscribe or request removal.
        </p>
      </Section>

      <Section title="Retention, Indian privacy law &amp; user rights">
        <p>
          Browser-local data remains on your device until you clear it. First-party opted-in usage records are retained for up to 30 days. Hosting and third-party providers (such as Vercel, Google, Getty Images, or Supabase where active) retain data according to their own policies and applicable law, including India&apos;s Digital Personal Data Protection Act, 2023 (DPDP Act) and regional consent frameworks where applicable.
        </p>
        <p>
          Depending on your jurisdiction, you may request access, correction, withdrawal of consent, or deletion of personal data processed by CricField through <InLink href="/contact">Contact Us</InLink>. Note that CricField cannot directly delete logs or cookies held independently by third-party providers once consent was granted.
        </p>
      </Section>

      <Section id="data-deletion" title="Account &amp; Data Deletion">
        <LocalDataControls />
      </Section>
    </InfoPage>
  );
}
