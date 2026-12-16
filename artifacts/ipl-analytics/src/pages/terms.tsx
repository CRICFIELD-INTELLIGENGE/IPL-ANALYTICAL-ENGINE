/**
 * Terms of Use — original CricField platform terms covering access,
 * analytical limitations, third-party IP, simulations and liability.
 */
import { Bullets, InLink, InfoPage, Section } from "@/components/site/info-page";

export default function TermsPage() {
  return (
    <InfoPage
      eyebrow="Legal & Privacy"
      title="Terms of Use"
      intro="These Terms of Use govern your access to and use of CricField, an independent cricket statistics, tactical analytics and franchise intelligence platform."
      updated="16 December 2026"
    >
      <Section title="Platform access &amp; permitted use">
        <p>You may access CricField for personal, informational, educational and non-commercial research purposes in accordance with these Terms and applicable law. Commercial redistribution, automated bulk scraping, or systematic extraction of CricField interfaces or underlying compilations without prior permission is prohibited.</p>
      </Section>

      <Section title="Independent analytical content">
        <p>CricField is an independent platform and is not affiliated with the IPL, BCCI, ICC, or any cricket franchise. Rankings, role tags, match simulations, recruitment priorities and price forecasts reflect independent analytical judgement rather than official league or team positions.</p>
      </Section>

      <Section title="Intellectual property &amp; third-party restrictions">
        <Bullets items={[
          "Original CricField software, user interfaces, visualisations, written analysis and editorial layouts are protected by applicable intellectual property laws.",
          "CricField does not claim ownership of third-party player photographs, franchise logos, league marks, external datasets, or embedded third-party media. Those assets belong to their respective owners and remain subject to their licences and terms.",
          "Access to CricField does not grant you any licence to copy, republish, or commercially exploit third-party photographs, logos, or licensed datasets.",
        ]} />
      </Section>

      <Section title="Statistical inaccuracies &amp; auction forecasts">
        <p>Cricket statistics, historical records, live scorecards and auction status updates may contain errors, omissions, or reporting delays. Expected hammer-price ranges, bid caps and projected squads are probabilistic estimates, not guarantees of auction outcomes. See our <InLink href="/disclaimer">Disclaimer</InLink> for full details.</p>
      </Section>

      <Section title="Mock auction simulations">
        <p>Mock auction rooms, budgets and simulated player acquisitions are interactive tools for strategy exploration. Simulated bids and rosters have no real-world legal, financial, or contractual effect.</p>
      </Section>

      <Section title="Security &amp; prohibited misuse">
        <p>You must not attempt to bypass authentication, probe or disrupt CricField servers or rate limits, inject malicious payloads, impersonate another user, or interfere with live auction operator or infrastructure endpoints.</p>
      </Section>

      <Section title="External services &amp; availability">
        <p>CricField may link to or integrate third-party services (such as hosting, analytics, advertising, or embedded media providers). CricField does not control those external services and is not responsible for their availability or practices. Platform features may be updated, suspended, or modified at any time without notice.</p>
      </Section>

      <Section title="Limitation of responsibility">
        <p>To the fullest extent permitted by applicable law, CricField is provided on an &ldquo;as is&rdquo; and &ldquo;as available&rdquo; basis without warranties of any kind. CricField is not liable for indirect, incidental, or consequential damages arising from reliance on statistics, forecasts, simulations, or temporary service interruptions.</p>
      </Section>

      <Section title="Contact &amp; updates">
        <p>We may update these Terms from time to time; the latest revision date appears at the top of this page. For questions, corrections, or rights notices, visit <InLink href="/contact">Contact Us</InLink> and review our <InLink href="/privacy">Privacy Policy</InLink>.</p>
      </Section>
    </InfoPage>
  );
}
