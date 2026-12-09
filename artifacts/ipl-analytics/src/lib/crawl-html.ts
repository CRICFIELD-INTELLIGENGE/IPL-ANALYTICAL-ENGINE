// Static HTML written into each page's index.html at build time (vite.config.ts), so crawlers that do not
// run JavaScript still read the page's real content. React replaces it on mount. Pure: no imports.

export const escapeHtml = (value: string) =>
  value.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

const TOKEN = /\{\{(ev|src|hyp):([a-z0-9-]+)\}\}/gi;

/** Article prose with evidence tokens resolved to their displayed values (as editorial-v2 plainText does). */
export function resolveTokens(text: string, metrics: Record<string, { display?: string } | undefined>): string {
  return text
    .replace(TOKEN, (_, kind: string, id: string) => (kind.toLowerCase() === "ev" ? metrics[id]?.display ?? "" : ""))
    .replace(/\s+([.,;:])/g, "$1")
    .replace(/\s{2,}/g, " ")
    .trim();
}

export interface CrawlArticle {
  title: string;
  dek?: string;
  keyTakeaways?: string[];
  sections: { heading: string; body: string[] }[];
  methodology?: string;
}

export function articleHtml(a: CrawlArticle, metrics: Record<string, { display?: string } | undefined>): string {
  const t = (s: string) => escapeHtml(resolveTokens(s, metrics));
  return [
    `<h1>${escapeHtml(a.title)}</h1>`,
    a.dek ? `<p>${t(a.dek)}</p>` : "",
    a.keyTakeaways?.length ? `<h2>Key takeaways</h2><ul>${a.keyTakeaways.map((k) => `<li>${t(k)}</li>`).join("")}</ul>` : "",
    ...a.sections.map((s) => `<h2>${t(s.heading)}</h2>${s.body.map((p) => `<p>${t(p)}</p>`).join("")}`),
    a.methodology ? `<h2>Methodology</h2><p>${t(a.methodology)}</p>` : "",
  ].join("");
}

export interface CareerBatting { team: string; matches: number; runs: number; avg: number; sr: number; fifties: number; hundreds: number; highest: number; fours: number; sixes: number }
export interface CareerBowling { team: string; matches: number; wickets: number; econ: number; avg: number; sr: number; best: string; overs: string }

export function playerHtml(name: string, bat?: CareerBatting, bowl?: CareerBowling): string {
  const n = escapeHtml(name);
  const team = escapeHtml((bat ?? bowl)!.team);
  const lines = [`<h1>${n}: IPL career statistics</h1>`, `<p>${n} last played in the IPL for ${team}. Figures cover every IPL match in the CricField ball-by-ball warehouse.</p>`];
  if (bat) {
    lines.push(`<h2>Batting</h2><p>${bat.runs} runs in ${bat.matches} matches at an average of ${bat.avg} and a strike rate of ${bat.sr}, with ${bat.hundreds} hundreds, ${bat.fifties} fifties and a highest score of ${bat.highest}. Boundaries: ${bat.fours} fours and ${bat.sixes} sixes.</p>`);
  }
  if (bowl) {
    lines.push(`<h2>Bowling</h2><p>${bowl.wickets} wickets in ${bowl.matches} matches (${escapeHtml(bowl.overs)} overs) at an economy of ${bowl.econ}, an average of ${bowl.avg} and a strike rate of ${bowl.sr}. Best figures: ${escapeHtml(bowl.best)}.</p>`);
  }
  return lines.join("");
}
