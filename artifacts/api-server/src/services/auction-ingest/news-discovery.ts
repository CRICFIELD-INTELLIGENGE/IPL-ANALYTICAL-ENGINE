// Read-only news discovery for the live auction tracker. Pulls headlines (title, link, publisher, date only; never
// article bodies) from Google News and publisher RSS feeds and proposes transaction CANDIDATES for an operator to confirm. This module never
// calls ingest() and never writes to a ledger; a news report is tier 3 and is never independent verification.
import { getRegistry } from "../auction-2027/registry";
import { normName } from "../intelligence/identity";
import { TEAMS } from "../auction-plan/plan";

export interface NewsItem { title: string; link: string; source: string | null; publishedAt: string | null }
export interface TransactionCandidate {
  kind: "sold" | "unsold"; srNo: number; player: string; team: string | null; priceLakh: number | null; title: string; link: string; source: string | null; publishedAt: string | null;
  tier: 3; status: "awaiting_confirmation"; corroboratingSources: string[]; independentlyVerified: false;
  /** "Media-reported" once two differently named publishers carry the same facts; still not verified, still never auto-applied. */
  label: "Media-reported" | "Awaiting confirmation";
}

const ENT: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" };
const decode = (s: string) => s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e: string) => {
  if (e[0] === "#") { const n = e[1]!.toLowerCase() === "x" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10); return Number.isFinite(n) && n > 0 && n < 0x110000 ? String.fromCodePoint(n) : m; }
  return ENT[e.toLowerCase()] ?? m;
});
const text = (s: string) => decode(s.replace(/^\s*<!\[CDATA\[([\s\S]*?)\]\]>\s*$/, "$1")).replace(/\s+/g, " ").trim();
const tag = (block: string, name: string) => { const m = new RegExp(`<${name}(?:\\s[^>]*)?>([\\s\\S]*?)</${name}>`, "i").exec(block); return m ? text(m[1]!) : null; };

export function parseGoogleNewsRss(xml: string, publisher: string | null = null): NewsItem[] {
  const out: NewsItem[] = [];
  for (const m of xml.matchAll(/<item(?:\s[^>]*)?>([\s\S]*?)<\/item>/gi)) {
    const b = m[1]!, source = tag(b, "source") || publisher, link = tag(b, "link");
    let title = tag(b, "title");
    if (!title || !link || !/^https?:\/\//i.test(link)) continue;
    // Google appends " - Publisher" to every headline.
    if (source && title.endsWith(` - ${source}`)) title = title.slice(0, -(source.length + 3)).trim();
    if (!title) continue;
    const d = tag(b, "pubDate"), t = d ? new Date(d).getTime() : NaN;
    out.push({ title, link, source, publishedAt: Number.isNaN(t) ? null : new Date(t).toISOString() });
  }
  return out;
}

// ---- candidate extraction (deliberately conservative) -------------------------------------------------------------
const TEAM_NAMES: Record<string, string> = {
  "chennai super kings": "CSK", "delhi capitals": "DC", "gujarat titans": "GT", "kolkata knight riders": "KKR", "lucknow super giants": "LSG",
  "mumbai indians": "MI", "punjab kings": "PBKS", "royal challengers bengaluru": "RCB", "royal challengers bangalore": "RCB",
  "rajasthan royals": "RR", "sunrisers hyderabad": "SRH",
};
const REJECT = /\?|\b(eyes?|eyeing|targets?|targeting|likely|could|may|might|interested|interest|bid for|bids? for|rumou?rs?|predict\w*|expected|set to|plans? to|hopes?|want|wants)\b/i;
const UNSOLD = /\b(goes unsold|went unsold|remains unsold|returns unsold)\b/i;
// Historical references: another season's year, or wording that points at a past auction.
const PAST = /\b20(0\d|1\d|2[0-6])\b|\b(last|previous) (year|season|auction)\b|\bflashback\b|\brevisit/i;
const SALE = /\b(sold to|bought by|snapped up by|bags|roped in by|acquired by|joins)\b/i;
const PRICE = /(?:₹|\brs\.?|\binr)\s*(\d+(?:\.\d+)?)\s*(crore|cr|lakh|lakhs)\b/gi;

const teamsIn = (title: string): Set<string> => {
  const found = new Set<string>(), n = ` ${normName(title)} `;
  for (const [full, code] of Object.entries(TEAM_NAMES)) if (n.includes(` ${full} `)) found.add(code);
  const stripped = title.replace(/chennai super kings|delhi capitals|gujarat titans|kolkata knight riders|lucknow super giants|mumbai indians|punjab kings|royal challengers (?:bengaluru|bangalore)|rajasthan royals|sunrisers hyderabad/gi, " ");
  for (const t of TEAMS) if (new RegExp(`(?<![A-Za-z])${t}(?![A-Za-z])`).test(stripped)) found.add(t); // codes are case-sensitive
  return found;
};

export function extractCandidates(items: NewsItem[]): TransactionCandidate[] {
  const reg = getRegistry();
  if (!reg) return [];
  const names = reg.players.map((p) => ({ p, n: ` ${normName(p.displayName)} ` })).filter((x) => x.n.trim().includes(" "));
  const merged = new Map<string, TransactionCandidate>();
  for (const it of items) {
    const unsold = UNSOLD.test(it.title);
    if (REJECT.test(it.title) || PAST.test(it.title) || (!unsold && !SALE.test(it.title))) continue;
    const n = ` ${normName(it.title)} `;
    const hit = new Set(names.filter((x) => n.includes(x.n)).map((x) => x.p.listSrNo));
    if (hit.size !== 1) continue;
    const teams = teamsIn(it.title);
    if (!unsold && teams.size !== 1) continue;
    const prices = new Set([...it.title.matchAll(PRICE)].map((m) => Math.round(parseFloat(m[1]!) * (m[2]!.toLowerCase().startsWith("c") ? 100 : 1))));
    if (!unsold && prices.size !== 1) continue;
    const priceLakh = unsold ? null : [...prices][0]!, team = unsold ? null : [...teams][0]!, srNo = [...hit][0]!;
    if (priceLakh != null && !(priceLakh > 0)) continue;
    const key = `${srNo}|${team}|${priceLakh}`, ex = merged.get(key);
    if (ex) {
      if (it.source && !ex.corroboratingSources.includes(it.source)) ex.corroboratingSources.push(it.source);
      if (ex.corroboratingSources.length > 1) ex.label = "Media-reported";
      continue;
    }
    merged.set(key, {
      kind: unsold ? "unsold" : "sold", label: "Awaiting confirmation", srNo, player: reg.players.find((p) => p.listSrNo === srNo)!.displayName, team, priceLakh, title: it.title, link: it.link, source: it.source,
      publishedAt: it.publishedAt, tier: 3, status: "awaiting_confirmation", corroboratingSources: it.source ? [it.source] : [], independentlyVerified: false,
    });
  }
  return [...merged.values()];
}

// ---- discovery with cache, timeout and rate-limit back-off ---------------------------------------------------------
const q = (s: string) => `https://news.google.com/rss/search?q=${encodeURIComponent(s)}&hl=en-IN&gl=IN&ceid=IN%3Aen`;
// Publisher feeds are those each site offers for syndication and whose robots.txt allows this path (checked 16 Dec 2026).
// ESPNcricinfo and NDTV refuse automated requests (HTTP 403), so they are deliberately not fetched.
const SOURCES: { url: string; publisher: string | null }[] = [
  ...["IPL 2027 auction", "IPL auction sold", "IPL auction unsold", "IPL auction accelerated round"].map((s) => ({ url: q(s), publisher: null })),
  { url: "https://sportstar.thehindu.com/cricket/ipl/feeder/default.rss", publisher: "Sportstar" },
  { url: "https://timesofindia.indiatimes.com/rssfeeds/4719148.cms", publisher: "The Times of India" },
  { url: "https://indianexpress.com/section/sports/cricket/feed/", publisher: "The Indian Express" },
];
const UA = "CricField-auction-tracker/1.0 (+https://www.cricfield.in)";
const TIMEOUT_MS = 5000, BACKOFF_MS = 120_000, KEEP = 60;

export interface DiscoverResult { items: NewsItem[]; candidates: TransactionCandidate[]; fetchedAt: string | null; cached: boolean; errors: string[] }
let last: { at: number; items: NewsItem[] } | null = null;
let backoffUntil = 0;
/** Test hook: forget the cache and any back-off. */
export const resetNewsDiscovery = () => { last = null; backoffUntil = 0; };

const view = (items: NewsItem[], at: number | null, cached: boolean, errors: string[]): DiscoverResult =>
  ({ items, candidates: extractCandidates(items), fetchedAt: at == null ? null : new Date(at).toISOString(), cached, errors });

export async function discoverNews(opts: { fetchImpl?: typeof fetch; now?: number; ttlMs?: number } = {}): Promise<DiscoverResult> {
  const now = opts.now ?? Date.now(), ttl = opts.ttlMs ?? 90_000, f = opts.fetchImpl ?? fetch;
  if (last && now - last.at < ttl) return view(last.items, last.at, true, []);
  if (now < backoffUntil) return view(last?.items ?? [], last?.at ?? null, true, [`rate_limited: backing off for ${Math.ceil((backoffUntil - now) / 1000)}s`]);

  const errors: string[] = [], got: NewsItem[] = [];
  let ok = 0;
  for (const { url, publisher } of SOURCES) {
    const ac = new AbortController(), timer = setTimeout(() => ac.abort(), TIMEOUT_MS);
    try {
      const r = await f(url, { signal: ac.signal, headers: { "user-agent": UA } });
      if (r.status === 429) { backoffUntil = now + BACKOFF_MS; errors.push("rate_limited: HTTP 429"); break; }
      if (!r.ok) { errors.push(`${publisher ?? "Google News"}: http_${r.status}`); continue; }
      got.push(...parseGoogleNewsRss(await r.text(), publisher)); ok++;
    } catch (e) {
      errors.push(ac.signal.aborted ? "timeout" : `fetch_failed: ${e instanceof Error ? e.message : String(e)}`);
    } finally { clearTimeout(timer); }
  }
  if (!ok) return view(last?.items ?? [], last?.at ?? null, last != null, errors); // keep serving the last good result
  const seen = new Set<string>();
  const items = got.filter((i) => !seen.has(i.link) && !!seen.add(i.link))
    .sort((a, b) => (b.publishedAt ?? "").localeCompare(a.publishedAt ?? "")).slice(0, KEEP * 3); // publisher feeds carry general cricket news too
  last = { at: now, items };
  return view(items, now, false, errors);
}
