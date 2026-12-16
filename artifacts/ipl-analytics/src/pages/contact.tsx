/**
 * Contact Us — official CricField channels, enquiry categories, data corrections,
 * privacy/deletion requests and copyright/IP reporting instructions.
 */
import { useState, type ReactNode } from "react";
import { Check, Copy, ExternalLink, Mail } from "lucide-react";
import { Bullets, InLink, InfoPage, Section } from "@/components/site/info-page";
import { SITE, hasLink } from "@/lib/site-profile";

function ChannelCard({ href, label, detail }: { href: string; label: string; detail: string }) {
  const external = !href.startsWith("mailto:");
  return (
    <a
      href={href}
      {...(external ? { target: "_blank", rel: "noopener noreferrer" } : {})}
      className="flex items-center justify-between gap-3 rounded-2xl border border-white/10 bg-white/[0.03] p-4 hover:border-cyan-400/50 hover:bg-white/[0.05] transition-colors"
    >
      <span className="min-w-0">
        <span className="block font-semibold text-white">{label}</span>
        <span className="block text-sm text-slate-400 truncate">{detail}</span>
      </span>
      <span className="w-9 h-9 rounded-xl border border-white/10 bg-white/5 flex items-center justify-center shrink-0 text-cyan-300">
        {external ? <ExternalLink className="w-4 h-4" /> : <Mail className="w-4 h-4" />}
      </span>
    </a>
  );
}

const TOPICS = [
  "Feedback",
  "Statistical correction",
  "Technical support",
  "Business enquiry",
  "Copyright / IP concern",
  "Privacy request",
  "Account & data deletion",
] as const;

export default function ContactPage() {
  const [topic, setTopic] = useState<string>(TOPICS[0]);
  const [pageUrl, setPageUrl] = useState("");
  const [details, setDetails] = useState("");
  const [copied, setCopied] = useState(false);

  const channels = [
    hasLink(SITE.email) && { href: `mailto:${SITE.email}`, label: "Official Email", detail: SITE.email },
    hasLink(SITE.x) && { href: SITE.x, label: "X (Twitter)", detail: "x.com/Cricfield_in" },
    hasLink(SITE.instagram) && { href: SITE.instagram, label: "Instagram", detail: "instagram.com/cricfield.in" },
    hasLink(SITE.linkedin) && { href: SITE.linkedin, label: "LinkedIn", detail: "CricField on LinkedIn" },
  ].filter(Boolean) as { href: string; label: string; detail: string }[];

  const formattedMessage = [
    `Topic: ${topic}`,
    pageUrl.trim() ? `URL: ${pageUrl.trim()}` : null,
    details.trim() ? `Details: ${details.trim()}` : null,
  ]
    .filter(Boolean)
    .join("\n");

  const copySummary = async () => {
    try {
      await navigator.clipboard.writeText(formattedMessage);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  return (
    <InfoPage
      eyebrow="Contact Us"
      title="Get in touch with CricField"
      intro="Reach CricField through our verified channels for feedback, statistical corrections, technical support, business enquiries, privacy requests, or copyright notices."
      updated="16 December 2026"
    >
      <Section title="Verified channels">
        <div className="grid sm:grid-cols-2 gap-3">
          {channels.map((c) => (
            <ChannelCard key={c.label} {...c} />
          ))}
        </div>
        {!hasLink(SITE.email) && (
          <p className="text-xs text-slate-400">
            Direct messages on our verified X, Instagram, or LinkedIn profiles above are the active contact channels.
          </p>
        )}
      </Section>

      <Section title="What you can contact us about">
        <Bullets items={[
          <><b>Feedback &amp; technical support:</b> Report display bugs, broken links, or usability issues across desktop and mobile.</>,
          <><b>Statistical corrections:</b> Flag any discrepancy in player records, match stats, or auction figures with the page URL and expected value.</>,
          <><b>Business enquiries:</b> Collaborations, editorial enquiries, or analytical partnerships.</>,
          <><b>Privacy &amp; data deletion requests:</b> Questions about data handling, cookie preferences, or removal of any stored account data (see <InLink href="/privacy#data-deletion">Account &amp; Data Deletion</InLink>).</>,
        ]} />
      </Section>

      <Section id="copyright" title="Copyright &amp; intellectual property reporting">
        <p>If you believe material displayed on CricField infringes your copyright or trademark rights, please include all of the following in your notice so we can review and act promptly:</p>
        <Bullets items={[
          "The exact CricField URL(s) where the disputed material appears.",
          "A clear description of the copyrighted work, photograph, logo, or dataset in question.",
          "Evidence of rights ownership or authorisation to act on behalf of the rights holder.",
          "Your full name and verifiable return contact details.",
        ]} />
      </Section>

      <Section title="Prepare a structured message">
        <p className="text-sm text-slate-400">
          Use this helper to format your enquiry or rights notice, copy it to your clipboard, and send it via our verified channels{hasLink(SITE.email) ? ` or email ${SITE.email}` : ""}.
        </p>
        <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-4 space-y-3">
          <div className="grid sm:grid-cols-2 gap-3">
            <label className="block space-y-1 text-xs">
              <span className="font-semibold text-slate-300">Enquiry type</span>
              <select
                value={topic}
                onChange={(e) => setTopic(e.target.value)}
                className="w-full rounded-lg border border-white/15 bg-[#070b17] px-3 py-2 text-sm text-white"
              >
                {TOPICS.map((t) => (
                  <option key={t} value={t}>{t}</option>
                ))}
              </select>
            </label>
            <label className="block space-y-1 text-xs">
              <span className="font-semibold text-slate-300">Relevant page URL (optional)</span>
              <input
                type="url"
                value={pageUrl}
                onChange={(e) => setPageUrl(e.target.value)}
                placeholder="https://www.cricfield.in/..."
                className="w-full rounded-lg border border-white/15 bg-[#070b17] px-3 py-2 text-sm text-white"
              />
            </label>
          </div>
          <label className="block space-y-1 text-xs">
            <span className="font-semibold text-slate-300">Message / correction / rights evidence</span>
            <textarea
              rows={4}
              value={details}
              onChange={(e) => setDetails(e.target.value)}
              placeholder="Describe the correction, technical issue, privacy request, or disputed material..."
              className="w-full rounded-lg border border-white/15 bg-[#070b17] px-3 py-2 text-sm text-white"
            />
          </label>
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => void copySummary()}
              className="inline-flex items-center gap-2 rounded-lg border border-cyan-400/40 bg-cyan-500/15 px-4 py-2 text-xs font-bold text-cyan-200 hover:bg-cyan-500/25 transition-colors min-h-[40px]"
            >
              {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              {copied ? "Copied summary" : "Copy formatted message"}
            </button>
            {hasLink(SITE.email) && (
              <a
                href={`mailto:${SITE.email}?subject=${encodeURIComponent(`[CricField] ${topic}`)}&body=${encodeURIComponent(formattedMessage)}`}
                className="inline-flex items-center gap-2 rounded-lg border border-white/15 bg-white/5 px-4 py-2 text-xs font-semibold text-white hover:bg-white/10 transition-colors min-h-[40px]"
              >
                <Mail className="w-3.5 h-3.5" />
                Open in email client
              </a>
            )}
          </div>
        </div>
      </Section>

      <Section id="corrections" title="Data provenance">
        <p>Many historical scorecard figures originate from upstream datasets. See <InLink href="/data-sources">Data Sources</InLink> and <InLink href="/methodology">Methodology</InLink> for how figures are sourced and computed.</p>
      </Section>
    </InfoPage>
  );
}
